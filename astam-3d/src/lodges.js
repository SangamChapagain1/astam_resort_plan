import {inside} from './site.js';
import {roomPlan,fitRooms} from './rooms.js';
import {villaPlan,suite} from './villa.js';
import {Builder, frame, slab, walls, stoneBase} from './masonry.js';
import {entryFrame,windowBox,bracket,bayCount} from './craft.js';

const TAU=Math.PI*2;

function overhang(ring, amount, x, z){
  return ring.map(([a,b])=>{
    const d=Math.hypot(a-x,b-z);
    return [a+(a-x)*amount/d,b+(b-z)*amount/d];
  });
}

function roof(b,m,ring,x,y,z,rise,tile,lanternRing=null) {
  const edge=overhang(ring,.92,x,z);
  const eave=point=>[point[0],y,point[1]];
  walls(b,m.beam,edge,()=>y-.21,y);
  if(!lanternRing)slab(b,m.timber,edge,y-.205);
  const peak=[x,y+rise,z];
  let hips=null;
  if(edge.length===5){
    const [a,c,d,e]=edge;
    const ab=Math.hypot(a[0]-c[0],a[1]-c[1]),bc=Math.hypot(c[0]-d[0],c[1]-d[1]);
    const first=ab<bc?0:1;
    const ridge=[];
    for(let i=first;i<4;i+=2){
      const u=edge[i],v=edge[i+1];
      const f=Math.max(.14,1-.83*Math.min(ab,bc)/Math.max(ab,bc));
      ridge.push([x+((u[0]+v[0])*.5-x)*f,y+rise,z+((u[1]+v[1])*.5-z)*f]);
    }
    hips=first?[ridge[1],ridge[0],ridge[0],ridge[1]]:[ridge[0],ridge[0],ridge[1],ridge[1]];
    b.rod(m.roof,...ridge,.112,.112,8);
  }
  for(let i=0;i<edge.length-1;i++){
    const a=eave(edge[i]),c=eave(edge[i+1]);
    const p=hips?hips[i]:peak,q=hips?hips[(i+1)%4]:peak;
    if(lanternRing){
      const inner=j=>[lanternRing[j][0],y+rise*.69,lanternRing[j][1]];
      const lower=([u,h,v])=>[u,h-.17,v];
      const l=inner(i),r=inner(i+1);
      b.face(tile,a,c,r,l);
      b.face(m.timber,lower(a),lower(c),lower(r),lower(l));
      b.rod(m.beam,lower(a),lower(l),.137,.112,8);
      b.rod(m.roof,a,l,.058,.058,6);
    }else{
      if(p===q)b.face(tile,a,c,p);
      else b.face(tile,a,c,q,p);
      b.rod(m.roof,a,p,.058,.058,6);
    }
    const side=frame(edge[i],edge[i+1]);
    // Shadow line, copper drip edge and the layered ends of the lowest course.
    const outer=(([u,,v])=>(u-x)*(edge[i][1]-edge[i+1][1])+(v-z)*(edge[i+1][0]-edge[i][0])>0?1:-1)(side.at(side.length*.5,y));
    const trim=(mat,height,out,w,h)=>b.box(mat,...side.at(side.length*.5,y+height,out*outer),side.length+.038,h,w,side.angle);
    trim(m.bronze,-.044,.025,.086,.103);
    trim(m.copper,-.09,.068,.034,.023);
    trim(m.timber,-.178,.017,.052,.038);
    const countTiles=Math.ceil(side.length/.258);
    for(let j=0;j<countTiles;j++){
      const width=side.length/countTiles;
      b.box(tile,...side.at(width*(j+.5),y-.006,.035*outer),width-.005,.036,.134,side.angle,outer*.201);
    }
    const count=Math.ceil(side.length/.6);
    for(let j=0;j<count;j++){
      const s=(j+.5)*side.length/count;
      const [px,,pz]=side.at(s,y);
      const a=Math.atan2(px-x,pz-z);
      b.box(m.beam,px-.35*Math.sin(a),y-.24,pz-.35*Math.cos(a),.078,.125,.87,a);
    }
  }
}

function railing(b,m,at,from,to,level,offset) {
  const start=at(from,level,offset),end=at(to,level,offset);
  const count=Math.max(1,Math.ceil((to-from)/1.6));
  for(let i=0;i<=count;i++){
    const s=from+(to-from)*i/count;
    b.rod(m.beam,at(s,level,offset),at(s,level+1.04,offset),.053,.053,6);
  }
  for(const h of [.2,.42,.64,.85,1.01]){
    b.rod(h>1?m.timber:m.bronze,[start[0],level+h,start[2]],[end[0],level+h,end[2]],h>1?.049:.012);
  }
}

function curtain(b,m,at,sign,sill,top,w,phase){
  const fabric=b.buffer(m.ivory);
  const cols=w<.2?12:21;
  const strip=(u,v)=>{
    const waist=Math.exp(-Math.pow((v-.405)*5,2));
    const drape=w*(.86+(.31-.27*v)-.44*waist);
    const fold=u*Math.PI*(cols/3)+phase+.412*Math.sin(v*5+u*2);
    const gather=.89-.29*waist;
    return at(sign*(.02+u*drape),sill+(top-sill)*v-.009*Math.sin(fold),-.158+gather*.049*Math.sin(fold));
  };
  const rows=[0,.13,.295,.371,.405,.44,.55,.724,.884,1];
  for(const [j,v] of rows.entries())for(let i=0;i<=cols;i++){
    const k=fabric.points.length/3,u=i/cols;
    fabric.points.push(...strip(u,v));
    fabric.uv.push(u*w*1.4,v*(top-sill)*.94);
    if(i&&j)fabric.index.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
  }
  for(const offset of [-.222,-.095]){
    const trace=t=>at(sign*t,sill+(top-sill)*.405,offset);
    b.rod(m.brass,trace(.017),trace(.045+w*.697),.022,.022,6);
  }
  for(let i=0;i<=3;i++){
    const p=strip(i/3,1);
    b.rod(m.bronze,p,[p[0],top+.067,p[2]],.012,.012,6);
  }
}

function facade(b,m,a,c,cx,cz,base,floors,glazed,balcony,open,door,ground,seed) {
  const {length,at,angle}=frame(a,c);
  const [, , tz]=at(length*.5,0,1);
  const [ax,,az]=at(length*.5,0);
  const direction=(at(length*.5,0,1)[0]-ax)*(ax-cx)+(tz-az)*(az-cz)>0?1:-1;
  const place=(mat,s,y,t,w,h,d)=>b.box(mat,...at(s,y,t*direction),w,h,d,angle);
  const outside=entryFrame(b,m,(u,h,v)=>at(length/2+u*direction,base+h,v*direction),angle+(direction<0?Math.PI:0));
  const bays=bayCount(length,glazed,door);
  const bay=length/bays;
  const story=3.1;
  for(let k=0;k<floors;k++){
    const y=base+k*story;
    place(m.beam,length*.5,y+story-.14,.07,length+.08,.24,.24);
    if(!door||k>0)place(m.beam,length*.5,y+.14,.035,length,.2,.15);
    if(open&&k>0&&!balcony)railing(b,m,at,.04,length-.04,y,.04);
    if(open&&!door&&k===0)railing(b,m,at,.04,length-.04,y,.06);
    for(let i=0;i<=bays;i++){
      place(m.beam,i*bay,y+story*.5,.055,.18,story,.22);
      place(m.timber,i*bay,y+2.741,.087,.224,.14,.271);
      place(m.beam,i*bay,y+.268,.064,.224,.407,.262);
      place(m.copper,i*bay,y+.481,.064,.23,.028,.262);
    }
    if(!open||door&&k===0)for(let i=0;i<bays;i++){
      const s=bay*(i+.5);
      if(k===0&&door&&i===(bays-1)/2){
        const sideWidth=bay/2-door;
        place(m.timber,s,y+2.736,0,bay,.48,.23);
        place(m.beam,s,y+2.535,.13,2*door+.32,.135,.19);
        for(const sign of [-1,1]){
          if(!open)place(m.plaster,s+sign*(door+sideWidth/2),y+1.256,0,sideWidth,2.513,.168);
          place(m.beam,s+sign*door,y+1.26,.006,.144,2.54,.291);
          if(sideWidth>.54&&!open){
            const panel=Math.min(door,sideWidth-.12);
            place(m.timber,s+sign*(door+.083+panel/2),y+1.237,-.161,panel,2.445,.079);
            place(m.brass,s+sign*(door+.192),y+1.187,-.228,.036,.456,.061);
            for(const h of [.235,1.87,2.286])place(m.beam,s+sign*(door+.083+panel/2),y+h,-.212,panel,.069,.045);
          }
          place(m.light,s+sign*(door+.128),y+2.107,.225,.141,.309,.113);
          for(const h of [1.953,2.273])place(m.bronze,s+sign*(door+.128),y+h,.225,.185,.046,.179);
        }
        continue;
      }
      if(open)continue;
      if(bay<1.46){
        place(m.plaster,s,y+1.49,0,bay,2.98,.17);
        continue;
      }
      const width=Math.min(bay-.37,glazed?2.82:1.77);
      const sill=glazed?.22:.89,top=2.69;
      const mid=y+(top+sill)*.5,h=top-sill;
      {
        place(m.timber,s,y+2.84,0,bay,.334,.166);
        place(glazed?m.timber:m.plaster,s,y+sill/2,0,bay,sill,.19);
        if(!glazed)place(m.stone,s,y+.21,.095,bay,.42,.086);
        for(const sign of [-1,1]){
          place(m.timber,s+sign*(bay+width)/4,mid,0,(bay-width)*.5,h,.165);
          const baseS=s+sign*width*.5;
          curtain(b,m,(u,h,d)=>at(baseS+u,h,d*direction),-sign,y+sill-.042,y+top+.041,
            width<1.65?.153:.352,seed*.44+i+sign*.51);
        }
        place(m.beam,s,y+top+.103,-.151,width+.227,.057,.127);
        b.face(m.pane,at(s-width/2,y+sill,.085*direction),at(s+width/2,y+sill,.085*direction),
          at(s+width/2,y+top,.085*direction),at(s-width/2,y+top,.085*direction));
      }
      for(const side of [-1,1]){
        place(m.timber,s+side*width*.5,mid,.175,.07,h+.12,.099);
        if(!glazed&&bay>2.6){
          const sx=s+side*(width*.5+.231);
          const paint=seed%3?m.shutter:m.timber;
          place(paint,sx,mid,.117,.321,h,.06);
          for(let r=0;r<13;r++)b.box(paint,...at(sx,mid+h*(r-6)*.068,.164*direction),.262,.097,.053,angle,-direction*.30);
          for(const sy of [-.71,.71]){
            place(m.bronze,sx,mid+sy,.192,.31,.046,.031);
            place(m.brass,sx+.09,mid+sy,.211,.028,.028,.015);
          }
        }
      }
      for(const h of [sill,top-.39,top]){
        place(m.beam,s,y+h,.177,width+.21,h===sill?.12:.056,h===sill?.23:.091);
      }
      place(m.timber,s,y+top+.061,.153,width+.282,.065,.221);
      place(m.bronze,s,y+sill-.061,.197,width+.286,.025,.26);
      if(!glazed&&(i+k+seed)%3===0&&width>1.39){
        windowBox(outside,(s-length/2)*direction,k*story+sill-.083,.274,width*.84,seed+i+k);
      }
      const panes=glazed?3:2;
      for(let j=1;j<panes;j++)place(m.ebony,s-width/2+width*j/panes,mid,.168,.046,h,.062);
      if(glazed){
        for(const sign of [-1,1])for(let r=1;r<=3;r++){
          place(r===1?m.beam:m.timber,s+sign*(width/2-r*.085),mid,.16,.038,h,.048);
        }
      }
    }
    if(balcony&&length>1.38){
      place(m.deck,length/2,y+.027,.44,length+.12,.13,.93);
      place(m.beam,length/2,y-.061,.88,length+.16,.19,.13);
      if(k>0)railing(b,m,at,.04,length-.04,y+.11,.82*direction);
      place(m.timber,length/2,y+.045,.947,length+.146,.059,.044);
      for(let j=0;j<bays;j++){
        place(m.beam,j*bay,y+story/2,.82,.135,story,.135);
        const post=(j*bay-length/2)*direction;
        if(!k){
          const [u,,v]=at(j*bay,y,.82*direction);
          const bottom=Math.min(y-.28,ground.floor(u,v)-.21);
          place(m.stone,j*bay,(bottom+y-.066)/2,.82,.292,y-.066-bottom,.284);
          place(m.slate,j*bay,y-.111,.82,.349,.094,.349);
        }
        place(m.beam,j*bay,y+.237,.82,.192,.29,.188);
        place(m.copper,j*bay,y+.398,.82,.192,.038,.189);
        if(bay>1.56)bracket(outside,post,(k+1)*story-.162,.82,direction,Math.min(bay*.26,.531));
        if(k&&bay>2.19&&(j+seed)%3===1&&!open){
          const u=post+direction*bay*.5;
          windowBox(outside,u,k*story+1.013,1.028,Math.min(1.32,bay*.54),seed+j);
        }
        place(m.light,j*bay+.19,y+2.32,.145,.103,.265,.104);
        place(m.bronze,j*bay+.19,y+2.482,.145,.15,.052,.15);
      }
    }
  }
}

function campfire(b,m,ring,x,y,z){
  slab(b,m.slate,ring,y);
  for(let i=0;i<16;i++){
    const a=TAU*i/16;
    b.box(m.stone,x+Math.sin(a)*.83,y+.19,z+Math.cos(a)*.83,.319,.37,.3,a);
  }
  b.rod(m.ebony,[x,y,z],[x,y+.17,z],.75,.75,20);
  for(let i=0;i<5;i++){
    const a=TAU*i/5;
    b.rod(m.bark,[x+Math.sin(a)*.55,y+.2,z+Math.cos(a)*.55],[x,y+.64,z],.098,.066);
  }
  for(let i=0;i<4;i++){
    const a=TAU*(i+.125)/4;
    const px=x+Math.sin(a)*2.24,pz=z+Math.cos(a)*2.24;
    b.box(m.timber,px,y+.48,pz,1.87,.14,.47,a);
    for(const side of [-1,1])b.box(m.beam,px+side*.72*Math.cos(a),y+.24,pz-side*.72*Math.sin(a),.13,.48,.43,a);
  }
}

// Check the highest point of the triangulated terrain under a whole footprint.
// Extrema lie at ring vertices, interior grid nodes or triangle-edge crossings.
function foundation(ring,ground){
  const {step,minX,minZ}=ground.local;
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
  let high=Math.max(...ring.map(p=>ground.floor(...p)));
  for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1],[u,v]=ring[i];
    for(const [a,b] of [[x-minX,u-minX],[z-minZ,v-minZ],[x+z-minX-minZ,u+v-minX-minZ]]){
      for(let j=Math.ceil(Math.min(a,b)/step)*step;j<Math.max(a,b);j+=step){
        const t=(j-a)/(b-a);
        high=Math.max(high,ground.floor(x+t*(u-x),z+t*(v-z)));
      }
    }
  }
  for(let x=minX+Math.ceil((Math.min(...xs)-minX)/step)*step;x<=Math.max(...xs);x+=step){
    for(let z=minZ+Math.ceil((Math.min(...zs)-minZ)/step)*step;z<=Math.max(...zs);z+=step){
      if(inside(x,z,ring))high=Math.max(high,ground.floor(x,z));
    }
  }
  return high+.155;
}

export function lodge(group,feature,ground,m,center,rooms,proposed=false){
  const {ring,id}=feature;
  const [x,z]=center(ring);
  const b=new Builder(group);
  const floor=ground.floor;
  const base=proposed&&id===6?villaPlan(feature,ground).base:foundation(ring,ground);
  const round=!proposed&&id===13, hall=!proposed&&id===7;
  const open=!proposed&&[5,6,11].includes(id);
  const floors=round||hall||(!proposed&&id===8)?2:open&&id===11?3:1;
  const y=base+floors*3.1;
  stoneBase(b,m.stone,ring,floor,base);
  slab(b,m.deck,ring,base);
  if(!proposed&&id===12){
    campfire(b,m,ring,x,base,z);
    b.finish();
    return [x,base+1,z];
  }
  const villa=proposed&&id===6;
  const plan=villa?null:roomPlan(feature,ground,base,floors,proposed);
  for(let i=1;i<ring.length;i++){
    if(villa&&i===4)continue;
    facade(b,m,ring[i-1],ring[i],x,z,base,floors,proposed||round||hall,
      round||hall||open||proposed,open,plan&&i-1===plan.edge?plan.half:0,ground,id*7+i+(feature.part??0));
  }
  if(plan){rooms.push(plan);fitRooms(b,m,plan,ground);}
  const rise=round?3.6:proposed?1.95:open?1.35:1.7;
  const lanternRing=round?ring.map(([a,c])=>[x+(a-x)*.31,z+(c-z)*.31]):null;
  roof(b,m,ring,x,y,z,rise,(!proposed&&[2,3,4,14].includes(id))?m.rust:m.roof,lanternRing);
  if(round){
    walls(b,m.beam,lanternRing,()=>y+2.29,y+2.68);
    walls(b,m.pane,lanternRing,()=>y+2.68,y+3.71);
    walls(b,m.beam,lanternRing,()=>y+3.71,y+3.94);
    for(const [a,c] of lanternRing)b.box(m.beam,a,y+3.27,c,.15,1.38,.15);
    roof(b,m,lanternRing,x,y+3.93,z,1.61,m.roof);
    b.rod(m.brass,[x,y+5.53,z],[x,y+6.7,z],.108,.015);
  }
  if(villa)suite(b,m,villaPlan(feature,ground),ground,feature.part);
  if(proposed){
    const a=x+1.4;
    b.box(m.stone,a,y+1.1,z+.73,.67,2.32,.67);
    b.box(m.roof,a,y+2.28,z+.73,.79,.14,.79);
  }
  b.finish();
  return [x,y+rise+(round?3:.5),z];
}
