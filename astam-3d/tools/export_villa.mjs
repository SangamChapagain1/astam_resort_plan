// Optional design study. Capture the same villa geometry as the walking scene.
// Render with render_villa.py in Blender. No Blender dependency in the npm build.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import * as T from '../vendor/three.module.min.js';
import {buildOffline} from './scene.mjs';
import {forestSites} from '../src/trees.js';

const {world,site,art,ground}=await buildOffline();
const {x,level,z}=site.villas[0];
const centre=new T.Vector3(x,level,z);
art.fittings.update(centre,false);
const trees=forestSites(world,ground,site).filter(t=>Math.hypot(t.x-x,t.z-z)<94)
  .map(t=>[t.x-x,z-t.z,t.y-level,t.h,t.yaw]);
const pieces=[],materials={};
function capture(mesh,matrix,zone){
  const g=mesh.geometry,mat=mesh.material;
  const {position,uv}=g.attributes;
  const coords=[],tex=[],p=new T.Vector3();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).applyMatrix4(matrix).sub(centre);
    coords.push(p.x,-p.z,p.y);
    tex.push(uv.getX(i),uv.getY(i));
  }
  const key=mat.name;
  if(!materials[key]){
    materials[key]={color:mat.color.toArray(),metal:mat.metalness,rough:mat.roughness,texture:mat.map?.name};
  }
  pieces.push({zone,key,coords,tex,indices:Array.from(g.index.array)});
}
const group=site.picks.find(g=>g.userData.feature.status&&g.userData.feature.id===6&&g.userData.feature.part===1);
for(const mesh of group.children)if(mesh.isMesh)capture(mesh,mesh.matrix,'Villa');
for(const mesh of site.groups.concept.children){
  if(!mesh.isInstancedMesh)continue;
  for(let i=0;i<mesh.count;i++){
    const matrix=new T.Matrix4();
    mesh.getMatrixAt(i,matrix);
    const p=new T.Vector3().setFromMatrixPosition(matrix);
    if(Math.abs(p.x-x)<3.1&&Math.abs(p.z-z)<5.5)capture(mesh,matrix,'Fittings');
  }
}
// A few surrounding buildings are visible through the glazing.
for(const g of site.picks){
  const f=g.userData.feature;
  if(!((!f.status&&[7,8,9,10].includes(f.id))||(f.status&&f.id===5)))continue;
  for(const mesh of g.children){
    if(mesh.isMesh&&['timber','beam','plaster','stone','roof','glass','pane','deck','slate'].includes(mesh.material.name)){
      capture(mesh,mesh.matrix,'Surroundings');
    }
  }
}
// Concentric samples keep the 1:1 site heights and the distant natural skyline.
const land=[],segments=276;
for(let i=0;i<166;i++){
  const r=i<=72?.5*i+.01:36*1.083**(i-72);
  for(let j=0;j<segments;j++){
    const a=j*Math.PI*2/segments,u=r*Math.cos(a),v=r*Math.sin(a);
    land.push([u,v,ground.floor(x+u,z-v)-level]);
  }
}
const out=new URL('../../outputs/',import.meta.url);
fs.mkdirSync(out,{recursive:true});
const dest=new URL('villa-scene.json',out);
fs.writeFileSync(dest,JSON.stringify({materials,pieces,land,segments,trees,origin:[x,z]},
  (_,v)=>typeof v==='number'?Math.round(v*1e5)/1e5:v));
console.log(fileURLToPath(dest),pieces.length,'surfaces,',trees.length,'nearby trees');
