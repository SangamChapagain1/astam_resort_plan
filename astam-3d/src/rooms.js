import {frame,slab,walls,lantern} from './masonry.js';
import {entryFrame,lintel,pot,flowers,bayCount} from './craft.js';
import {decorate} from './interiors.js';
import {inside} from './site.js';

const STOREY=3.1;
const entrance={2:0,3:0,4:1,5:0,6:3,7:2,8:0,9:0,10:3,11:2,13:1,14:0};
const stairLayouts={
  13:[7.47,5.9,1.34,2.62,1.42],
  7:[2.95,16.5,1.11,2.23,1.18],
  8:[2.02,2.95,1.025,2.21,1.13],
  11:[.12,1.29,1.01,1.78,.97]
};
const names={
  2:['Staff quarters'],3:['Family sitting room'],4:['Stalls'],5:['Hay store'],6:['Gatehouse'],
  7:['Dining hall','Banquet room'],8:['Apartment lounge','Guest suite'],9:['Cottage bedroom'],
  10:['Tea room'],11:['Lookout entrance','Viewing gallery','Observation deck'],
  13:['Atrium lounge','Reading gallery'],14:['Staff bedroom'],services:['Changing rooms']
};

// All room coordinates are in metres from the midpoint of the entrance, +d inward.
// Rendering, walking, shortcut destinations and camera triggers share this frame.
export function roomPlan(feature,ground,base,floors,proposed){
  const id=proposed?'services':feature.id,edge=proposed?3:entrance[id],ring=feature.ring;
  const {length,at,angle}=frame(ring[edge],ring[edge+1]);
  const [x,,z]=at(length/2,base),cs=Math.cos(angle),sn=Math.sin(angle);
  const point=(u,d)=>[x+u*cs+d*sn,z-u*sn+d*cs];
  const local=(a,c)=>[(a-x)*cs-(c-z)*sn,(a-x)*sn+(c-z)*cs];
  const xyz=(u,h,d)=>[x+u*cs+d*sn,base+h,z-u*sn+d*cs];
  const half=Math.min((length-.43)*.5,id===13?1.31:id===7?1.12:.886);
  const land=.95,tread=.324,porch=base+.073;
  let steps=1;
  while(steps<24&&porch-steps*.17>ground.floor(...point(0,-land-steps*tread))+.07)steps++;
  const run=land+steps*tread;
  const rise=Math.max(.018,(porch-ground.floor(...point(0,-run)))/(steps+.35));
  const width=half+.32;
  const walkIn=id===11?.73:id===6?.73:id===5?1.05:1.32;
  const approach=run+(id===6?1.1:id===3?1.42:1.55);
  const footprint=ring.slice(1).map(([a,c],i)=>{
    const [px,pz]=ring[i],dx=a-px,dz=c-pz;
    return {px,pz,dx,dz,sq:dx*dx+dz*dz};
  });
  const radius=Math.max(...ring.map(([a,c])=>Math.hypot(a-x,c-z)),approach)+2;
  const obstacles=[],lights=[],plants=[];
  const landing=({13:[.08,4.52,0],7:[1.06,9.26,.118],8:[.02,2.4,-.033],11:[-.51,.885,2.35]})[id];
  const inRange=(a,c)=>Math.abs(a-x)<radius&&Math.abs(c-z)<radius;
  const block=(k,u,d,w,t,rotation=0)=>obstacles.push({k,u,d,w:w/2+.188,t:t/2+.188,co:Math.cos(rotation),si:Math.sin(rotation)});
  const stairSpec=stairLayouts[id];
  let stair=null;
  if(stairSpec){
    const [u,start,w,len,pad]=stairSpec,end=start+len,back=end+pad;
    const cut=[[u-w,start],[u+w,start],[u+w,back],[u-w,back],[u-w,start]].map(p=>point(...p));
    stair={u,start,w,len,pad,end,back,cut};
  }
  const atrium=id===13?{u:.9,d:12.2,r:4.12}:null;
  const levelAt=y=>Math.max(0,Math.min(floors-1,Math.round((y-base)/STOREY)||0));
  function floor(a,c,y=base){
    if(!inRange(a,c))return null;
    const [u,d]=local(a,c);
    if(d<=.004&&d>=-run&&Math.abs(u)<width){
      const n=Math.max(0,Math.ceil((-d-land)/tread));
      return Math.max(ground.floor(a,c),porch-n*rise);
    }
    if(!inside(a,c,ring))return null;
    if(stair&&Math.abs(u-stair.u)<stair.w&&d>=stair.start&&d<stair.back){
      const progress=Math.min(1,(d-stair.start)/stair.len);
      const part=u<stair.u?progress*.5:1-progress*.5;
      const k=Math.max(0,Math.min(floors-2,Math.round((y-base)/STOREY-part)));
      return base+STOREY*(k+part);
    }
    return base+STOREY*levelAt(y);
  }
  function blocked(a,c,y=base){
    if(!inRange(a,c))return false;
    const [u,d]=local(a,c),level=levelAt(y);
    if(d<-.16&&d>-run+.06&&Math.abs(Math.abs(u)-width)<.137)return true;
    for(let i=0;i<footprint.length;i++){
      if(i===edge&&level===0&&Math.abs(u)<half-.19)continue;
      const {px,pz,dx,dz,sq}=footprint[i];
      const t=Math.max(0,Math.min(1,((a-px)*dx+(c-pz)*dz)/sq));
      if((px+t*dx-a)**2+(pz+t*dz-c)**2<.292**2)return true;
    }
    if(stair){
      const h=Math.abs(u-stair.u);
      if(d>stair.start-.09&&d<stair.back+.12&&Math.abs(h-stair.w)<.142)return true;
      if(h<stair.w&&Math.abs(d-stair.back)<.145)return true;
      if(d>stair.start-.09&&d<stair.end+.075&&h<.124)return true;
    }
    if(atrium&&level>0&&Math.hypot(u-atrium.u,d-atrium.d)<atrium.r+.21)return true;
    for(const o of obstacles){
      if(o.k!==level)continue;
      const p=u-o.u,q=d-o.d;
      if(Math.abs(p*o.co-q*o.si)<o.w&&Math.abs(p*o.si+q*o.co)<o.t)return true;
    }
    return false;
  }
  function contains(a,c,includePorch=false){
    if(!inRange(a,c))return false;
    if(inside(a,c,ring))return true;
    const [u,d]=local(a,c);
    return includePorch&&Math.abs(u)<width&&d<=0&&d>=-1.15;
  }
  return {id,feature,proposed,ring,base,angle,point,local,xyz,edge,half,land,tread,steps,run,porch,rise,width,
    approach,walkIn,floors,stair,atrium,blocked,block,contains,floor,levelAt,lights,plants,landing,names:names[id],
    heading:angle,entry:point(0,-approach),arrival:point(0,walkIn)};
}

function stepsOutside(b,m,p,ground){
  const {xyz,angle,land,tread,steps,rise,width,half,point}=p;
  const box=(mat,u,h,d,w,t,l)=>b.box(mat,...xyz(u,h,d),w,t,l,angle);
  const f=entryFrame(b,m,(u,h,v)=>xyz(-u,h,-v),angle+Math.PI);
  const low=(u,d)=>ground.floor(...point(u,d))-p.base;
  const footing=(d,len,w)=>Math.min(...[-w,0,w].flatMap(u=>[-.5,.5].map(s=>low(u,d+s*len))))-.19;
  box(m.deck,0,-.018,-land/2,width*2+.12,.184,land+.06);
  const foot=Math.min(-.25,footing(-land/2,land,width));
  box(m.stone,0,(foot-.095)/2,-land/2,width*2-.04,-.095-foot,land);
  box(m.timber,0,-.013,-land-.007,width*2+.114,.113,.086);
  if(![4,5,6,11].includes(p.id))lintel(f,half,p.id);
  // Screen the blank plaster flanks with half-height timber and framed reliefs.
  const facade=frame(p.ring[p.edge],p.ring[p.edge+1]).length;
  // The door occupies one bay. Other bays already have their own windows.
  const bays=bayCount(facade,[7,13,'services'].includes(p.id),half);
  const sideWidth=facade/(2*bays)-half;
  if(sideWidth>.57&&![5,6,11].includes(p.id)){
    for(const s of [-1,1]){
      const center=s*(half+sideWidth/2);
      box(m.stone,center,.188,-.102,sideWidth-.073,.372,.079);
      box(m.timber,center,.425,-.131,sideWidth-.067,.097,.109);
      if(sideWidth<1.34)continue;
      const u=center+s*.066,w=Math.min(1.31,sideWidth-.59);
      box(m.beam,u,1.591,-.104,w,1.433,.105);
      box(m.shutter,u,1.603,-.163,w-.131,1.31,.034);
      const n=Math.max(5,Math.floor(w/.096));
      for(let i=0;i<n;i++)box(m.timber,u+((i+.5)/n-.5)*(w-.134),1.604,-.206,.036,1.323,.052);
      for(const y of [.928,1.196,2.114,2.287])box(m.beam,u,y,-.218,w+.055,.063,.066);
      for(const side of [-1,1])for(const end of [-1,1]){
        b.rod(m.copper,xyz(u,1.651+side*.37,-.253),xyz(u+end*w*.274,1.651,-.253),.022,.022,6);
      }
      b.rod(m.brass,xyz(u,1.65,-.226),xyz(u,1.65,-.27),.071,.052,12);
      box(m.timber,u,.857,-.211,w+.171,.082,.287);
      if([7,13,'services'].includes(p.id))pot(f,-u,.094,.477,.986,s<0?4:5);
      else{
        const bottom=Math.min(-.11,...[u-.275,u,u+.275].flatMap(x=>[-.74,-.47,-.2].map(d=>low(x,d)-.11)));
        box(m.stone,u,(bottom+.111)/2,-.47,.55,.111-bottom,.54);
        pot(f,-u,.111,.47,.96,s<0?1:2);
      }
    }
  }
  if([8,9,10,3].includes(p.id)){
    // A slate eyebrow roof with two corbels shelters the exposed thresholds.
    const span=half+.42;
    f.box(m.beam,0,2.802,.59,2*span+.097,.123,1.173,.098);
    f.box(m.roof,0,2.896,.6,2*span+.236,.081,1.287,.098);
    f.box(m.copper,0,2.797,1.224,2*span+.244,.078,.054);
    for(const s of [-1,1]){
      const u=s*(half+.259);
      f.rod(m.timber,[u,2.182,.12],[u,2.761,.971],.063,.074);
      f.box(m.beam,u,2.469,.161,.108,.627,.197);
      f.box(m.brass,u,2.204,.262,.135,.064,.046);
    }
  }
  box(m.brass,0,.083,-.05,half*2,.017,.09);
  for(let i=1;i<=steps;i++){
    const d=-land-(i-.5)*tread,h=.073-i*rise;
    const depth=Math.max(.22,h-.052-footing(d,tread,width));
    box(m.stone,0,h-depth*.5-.052,d,width*2,depth,tread+.016);
    const n=Math.max(3,Math.ceil(width*2/.87));
    const span=(width*2+.065)/n;
    for(let j=0;j<n;j++)box(m.slate,(j+.5-n/2)*span,h-.033,d,span-.004,.071,tread+.045);
    if(steps>3){
      for(const s of [-1,1]){
        const u=s*(width+.185),ledge=h+.154;
        const bottom=Math.min(ledge-.16,low(u,d)-.26,low(u+s*.17,d-tread/2)-.21);
        box(m.stone,u,(ledge+bottom)*.5,d,.364,ledge-bottom,tread+.003);
        box(m.slate,u,ledge+.023,d,.396,.062,tread-.003);
        if(i%3===2&&p.id===13){
          box(m.bronze,s*(width+.025),h+.083,d,.043,.105,.201);
          box(m.light,s*(width+.001),h+.072,d,.012,.057,.143);
        }
        if(i%4===1&&p.id===13){
          const soil=ledge+.165,t=u+.289*s;
          const foot=Math.min(soil-.16,low(t,d)-.48,low(t+.28*s,d-.37)-.25);
          box(m.stone,t,(foot+soil)/2,d,.628,soil-foot,.937);
          box(m.beam,t,soil,d,.618,.081,.948);
          for(const j of [-1,1])box(m.slate,t+.307*j,soil+.027,d,.053,.118,.981);
          for(const j of [-1,0,1])flowers(f,-t,soil+.028,-d+j*.28,1.04,Math.floor(i/4)+s+2);
          p.plants.push([...xyz(t,soil+.023,d),.418]);
        }
      }
    }
  }
  for(const s of [-1,1]){
    const x=s*width;
    const [a,c]=point(x,-.52);
    lantern(b,m,a,p.porch,c,1.14);
    if(steps<=3)continue;
    const divisions=Math.ceil(steps/4);
    for(let j=0;j<=divisions;j++){
      const i=Math.round(j*steps/divisions);
      const d=-land-i*tread,h=.07-i*rise;
      box(m.beam,x,h+.396,d,.086,.92,.089);
      box(m.brass,x,h+.856,d,.102,.046,.103);
      if(p.id===13)for(let k=0;k<2;k++)box(m.copper,x,h+.596+k*.057,d,.108,.021,.112);
      box(m.bronze,x,h+.141,d,.112,.19,.119);
      if(p.id===13&&j>0&&j%2===0){
        const [a,c]=point(x+.174*s,d+.143);
        lantern(b,m,a,p.base+h+.19,c,1.315);
      }
    }
    for(const h of [.38,.865])b.rod(h>.4?m.timber:m.bronze,xyz(x,h,-land),xyz(x,h-steps*rise,-p.run),h>.4?.048:.022);
  }
}

function stairwell(b,m,p){
  const {xyz,angle,stair:s}=p;
  const {u,start,end,len,pad,w,back}=s;
  const count=9,step=len/count,lift=STOREY/(count*2);
  const box=(mat,x,y,z,t,h,d)=>b.box(mat,...xyz(x,y,z),t,h,d,angle);
  for(let k=0;k<p.floors;k++){
    const h=k*STOREY;
    if(k<p.floors-1){
      box(m.beam,u,h+1.45,end+pad/2,2*w,.18,pad);
      box(m.deck,u,h+1.53,end+pad/2,2*w,.04,pad);
      for(const side of [-1,1]){
        const x=u+side*w*.5;
        const height=t=>h+(side<0?t:2-t)*STOREY*.5;
        for(let j=0;j<count;j++){
          const y=height((j+(side<0?1:0))/count),d=start+(j+.5)*step;
          box(m.beam,x,y-.116,d,w,.204,step+.013);
          box(m.timber,x,y-.019,d,w,.045,step+.025);
          box(m.brass,x,y+.005,d+side*step*.415,w,.008,.023);
          if(j%2===0)for(const edge of [u+side*.044,u+side*(w-.048)]){
            b.rod(m.bronze,xyz(edge,y,d),xyz(edge,height((j+.5)/count)+.94,d),.021);
          }
        }
        for(const edge of [u+side*.044,u+side*(w-.048)])for(const off of [.48,.94]){
          b.rod(off>.6?m.timber:m.bronze,xyz(edge,height(0)+off,start),xyz(edge,height(1)+off,end),off>.6?.045:.015);
        }
      }
      for(const side of [-1,1]){
        box(m.beam,u+w*side,h+2.03,back,.09,.96,.094);
        b.rod(m.timber,xyz(u+w*side,h+2.49,end),xyz(u+w*side,h+2.49,back),.048);
      }
      box(m.timber,u,h+2.49,back,w*2,.093,.084);
    }
    if(k===0)continue;
    // Upper-level guardrails leave the stair mouths clear.
    for(const side of [-1,1]){
      for(let j=0;j<=6;j++)box(m.bronze,u+w*side,h+.51,start+(len+pad)*j/6,.039,1.03,.039);
      for(const rise of [.33,.65,1.02])box(rise>1?m.timber:m.bronze,u+w*side,h+rise,(start+back)/2,.069,rise>1?.088:.026,len+pad);
    }
    for(const rise of [.33,.65,1.02])box(rise>1?m.timber:m.bronze,u,h+rise,back,2*w,.067,.06);
    if(k===p.floors-1){
      box(m.timber,u-w/2,h+1.02,start,w,.089,.083);
      box(m.beam,u,h+.52,start,.08,1.04,.08);
      for(const rise of [.3,.62])box(m.bronze,u-w/2,h+rise,start,w,.026,.038);
    }
  }
}

export function fitRooms(b,m,p,ground){
  stepsOutside(b,m,p,ground);
  if(p.stair){
    stairwell(b,m,p);
    const holes=[p.stair.cut];
    if(p.atrium){
      const {u,d,r}=p.atrium;
      const circle=Array.from({length:32},(_,i)=>p.point(u+Math.cos(i*Math.PI/16)*r,d+Math.sin(i*Math.PI/16)*r));
      circle.push(circle[0]);holes.push(circle);
      for(let i=0;i<32;i++){
        const [x,z]=circle[i],[a,c]=circle[i+1];
        const h=p.base+STOREY;
        b.rod(m.bronze,[x,h,z],[x,h+1.06,z],.032);
        for(const dy of [.24,.5,.76,1.055])b.rod(dy>1?m.timber:m.brass,[x,h+dy,z],[a,h+dy,c],dy>1?.056:.016);
      }
    }
    for(let k=1;k<p.floors;k++){
      const h=p.base+STOREY*k;
      slab(b,m.deck,p.ring,h,holes);
      slab(b,m.plaster,p.ring,h-.2,holes);
      for(const cut of holes)walls(b,m.beam,cut,()=>h-.205,h);
      walls(b,m.beam,p.ring,()=>h-.2,h);
    }
  }
  decorate(b,m,p);
}
