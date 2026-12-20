"""Check GIS fidelity and spatial relationships independently of the viewer."""
import json
import math
from xml.etree import ElementTree
import numpy as np
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon, box
from build_world import ROOT, build_layers

data=ROOT/'data'
world=json.loads((data/'world.json').read_text())
boundary,buildings,zones=build_layers()
assert [boundary,buildings,zones]==[world['boundary'],world['buildings'],world['zones']]
assert len(buildings)==13 and len(zones)==12 and {f['id'] for f in zones}==set(range(1,9))
land=Polygon(boundary['ring'])
assert land.is_valid and abs(land.area-world['fields']['outlineArea'])<.001
for zone in zones:
    assert land.buffer(.001).covers(Polygon(zone['ring'])),zone['name']
crossings={f['name']:round(Polygon(f['ring']).difference(land).area,2) for f in buildings
           if not land.covers(Polygon(f['ring']))}
assert crossings==world['fields']['crossings']
print(f"Unchanged GIS layers. {land.area:,.1f} m² outline, {boundary['area']} in Area. All 12 proposal polygons inside to 1 mm.")
print('Crossings of the supplied line, square metres outside:',crossings)

access=world['access']
drive=LineString(access['drive'])
spur=LineString(access['spur'])
b=access['bay']
x,z=b['x'],b['z']
pull_in=rotate(box(x-b['length']/2,z-b['width']/2,x+b['length']/2,z+b['width']/2),b['angle'],use_radians=True)
assert land.covers(pull_in) and land.covers(spur.buffer(1.72))
assert drive.distance(spur)<.20
assert min(drive.distance(Polygon(f['ring'])) for f in buildings)>1.57
assert all(spur.buffer(1.72).disjoint(Polygon(f['ring'])) for f in buildings+zones if not (f.get('status') and f['id']==1))
assert all(pull_in.disjoint(Polygon(f['ring'])) for f in buildings+zones)
assert Polygon(zones[0]['ring']).contains(spur.interpolate(1,normalized=True))
assert Polygon(next(f['ring'] for f in zones if f['id']==4 and f['part']==2)).contains(Point(8.9,-20.4))
print('Spur and drop-off fit inside parcel, clear of structures and pool. Part of the through lane lies outside.')
grid=next(g for g in world['grids'] if g['id']=='parcel')
h=np.fromfile(data/grid['file'],dtype='<f4').reshape(grid['height'],grid['width'])
assert np.isfinite(h).all()
def sample(point):
    a,b=(point.x-grid['minX'])/grid['step'],(point.y-grid['minZ'])/grid['step']
    x,z=math.floor(a),math.floor(b)
    u,v=a-x,b-z
    A,B,C,D=h[z:z+2,x:x+2].ravel()
    return A+u*(B-A)+v*(C-A) if u+v<=1 else D+(1-u)*(C-D)+(1-v)*(B-D)
for name,route in [('lane',drive),('spur',spur)]:
    y=np.array([sample(route.interpolate(n)) for n in np.arange(0,route.length,.25)])
    peak=np.max(abs(y[40:]-y[:-40]))/10
    print(f'Maximum modeled grade over 10 m on {name} is about {100*peak:.0f}%. Vehicle access needs field checks.')
assert ElementTree.parse(data/'parcel-plan.svg').getroot().tag.endswith('svg')
print('Parcel plan SVG parses correctly.')

