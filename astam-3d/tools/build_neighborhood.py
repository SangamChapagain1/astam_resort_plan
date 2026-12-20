"""Convert public OSM ways to an offline, metre-aligned context layer."""
import gzip
import json
import math
from pathlib import Path
import sys
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://api.openstreetmap.org/api/0.6/map?bbox=83.8968,28.284,83.9178,28.3034'
LIMIT = 750
world = json.loads((ROOT / 'data/world.json').read_text())
origin = world['origin']
reserve = [f['ring'] for f in [world['boundary'], *world['buildings'], *world['zones']]]

def local(node):
    return [round((float(node.get('lon'))-origin['lon'])*origin['metresPerDegreeLon'], 3),
            round((origin['lat']-float(node.get('lat')))*origin['metresPerDegreeLat'], 3)]

def inside(p, ring):
    x, z = p
    result = False
    for (a,b), (c,d) in zip(ring, ring[1:]):
        if (b>z) != (d>z) and x < a+(z-b)*(c-a)/(d-b):
            result = not result
    return result

def crosses(a, b, c, d):
    def side(u,v,w):
        return (v[0]-u[0])*(w[1]-u[1])-(v[1]-u[1])*(w[0]-u[0])
    return side(a,b,c)*side(a,b,d)<0 and side(c,d,a)*side(c,d,b)<0

def overlaps(r):
    if all(abs(x)>115 or abs(z)>115 for x,z in r):
        return False
    for s in reserve:
        if inside(r[0],s) or inside(s[0],r):
            return True
        if any(crosses(a,b,c,d) for a,b in zip(r,r[1:]) for c,d in zip(s,s[1:])):
            return True
    return False

def outside(p):
    x, z = p
    return max(abs(x),abs(z))<LIMIT and (max(abs(x),abs(z))>115 or not any(inside(p,s) for s in reserve))

def road_parts(points):
    # Keep original vertices. Split at the parcel and the outer edge of the view.
    line = []
    for a,b in zip(points,points[1:]):
        steps = max(1,math.ceil(math.dist(a,b)/.65))
        for j in range(steps+1):
            p = [round(u+(v-u)*j/steps,3) for u,v in zip(a,b)]
            if outside(p):
                if not line or j==steps:
                    if not line or line[-1]!=p:
                        line.append(p)
                end = p
            elif line:
                if line[-1]!=end:
                    line.append(end)
                if len(line)>1:
                    yield line
                line = []
    if len(line)>1:
        yield line

def distance(p,a,b):
    dx,dz = b[0]-a[0],b[1]-a[1]
    fraction = min(1,max(0,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz or 1)))
    return math.hypot(p[0]-a[0]-fraction*dx,p[1]-a[1]-fraction*dz)

def close_to(ring,line,buffer):
    if max(x for x,_ in ring)+buffer<min(x for x,_ in line) or min(x for x,_ in ring)-buffer>max(x for x,_ in line):
        return False
    if max(z for _,z in ring)+buffer<min(z for _,z in line) or min(z for _,z in ring)-buffer>max(z for _,z in line):
        return False
    if inside(line[0],ring) or (line[0]==line[-1] and inside(ring[0],line)):
        return True
    for a,b in zip(ring,ring[1:]):
        for c,d in zip(line,line[1:]):
            if crosses(a,b,c,d) or min(distance(a,c,d),distance(b,c,d),distance(c,a,b),distance(d,a,b))<buffer:
                return True
    return False

def supplemental(tile,homes,roads):
    # Satellite detections remain independently switchable. Never substitute
    # these for the GIS plans or an OSM outline, even with a stronger score.
    candidates = []
    with gzip.open(tile) as fh:
        for raw in fh:
            if not any(v in raw for v in (b'28.28',b'28.29',b'28.30')):
                continue
            f = json.loads(raw)
            confidence = f['properties'].get('confidence') or 0
            if confidence<.95 or f['geometry']['type']!='Polygon':
                continue
            ring = [[round((lon-origin['lon'])*origin['metresPerDegreeLon'],3),
                     round((origin['lat']-lat)*origin['metresPerDegreeLat'],3)]
                    for lon,lat in f['geometry']['coordinates'][0]]
            if not all(max(map(abs,p))<LIMIT for p in ring) or overlaps(ring):
                continue
            area = abs(sum(x*v-z*u for (x,z),(u,v) in zip(ring,ring[1:])))/2
            if area<14 or area>850:
                continue
            candidates.append((confidence,ring))
    accepted = []
    for confidence,ring in sorted(candidates,reverse=True):
        if any(close_to(ring,r,3) for r in reserve):
            continue
        if any(close_to(ring,f['ring'],3.5) for f in homes+accepted):
            continue
        if any(close_to(ring,r['points'],2.5) for r in roads):
            continue
        accepted.append(dict(id=-len(accepted)-1,confidence=round(confidence,5),ring=ring))
    return dict(source='https://github.com/microsoft/GlobalMLBuildingFootprints',
                attribution='Microsoft Global ML Building Footprints',quadkey='123130331',
                tileUploadDate='2026-02-23',captureDate=None,buildings=accepted,
                license=(ROOT/'vendor/LICENSE-CDLA-Permissive-2.0.txt').read_text())

def build(source,tile):
    osm = ElementTree.parse(source).getroot()
    nodes = {n.get('id'):local(n) for n in osm.findall('node')}
    homes, roads = [], []
    for way in osm.findall('way'):
        tags = {t.get('k'):t.get('v') for t in way.findall('tag')}
        if not ('highway' in tags or 'building' in tags):
            continue
        pts = [nodes[n.get('ref')] for n in way.findall('nd')]
        ref = int(way.get('id'))
        if 'building' in tags and tags['building'] not in ('no','demolished','construction'):
            if len(pts)<4 or pts[0]!=pts[-1] or not all(max(map(abs,p))<LIMIT for p in pts) or overlaps(pts):
                continue
            feature = dict(id=ref, ring=pts, wayEdited=way.get('timestamp')[:10])
            for key in ('building:levels','height','roof:shape','roof:colour','building:colour'):
                if key in tags:
                    feature[key]=tags[key]
            homes.append(feature)
        elif 'highway' in tags and tags['highway'] not in ('construction','proposed'):
            for part in road_parts(pts):
                feature = dict(id=ref, kind=tags['highway'], points=part, wayEdited=way.get('timestamp')[:10])
                for key in ('surface','width','lanes'):
                    if key in tags:
                        feature[key]=tags[key]
                roads.append(feature)
    data = dict(source=URL, attribution='© OpenStreetMap contributors',
                license='https://www.openstreetmap.org/copyright', origin=origin, extent=LIMIT,
                units='metres, east and south from origin', buildings=homes, roads=roads)
    data['satellite'] = supplemental(tile,homes,roads)
    print(len(data['satellite']['buildings']), 'additional satellite estimates')
    (ROOT/'data/neighborhood.json').write_text(json.dumps(data, separators=(',',':'),ensure_ascii=False))
    length = sum(math.dist(a,b) for r in roads for a,b in zip(r['points'],r['points'][1:]))
    print(len(homes),'footprints,',len(roads),'road/track/path sections from',len({r['id'] for r in roads}),'ways,',round(length),'m')

if __name__=='__main__':
    build(sys.argv[1],sys.argv[2])

