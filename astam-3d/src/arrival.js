import * as T from '../vendor/three.module.min.js';
import {Builder,lantern} from './masonry.js';

// Five west-facing spaces in the 12 x 18 m concept, with the east side kept
// clear for manoeuvring. Vehicle geometry and pedestrian collision share centres.
export const bays=Array.from({length:5},(_,i)=>[-12.66,-72.25+i*2.66]);
export const parked=bays.filter((_,i)=>i===0||i===3);
export const vehicleBlocks=parked.map(([x,z])=>[x,z,2.41,1.15]);

function crossover(b,m,paint,x,y,z){
  const part=(mat,a,h,c,w,t,d)=>b.box(mat,x+a,y+h,z+c,w,t,d);
  const shape=(mat,a,h,c,w,t,d)=>b.cushion(mat,x+a,y+h,z+c,w,t,d);
  // Closed panels with tapered bonnet, raked glass and overhanging tailgate.
  const loft=(mat,sections)=>{
    for(let i=1;i<sections.length;i++){
      const [a,h,w]=sections[i-1],[u,k,r]=sections[i];
      const p=[x+a,y+h,z-w],q=[x+a,y+h,z+w];
      const s=[x+u,y+k,z-r],t=[x+u,y+k,z+r];
      b.face(mat,p,q,t,s);
      b.face(mat,[x+a,y+.73,z-w],p,s,[x+u,y+.73,z-r]);
      b.face(mat,[x+a,y+.73,z+w],[x+u,y+.73,z+r],t,q);
    }
  };
  shape(m.ebony,0,.41,0,4.26,.29,1.71);
  shape(paint,0,.69,0,4.32,.48,1.79);
  loft(paint,[[-2.15,.79,.856],[-2.02,.95,.884],[-1.19,1.012,.875],[1.89,1.057,.87],[2.15,.87,.84]]);
  loft(m.glass,[[-1.23,.978,.882],[-.54,1.532,.708],[-.30,1.56,.702],[1.275,1.56,.71],[1.92,1.04,.876]]);
  shape(paint,.436,1.576,0,1.963,.088,1.45);
  shape(paint,1.87,1.01,0,.44,.285,1.755);
  for(const s of [-1,1]){
    const rod=(mat,a,h,c,u,k,r,w)=>b.rod(mat,[x+a,y+h,z+c*s],[x+u,y+k,z+r*s],w,w,7);
    rod(paint,-1.22,.985,.89,-.525,1.566,.714,.041);
    rod(m.ebony,.317,.988,.879,.27,1.573,.72,.044);
    rod(paint,1.72,1.045,.878,1.29,1.566,.713,.094);
    rod(m.bronze,-.49,1.628,.606,1.31,1.628,.606,.023);
    rod(m.ebony,-1.21,1.001,.895,1.88,1.06,.887,.025);
    part(m.ebony,.2,.414,s*.904,2.23,.084,.048);
    for(const a of [.11,1.17])part(m.slate,a,.881,s*.906,.186,.035,.039);
    shape(paint,-.888,1.073,s*.974,.17,.112,.239);
    for(const a of [-1.353,1.31]){
      rod(m.ebony,a,.342,.674,a,.342,.938,.348);
      rod(m.bronze,a,.342,.939,a,.342,.947,.23);
      rod(m.slate,a,.342,.948,a,.342,.955,.169);
      for(let k=0;k<6;k++){
        const ang=k*Math.PI/3;
        rod(m.ebony,a,.342,.958,a+.165*Math.cos(ang),.342+.165*Math.sin(ang),.958,.021);
      }
      rod(m.plaster,a,.342,.955,a,.342,.97,.06);
    }
    shape(m.ivory,-2.16,.765,s*.619,.052,.13,.429);
    shape(m.madder,2.16,.796,s*.727,.07,.247,.277);
  }
  part(m.ebony,2.165,.513,0,.039,.067,1.58);
  part(m.ebony,-2.166,.677,0,.047,.242,.811);
  for(let k=0;k<3;k++)part(m.bronze,-2.193,.619+k*.064,0,.034,.019,.76);
  for(const sign of [-1,1])part(m.ivory,sign*2.204,.55,0,.026,.142,.414);
}

export function parking(b,m,ground,ring,planters){
  const [west,south]=ring[0],[east,north]=ring[2],floor=ground.floor;
  // Fit pavers to the graded surface, including its small drainage fall.
  for(let j=0;j<9;j++)for(let i=0;i<6;i++){
    const point=(u,v)=>{
      const a=west+(i+u)*2,c=north+(j+v)*2;
      return [a,floor(a,c)+.026,c];
    };
    b.face(m.paving,point(0,0),point(0,1),point(1,1),point(1,0));
  }
  for(let i=0;i<=bays.length;i++){
    const c=bays[0][1]-1.33+i*2.66;
    for(let j=0;j<10;j++){
      const a=west+.5+j*.509;
      b.box(m.ivory,a,floor(a,c)+.037,c,.511,.015,.087);
    }
    if(i===bays.length)break;
    const [a,z]=bays[i];
    b.box(m.slate,west+1.34,floor(west+1.34,z)+.103,z,.221,.153,1.54);
    b.box(m.ivory,a+2.42,floor(a+2.42,c)+.034,c,.08,.019,.48);
    if(i%2===0)lantern(b,m,west+.34,floor(west+.34,c),c,1.05);
  }
  for(const side of [west+.19,east-.19])for(let i=0;i<18;i++){
    const z=north+i+.5;
    b.box(m.slate,side,floor(side,z)+.108,z,.35,.189,.991);
    if(i%3===0)planters.push([side,floor(side,z)+.17,z,.52]);
  }
  const finishes=[0xe1ddd2,0x3b5253].map(color=>new T.MeshStandardMaterial({
    color,roughness:.29,metalness:.31,side:T.DoubleSide}));
  parked.forEach(([x,z],i)=>crossover(b,m,finishes[i],x,ground.floor(x,z)+.035,z));
  // Small enamel parking sign, legible from the incoming drive.
  const x=east-.64,z=south-.69,y=floor(x,z);
  b.box(m.beam,x,y+.96,z,.134,1.96,.134);
  b.box(m.blue,x,y+1.74,z,.792,.798,.095);
  for(const [u,h,w,t] of [[-.13,0,.082,.474],[.002,.201,.306,.077],[.011,-.036,.301,.08],[.147,.091,.083,.243]])
    b.box(m.ivory,x+u,y+1.74+h,z+.053,w,t,.019);
}

// A pull-in for unloading, set back from both the through track and the pool.
export function arrivalBay(group,world,ground,m){
  const b=new Builder(group);
  const {x,z,angle,length,width}=world.access.bay;
  const co=Math.cos(angle),si=Math.sin(angle);
  const p=(u,v,h=.035)=>{
    const a=x+u*co-v*si,c=z+u*si+v*co;
    return [a,ground.floor(a,c)+h,c];
  };
  for(let i=0;i<22;i++){
    const a=(i/22-.5)*length,c=a+length/22;
    for(let j=0;j<9;j++){
      const u=(j/9-.5)*width,v=u+width/9;
      b.face(m.paving,p(a,u),p(a,v),p(c,v),p(c,u));
    }
    const pt=p((a+c)/2,width/2,.114);
    b.box(m.slate,...pt,length/22-.008,.218,.254,-angle);
    if(i%2===0)b.box(m.ivory,...p(a+.15,-width/2+.14,.05),length/22,.021,.08,-angle);
  }
  for(const sign of [-1,1]){
    const [a,y,c]=p(sign*(length/2-.19),width/2,.19);
    lantern(b,m,a,y,c,.83);
  }
  b.finish();
}

