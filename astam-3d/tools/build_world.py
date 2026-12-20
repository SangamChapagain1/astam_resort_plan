"""Build the Astam terrain and georeference both ESRI shapefile layers.

Requires NumPy and Pillow. The input is the unaltered public Copernicus GLO-30
GeoTIFF. Output is JSON and little-endian row-major Float32 height grids.
"""

import argparse
import json
import math
from pathlib import Path
from struct import unpack_from

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SOURCE = (
    'https://copernicus-dem-30m.s3.amazonaws.com/'
    'Copernicus_DSM_COG_10_N28_00_E083_00_DEM/'
    'Copernicus_DSM_COG_10_N28_00_E083_00_DEM.tif'
)
ORIGIN_LAT = 28.2937
ORIGIN_LON = 83.90727
PHI = math.radians(ORIGIN_LAT)
WGS_A = 6378137.0
WGS_E2 = 6.6943799901413165e-3
CURVATURE = 1 - WGS_E2 * math.sin(PHI) ** 2
METRES_LAT = math.pi / 180 * WGS_A * (1 - WGS_E2) / CURVATURE ** 1.5
METRES_LON = math.pi / 180 * WGS_A * math.cos(PHI) / math.sqrt(CURVATURE)


def unproject_utm44n(easting, northing):
    """Invert the proposed area's WGS84 UTM zone 44 north projection."""
    scale = 0.9996
    e2 = WGS_E2
    ep2 = e2 / (1 - e2)
    e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    mu = northing / (WGS_A * scale * (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256))
    psi = (
        mu
        + (3 * e1 / 2 - 27 * e1**3 / 32) * math.sin(2 * mu)
        + (21 * e1**2 / 16 - 55 * e1**4 / 32) * math.sin(4 * mu)
        + 151 * e1**3 / 96 * math.sin(6 * mu)
        + 1097 * e1**4 / 512 * math.sin(8 * mu)
    )
    tangent = math.tan(psi)
    t = tangent**2
    c = ep2 * math.cos(psi) ** 2
    term = 1 - e2 * math.sin(psi) ** 2
    n = WGS_A / math.sqrt(term)
    r = WGS_A * (1 - e2) / term**1.5
    d = (easting - 500000) / (n * scale)
    lat = psi - n * tangent / r * (
        d**2 / 2
        - (5 + 3 * t + 10 * c - 4 * c**2 - 9 * ep2) * d**4 / 24
        + (61 + 90 * t + 298 * c + 45 * t**2 - 252 * ep2 - 3 * c**2) * d**6 / 720
    )
    lon = (
        d - (1 + 2 * t + c) * d**3 / 6
        + (5 - 2 * c + 28 * t - 3 * c**2 + 8 * ep2 + 24 * t**2) * d**5 / 120
    ) / math.cos(psi)
    return 81 + math.degrees(lon), math.degrees(lat)


def local_point(lon, lat):
    return [round((lon - ORIGIN_LON) * METRES_LON, 3), round((ORIGIN_LAT - lat) * METRES_LAT, 3)]


def read_attributes(path):
    dbf = path.read_bytes()
    count, header_length, row_length = unpack_from('<IHH', dbf, 4)
    fields = []
    for offset in range(32, header_length - 1, 32):
        descriptor = dbf[offset:offset + 32]
        name = descriptor[:11].split(b'\x00')[0].decode('ascii')
        fields.append((name, chr(descriptor[11]), descriptor[16], descriptor[17]))
    rows = []
    for index in range(count):
        offset = header_length + index * row_length
        if dbf[offset] != 32:
            raise ValueError(f'Unexpected deleted record at {path}:{index + 1}')
        offset += 1
        row = {}
        for name, kind, size, decimals in fields:
            raw = dbf[offset:offset + size].decode('utf-8').strip()
            row[name] = (float(raw) if decimals else int(raw)) if kind == 'N' else raw
            offset += size
        rows.append(row)
    return rows


def read_polygons(path, inverse):
    shapes = path.read_bytes()
    index = path.with_suffix('.shx').read_bytes()
    records = []
    end = 100
    for position in range(100, len(index), 8):
        offset, size = unpack_from('>II', index, position)
        offset *= 2
        shape_type, _, _, _, _, parts, points = unpack_from('<i4d2i', shapes, offset + 8)
        if offset != end or shape_type != 5 or parts != 1 or (size * 2 != 48 + 16 * points):
            raise ValueError(f'Unexpected shape at byte {offset} in {path}')
        end = offset + 8 + size * 2
        ring = [unpack_from('<2d', shapes, offset + 56 + 16 * i) for i in range(points)]
        if len(ring) < 4 or ring[0] != ring[-1]:
            raise ValueError(f'Unclosed polygon at byte {offset} in {path}')
        records.append([local_point(*inverse(*point)) for point in ring])
    if end != len(shapes):
        raise ValueError(f'Shapefile length does not match its index: {path}')
    return records


def build_layers():
    base_path = ROOT.parent / 'Resort_Complete' / 'Resort_Complete'
    concept_path = ROOT.parent / 'resort-proposed-areas' / 'resort-proposed-areas'
    baseline = []
    concept = []
    for row, ring in zip(
        read_attributes(base_path.with_suffix('.dbf')),
        read_polygons(base_path.with_suffix('.shp'), lambda lon, lat: (lon, lat)),
        strict=True,
    ):
        # The survey's land label contains a private transaction note.
        name = 'Astam parcel' if row['Type'] == 'Land' else row['Name']
        baseline.append(dict(id=row['id'], name=name, type=row['Type'], area=row['Area'], ring=ring))
    for row, ring in zip(
        read_attributes(concept_path.with_suffix('.dbf')),
        read_polygons(concept_path.with_suffix('.shp'), unproject_utm44n),
        strict=True,
    ):
        concept.append(dict(
            id=row['zone_id'], part=row['part_no'], name=row['area_name'], area=row['area_m2'],
            spanE=row['span_e_m'], spanN=row['span_n_m'], status=row['status'], ring=ring,
        ))
    boundary, = [feature for feature in baseline if feature['type'] == 'Land']
    return boundary, [feature for feature in baseline if feature is not boundary], concept


def read_dem(path):
    with Image.open(path) as tile:
        origin_i, origin_j, _, west, north, _ = tile.tag_v2[33922]
        dlon, dlat, _ = tile.tag_v2[33550]
        keys = tile.tag_v2[34735]
        directory = {keys[i]: tuple(keys[i+1:i+4]) for i in range(4, len(keys), 4)}
        if directory.get(1025) != (0, 1, 2) or directory.get(2048) != (0, 1, 4326):
            raise ValueError('Expected a WGS 84 GeoTIFF with pixel-as-point samples')
        return np.array(tile), (west - origin_i * dlon, north + origin_j * dlat, dlon, dlat)


def read_horizon_dem(astam, east_path, south_path, southeast_path):
    data, (west, north, dlon, dlat) = astam
    height, width = data.shape
    mosaic = np.empty((2 * height, 2 * width), dtype=data.dtype)
    mosaic[:height, :width] = data
    for path, row, column in ((east_path, 0, 1), (south_path, 1, 0), (southeast_path, 1, 1)):
        adjacent, geo = read_dem(path)
        expect = (west + column * width * dlon, north - row * height * dlat, dlon, dlat)
        if adjacent.shape != data.shape or not np.allclose(geo, expect, rtol=0, atol=1e-8):
            raise ValueError(f'{path} is out of registration with the Astam tile')
        mosaic[row * height:(row + 1) * height, column * width:(column + 1) * width] = adjacent
    return mosaic, (west, north, dlon, dlat)


def build_grid(output, dem, geo, name, radius, step):
    west, north, dlon, dlat = geo
    coords = np.arange(-radius, radius + step, step, dtype=np.float64)
    sample_x = (ORIGIN_LON + coords / METRES_LON - west) / dlon
    sample_z = (north - ORIGIN_LAT + coords / METRES_LAT) / dlat
    x0 = sample_x.astype(np.int32)
    z0 = sample_z.astype(np.int32)
    if min(sample_x.min(), sample_z.min()) < 0 or x0.max() + 1 >= dem.shape[1] or z0.max() + 1 >= dem.shape[0]:
        raise ValueError(f'{name} terrain extends beyond the input DEM tile')
    wx = sample_x[None, :] - x0[None, :]
    wz = sample_z[:, None] - z0[:, None]
    top = dem[np.ix_(z0, x0)] * (1 - wx) + dem[np.ix_(z0, x0 + 1)] * wx
    bottom = dem[np.ix_(z0 + 1, x0)] * (1 - wx) + dem[np.ix_(z0 + 1, x0 + 1)] * wx
    data = (top * (1 - wz) + bottom * wz).astype('<f4')
    if not np.all(np.isfinite(data)) or np.min(data) < 0:
        raise ValueError(f'{name} terrain has invalid sample heights')
    filename = f'{name}.f32'
    data.tofile(output / filename)
    return dict(
        id=name, minX=-radius, minZ=-radius, step=step, width=len(coords), height=len(coords), file=filename,
        minElevation=round(float(data.min()), 2), maxElevation=round(float(data.max()), 2),
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__, epilog=f'DEM download: {SOURCE}')
    parser.add_argument('dem', type=Path, help='Copernicus N28 E083 GLO-30 GeoTIFF')
    parser.add_argument(
        '--horizon', type=Path, nargs=3, metavar=('N28_E084', 'N27_E083', 'N27_E084'),
        help='include the horizon using the east, south, and southeast Copernicus GeoTIFFs, in that order',
    )
    options = parser.parse_args()
    out = ROOT / 'data'
    out.mkdir(exist_ok=True)
    boundary, buildings, zones = build_layers()
    dem, geo = read_dem(options.dem)
    grids = [
        build_grid(out, dem, geo, 'regional', 8064, 48),
        build_grid(out, dem, geo, 'local', 768, 6),
    ]
    if options.horizon:
        horizon, horizon_geo = read_horizon_dem((dem, geo), *options.horizon)
        grids.insert(0, build_grid(out, horizon, horizon_geo, 'horizon', 46080, 192))
    world = dict(
        origin=dict(lon=ORIGIN_LON, lat=ORIGIN_LAT, metresPerDegreeLon=METRES_LON, metresPerDegreeLat=METRES_LAT),
        source=dict(
            name='Copernicus DEM GLO-30',
            url='https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM',
            tile=SOURCE, resolutionM=30, verticalDatum='EGM2008',
            attribution=(
                'Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and '
                '© Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS '
                'by the European Union and ESA; all rights reserved.'
            ),
        ),
        grids=grids,
        boundary=boundary,
        buildings=buildings,
        zones=zones,
    )
    (out / 'world.json').write_text(json.dumps(world, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
