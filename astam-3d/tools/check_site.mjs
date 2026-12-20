// Offline smoke test using the same height sampler, footprint geometry and motion limits as walk mode.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {floorSheets,decodeField} from '../src/irradiance.js';
import {borders} from '../src/landscape.js';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {checkAccess} from './check_access.mjs';
import {GLTFLoader} from '../vendor/jsm/loaders/GLTFLoader.js';
import {fittings} from '../src/fittings.js';
import {forestSites} from '../src/trees.js';
import {createGround} from '../src/terrain.js';
import {playView} from '../src/play.js';
import {inside,makeRoute,buildSite} from '../src/site.js';

const read=file=>fs.readFileSync(new URL('../data/'+file,import.meta.url));
const world=JSON.parse(read('world.json'));
world.neighborhood=JSON.parse(read('neighborhood.json'));
for(const g of world.grids){
  const blob=read(g.file);
  if(g.mask)g.fields=new Uint8Array(read(g.mask));
  g.values=new Float32Array(blob.buffer,blob.byteOffset,blob.length/4);
  g.maxX=g.minX+(g.width-1)*g.step;
  g.maxZ=g.minZ+(g.height-1)*g.step;
  assert.equal(g.values.length,g.width*g.height);
  assert.ok(g.values.every(Number.isFinite));
}
const scene=new T.Scene();
const material=new T.MeshBasicMaterial();
material.userData.meters=1;
const modelBytes=read('art/astam_fittings.glb');
const gltf=await new GLTFLoader().parseAsync(modelBytes.buffer.slice(modelBytes.byteOffset,modelBytes.byteOffset+modelBytes.length),'');
const parts=new Map(gltf.scene.children.map(o=>[o.name,o]));
assert.deepEqual([...parts.keys()].sort(),['Bedding','Bedside','Lantern','Pendant','Portal','Rug','Swing']);
for(const model of parts.values()){
  for(const mesh of model.children){
    const attr=mesh.geometry.attributes;
    for(const key of ['position','normal','color','uv']){
      assert.equal(attr[key].count,attr.position.count);
      assert(attr[key].array.every(Number.isFinite),model.name+' invalid '+key);
    }
  }
}
const extents=name=>new T.Box3().setFromObject(parts.get(name));
assert(extents('Portal').min.y+2.544>1.9,'Portal head clearance');
assert(Math.abs(extents('Lantern').min.y)<.001,'Lantern must rest on plinth');
assert(extents('Bedding').min.y>.04,'Duvet above the floor');
const mats=new Proxy({images:{},fittings:fittings(gltf,{})},{get:(target,key)=>target[key]??material});
const ground=createGround(scene,world.grids,mats);
const route=makeRoute(world,ground);
const site=buildSite(scene,world,ground,route,mats,{direction:new T.Vector3()});
mats.fittings.assemble(site.groups);
assert(mats.fittings.lanterns.length>25,'Missing path lamps');
const seen=new Set();
for(const {x,level,z} of site.villas){
  mats.fittings.update(new T.Vector3(x,level+1.6,z),false);
  for(const mesh of site.groups.concept.children.filter(m=>m.isInstancedMesh&&m.visible)){
    assert(mesh.count>0&&mesh.count<=mesh.instanceMatrix.count);
    assert(mesh.instanceMatrix.array.every(Number.isFinite));
    seen.add(mesh.name.split(' ')[1]);
  }
}
for(const name of ['Bedding','Bedside','Pendant','Lantern','Portal','Rug'])assert(seen.has(name),'Villa missing '+name);
mats.fittings.update(new T.Vector3(0,500,0),true);
for(const mesh of site.groups.concept.children.filter(m=>m.isInstancedMesh))assert.equal(mesh.count,0);
console.log('Verified seven Blender models, per-vertex shading and distance culling.');
const trees=forestSites(world,ground,site);
console.log(trees.length,'trees,',site.trunks.length,'collision trunks around the resort');
assert.equal(site.picks.length,25);
assert.equal(site.villas.length,3);

// Test the shipped lighting without requiring the optional C++ compiler.
{
  const bytes=gunzipSync(read('art/illumination.bin'));
  const {index,field,contacts,count}=decodeField(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  const {width,height,surfaces}=floorSheets(site);
  assert.deepEqual([contacts.image.width,contacts.image.height,count],[width,height,surfaces.length]);
  assert.equal(count,22);
  const cells=index.image.data;
  const atlas=field.image;
  const bricks=new Set();
  for(let i=0;i<cells.length;i+=4){
    if(!cells[i+3])continue;
    assert(cells[i]*9<atlas.width&&cells[i+1]*9<atlas.height&&cells[i+2]*9<atlas.depth);
    const key=cells[i]*65536+cells[i+1]*256+cells[i+2];
    assert(!bricks.has(key),'Light volume pages must not overlap');
    bricks.add(key);
  }
  assert(bricks.size>4000);
  function probe(x,y,z){
    const p=[x+64,y+16,z+96];
    const [i,j,k]=p.map(t=>Math.floor(t*.5));
    const tile=4*((k*index.image.height+j)*index.image.width+i);
    assert(cells[tile+3]>0,'Missing light sample at '+[x,y,z]);
    const [a,b,c]=p.map((t,q)=>cells[tile+q]*9+Math.round(t%2*4));
    const u=4*((c*atlas.height+b)*atlas.width+a);
    return atlas.data.slice(u,u+4);
  }
  for(const room of site.rooms)probe(...room.xyz(0,1.4,room.walkIn));
  const lobby=site.rooms.find(r=>r.atrium);
  assert(!site.blocked(...lobby.point(.9,7.32),lobby.base));
  for(const {x,z,level:y,south} of site.villas){
    const [sky,,bounce,lamp]=probe(x,y+1.4,z);
    assert(sky+90<probe(x,y+1.4,z+6)[0]&&bounce>0&&lamp>100,'Missing indoor or outdoor lighting');
    assert(!site.blocked(x,south-.514,y));
    const s=surfaces.find(s=>s.y===y);
    const shadow=dz=>contacts.image.data[2*(Math.floor(s.u+25*(x-s.x))+width*Math.floor(s.v+25*(z+dz-s.z)))];
    assert(shadow(-2.7)>shadow(2)+60,'Missing bed contact shadow');
  }
  console.log('Verified sky, lamp and bounce samples in',bricks.size,'blocks and',count,'floor maps.');
}
{
  const {beds,rocks}=borders(world,ground,site);
  assert(beds.length>120&&rocks.length>100);
  for(const [x,y,z] of [...beds,...rocks]){
    assert(Math.abs(ground.floor(x,z)-y)<.024,'Suspended landscape detail');
    assert(!site.neighborhood.road(x,z)&&site.play.floor(x,z)===null);
    assert(!site.rooms.some(r=>r.floor(x,z)!==null)&&!site.villas.some(v=>v.floor(x,z)!==null));
  }
  console.log('Verified',beds.length,'plant clusters and',rocks.length,'stones on the terrain.');
}
for(const start of [[-2.69,-15.48],[-13,-57],[-13,-75],[-21,-20],[-25,29.8],[-12.9,-13.8],[-6.8,83.8],[-35,13]]){
  assert(!site.blocked(...start),'Blocked place entrance '+start);
}
const check=(label,waypoints)=>{
  const errors=[];
  let distance=0,peak=0;
  let y=site.walkFloor(...waypoints[0]);
  for(let i=1;i<waypoints.length;i++){
    const [x,z]=waypoints[i-1],[u,v]=waypoints[i];
    const len=Math.hypot(x-u,z-v);
    const count=Math.max(1,Math.ceil(len/.055));
    distance+=len;
    for(let j=0;j<=count;j++){
      const a=x+(u-x)*j/count,b=z+(v-z)*j/count;
      const h=site.walkFloor(a,b,y);
      peak=Math.max(peak,Math.abs(h-y));
      if(!Number.isFinite(h)||site.blocked(a,b,y)||Math.abs(h-y)>.24)errors.push([a,b,h-y].map(v=>+v.toFixed(2)));
      y=h;
    }
  }
  console.log(label,Math.round(distance)+' m',peak.toFixed(3)+' m max change',errors.length,'blocked samples',errors.slice(0,2),errors.at(-1)??'');
  if(errors.length)process.exitCode=1;
};
console.log('Site',ground.base,site.level,site.picks.length,'selectable features');
if(process.argv.includes('--print'))console.log(JSON.stringify(route.path));
check('Guided route',route.path);
const play=site.play,zone=world.zones.find(f=>f.id===3);
const xz=([a,,c])=>[a,c];
// Exercise the actual linkage and verify the low point of each moving plank.
const seats=[];
scene.traverse(mesh=>{if(mesh.name==='Astam Swing · Honeywood')seats.push(mesh);});
assert.equal(seats.length,2);
for(let i=0;i<24;i++){
  play.update(i*.31);
  for(const seat of seats){
    seat.updateWorldMatrix(true,false);
    const point=new T.Vector3(),positions=seat.geometry.attributes.position;
    for(let j=0;j<positions.count;j+=5){
      point.fromBufferAttribute(positions,j).applyMatrix4(seat.matrixWorld);
      const clearance=point.y-site.walkFloor(point.x,point.z);
      assert(clearance>.38&&clearance<.65,'Swing plank leaves terrace');
    }
  }
}
assert(!site.blocked(...playView.position));
for(const point of [...play.outline,...play.feet]){
  assert(inside(...point,zone.ring),'Play surface must stay inside proposal 3');
}
for(const foot of play.feet)assert(site.blocked(...foot),'Swing supports must stop the walker');
const grades=play.feet.map(p=>ground.floor(...p));
assert(Math.max(...grades)-Math.min(...grades)<.22,'Swing feet must share a terrace');
for(let i=-28;i<=28;i++)for(let j=-19;j<=19;j++){
  const point=xz(play.at(i/10,0,j/10));
  const level=play.floor(...point);
  if(level===null)continue;
  const depth=level-ground.floor(...point);
  assert(depth>.004&&depth<.148,'Wood chips follow the shelf without clipping '+point+' '+depth);
  assert.equal(level,site.walkFloor(...point));
}
for(const side of [-1,1]){
  assert(site.blocked(...xz(play.at(side*.925,0,0))));
  for(const v of [-.31,0,.31]){
    const [a,h,c]=play.at(side*.925,.524,v);
    const gap=h-.081-site.walkFloor(a,c);
    assert(gap>.38&&gap<.52,'Seat clearance '+gap);
  }
}
const {mid,start,end}=play.stairs;
const toSwing=[...playView.spur,xz(play.at(2.63,0,0)),xz(play.at(2.61,0,1.62)),xz(play.at(0,0,1.62))];
check('Side path to the swing',toSwing);
check('Play garden steps, down and up',[playView.position,[mid,start+.065],[mid,end-.24],[mid,start+.065],playView.position]);
check('Approach from Dhital Astam Path',world.access.drive);
check('Proposed parking spur',world.access.spur);
assert(site.blocked(-12.66,-72.25),'Parked car must block the walker');
assert(!site.blocked(-7.4,-65),'Parking aisle must remain open');
assert(!site.blocked(world.access.bay.x,world.access.bay.z),'Drop-off must be clear');
assert(ground.local.id==='parcel'&&ground.local.fields.length===4*ground.local.values.length);
for(const [x,z] of [[-50,-1],[-38,-1],[-27,-1],[-13,-1]]){
  assert(Math.abs(ground.elevation(x,z)-ground.raw(x,z))<1.65);
}
assert(ground.elevation(-13,-1)-ground.elevation(-50,-1)>5);
assert(ground.elevation(-39,-1)-ground.elevation(-47,-1)>1);
assert(Math.abs(ground.elevation(-39,-1)-ground.elevation(-37,-1))<.4);
assert(Math.abs(ground.elevation(132,0)-ground.raw(132,0))<.001);
for(const x of [1.4,6.4,11.4])check('Pool exit at '+x,[[-2.69,-15.48],[x,-15.48],[x,-8]]);
for(const v of site.villas){
  check('Villa entry at '+v.x,[[v.x,v.south+4.85],[v.x,v.z-.7]]);
  assert(site.blocked(v.x,v.z-2));
  assert(site.blocked(v.x+1.7,v.south));
}
assert.equal(site.rooms.length,13);
assert.equal(world.neighborhood.buildings.length,342);
assert.equal(world.neighborhood.satellite.buildings.length,37);
assert(world.neighborhood.satellite.buildings.every(f=>f.confidence>=.95));
for(const f of [...world.neighborhood.buildings,...world.neighborhood.satellite.buildings]){
  assert(f.ring.length>=4);
  assert.deepEqual(f.ring[0],f.ring.at(-1));
  assert(f.ring.flat().every(Number.isFinite));
}
const sample=world.neighborhood.satellite.buildings.find(f=>f.ring.length===5).ring;
const probe=[0,1].map(axis=>(sample[0][axis]+sample[2][axis])/2);
assert(site.neighborhood.blocked(...probe));
site.neighborhood.estimates.visible=false;
assert(!site.neighborhood.blocked(...probe));
site.neighborhood.estimates.visible=true;
for(const r of site.rooms){
  const stop=r.point(0,r.walkIn);
  check(r.feature.name+' in/out',[r.entry,stop,r.entry]);
  assert(r.contains(...stop));
  assert(!site.blocked(...stop));
  assert(site.blocked(...r.point(r.half,0),r.base),'solid doorpost at '+r.feature.name);
  const xs=r.ring.map(p=>p[0]),zs=r.ring.map(p=>p[1]);
  for(let x=Math.min(...xs);x<Math.max(...xs);x+=.25){
    for(let z=Math.min(...zs);z<Math.max(...zs);z+=.25){
      if(r.contains(x,z))assert(ground.floor(x,z)<r.base-.055,r.feature.name+' ground through floor');
    }
  }
  if(!r.stair)continue;
  const landing=r.point(...r.landing);
  for(let k=0;k<r.floors;k++){
    const y=r.base+k*3.1;
    assert(!site.blocked(...landing,y),r.feature.name+' blocked floor shortcut');
    assert(Math.abs(site.walkFloor(...landing,y)-y)<.01,r.feature.name+' incorrect floor shortcut');
  }
  const s=r.stair,left=s.u-s.w*.5,right=s.u+s.w*.5;
  const pts=[[left,s.start-.41],[left,s.end+s.pad/2],[right,s.end+s.pad/2],[right,s.start-.41]];
  const up=pts.map(a=>r.point(...a));
  for(let level=1;level<r.floors-1;level++)up.push(...pts.map(a=>r.point(...a)));
  check(r.feature.name+' stairs',[...up,...up.slice().reverse()]);
  let y=r.base;
  for(let n=1;n<up.length;n++){
    const a=up[n-1],b=up[n];
    for(let j=1;j<=120;j++)y=site.walkFloor(a[0]+(b[0]-a[0])*j/120,a[1]+(b[1]-a[1])*j/120,y);
  }
  assert(Math.abs(y-r.base-(r.floors-1)*3.1)<.01,'top landing '+r.feature.name);
}
checkAccess(site,[-2.69,-15.48]);
assert(site.blocked(5,-19));
site.groups.concept.visible=false;
for(const point of [...play.feet,[mid,start-.93],playView.target]){
  assert(!site.blocked(...point),'Hidden play area must be clear');
  assert.equal(site.walkFloor(...point),ground.floor(...point));
}
assert(!site.blocked(-12.66,-72.25),'Hidden concept cars cannot block walking');
assert(!site.blocked(5,-19));
assert.equal(site.walkFloor(5,-19),ground.floor(5,-19));
scene.traverse(o=>{
  if(o.geometry)assert(o.geometry.attributes.position.array.every(Number.isFinite));
});
