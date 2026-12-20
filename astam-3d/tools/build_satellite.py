"""Reproject Sentinel-2 TCI tiles to the same local frame as the Astam surface grids."""
from argparse import ArgumentParser
from pathlib import Path
import json

from PIL import Image
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = json.loads((ROOT / 'data/world.json').read_text())['origin']
Image.MAX_IMAGE_PIXELS = 130_000_000


def tile_patch(tile, utm, step, size):
    west, north = tile.tag_v2[33922][3:5]
    dx, dz, _ = tile.tag_v2[33550]
    project = Transformer.from_crs('EPSG:4326', f'EPSG:{utm}', always_xy=True)
    width, height = size

    def pixel(i, j):
        x, z = (i-width/2)*step, (j-width/2)*step
        lon = ORIGIN['lon'] + x/ORIGIN['metresPerDegreeLon']
        lat = ORIGIN['lat'] - z/ORIGIN['metresPerDegreeLat']
        e, n = project.transform(lon, lat)
        return (e-west)/dx, (north-n)/dz

    cells = []
    for i in range(0, width, 64):
        for j in range(0, height, 64):
            quad = pixel(i,j) + pixel(i,j+64) + pixel(i+64,j+64) + pixel(i+64,j)
            if max(quad[::2]) > 0 and min(quad[::2]) < tile.width:
                cells.append(((i, j, i+64, j+64), quad))
    return tile.transform(size, Image.Transform.MESH, cells, Image.Resampling.BILINEAR)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('west', type=Path, help='S2B_44RQS_20250203_0_L2A/TCI.tif')
    parser.add_argument('east', type=Path, help='S2B_45RTM_20250203_0_L2A/TCI.tif')
    args = parser.parse_args()
    # Southernmost 5.76 km fall outside these tiles. The terrain shader fades
    # to elevation-based vegetation there and outside the valid swath.
    size = (4096, 3840)
    result = Image.new('RGB', size)
    for path, utm in [(args.east, 32645), (args.west, 32644)]:
        with Image.open(path) as tile:
            if tile.size != (10980, 10980) or tile.mode != 'RGB':
                raise ValueError(f'Expected a 10 m Sentinel true-colour image in {path}')
            patch = tile_patch(tile, utm, 22.5, size)
            result.paste(patch, (0, 0), patch.convert('L').point(lambda x: 255 if x else 0))
            if utm == 32644:
                local = tile_patch(tile, utm, 10, (1536, 1536))
                local.save(ROOT / 'data/art/valley.jpg', quality=93, optimize=True)
    result.save(ROOT / 'data/art/himalaya.jpg', quality=92, optimize=True)


if __name__ == '__main__':
    main()
