// Optional offline light transport. The shipped probe file keeps compilation
// and ray queries out of both the web build and the visitor's device.
import {floorSheets} from '../src/irradiance.js';
import {buildOffline} from './scene.mjs';
import {forestSites} from '../src/trees.js';
import {shadeTrees} from '../src/play.js';
import * as T from '../vendor/three.module.min.js';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const {site,world,ground,art}=await buildOffline();
const work=mkdtempSync(join(tmpdir(),'astam-irradiance-'));
const tri=[],lights=[],v=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
const e=new T.Vector3(),f=new T.Vector3();
function surface(g,mat,matrix,layer){
  if(!g.index||mat.transparent||mat.name==='Paper'||mat.name==='light')return;
  const p=g.attributes.position,I=g.index.array;
  const rho=mat.color;
  const warm=T.MathUtils.clamp((rho.r-rho.b)*1.7,0,1);
  const albedo=Math.min(.84,.13+(rho.r+rho.g+rho.b)*.228);
  for(let i=0;i<I.length;i+=3){
    for(let j=0;j<3;j++)v[j].fromBufferAttribute(p,I[i+j]).applyMatrix4(matrix);
    if(e.subVectors(v[1],v[0]).cross(f.subVectors(v[2],v[0])).lengthSq()<.000023)continue;
    for(const a of v)tri.push(a.x,a.y,a.z);
    tri.push(albedo,warm,layer);
  }
}
for(const p of site.picks){
  const data=p.userData.feature;
  if(data.status&&data.id===4&&data.part===2)continue;
  p.updateMatrixWorld(true);
  p.traverse(m=>{
    if(m.isMesh&&!m.name.startsWith('Astam Swing'))surface(m.geometry,m.material,m.matrixWorld,data.status?2:1);
  });
}
// Capture instanced furnishings at every placement, including the cabins
// that would normally be outside the camera's detail range.
art.fittings.update(new T.Vector3(),false,true);
for(const layer of ['existing','concept','trail']){
  const matrix=new T.Matrix4();
  for(const m of site.groups[layer].children){
    if(m.isInstancedMesh){
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,matrix);
        surface(m.geometry,m.material,matrix,layer==='existing'?1:2);
      }
    }else if(m.isMesh&&layer==='concept')surface(m.geometry,m.material,m.matrix,2);
  }
}
for(const r of site.rooms)for(const l of r.lights)lights.push(...l.point,l.power??(r.id===13?9.8:5.5));
for(const r of site.villas){
  for(const sign of [-1,1])lights.push(r.x+1.42*sign,r.level+1.034,r.z-3.145,1.6);
  lights.push(r.x,r.level+1.92,r.z,5.6);
}
for(const {point} of art.fittings.lanterns)lights.push(...point.toArray(),1.32);
const trees=forestSites(world,ground,site).filter(t=>Math.abs(t.x)<73&&Math.abs(t.z)<104);
for(const [x,z,h] of shadeTrees)trees.push({x,z,h,y:ground.floor(x,z)});
for(const {x,z,y,h} of trees){
  const crown=new T.IcosahedronGeometry(1,0);
  const pos=crown.attributes.position;
  for(let i=0;i<pos.count;i++){
    tri.push(x+pos.getX(i)*h*.277,y+h*(.694+pos.getY(i)*.28),z+pos.getZ(i)*h*.277);
    if(i%3===2)tri.push(.24,.04,0);
  }
}
const atlas=floorSheets(site);
const sheets=atlas.surfaces.flatMap(s=>[s.x,s.y,s.z,s.u,s.v,s.w,s.h]);
const groundData=new Float32Array(257*385);
for(let j=0;j<385;j++)for(let i=0;i<257;i++)groundData[j*257+i]=ground.floor(i*.5-64,j*.5-96);
console.log(tri.length/12,'light-blocking faces,',lights.length/4,'lamps,',trees.length,'nearby trees');
try{
  const file=join(work,'scene'),out=join(work,'probes'),exe=join(work,'bake');
  const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
  writeFileSync(file,Buffer.concat([
    bytes(new Uint32Array([tri.length/12,lights.length/4])),
    bytes(Float32Array.from(tri)),bytes(Float32Array.from(lights)),bytes(groundData),
    bytes(new Uint32Array([atlas.width,atlas.height,atlas.surfaces.length])),bytes(Float32Array.from(sheets))
  ]));
  execFileSync(process.env.CXX||'c++',['-std=c++17','-pthread','-O3','-ffast-math',fileURLToPath(new URL('./irradiance.cpp',import.meta.url)),'-o',exe],{stdio:'inherit'});
  execFileSync(exe,[file,out],{stdio:'inherit'});
  const data=gzipSync(readFileSync(out),{level:7});
  writeFileSync(new URL('../data/art/illumination.bin',import.meta.url),data);
  console.log('Compressed light volume:',(data.length/1048576).toFixed(2),'MiB');
}finally{
  rmSync(work,{recursive:true,force:true});
}
