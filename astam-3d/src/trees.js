import * as T from '../vendor/three.module.min.js';
import {inside} from './site.js';
import {seededRandom} from './materials.js';

const TAU=Math.PI*2;
export function forestSites(world,ground,site){
  const trail=site.trails;
  const rand=seededRandom(41091),sites=[];
  function plant(x,z,h,type){
    const tone=new T.Color().setScalar(.8+rand()*.38);
    tone.g*=.91+rand()*.13;
    tone.b*=.76+rand()*.3;
    sites.push({x,z,y:ground.floor(x,z),h,type,tone,yaw:rand()*Math.PI*2});
  }
  // Deliberate openings preserve views up the valley from the pool and villas.
  for(const data of [
    [-7.3,-30.2,8.25,0],[-10.3,-32.8,10.2,1],[17.72,-23.3,9.5,0],[18.31,-17.4,7.6,2],
    [18.95,-29.05,12,1],[-10.45,-11.8,7.8,0],[16.1,-9.6,9.5,1],
    [-17.1,-12.5,8.85,0],[12.4,-39,6.2,0],[14.8,-42,7.35,2],
    [-2.2,-42.2,6.7,1],[-3.7,-46.8,7.15,2],[-15.7,-36.7,7.8,0],
    [-24,-50,10,1],[-10.95,28,9.2,1],[-27,41,8.6,0],[-5.8,47,6.2,0],
    [-21,61,9.2,2],[-24,-6,4.7,0],[9.8,9.6,9.2,0],
  ])plant(...data);
  const footprints=[...world.buildings,...world.zones];
  const open=(x,z)=>{
    if(z<-6&&z>-170&&x>-7+(z+14)*.20&&x<17-(z+14)*.15)return true;
    if(footprints.some(f=>inside(x,z,f.ring)))return true;
    if(trail.some(([a,b])=>(x-a)**2+(z-b)**2<8.7))return true;
    return sites.some(s=>(x-s.x)**2+(z-s.z)**2<15);
  };
  for(let i=0;i<410;i++){
    const x=rand()*184-92,z=rand()*250-125;
    if(open(x,z))continue;
    if(inside(x,z,world.boundary.ring)&&rand()<.51)continue;
    plant(x,z,4.5+rand()*6.7,Math.floor(rand()*3));
  }
  for(let i=0;i<28000;i++){
    const radius=105+Math.pow(rand(),1.49)*1550,angle=rand()*TAU;
    const x=Math.sin(angle)*radius,z=Math.cos(angle)*radius;
    if((z<-100&&z>-275&&Math.abs(x)<52)||(Math.abs(x)<92&&Math.abs(z)<125))continue;
    const cluster=Math.sin(x*.027+Math.sin(z*.045))*Math.cos(z*.03)+Math.sin(x*.007-z*.011);
    if(cluster<-.83||rand()>.8+cluster*.36)continue;
    plant(x,z,6+rand()*9,rand()>.81?3:Math.floor(rand()*3));
  }
  const plots=sites.filter(p=>{
    if(site.neighborhood.cleared(p.x,p.z))return false;
    const crop=ground.fieldAt(p.x,p.z);
    if(crop>.29&&(ground.fieldAt(p.x,p.z,2)<.50||Math.sin(p.x*2+p.z)<.46))return false;
    if(Math.abs(p.x)>108||Math.abs(p.z)>135)return true;
    if(trail.some(([a,b])=>Math.abs(a-p.x)<.88&&Math.abs(b-p.z)<.88))return false;
    if(site.villas.some(v=>Math.abs(p.x-v.x)<4.16&&p.z>v.north-1.15&&p.z<v.south+2.2))return false;
    if(p.x>-7.1&&p.x<18.2&&p.z>-32.6&&p.z<-10.6)return false;
    return true;
  });
  for(const {x,z,h} of plots)if(Math.abs(x)<104&&Math.abs(z)<128)site.trunks.push([x,z,.22+h*.026]);
  return plots;
}

