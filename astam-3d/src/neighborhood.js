import * as T from '../vendor/three.module.min.js';
import {Builder,frame,slab,walls,stoneBase} from './masonry.js';
import {seededRandom} from './materials.js';

// Rasterize centre lines in the same metre grid as the elevation shader. No
// separate road mesh, so roads follow the slopes without floating or flicker.
// Restore the part clipped at the parcel in the public context extract.
// The 2013 track and the new turn-off remain separate in the viewer.
export function contextRoads(roads){
  return roads.filter(r=>r.id!==1178033578&&!(r.id===232100620&&r.points[0][0]>0));
}
function streets(ground,roads,access){
  const n=3072,data=new Uint8Array(n*n*4);
  const routes=[...contextRoads(roads),
    {points:access.drive,kind:'arrival',width:3.14},
    {points:access.spur,kind:'proposed',width:3.44}];
  const widths={unclassified:5,residential:3.9,service:3,track:2.65,path:1.2,footway:1.35};
  for(const {points,kind,surface,width} of routes){
    const half=(parseFloat(width)||widths[kind]||3)/2;
    const gravel=['dirt','gravel','ground','unpaved','earth'].includes(surface)||['path','track','footway'].includes(kind);
    for(let j=1;j<points.length;j++){
      const [x,z]=points[j-1],[u,v]=points[j],dx=u-x,dz=v-z;
      const span=dx*dx+dz*dz;
      if(!span)continue;
      const padding=half+.95;
      const left=Math.floor((Math.min(x,u)-padding)*2+n/2),right=(Math.max(x,u)+padding)*2+n/2;
      const top=Math.floor((Math.min(z,v)-padding)*2+n/2),bottom=(Math.max(z,v)+padding)*2+n/2;
      for(let a=left;a<right;a++)for(let c=top;c<bottom;c++){
        const s=(a+.5-n/2)*.5-x,t=(c+.5-n/2)*.5-z;
        const f=T.MathUtils.clamp((dx*s+dz*t)/span,0,1);
        const r=Math.hypot(s-dx*f,t-dz*f);
        const k=4*(c*n+a);
        if(kind==='arrival'||kind==='proposed'){
          const band=k+(kind==='arrival'?2:3);
          const tyre=.81+.19*Math.exp(-((r-.83)**2)/.13);
          data[band]=Math.max(data[band],Math.round(255*tyre*(1-T.MathUtils.smoothstep(r,half-.15,half+.44))));
          continue;
        }
        const track=kind==='track'?.38+.61*T.MathUtils.smoothstep(r,.1,.65):1;
        data[k]=Math.max(data[k],Math.round(245*track*(1-T.MathUtils.smoothstep(r,half-.2,half+.78))));
        if(!gravel)data[k+1]=Math.max(data[k+1],Math.round(246*(1-T.MathUtils.smoothstep(r,half-.45,half+.16))));
      }
    }
  }
  const texture=new T.DataTexture(data,n,n,T.RGBAFormat);
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  ground.paths.roads.value=texture;
  return (x,z)=>{
    if(Math.max(Math.abs(x),Math.abs(z))>=760)return false;
    const p=4*(Math.floor(z*2+n/2)*n+Math.floor(x*2+n/2));
    const occupied=k=>data[k]>30||data[k+2]>30||data[k+3]>30;
    return occupied(p)||occupied(p-12)||occupied(p+12)||occupied(p-12*n)||occupied(p+12*n)||
      (Math.abs(x-access.bay.x)<4.8&&Math.abs(z-access.bay.z)<3.7);
  };
}

function house(b,m,ground,feature,center,close){
  const {ring,id}=feature;
  const [x,z]=center;
  const rand=seededRandom(id);
  const outline=ring.slice(0,-1);
  const area=Math.abs(outline.reduce((s,[u,v],i)=>s+u*ring[i+1][1]-v*ring[i+1][0],0))/2;
  const floors=parseInt(feature['building:levels'])||(area>55&&rand()<.48?2:1);
  const base=Math.max(...outline.map(p=>ground.floor(...p)),ground.floor(x,z))+.18;
  const height=parseFloat(feature.height)||floors*(2.72+rand()*.39);
  const y=base+height;
  const facade=[m.plaster,m.ochre,m.sage,m.plaster,m.stone][Math.floor(rand()*5)];
  const roof=[m.zinc,m.roof,m.rust,m.zinc,m.roof][Math.floor(rand()*5)];
  stoneBase(b,m.stone,ring,ground.floor,base+.32,.46,close?.5:2.3);
  walls(b,facade,ring,()=>base+.32,y);
  const eaves=ring.map(([u,v])=>{
    const scale=1+Math.min(.19,.56/Math.max(1,Math.hypot(u-x,v-z)));
    return [x+(u-x)*scale,z+(v-z)*scale];
  });
  const flat=feature['roof:shape']==='flat'||ring.length!==5||(floors>1&&rand()<.52);
  const rise=flat?0:Math.min(2.4,Math.sqrt(area)*.205);
  walls(b,m.beam,eaves,()=>y-.18,y);
  if(flat)slab(b,m.slate,eaves,y);
  else{
    const long=frame(ring[0],ring[1]).length>frame(ring[1],ring[2]).length;
    const ridge=outline.map((p,i)=>{
      const j=long?(i===1||i===2?1:3):(i<2?0:2);
      const [u,v]=eaves[j],[a,c]=eaves[j+1];
      return [x+((u+a)/2-x)*.68,y+rise,z+((v+c)/2-z)*.68];
    });
    for(let i=0;i<4;i++){
      const [u,v]=eaves[i],[a,c]=eaves[i+1],p=ridge[i],q=ridge[(i+1)%4];
      b.face(roof,[u,y,v],[a,y,c],q,p[0]===q[0]&&p[2]===q[2]?undefined:p);
      if(close){
        b.rod(m.beam,[u,y,v],p,.058,.045,6);
        b.rod(m.bronze,[u,y-.118,v],[a,y-.118,c],.047,.047,6);
      }
    }
  }
  if(!close){
    // Window reveals and a contrasting fascia still read across the valley.
    // Use single faces here to keep distant houses inexpensive.
    for(let i=0;i<outline.length;i++){
      const {length,at}=frame(ring[i],ring[i+1]);
      if(length<1.84)continue;
      const [a,,c]=at(length/2,0),[u,,v]=at(length/2,0,1);
      const sign=Math.sign((u-a)*(a-x)+(v-c)*(c-z))||1;
      const face=(mat,start,end,h,k,out=.084)=>b.face(mat,at(start,h,out*sign),at(end,h,out*sign),at(end,k,out*sign),at(start,k,out*sign));
      const n=Math.max(1,Math.floor(length/2.72));
      for(let j=0;j<floors;j++){
        const floor=base+j*height/floors;
        face(m.beam,0,length,floor+height/floors-.32,floor+height/floors-.16,.045);
        for(let k=0;k<n;k++){
          const center=length*(k+.5)/n;
          const entry=!j&&!k&&!i;
          face(m.beam,center-.693,center+.693,floor+(entry?.01:.767),floor+2.258);
          face(entry?m.timber:m.glass,center-.56,center+.56,floor+(entry?.046:.873),floor+2.14,.143);
          if(!entry)face(m.plaster,center-.75,center+.75,floor+.71,floor+.83,.157);
        }
      }
    }
    return;
  }
  if(flat&&area>42){
    b.rod(m.ebony,[x,y,z],[x,y+1.13,z],.54,.52,12);
    for(const h of [.17,.81,1.12])b.rod(m.bronze,[x,y+h,z],[x,y+h+.045,z],.56,.56,12);
  }
  let door=false;
  const veranda=area>39&&rand()<.59;
  const shutters=rand()<.54;
  const light=rand()<.69;
  for(let i=0;i<outline.length;i++){
    const {length,angle,at}=frame(ring[i],ring[i+1]);
    if(length<1.6)continue;
    const [a,,c]=at(length/2,0),[u,,v]=at(length/2,0,1);
    const sign=Math.sign((u-a)*(a-x)+(v-c)*(c-z))||1;
    const count=Math.max(1,Math.floor(length/2.42));
    const part=(mat,s,h,offset,w,t,d)=>b.box(mat,...at(s,base+h,offset*sign),w,t,d,angle);
    if(flat){
      part(m.plaster,length/2,height+.16,-.04,length,.325,.18);
      part(m.slate,length/2,height+.335,-.04,length,.06,.237);
    }
    const hasDeck=veranda&&length>5.3&&(i===0||i===2);
    const grade=(s,d)=>{
      const [px,,pz]=at(s,base,d*sign);
      return ground.floor(px,pz)-base;
    };
    if(i%2===0&&length>3){
      const a=.263,h=grade(a,.18);
      part(m.bronze,a,(height+h)/2,.177,.085,height-h+.039,.088);
      for(let k=0;k<floors;k++)part(m.copper,a,k*height/floors+1,.166,.147,.063,.132);
    }
    if(hasDeck){
      const deck=floors>1?height/floors:.007;
      part(m.slate,length/2,deck-.069,.513,length+.07,.152,1.13);
      const posts=Math.max(2,Math.ceil(length/2.65));
      for(let j=0;j<=posts;j++){
        const u=length*j/posts;
        const foot=Math.min(grade(u,1)-.24,deck-.31);
        part(m.stone,u,(deck+foot)/2,1,.253,deck-foot,.259);
        part(m.beam,u,deck-.206,1,.339,.148,.332);
        part(m.timber,u,deck+1.32,1,length>9?.15:.113,2.64,.142);
        if(j<posts)b.rod(m.beam,at(u,base+deck+2.06,sign),at(u+.48,base+deck+2.586,sign),.064,.067,6);
      }
      part(m.roof,length/2,deck+2.615,.55,length+.14,.144,1.29);
      if(floors>1){
        for(const h of [.18,.41,.65,.92])part(m.beam,length/2,deck+h,1,length,.059,.067);
        for(let j=0;j<length/.226;j++)part(m.timber,.093+j*.226,deck+.495,1,.049,.862,.049);
      }
    }
    for(let f=0;f<floors;f++){
      const level=f*height/floors;
      part(m.plaster,length/2,level+height/floors-.22,.045,length,.16,.095);
      for(let k=0;k<count;k++){
        const s=(k+.5)*length/count;
        const entry=!door&&f===0&&length>2.5;
        if(entry)door=true;
        const h=level+(entry?1.07:1.54),t=entry?2.14:1.24;
        part(m.beam,s,h,.04,1.19,t+.16,.14);
        const pane=light&&rand()<.52?m.villageGlass:m.glass;
        part(entry?m.timber:pane,s,h,.126,1.025,t,.038);
        if(shutters&&!entry&&length/count>1.99)for(const side of [-1,1]){
          part(id%2?m.timber:m.shutter,s+side*.741,h,.088,.31,t+.084,.117);
          for(const dy of [-.41,.41])part(m.beam,s+side*.741,h+dy,.15,.32,.073,.048);
        }
        part(m.beam,s,h,.155,.058,t,.052);
        part(m.beam,s,h+t*.27,.166,1.05,.065,.044);
        part(m.slate,s,h+t/2+.11,.17,1.44,.085,.43);
        if(entry){
          // Run toward grade and carry each tread down to its stone plinth.
          const start=hasDeck&&floors===1?1.074:.14;
          let j=0;
          for(;j<12;j++){
            const d=start+(j+.5)*.294,top=-(j+1)*.173;
            const low=Math.min(...[-.751,0,.751].map(dx=>grade(s+dx,d)))-.24;
            const bottom=Math.min(top-.124,low);
            part(m.stone,s,(bottom+top-.046)/2,d,1.482,top-bottom-.046,.296);
            part(m.slate,s,top-.026,d,1.54,.052,.333);
            if(top-grade(s,d+.147)<.123)break;
          }
          if(j>=4){
            const end=start+Math.min(12,j+1)*.294;
            for(const side of [-1,1]){
              const u=s+side*.703;
              const h=-.173*Math.min(12,j+1);
              part(m.beam,u,.412,start,.092,.881,.092);
              part(m.beam,u,h+.412,end,.092,.881,.092);
              b.rod(m.timber,at(u,base+.84,start*sign),at(u,base+h+.84,end*sign),.047,.047,6);
            }
          }
        }
      }
    }
  }
}

export function neighborhood(group,world,ground,m,center,inside){
  const {buildings,roads,satellite}=world.neighborhood;
  const estimates=new T.Group();
  group.add(estimates);
  const road=streets(ground,roads,world.access);
  const cells=new Map(),tiles=new Map();
  const cell=(a,c)=>a*10000+c;
  for(const f of [...buildings,...satellite.buildings]){
    const [x,z]=center(f.ring),near=Math.hypot(x,z)<180;
    const r=Math.max(...f.ring.map(([u,v])=>Math.hypot(u-x,v-z)));
    const tile=f.id<0?'estimates':near?'local':cell(Math.floor(x/460),Math.floor(z/460));
    if(!tiles.has(tile))tiles.set(tile,new Builder(f.id<0?estimates:group));
    house(tiles.get(tile),m,ground,f,[x,z],near);
    for(let i=Math.floor((x-r-4)/24);i<=Math.floor((x+r+4)/24);i++){
      for(let j=Math.floor((z-r-4)/24);j<=Math.floor((z+r+4)/24);j++){
        const k=cell(i,j);
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push({x,z,r,ring:f.ring,estimated:f.id<0});
      }
    }
  }
  for(const [name,b] of tiles){
    const start=b.group.children.length;
    b.finish();
    if(name!=='local')for(const o of b.group.children.slice(start))o.castShadow=o.receiveShadow=false;
  }
  const at=(x,z)=>cells.get(cell(Math.floor(x/24),Math.floor(z/24)));
  return {
    estimates,road,
    cleared:(x,z)=>road(x,z)||at(x,z)?.some(p=>(x-p.x)**2+(z-p.z)**2<(p.r+3.7)**2),
    blocked:(x,z)=>group.visible&&!!at(x,z)?.some(f=>(!f.estimated||estimates.visible)&&inside(x,z,f.ring))
  };
}
