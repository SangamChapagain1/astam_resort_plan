"""Draw the north-up site plan from the exact metre grid used for walking."""
from pathlib import Path
from html import escape
import json
import math
import numpy as np
import contourpy
from shapely.geometry import Polygon, LineString, box
from shapely.affinity import rotate

DATA=Path(__file__).resolve().parents[1]/'data'
world=json.loads((DATA/'world.json').read_text())
context=json.loads((DATA/'neighborhood.json').read_text())
g=next(k for k in world['grids'] if k['id']=='parcel')
h=np.fromfile(DATA/g['file'],dtype='<f4').reshape(g['height'],g['width'])
xs=g['minX']+np.arange(g['width'])*g['step']
zs=g['minZ']+np.arange(g['height'])*g['step']
scale=5.6
def xy(p):return 420+scale*p[0],670+scale*p[1]
def coord(p):return '%.2f,%.2f'%xy(p)
def path(pts):return 'M'+' '.join(map(coord,pts))
def level(x,z):return round(float(h[round((z-g['minZ'])/g['step']),round((x-g['minX'])/g['step'])]))
svg=[]
draw=svg.append
def text(x,y,s,size=18,color='#193d34',anchor='start',extra=''):
    draw(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" text-anchor="{anchor}" {extra}>{escape(s)}</text>')
def line(x,y,u,v,stroke='#b8c1af',width=1,extra=''):
    draw(f'<path d="M{x} {y}L{u} {v}" stroke="{stroke}" stroke-width="{width}" {extra}/>')
def dot(x,y,r,fill,stroke='none',w=0):
    draw(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{w}"/>')
def pin(x,y,n,r=14):
    dot(x,y,r,'#214f42','#fff9e9',1.7)
    text(x,y+5.4,str(n),16,'#fffcf3','middle','font-weight="700"')
def road(pts,color,width,extra=''):
    draw(f'<path d="{path(pts)}" fill="none" stroke="{color}" stroke-width="{width}" {extra}/>')
def poly(ring,fill,stroke,width=1,extra=''):
    draw(f'<path d="{path(ring)}Z" fill="{fill}" stroke="{stroke}" stroke-width="{width}" {extra}/>')
parcel=world['boundary']['ring']
access=world['access']
draw('''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1580 1360" width="1580" height="1360" role="img" aria-labelledby="title desc">
<title id="title">Astam Resort · Parcel and proposed areas</title>
<desc id="desc">North-up contour plan of the supplied parcel with eight proposals, mapped structures, the eastern approach, a suggested drop-off and parking spur. Elevations are modeled.</desc>
<defs>
<clipPath id="map"><rect x="28" y="28" width="985" height="1304" rx="14"/></clipPath>
<pattern id="stone" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(36)"><rect width="7" height="7" fill="#cde0bb"/><path d="M0 0V7" stroke="#9dbe97" stroke-width="2"/></pattern>
<style>text{font-family:"Avenir Next",Arial,sans-serif}.serif{font-family:Georgia,serif}.sc{font-weight:650;letter-spacing:2.1px}.halo{paint-order:stroke;stroke:#f8f6eb;stroke-width:5;stroke-linejoin:round}.number{font-variant-numeric:tabular-nums}</style>
</defs>
<rect width="1580" height="1360" fill="#fbf9f2"/>
<g clip-path="url(#map)" stroke-linejoin="round" stroke-linecap="round"><rect width="1020" height="1360" fill="#e9ecde"/>''')
# Hypsometric bands and isolines are sampled directly from the final ground.
ix=(xs>=-72)&(xs<=108); iz=(zs>=-116)&(zs<=119)
cg=contourpy.contour_generator(x=xs[ix],y=zs[iz],z=h[iz,:][:,ix],fill_type='OuterOffset')
for lo,col in [(1460,'#c2d6c6'),(1495,'#cadcc9'),(1500,'#d0e0cd'),(1505,'#d7e4cd'),
               (1510,'#dee7d0'),(1515,'#e8ebd6'),(1520,'#edeedc'),(1525,'#f1edda'),(1530,'#eae3c9')]:
    groups,offsets=cg.filled(lo,lo+5 if lo!=1460 else 1495)
    for pts,ends in zip(groups,offsets):
        code=''.join(path(np.asarray(LineString(pts[a:b]).simplify(.12).coords))+'Z' for a,b in zip(ends,ends[1:]))
        draw(f'<path d="{code}" fill="{col}" fill-rule="evenodd"/>')
poly(parcel,'#9fc18d','none',0,'opacity=".20"')
for l in range(1450,1542):
    major=l%5==0
    for pts in cg.lines(l):
        if len(pts)<3:continue
        ln=LineString(pts).simplify(.086)
        road(ln.coords,'#819c7e' if major else '#698e74',1.48 if major else .8,'opacity=".78"' if major else 'opacity=".43"')
for f in context['buildings']+context['satellite']['buildings']:
    if Polygon(f['ring']).intersects(box(-73,-116,108,119)):
        poly(f['ring'],'#c7c5b8','#aea99a',1)
for f in context['roads']:
    if f['id']==1178033578 or (f['id']==232100620 and f['points'][0][0]>0):continue
    if not LineString(f['points']).intersects(box(-73,-116,108,119)):continue
    size=17 if f['kind']=='residential' else 10
    road(f['points'],'#c8bfa8',size+2)
    road(f['points'],'#fffaf0',size)
road(access['drive'],'#aa956e',19)
road(access['drive'],'#fff7df',16)
road(access['drive'],'#9c6b40',2.7)
road(access['spur'],'#fffcf2',19)
road(access['spur'],'#146e66',3.3,'stroke-dasharray="8 7"')
for f in world['buildings']:
    poly(f['ring'],'#817260','#524f42',1.8)
for f in world['zones']:
    water=f['id']==4 and f['part']==2
    fill='#6db5be' if water else 'url(#stone)' if f['id'] in (2,3,8) else '#c5e0c8'
    poly(f['ring'],fill,'#23675c',2.5)
for i in range(6):
    z=-73.58+i*2.66
    road([[-15.25,z],[-10.05,z]],'#608979',1.35)
road([[-15.25,-73.58],[-15.25,-60.28]],'#608979',1.35)
b=access['bay']
x,z=b['x'],b['z']
bay=rotate(box(x-b['length']/2,z-b['width']/2,x+b['length']/2,z+b['width']/2),b['angle'],use_radians=True)
poly(bay.exterior.coords,'#fffbef','#116151',2.3,'stroke-dasharray="5 3"')
road(parcel,'#fff8e7',6.4)
road(parcel,'#ad4f2d',3.2)
for f in world['zones']:
    if f['id']==4 and f['part']==2:continue
    p=Polygon(f['ring']).centroid
    a,c=xy({1:(-7.21,-65.3),4:(5.9,-26.34)}.get(f['id'],(p.x,p.y)))
    pin(a,c,f['id'],12.6 if f['id'] in (6,7,8) else 14)
for name,u,v in [('Round',30.6,-47.1),('Block',30.6,-43.8),('Hall',-2.6,14.4)]:
    a,c=xy((u,v));text(a,c,name,16,'#fffcf2','middle','font-weight="600"')
for x,z in [(-30,-91),(-37,-39),(-47,-10),(-26,1),(-22,34),(-12,45),(-10,72),(11,-53),(37,-60)]:
    a,c=xy((x,z));dot(a,c,3.7,'#315c50','#faf8ef',1.3)
    text(a+7,c+5,f'{level(x,z):,}',14,'#30594a','start','class="halo number"')
# Leader lines terminate on the named feature. No widening of the land line.
for name,u,v,a,b in [('Proposed drop-off',6.9,-34.98,617,509),('Parking spur',-7,-48,211,356),
                     ('Hotel approach',65,-35.4,806,393),('Dhital Astam Path',97.46,-27.43,790,603),
                     ('Western fields',-39,8,56,806)]:
    x,z=xy((u,v));end=a+4 if a>x else a+25
    line(round(x,1),round(z,1),end,b-9,'#466456',1.65)
    dot(x,z,3.9,'#244f45','#fff5dc',1.3)
    text(a,b,name,17,'#194e42','start','class="halo" font-weight="650"')
# True north follows decreasing local z. Scale bar spans 40 local metres.
draw('<g transform="translate(92 112)"><circle r="43" fill="#f9f7ed" opacity=".92"/><path d="M0 -16L-12 24L0 17L12 24Z" fill="#194a3f"/><path d="M0 -15V17L12 24Z" fill="#92a68c"/></g>')
text(92,90,'N',16,'#214539','middle','font-weight="700"')
draw('<rect x="53" y="1231" width="273" height="76" rx="7" fill="#fcfaef" opacity=".94"/>')
for i in range(4):
    draw(f'<rect x="{74+56*i}" y="1274" width="56" height="9" fill="{"#27493e" if i%2==0 else "#fffdf6"}" stroke="#27493e"/>')
for i in (0,1,2,4):text(74+i*56,1262,str(i*10)+(' m' if i==4 else ''),15,'#27493e','middle')
draw('</g>')
x=1055
def header(y,s):text(x,y,s,15,'#8a5735','start','class="sc"')
def body(y,s):text(x,y,s,18,'#485950')
header(76,'MACHHAPUCHHRE   /   WARD 6')
text(x,151,'Astam Resort',63,'#183f32','start','class="serif"')
text(x,191,'Thulikuwa, Pokhara · Gandaki, Nepal',22)
line(x,226,1537,226)
header(267,'SUPPLIED PARCEL')
text(x,328,'9,905 m²',44,'#193e34','start','class="serif"')
text(1305,328,'≈ 23 m',44,'#193e34','start','class="serif"')
text(x,358,'Horizontal area',17);text(1305,358,'Modeled relief',17)
body(401,'The land file also lists 11,291. Its units are')
body(426,'unconfirmed. The outline is unchanged.')
line(x,461,1537,461)
header(502,'ORIGINAL PROPOSALS')
items=['Arrival and parking · 12 × 18 m','Terrace gardens · two plots','Children’s nature play','Swimming terrace · 15 × 6 m pool',
       'Open-air bathing courtyard','Three mini villas · 6 × 8 m each','Pool support and services','Native slope and nature trail']
for i,s in enumerate(items):
    y=545+40*i
    pin(x+13,y-5,i+1,13.5);text(x+42,y+1,s,19)
line(x,858,1537,858)
header(899,'MAP KEY')
for i,(col,label) in enumerate([('#ad4f2d','Supplied boundary'),('#817260','Mapped structures'),('#9c6b40','Approximate access lane'),
                                ('#146e66','Suggested spur and drop-off'),('#719073','1 m contours · 5 m index lines')]):
    y=943+i*34
    if i==1:draw(f'<rect x="{x}" y="{y-13}" width="36" height="17" fill="{col}"/>')
    else:line(x,y-6,x+36,y-6,col,3.2,'stroke-dasharray="6 4"' if i==3 else '')
    text(x+51,y,label,18)
line(x,1110,1537,1110)
header(1150,'ELEVATIONS ARE ESTIMATES')
body(1185,'The 8 m terrain grid guides the field steps.')
body(1211,'Check levels, access and boundary crossings')
body(1237,'on site before setting out the work.')
text(x,1280,'NepalDTM v2.1 · A. Paudel · CC BY 4.0 · modified',15,'#5b6b5f')
text(x,1303,'© OpenStreetMap contributors · Microsoft footprints',15,'#5b6b5f')
text(x,1326,'Resort_Complete  /  resort-proposed-areas  ·  EGM2008',15,'#5b6b5f')
draw('</svg>')
(DATA/'parcel-plan.svg').write_text('\n'.join(svg)+'\n')

