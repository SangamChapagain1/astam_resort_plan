import * as T from '../vendor/three.module.min.js';
import {Builder,lantern,slab,frame} from './masonry.js';
import {seededRandom} from './materials.js';

// Coordinates along the shelf in proposal 3. The two seats hang level from a
// common axis. Footings, wood chips and the walker follow the small crossfall.
const x=-30,z=-22.55,angle=.286,cs=Math.cos(angle),sn=Math.sin(angle);
const point=(u,v)=>[x+u*cs+v*sn,z-u*sn+v*cs];
const local=(a,c)=>[(a-x)*cs-(c-z)*sn,(a-x)*sn+(c-z)*cs];
const pad=[[2.31,2],[-2.31,2],[-2.85,1.46],[-2.85,-1.46],[-2.31,-2],[2.31,-2],[2.85,-1.46],[2.85,1.46],[2.31,2]];
const stumps=Array.from({length:7},(_,i)=>[-29.66+i*.761,-16.5+.35*Math.sin(i*1.48),.202+.09*Math.sin(i*1.14)]);
const feet=[-2.23,2.23].flatMap(u=>[-1.08,1.08].map(v=>[u,v]));
const bench=[-3.93,-.28];
const crossfall=(u,v)=>.025*v-.024*u;
const onPad=(u,v)=>Math.abs(u)<=2.85&&Math.abs(v)<=2&&Math.abs(u)+Math.abs(v)<=4.31;
export const shadeTrees=[[-34.76,-19.23,5.49,0],[-27.03,-28.98,6.48,2]];
export const playView={position:[-26.46,-18.69],target:[x,z],spur:[[-25,-23],[-25.69,-23.39],[-26.995,-23.38],point(2.83,0)]};

export function playBlocked(a,c){
  if(Math.abs(a-x)>6||Math.abs(c-z)>7)return false;
  const [u,v]=local(a,c);
  if(shadeTrees.some(([x,z])=>(x-a)**2+(z-c)**2<.405**2))return true;
  if(Math.abs(u-bench[0])<.53&&Math.abs(v-bench[1])<1.24)return true;
  if(Math.abs(u)<1.65&&Math.abs(v)<.66)return true;
  if(Math.abs(Math.abs(u)-2.23)<.365&&Math.abs(v)<1.39)return true;
  return stumps.some(([p,q])=>(a-p)**2+(c-q)**2<.406**2);
}

export function playPlan(ground){
  let level=-Infinity;
  for(let i=-29;i<=29;i++)for(let j=-20;j<=20;j++){
    const u=i/10,v=j/10;
    if(onPad(u,v))level=Math.max(level,ground.floor(...point(u,v))-crossfall(u,v));
  }
  level+=.034;
  const height=(u,v)=>level+crossfall(u,v);
  const at=(u,h,v)=>{
    const [a,c]=point(u,v);
    return [a,level+h,c];
  };
  // Direct descent from the upper field. The longer path joins at the foot.
  const mid=-26.03,start=-20.17,tread=.282,count=10,half=.64;
  const end=start-count*tread;
  const top=Math.max(...[-half,0,half].map(dx=>ground.floor(mid+dx,start)))+.035;
  const rise=(top-ground.floor(mid,end))/count;
  const steps=Array.from({length:count},(_,i)=>({z:start-(i+.5)*tread,y:top-i*rise}));
  const floor=(a,c)=>{
    if(Math.abs(a-mid)<=half&&c<=start&&c>end){
      const step=steps[Math.min(count-1,Math.floor((start-c)/tread))];
      return Math.max(step.y,ground.floor(a,c));
    }
    const [u,v]=local(a,c);
    return onPad(u,v)?height(u,v):null;
  };
  return {level,at,height,floor,stairs:{mid,half,tread,steps,start,end},
    outline:pad.map(p=>point(...p)),feet:feet.map(p=>point(...p))};
}

export function buildPlay(group,ground,m,planters){
  const plan=playPlan(ground);
  const {at,height,level,outline}=plan;
  const b=new Builder(group);
  const rand=seededRandom(818);
  const box=(mat,u,h,v,w,t,d,yaw=0)=>b.box(mat,...at(u,h,v),w,t,d,angle+yaw);
  const rod=(mat,p,q,r,t=r,n=10)=>b.rod(mat,at(...p),at(...q),r,t,n);
  const floorAt=(a,c)=>height(...local(a,c));
  slab(b,m.mulch,outline,floorAt);
  // Recess the short edging sections into the ground and leave a flush entry.
  for(let i=1;i<outline.length;i++){
    const {length,at:along}=frame(outline[i-1],outline[i]);
    const count=Math.ceil(length/1.18);
    for(let j=0;j<count;j++){
      const end=s=>{
        const [a,,c]=along(s,0);
        return [a,floorAt(a,c),c];
      };
      const p=end(length*j/count+.003),q=end(length*(j+1)/count-.003);
      const low=([a,,c])=>[a,ground.floor(a,c)-.14,c];
      b.face(m.beam,low(p),low(q),q,p);
      if(i!==7)b.rod(m.timber,p,q,.038,.038,8);
    }
  }
  // Embed individual flecks in the chip surface at its actual local slope.
  for(let i=0;i<540;i++){
    const u=(rand()-.5)*5.57,v=(rand()-.5)*3.96;
    if(!onPad(u,v))continue;
    const a=rand()*Math.PI,l=.012+rand()*.047;
    const fleck=(du,dv)=>at(u+du*Math.cos(a)+dv*Math.sin(a),crossfall(u,v)+.004,v-du*Math.sin(a)+dv*Math.cos(a));
    b.face(i%3?m.bark:m.timber,fleck(-l,0),fleck(0,.018),fleck(l,0),fleck(l*.58,-.012));
  }
  const {mid,half,tread,steps}=plan.stairs;
  for(const [i,step] of steps.entries()){
    const {y,z:c}=step;
    const foot=Math.min(...[-half,0,half].map(d=>ground.floor(mid+d,c-tread/2)))-.18;
    b.box(m.stone,mid,(foot+y-.05)/2,c,half*2,y-foot-.05,tread+.002);
    b.box(m.slate,mid,y-.029,c,half*2+.022,.058,tread+.018);
    for(const side of [-1,1]){
      const a=mid+(half+.088)*side;
      const low=ground.floor(a,c)-.23;
      b.box(m.stone,a,(y+.104+low)/2,c,.17,y+.104-low,tread);
      b.box(m.slate,a,y+.118,c,.187,.038,tread-.003);
      if(i%3===0){
        const px=a+side*.207;
        planters.push([px,ground.floor(px,c)-.043,c,.61+rand()*.33]);
      }
    }
  }
  const axis=2.78;
  for(const [u,v] of feet){
    const h=crossfall(u,v);
    const [a,c]=point(u,v);
    const foot=ground.floor(a,c)-level-.20;
    rod(m.stone,[u,foot,v],[u,h+.09,v],.21,.178,12);
    rod(m.bronze,[u,h+.073,v],[u,h+.166,v],.14,.127,12);
    rod(m.timber,[u,h+.116,v],[u,axis,0],.11,.093,12);
    for(const t of [.067,.714]){
      const mid=h+.116+(axis-h-.116)*t;
      const p=d=>[u,mid+d,v*(1-t-d/(axis-h-.116))];
      rod(m.bronze,p(-.04),p(.04),t<.1?.117:.108);
    }
  }
  for(const sign of [-1,1]){
    const u=2.23*sign;
    rod(m.beam,[u,1.18,-.68],[u,1.18,.68],.07);
    rod(m.beam,[u,1.96,0],[u-sign*.67,axis,0],.071);
    rod(m.timber,[u,1.96,-.41],[u,1.96,.41],.072);
    for(const h of [1.18,1.96])for(const s of [-1,1]){
      const v=s*(h>1.5?.33:.65);
      rod(m.brass,[u+sign*.087,h,v],[u+sign*.122,h,v],.034,.034,6);
    }
  }
  rod(m.timber,[-2.52,axis,0],[2.52,axis,0],.138,.138,16);
  for(const s of [-1,1]){
    rod(m.bronze,[s*2.428,axis,0],[s*2.537,axis,0],.145,.142,16);
    rod(m.brass,[s*2.535,axis,0],[s*2.554,axis,0],.063,.062,12);
  }

  const seats=[];
  for(const side of [-1,1]){
    const u=side*.925,hinge=axis-.177;
    const pivot=new T.Group();
    pivot.position.set(...at(u,hinge,0));
    pivot.rotation.y=angle;
    const hanger=new T.Group();
    pivot.add(hanger); group.add(pivot);
    const length=hinge-.524;
    for(const sign of [-1,1]){
      const a=sign*.326;
      rod(m.bronze,[u+a-.055,axis,0],[u+a+.055,axis,0],.149,.149,12);
      box(m.bronze,u+a,axis-.14,0,.072,.147,.089);
      rod(m.brass,[u+a-.062,hinge,0],[u+a+.062,hinge,0],.039);
    }
    m.fittings.swing(hanger,length);
    seats.push({hanger,side,length});
  }

  // A slatted bench faces the play area. Every support starts below local grade.
  const [u,v]=bench;
  const sit=Math.max(...[-.86,.86].map(d=>ground.floor(...point(u,v+d))))-level+.46;
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      const a=u+s*.211,c=v+t*.816;
      rod(m.beam,[a,ground.floor(...point(a,c))-level-.095,c],[a,sit-.01,c],.064);
    }
    box(m.beam,u,sit-.07,v+s*.818,.58,.099,.112);
    rod(m.bronze,[u-.208,sit-.1,v+s*.818],[u-.353,sit+.542,v+s*.818],.041);
  }
  for(let k=0;k<4;k++){
    box(m.timber,u-.204+k*.136,sit,v,.124,.063,2.06);
    box(m.timber,u-.267-.029*k,sit+.18+k*.109,v,.073,.095,2.06);
  }
  for(const [a,c,h] of stumps){
    const y=ground.floor(a,c);
    b.rod(m.bark,[a,y-.148,c],[a,y+h,c],.263,.24,14);
    b.rod(m.timber,[a,y+h-.003,c],[a,y+h+.012,c],.207,.207,16);
    b.rod(m.beam,[a,y+h+.011,c],[a,y+h+.013,c],.082,.082,12);
  }
  for(const [a,c] of [[-26.5,-24.22],[-33.28,-19.57],[-25.09,-20.32]])lantern(b,m,a,ground.floor(a,c)-.042,c,1.08);
  for(let i=0;i<63;i++){
    const t=i/62;
    const [a,c]=i<34
      ?point(-3.39+6.8*t*1.84,-2.6-rand()*.88)
      :point(-4.49+rand()*.73,1.32+(t-.55)*3.29);
    planters.push([a,ground.floor(a,c)-.065,c,.44+rand()*.91]);
  }
  for(let i=0;i<27;i++){
    const a=-27.53-rand()*4.63;
    const c=-20.136-(a+27.53)*.496+rand()*.48;
    planters.push([a,ground.floor(a,c)-.042,c,.39+rand()*.53]);
  }
  b.finish();
  plan.anchor=at(0,axis+.3,0);
  plan.update=time=>{
    for(const {hanger,side,length} of seats){
      hanger.rotation.x=.029*Math.sin(Math.sqrt(9.81/length)*time+side*1.24)*(.65+.35*Math.sin(time*.5+side));
    }
  };
  return plan;
}
