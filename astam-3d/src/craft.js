import {seededRandom} from './materials.js';

// Exterior coordinates in metres, +x to the viewer's right, +z toward the viewer.
// The same joinery can be used on a rotated mapped entrance or on a villa.
export function entryFrame(b,m,at,angle){
  const box=(mat,x,y,z,w,h,d,tilt=0)=>b.box(mat,...at(x,y,z),w,h,d,angle,tilt);
  const rod=(mat,p,q,r,t=r,n=7)=>b.rod(mat,at(...p),at(...q),r,t,n);
  return {b,m,at,box,rod,angle};
}

// One bay width drives the door, its sidelights and the decorative panels.
export function bayCount(length,glazed,door=0){
  let n=Math.max(1,Math.round(length/(glazed?2.9:3.65)));
  if(door){
    if(n%2===0)n--;
    while(n>1&&length/n<2*door+.36)n-=2;
  }
  return n;
}

const sides=[-1,1],tau=2*Math.PI;
const strokes={
  A:[[0,0,.36,1],[.36,1,.72,0],[.14,.39,.58,.39]],
  S:[[.67,.9,.53,1],[.53,1,.16,.98],[.16,.98,.038,.82],[.038,.82,.084,.62],[.084,.62,.56,.4],[.56,.4,.65,.22],[.65,.22,.53,.036],[.53,.036,.15,0],[.15,0,0,.13]],
  T:[[0,1,.74,1],[.37,1,.37,0]],
  M:[[0,0,0,1],[0,1,.4,.39],[.4,.39,.8,1],[.8,1,.8,0]],
  0:[[.13,0,0,.19],[0,.19,0,.81],[0,.81,.13,1],[.13,1,.52,1],[.52,1,.65,.81],[.65,.81,.65,.19],[.65,.19,.52,0],[.52,0,.13,0]],
  1:[[.1,.77,.36,1],[.36,1,.36,0],[.08,0,.64,0]],
  2:[[0,.84,.14,1],[.14,1,.52,1],[.52,1,.65,.84],[.65,.84,.65,.63],[.65,.63,0,0],[0,0,.69,0]],
  3:[[.01,1,.65,1],[.65,1,.26,.55],[.26,.55,.52,.55],[.52,.55,.66,.41],[.66,.41,.66,.14],[.66,.14,.52,0],[.52,0,.12,0],[.12,0,0,.14]]
};
export function nameplate({box,rod,m},text,x,y,z,h) {
  const w=(text.length*1.16+.45)*h;
  box(m.beam,x,y,z,w+.092,h*1.86+.075,.065);
  box(m.bronze,x,y,z+.038,w,h*1.86,.035);
  for(const s of sides)box(m.brass,x,y+s*h*.872,z+.058,w,.012,.012);
  for(let i=0;i<text.length;i++){
    const point=(u,v)=>[x+((i-(text.length-1)/2)*1.16+u-.35)*h,y+(v-.5)*h,z+.066];
    for(const [a,c,d,e] of strokes[text[i]])rod(m.brass,point(a,c),point(d,e),.049*h);
  }
  for(const s of sides)rod(m.brass,[x+s*(w/2-.04),y,z+.042],[x+s*(w/2-.04),y,z+.069],.014);
}

// Bent leaf blades, drooping shoots and five-petalled blooms. Batched into
// the same geometry as the sill so the plants are present in aerial views too.
export function flowers({b,m,at},x,y,z,size,seed){
  const rand=seededRandom(seed*13415+71);
  const point=(u,h,v)=>at(x+size*u,y+size*h,z+size*v);
  for(let j=0;j<28;j++){
    const a=j*2.399+rand()*.7,dx=Math.cos(a),dz=Math.sin(a);
    const r=.12+rand()*.225,k=(.18+rand()*.16)-r*.23;
    const w=.025+rand()*.047,lip=(j%6===0?.19:.076)*rand();
    const leaf=rand()<.6?m.laurel:m.sprout;
    const p=(t,h,c)=>point(t*dx-c*dz,h,t*dz+c*dx);
    const root=p(r*.13,-.026,0),fold=p(r*.59,k,0),tip=p(r,k-lip-.06,0);
    for(const s of sides){
      const wing=p(r*.57,k-.045,s*w);
      b.face(leaf,root,fold,wing);
      b.face(leaf,fold,tip,wing);
    }
  }
  const hue=seed%3===1?m.blossom:seed%3===2?m.marigold:m.cream;
  for(let j=0;j<10;j++){
    const a=j*2.4,r=.22*Math.sqrt(rand());
    const u=Math.cos(a)*r,v=Math.sin(a)*r,k=.19+.168*rand(),w=.035+.03*rand();
    const p=point(u,k,v);
    b.face(m.laurel,point(u*.5,0,v*.5),point(u*.5+.009,0,v*.5),p);
    const petal=(t,f,h)=>point(u+Math.cos(t)*w*f,k+w*h-.32*Math.sin(t)*w*f,v+Math.sin(t)*w*f);
    for(let i=0;i<6;i++){
      const t=i*tau/6;
      b.face(j===0?m.cream:hue,p,petal(t-.7,.61,.19),petal(t,1.05,.49),petal(t+.7,.61,.19));
    }
    b.face(m.marigold,petal(0,.36,.23),petal(2.1,.36,.23),petal(4.2,.36,.23));
  }
}

export function pot(f,x,y,z,size,seed){
  const {m,rod}=f;
  const ring=(mat,h,t,a,c=a)=>rod(mat,[x,y+h*size,z],[x,y+t*size,z],a*size,c*size,16);
  ring(m.beam,0,.047,.147);
  ring(m.ceramic,.041,.31,.135,.228);
  ring(m.ceramic,.31,.41,.228,.198);
  ring(m.ceramic,.387,.438,.23);
  ring(m.ebony,.437,.44,.186);
  ring(m.ochre,.283,.303,.227,.23);
  for(const h of [.238,.26])ring(m.beam,h,h+.009,.214+(h-.24)*.37);
  flowers(f,x,y+.423*size,z,1.37*size,seed);
}

export function windowBox(f,x,y,z,w,seed){
  const {box,m,rod}=f;
  box(m.timber,x,y-.101,z,w,.202,.245);
  box(m.ebony,x,y+.004,z,w-.038,.014,.206);
  for(const h of [-.183,-.028])box(m.beam,x,y+h,z,w+.035,.038,.274);
  for(const s of sides){
    box(m.bronze,x+s*w*.34,y-.106,z,.043,.226,.285);
    rod(m.bronze,[x+s*w*.34,y-.407,z-.203],[x+s*w*.34,y-.188,z+.113],.018);
  }
  const n=Math.max(3,Math.round(w/.26));
  for(let j=0;j<n;j++)flowers(f,x+((j+.5)/n-.5)*w,y,z,.71+.17*Math.sin(5*j+seed),seed+Math.floor(j*.57));
}

// Layered lintel with pierced wooden diamonds and small brass pins.
export function lintel(f,half,id,villaNumber=0){
  const {box,m,rod}=f;
  const w=2*half+.39;
  m.fittings.place(f.b.group,'Portal',f.at(0,2.544,.211),f.angle,[half,1,1]);
  box(m.beam,0,2.655,.194,w+.09,.249,.143);
  box(m.ebony,0,2.66,.273,w,.188,.024);
  for(const s of sides){
    box(m.timber,0,2.66+s*.114,.268,w+.21,.054,.135);
    box(m.brass,0,2.66+s*.094,.324,w+.09,.01,.012);
    box(m.beam,s*half,2.346,.121,.143,.355,.172);
    box(m.timber,s*half,2.459,.146,.206,.097,.231);
    box(m.brass,s*half,2.399,.147,.175,.024,.19);
    box(m.beam,s*half,.215,.061,.174,.338,.241);
    box(m.timber,s*half,.411,.063,.193,.069,.268);
  }
  const n=Math.round(w/.191);
  for(let i=0;i<n;i++){
    const u=((i+.5)/n-.5)*w;
    for(const s of sides){
      rod(m.timber,[u-w/n*.5,2.66,.302],[u,2.66+s*.093,.302],.015,.015,5);
      rod(m.timber,[u,2.66+s*.093,.302],[u+w/n*.5,2.66,.302],.015,.015,5);
    }
    rod(m.brass,[u,2.66,.282],[u,2.66,.307],.023,.018,7);
  }
  if(id===13)nameplate(f,'ASTAM',0,2.68,.32,.204);
  if(villaNumber)nameplate(f,'0'+villaNumber,1.31,1.647,.127,.145);
  const wMat=Math.min(1.53,half*1.54);
  box(m.blue,0,.012+.074,.478,wMat,.024,.546);
  for(const s of sides){
    for(const dz of [.172,.229])box(dz>.2?m.ivory:m.saffron,0,.099,.478+s*dz,wMat-.033,.005,.019);
    box(m.ivory,s*(wMat*.5-.026),.099,.478,.019,.005,.469);
  }
  for(let i=-3;i<=3;i++){
    const u=i*wMat*.122;
    for(const s of sides)for(const t of sides)rod((i+4)%2?m.saffron:m.ivory,[u,.102,.478+s*.098],[u+t*.065,.102,.478],.009,.009,4);
  }
}

// Sloping braces and layered collars lend each porch a readable structure.
export function bracket(f,x,y,z,side,span=.47){
  const {m,box,rod}=f;
  box(m.beam,x,y-.15,z,.177,.30,.181);
  for(const [d,w,h] of [[.09,.31,.081],[.179,.24,.062],[.268,.216,.048],[.312,.195,.022]]){
    box(d>.30?m.brass:m.timber,x,y-d,z,w,h,w*.84);
  }
  rod(m.timber,[x,y-span-.07,z],[x+side*span,y-.069,z],.066,.077,6);
  rod(m.beam,[x,y-.325,z],[x+side*.313,y-.069,z],.034,.034,6);
  for(const s of [-1,1])rod(m.brass,[x,y-.47,z],[x,y-.47,z+s*.102],.027,.021,7);
}
