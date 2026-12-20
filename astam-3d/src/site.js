import * as T from '../vendor/three.module.min.js';
import {Builder,lantern} from './masonry.js';
import {arrivalBay,vehicleBlocks} from './arrival.js';
import {villaPlan} from './villa.js';
import {neighborhood} from './neighborhood.js';
import {lodge} from './lodges.js';
import {garden,deckHeight} from './gardens.js';
import {playView,buildPlay,playBlocked} from './play.js';
import {makePool} from './water.js';

export function center(ring) {
  const points = ring.slice(0,-1);
  return points.reduce(([x,z],p) => [x+p[0]/points.length,z+p[1]/points.length],[0,0]);
}

export function inside(x,z,ring) {
  let result=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [a,b]=ring[i],[c,d]=ring[j];
    if ((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a) result=!result;
  }
  return result;
}

function resample(points, step=2) {
  return points.flatMap((p,i)=>{
    if(i===0)return [p];
    const [x,z]=points[i-1],n=Math.ceil(Math.hypot(p[0]-x,p[1]-z)/step);
    return Array.from({length:n},(_,j)=>[T.MathUtils.lerp(x,p[0],(j+1)/n),T.MathUtils.lerp(z,p[1],(j+1)/n)]);
  });
}

function line(points,floor,color,raise=.17){
  const geometry=new T.BufferGeometry().setFromPoints(resample(points).map(([x,z])=>new T.Vector3(x,floor(x,z)+raise,z)));
  const material=new T.LineBasicMaterial({color,transparent:true,opacity:.88});
  return new T.Line(geometry,material);
}

// Clearance around the raised garden beds, the hot tubs and the swing seats.
function furnishings(world,allowEntry=false){
  const blocks=[...vehicleBlocks,[-29.3,24.32,1.81,3.58],[-21.04,24.32,1.81,3.58]];
  for(const f of world.zones){
    const [cx,cz]=center(f.ring);
    const [west,south]=f.ring[0],[east,north]=f.ring[2];
    if(f.id===2)for(const side of [-1,1])for(let j=0;j<4;j++){
      blocks.push([cx+side*(east-west)*.294,north+(j+.5)*(south-north)/4,(east-west)*.145+.14,.83]);
    }
    if(!allowEntry&&(f.id===6||f.id===7))blocks.push([cx,cz,(east-west)*.5+.99,(south-north)*.5+.99]);
  }
  return (x,z)=>playBlocked(x,z)||blocks.some(([a,b,s,t])=>Math.abs(x-a)<s&&Math.abs(z-b)<t);
}

export function makeRoute(world, ground) {
  const bounds = world.boundary.ring;
  const furnished=furnishings(world);
  const blocker = (x,z) => furnished(x,z) || world.buildings.some(f=>inside(x,z,f.ring))
    || world.zones.some(f=>[4,6,7].includes(f.id) && inside(x,z,f.ring));
  const legal=(x,z)=>inside(x,z,bounds)&&!blocker(x,z);
  const step=2,x0=Math.floor(Math.min(...bounds.map(p=>p[0]))),z0=Math.floor(Math.min(...bounds.map(p=>p[1])));
  const width=Math.ceil((Math.max(...bounds.map(p=>p[0]))-x0)/step)+1;
  const height=Math.ceil((Math.max(...bounds.map(p=>p[1]))-z0)/step)+1;
  const cells=[];
  const allowed=new Map();
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=x0+i*step,z=z0+j*step;
    if(!legal(x,z) || ![[.6,0],[-.6,0],[0,.6],[0,-.6]].every(([dx,dz])=>legal(x+dx,z+dz)))continue;
    const cell={i,j,x,z,y:ground.floor(x,z),id:j*width+i};
    cells.push(cell);
    allowed.set(cell.id,cell);
  }
  const nearest=([x,z])=>cells.reduce((a,b)=>(b.x-x)**2+(b.z-z)**2<(a.x-x)**2+(a.z-z)**2?b:a);
  function connection(start,end){
    const list=[start], costs=new Map([[start.id,0]]), came=new Map();
    const estimate=p=>Math.hypot(p.x-end.x,p.z-end.z);
    while(list.length){
      list.sort((a,b)=>costs.get(b.id)+estimate(b)-costs.get(a.id)-estimate(a));
      const p=list.pop();
      if(p===end){
        const result=[[p.x,p.z]];
        for(let q=came.get(p.id);q;q=came.get(q.id))result.unshift([q.x,q.z]);
        return result;
      }
      for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
        if(p.i+i<0 || p.i+i>=width)continue;
        const q=allowed.get(p.id+j*width+i);
        if(!q || (i&&j&&(!allowed.has(p.id+i)||!allowed.has(p.id+j*width))))continue;
        const dist=Math.hypot(p.x-q.x,p.z-q.z), rise=Math.abs(p.y-q.y);
        const cost=costs.get(p.id)+dist+rise*2+Math.max(0,rise-dist*.2)*3;
        if(cost>=(costs.get(q.id)??Infinity))continue;
        costs.set(q.id,cost);
        came.set(q.id,p);
        if(!list.includes(q))list.push(q);
      }
    }
    return [];
  }
  const visitOrder=[[1,1],[2,1],[3,1],[7,1],[2,2],[5,1],[6,1],[6,2],[6,3],[8,1]];
  const stops=visitOrder.map(([id,part])=>nearest(center(world.zones.find(z=>z.id===id&&z.part===part).ring)));
  const path=[[stops[0].x,stops[0].z]];
  for(let i=1;i<stops.length;i++){
    const piece=connection(stops[i-1],stops[i]);
    if(!piece.length)throw new Error('Unreachable concept stop '+i);
    path.push(...piece.slice(1));
  }
  return {path,blocker,nearest};
}

// A metre-aligned distance field gives the paths soft gravel shoulders.
// It is sampled on the terrain itself, so steep stretches cannot float.
function walkway(group,lines,ground,m,onRoad){
  const width=1024,height=1536,scale=width/160;
  const data=new Uint8Array(width*height);
  const b=new Builder(group);
  const used=[];
  for(const [id,points] of lines.entries()){
    const half=id?.61:.76;
    let distance=0,lanternAt=5;
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[x1,z1]=points[i];
      const dx=x1-x,dz=z1-z,len=Math.hypot(dx,dz);
      if(len<.001)continue;
      const start=Math.floor((Math.min(x,x1)-1.4)*scale+width/2);
      const end=Math.ceil((Math.max(x,x1)+1.4)*scale+width/2);
      const north=Math.floor((Math.min(z,z1)-1.4)*scale+height/2);
      const south=Math.ceil((Math.max(z,z1)+1.4)*scale+height/2);
      for(let j=north;j<=south;j++)for(let k=start;k<=end;k++){
        const u=(k+.5-width/2)/scale-x,v=(j+.5-height/2)/scale-z;
        const t=T.MathUtils.clamp((u*dx+v*dz)/(len*len),0,1);
        const r=Math.hypot(u-t*dx,v-t*dz);
        const weight=1-T.MathUtils.smoothstep(r,half-.30,half+.31);
        const index=j*width+k;
        data[index]=Math.max(data[index],Math.round(255*weight));
      }
      distance+=len;
      if(!id&&distance>lanternAt&&!(x>-16&&x<-3&&z>-75&&z<-55)&&!onRoad(x,z)){
        const u=x+dz/len*1.08,v=z-dx/len*1.08;
        if(!used.some(([a,b])=>Math.hypot(a-u,b-v)<5)){
          lantern(b,m,u,ground.floor(u,v),v,.88);
          used.push([u,v]);
        }
        lanternAt+=11;
      }
    }
  }
  b.finish();
  const texture=new T.DataTexture(data,width,height,T.RedFormat);
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipMapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  ground.paths.mask.value=texture;
}

export function buildSite(scene, world, ground, route, m, lighting) {
  const groups=Object.fromEntries(['existing','concept','trail','boundary','neighborhood'].map(name=>{
    const group=new T.Group();
    scene.add(group);
    return [name,group];
  }));
  const picks=[], obstacles=[],planters=[],rooms=[];
  const village=neighborhood(groups.neighborhood,world,ground,m,center,inside);
  arrivalBay(groups.concept,world,ground,m);
  const terrace=world.zones.find(f=>f.id===4&&f.part===1);
  const level=Math.max(...terrace.ring.map(p=>ground.floor(...p)))+.18;
  let pool,play;

  function register(g,f,kind,point){
    g.userData={feature:f,kind,anchor:new T.Vector3(...point)};
    picks.push(g);
    groups[kind==='Concept'?'concept':'existing'].add(g);
  }
  for(const f of world.buildings){
    const g=new T.Group();
    register(g,f,'Mapped structure',lodge(g,f,ground,m,center,rooms));
  }
  for(const f of world.zones){
    const g=new T.Group();
    let anchor;
    if(f.id===6||f.id===7){
      anchor=lodge(g,f,ground,m,center,rooms,true);
    }else if(f.id===3){
      play=buildPlay(g,ground,m,planters);
      anchor=play.anchor;
    }else if(f.id===4&&f.part===2){
      pool=makePool(g,f,level,lighting);
      const [x,z]=center(f.ring);
      anchor=[x,level+.1,z];
    }else{
      anchor=garden(g,f,ground,m,center,level,planters,obstacles);
    }
    register(g,f,'Concept',anchor);
  }

  const paths=[
    playView.spur,
    [[-13,-51],[-4,-52],[7,-48],[17,-47]],
    [[-16,-16],[-12,-10],[-7,-9],[1,-10],[8,-12.9]],
    [[-7,-9],[-9,1],[-11,8],[-12,18],[-12,26],[-17,35]],
    [[-25,-8],[-22,1],[-22,11],[-25,17],[-25,25]],
    [[-13,-14],[-7,-14],[-7,-16]],
    [[-17,43],[-17,47],[-19,49.4],[-21.6,49.4],[-21.6,47.38]],
    [[-3,59],[-5.9,62.3],[-8.6,62.45],[-8.6,60.5]],
    [[-11,68],[-12,74],[-16.6,74]],
  ];
  // Keep doorways and their approaches free of trees, grass and lanterns.
  for(const r of rooms){
    const path=[r.point(0,-.7),r.entry];
    if(r.id===13)path.push([11,-40],[8,-39],[6,-42],[7,-48]);
    if(r.id===4)path.push([0,-51],[-4,-52]);
    if(r.id===2||r.id===14||r.id===3)path.push([18,-59],[8,-54],[7,-48]);
    if(r.id===9||r.id===11)path.push([12,6],[10,-7],[8,-12.9]);
    if(r.id===10)path.push([-2,32],[-12,31],[-12,26]);
    if(r.id===7)path.push([1,-10]);
    if(r.id===8)path.push([-16,17],[-12,18]);
    if(r.id==='services')path.push([-7,-14]);
    if(r.id===5||r.id===6)path.push([47,-46],[46,-39],[37,-32],[24,-30],[16,-35]);
    paths.push(path);
  }
  walkway(groups.trail,[route.path,...paths],ground,m,village.road);
  const broad=world.boundary.ring;
  groups.boundary.add(line(resample(broad,.36),ground.floor,0xffdc8f,.43));
  const furnished=furnishings(world,true);
  const villas=world.zones.filter(f=>f.id===6).map(f=>villaPlan(f,ground));
  const trunks=[];
  const enabled=r=>r.proposed?groups.concept.visible:groups.existing.visible;
  const roomAt=(x,z,porch=false)=>rooms.find(r=>enabled(r)&&r.contains(x,z,porch));
  const blocked=(x,z,y)=>{
    if(trunks.some(([a,b,r])=>(a-x)**2+(b-z)**2<r*r))return true;
    if(village.blocked(x,z)||rooms.some(r=>enabled(r)&&r.blocked(x,z,y)))return true;
    if(!groups.concept.visible)return false;
    if(furnished(x,z)||villas.some(v=>v.blocked(x,z)))return true;
    if(world.zones.some(f=>f.id===4&&f.part===2&&inside(x,z,f.ring)))return true;
    if(x>-4.7&&x<16.5&&z>-30.45&&z<-14.48&&(z<-30.04||x<-4.33||x>16.11))return true;
    return obstacles.some(([a,b,r])=>(a-x)**2+(b-z)**2<r*r);
  };
  function walkFloor(x,z,previous) {
    for(const r of rooms)if(enabled(r)){
      const y=r.floor(x,z,previous);
      if(y!==null)return y;
    }
    if(!groups.concept.visible)return ground.floor(x,z);
    for(const villa of villas){
      const y=villa.floor(x,z);
      if(y!==null)return y;
    }
    return play.floor(x,z)??deckHeight(x,z,level,ground.floor);
  }
  const trails=[route.path,...paths].flatMap(path=>resample(path,1));
  return {groups,picks,pool,play,planters,trunks,villas,trails,walkFloor,blocked,level,rooms,roomAt,neighborhood:village};
}
