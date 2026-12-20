"""Astam's local DTM, aerial interpretation and conceptual grading.

Rebuild from the bundled unmodified NepalDTM pixel window, or refresh that
window using --tiles <dtm.tif> <aux.tif>. See ../README.md for licensing.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import pyproj
import shapely
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
DATA, FIELD = ROOT/'data', ROOT/'tools'/'fieldwork'
SOURCE = FIELD/'E0192N3120-astam.npz'
world = json.loads((DATA/'world.json').read_text())
geo = world['origin']
project = pyproj.Transformer.from_crs(4326,32645,always_xy=True)
unproject = pyproj.Transformer.from_crs(32645,4326,always_xy=True)
layout = json.loads((FIELD/'landform.json').read_text())
parcel = shapely.Polygon(world['boundary']['ring'])


def extract(dtm, auxiliary):
    import rasterio
    with rasterio.open(dtm) as dt, rasterio.open(auxiliary) as aux:
        assert dt.crs.to_epsg() == 32645 and dt.res == (8,8)
        assert dt.transform == aux.transform and dt.crs == aux.crs
        j,i = dt.index(*project.transform(geo['lon'], geo['lat']))
        window = rasterio.windows.Window(i-71,j-71,143,143)
        xy = dt.xy(j-71,i-71)
        np.savez_compressed(SOURCE, xy=xy, heights=dt.read(1,window=window),
                            source=aux.read(1,window=window), error=aux.read(2,window=window))


def grid(radius, step):
    axis = np.arange(-radius, radius+.001, step)
    return np.meshgrid(axis,axis)


def smooth(x, a, b):
    u = np.clip((x-a)/(b-a),0,1)
    return (3-2*u)*u*u


def write(name, radius, step, values, **opts):
    arr = np.asarray(values, dtype='<f4')
    assert np.isfinite(arr).all()
    arr.tofile(DATA/(name+'.f32'))
    return dict(id=name,minX=-radius,minZ=-radius,step=step,width=arr.shape[1],height=arr.shape[0],
                file=name+'.f32',minElevation=round(float(arr.min()),2),maxElevation=round(float(arr.max()),2),**opts)


def curve(coords, resolution=.13):
    points=np.array(coords,dtype=float)
    along=np.r_[0,np.linalg.norm(np.diff(points,axis=0),axis=1).cumsum()]
    return CubicSpline(along,points,bc_type='natural')(np.linspace(0,along[-1],int(along[-1]/resolution)+1))


def native(x,z):
    e,n=project.transform(geo['lon']+x/geo['metresPerDegreeLon'],
                          geo['lat']-z/geo['metresPerDegreeLat'])
    return map_coordinates(src['heights'],[(y0-n)/8,(e-x0)/8],order=1,mode='nearest').astype(float)


def native_stats():
    j,i=np.indices(src['heights'].shape)
    lon,lat=unproject.transform(x0+8*i,y0-8*j)
    mask=shapely.contains_xy(parcel,(lon-geo['lon'])*geo['metresPerDegreeLon'],
                                     (geo['lat']-lat)*geo['metresPerDegreeLat'])
    errors=src['error'][mask].astype(float)/10
    elevations=src['heights'][mask]
    assert (src['source'][mask]==1).all() and np.isfinite(elevations).all()
    return dict(sourceCells=int(mask.sum()),stereoCells=int((src['source'][mask]==1).sum()),
                expectedErrorM=[round(float(n),2) for n in np.percentile(errors,[0,50,100])],
                nativeRangeM=[round(float(n),2) for n in [elevations.min(),elevations.max()]])


def sculpt():
    # 0.5 m mesh resolves the depicted risers. The observations remain 8 m apart.
    x,z=grid(132,.5)
    points=np.stack([x,z],axis=-1)
    height=native(x,z)
    source=height.copy()
    mask=np.zeros((*x.shape,4),float)
    def lerp_to(target, weight):
        height[:] += (target-height)*weight

    def benches(name, extent, palette):
        # Each pair of curved boundaries encloses a field. Move the sample
        # location toward the middle of that strip, retaining fall along it.
        # Soft shoulders limit the change at a steep bank to 1.35 m per side.
        lines=[curve(p) for p in layout[name]]
        tint=np.zeros_like(x)
        covered=np.zeros_like(x)
        adjusted=source.copy()
        edge=np.full_like(x,50.)
        for k,(a,b) in enumerate(zip(lines,lines[1:])):
            polygon=shapely.make_valid(shapely.Polygon(np.concatenate((a,b[::-1]))))
            cells=shapely.contains_xy(polygon,x,z)
            query=points[cells]
            da,ia=cKDTree(a).query(query)
            db,ib=cKDTree(b).query(query)
            mid=(a[ia]+b[ib])*.5
            # Smooth the short-wavelength cross slope, without flattening
            # a long strip to a single altitude or amplifying the overall relief.
            shift=native(mid[:,0],mid[:,1])-source[cells]
            adjusted[cells]+=np.clip(.89*shift,-1.35,1.35)
            covered[cells]=1
            tint[cells]=palette[k%len(palette)]
            edge[cells]=np.minimum(da,db)
        amount=gaussian_filter(covered,1.3)*extent
        shoulder=gaussian_filter(adjusted,.78)
        lerp_to(shoulder,amount)
        mask[:,:,0]=np.maximum(mask[:,:,0],amount)
        mask[:,:,1]+=gaussian_filter(tint,.74)*extent
        mask[:,:,2]=np.maximum(mask[:,:,2],gaussian_filter(1-smooth(edge,.18,1.02),.62)*extent)
        mask[:,:,3]+=np.clip(edge/12,0,1)*amount

    benches('west',smooth(z,-51,-33)*(1-smooth(z,72,100))*smooth(x,-79,-67)*(1-smooth(x,-19,-8)),
            [.32,.74,.18,.59,.89,.23,.65,.35,.76])
    benches('east',smooth(z,-97,-69)*(1-smooth(z,5,24))*smooth(x,85,98)*(1-smooth(x,121,131)),
            [.52,.21,.85,.45])
    benches('southern',smooth(z,32,41)*(1-smooth(z,95,110)),[.32,.78,.16,.55])

    # Suppress stereo roof/canopy noise immediately under existing walls.
    # Median cut/fill pads also keep stairs on the same terrain used for collision.
    for f in world['buildings']+world['zones']:
        proposed='status' in f
        if proposed and not (f['id'] in (6,7) or (f['id']==4 and f['part']==1)):
            continue
        poly=shapely.Polygon(f['ring'])
        west,north,east,south=poly.bounds
        near=(x>west-5)&(x<east+5)&(z>north-5)&(z<south+5)
        d=shapely.distance(poly,shapely.points(points[near]))
        level=np.median(source[near][d==0])
        mix=1-smooth(d,.35,3.45)
        if proposed and f['id']==4:
            # The deck spans the hillside, its masonry base follows the land.
            level=np.percentile(source[near][d==0],80)
            new=np.minimum(height[near],level)
        else:
            new=level+(height[near]-level)*(.12 if f['id']!=12 else .45)
        height[near]+=mix*(new-height[near])
        mask[:,:,0][near]*=(1-mix)

    # Continuous lane from the public road, matching the two retained OSM
    # sections at its ends. The more northerly spur is a design suggestion.
    parking=next(f for f in world['zones'] if f['id']==1)
    lot=shapely.Polygon(parking['ring'])
    cx,cz=lot.centroid.coords[0]
    park_y=float(np.median(source[shapely.contains_xy(lot,x,z)]))
    def grade(xx,zz):
        return park_y+.014*(xx-cx)+.009*(zz-cz)
    paths={}
    for name,coords in [('drive',layout['approach'][:-1]+layout['track']),('spur',layout['spur'])]:
        path=curve(coords,.14)
        h=gaussian_filter1d(native(*path.T),9/.14,mode='nearest')
        if name=='spur':
            h0=np.interp(path[0,0],drive_x[::-1],drive_y[::-1])
            s=np.arange(len(h))*.14
            # Meet the lot grade on a shallow curve and match both ends.
            h=grade(*path.T)+(h0-grade(*path[0]))*np.maximum(0,1-s/14.6)**1.27
        else:
            drive_x,drive_y=path[:,0],h
        dist,index=cKDTree(path).query(points)
        mix=1-smooth(dist,1.67,4.35)
        if name=='drive':
            # Fade to the unmodified western track over 14 m.
            mix*=smooth(index,0,70)*smooth(len(path)-index,0,100)
            to_drive=dist
        else:
            # Prevent the round end-cap of the spur flattening the main lane.
            mix*=smooth(index,0,22)*smooth(to_drive-dist,-1.65,1.7)
        lerp_to(h[index],mix)
        mask[:,:,0]*=1-mix
        paths[name]=path[:-1:4].round(3).tolist()+[path[-1].round(3).tolist()]

    def box_distance(u,v,width,depth):
        return np.hypot(np.maximum(0,np.abs(u)-width/2),np.maximum(0,np.abs(v)-depth/2))
    distance=box_distance(x-cx,z-cz,12,18)
    weight=1-smooth(distance,.55,3.6)
    lerp_to(grade(x,z),weight)
    mask[:,:,0]*=1-weight
    bay=layout['bay']
    co,si=np.cos(bay['angle']),np.sin(bay['angle'])
    u=(x-bay['x'])*co+(z-bay['z'])*si
    v=(z-bay['z'])*co-(x-bay['x'])*si
    dist=box_distance(u,v,bay['length'],bay['width'])
    front=drive_x[::-1]
    # Reduce crossfall at the lay-by. Keep the through lane continuous.
    h0=np.interp(bay['x']+si*3,front,drive_y[::-1])
    lerp_to(h0+.05*u+.012*v,(1-smooth(dist,.25,1.94))*smooth(to_drive,.47,1.37))
    mask[:,:,0]*=1-smooth(1.9-dist,0,1.6)

    mask=np.uint8(np.clip(mask*255+.5,0,255))
    mask.tofile(DATA/'fields.rgba')
    bounds=shapely.contains_xy(parcel,x,z)
    meta=native_stats()
    meta.update(dict(dataset='NepalDTM v2.1',author='Achyut Paudel',tile='E0192N3120',spacingM=8,
                     datum='EGM2008',license='CC BY 4.0',url='https://doi.org/10.5281/zenodo.24483836',
                     outlineArea=round(parcel.area,3),
                     modeledRangeM=[round(float(n),2) for n in [height[bounds].min(),height[bounds].max()]],
                     medianAdjustmentM=round(float(np.median(np.abs((height-source)[bounds]))),2),
                     crossings={f['name']:round(shapely.Polygon(f['ring']).difference(parcel).area,2)
                               for f in world['buildings'] if not parcel.covers(shapely.Polygon(f['ring']))}))
    # Millimetre rounding of the original coordinates at the trail corner.
    assert all(parcel.buffer(.001).covers(shapely.Polygon(f['ring'])) for f in world['zones'])
    print(json.dumps(meta,indent=2))
    world['fields']=meta
    world['access']=dict(**paths,bay=bay,trackOriginal=layout['trackOriginal'])
    return write('parcel',132,.5,height,mask='fields.rgba')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--tiles',nargs=2,metavar=('DTM','AUX'))
    args=parser.parse_args()
    if args.tiles:
        extract(*args.tiles)
    src=np.load(SOURCE)
    x0,y0=src['xy']
    # A broad transition to the original 30 m surrounding surface avoids
    # a ridge at the edge of the 8 m data. Both use EGM2008 heights.
    old=[g for g in world['grids'] if g['id'] not in ('parcel','hills')]
    local=next(g for g in old if g['id']=='local')
    coarse=np.fromfile(DATA/local['file'],dtype='<f4').reshape(local['height'],local['width'])
    x,z=grid(480,3)
    dem=map_coordinates(coarse,[(z-local['minZ'])/6,(x-local['minX'])/6],order=1)
    blend=smooth(np.maximum(abs(x),abs(z)),334,473)
    hills=write('hills',480,3,native(x,z)*(1-blend)+dem*blend)
    world['grids']=old+[hills,sculpt()]
    (DATA/'world.json').write_text(json.dumps(world,ensure_ascii=False,separators=(',',':'))+'\n')

