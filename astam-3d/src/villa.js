import {lantern} from './masonry.js';
import {entryFrame,bracket,lintel,pot,windowBox,flowers} from './craft.js';

// A single geometry definition drives the approach, doorway and walking surface.
export function villaPlan(feature,ground){
  const {ring}=feature;
  const [west,south]=ring[0],[east,north]=ring[2];
  const x=(west+east)/2,z=(north+south)/2;
  const base=Math.max(...ring.map(p=>ground.floor(...p)))+.155;
  const level=base+.093;
  const rise=.157,run=.32;
  let steps=1;
  while(steps<14&&level-steps*rise>ground.floor(x,south+.9+steps*run)+.119)steps++;
  function floor(u,v){
    if(u>west&&u<east&&v>north&&v<south)return level;
    if(Math.abs(u-x)>1.21||v<south)return null;
    const i=Math.floor((v-south-.9)/run);
    if(i>=steps)return null;
    return Math.max(ground.floor(u,v),level-Math.max(0,i+1)*rise);
  }
  function blocked(u,v){
    const dx=u-x,dz=v-z;
    if(Math.abs(dx)>4.04||dz < -5.03||dz>5.03)return false;
    if(Math.abs(dx)<.675&&dz>3.6)return false;
    if(Math.abs(dx)>2.71||Math.abs(dz)>3.72)return true;
    if(Math.abs(dx)<1.97&&dz < -1.17)return true;
    if(dx<-1.53&&dz>-.46&&dz<2.22)return true;
    if(dx>1.78&&dz>-.32&&dz<2.48)return true;
    if(Math.hypot(dx+.93,dz-1.05)<.58)return true;
    return false;
  }
  return {x,z,west,east,north,south,rise,run,steps,base,level,floor,blocked};
}

export function suite(b,m,plan,ground,number){
  const {x,z,west,east,north,south,rise,run,steps,base,level}=plan;
  const box=(mat,dx,h,dz,w,height,d)=>b.box(mat,x+dx,level+h,z+dz,w,height,d);
  const soft=(mat,dx,h,dz,w,height,d)=>b.cushion(mat,x+dx,level+h,z+dz,w,height,d);
  const post=(mat,dx,y0,y1,dz,r,s=r)=>b.rod(mat,[x+dx,level+y0,z+dz],[x+dx,level+y1,z+dz],r,s,18);
  b.box(m.deck,x,base+.043,z,6,.098,8);
  const f=entryFrame(b,m,(u,h,v)=>[x+u,base+h,south+v],0);
  lintel(f,.834,'villa',number);
  f.box(m.timber,0,2.795,.813,6.021,.162,.176);
  f.box(m.copper,0,2.749,.921,6.044,.029,.037);
  // The sliding door is parked on its right track. There is a clear 1.6 m opening.
  for(const side of [-1,1]){
    const u=x+side*1.93;
    // A real opening lets daylight, the curtains and the room read from outside.
    const paneX=side*2.23;
    for(const [a,d] of [[.86,1.84],[2.62,3]])f.box(m.plaster,side*(a+d)/2,1.48,0,d-a,2.94,.166);
    f.box(m.plaster,paneX,.36,0,.78,.721,.166);
    f.box(m.plaster,paneX,2.6,0,.78,.698,.166);
    f.box(m.pane,paneX,1.49,.042,.785,1.543,.019);
    f.box(m.timber,paneX,1.887,.145,.787,.043,.049);
    for(const sign of [-1,1]){
      for(let j=0;j<4;j++)f.box(m.ivory,paneX+sign*(.367-.042*j),1.471,-.105+.032*Math.sin(j*1.785),.047,1.583,.055);
    }
    windowBox(f,paneX,.694,.283,.963,number+(side>0?2:1));
    const tx=side*2.93;
    bracket(f,tx,2.776,.802,-side,.56);
    f.box(m.beam,tx,.266,.8,.218,.35,.218);
    f.box(m.copper,tx,.451,.8,.232,.037,.232);
    f.box(m.slate,tx,-.003,.8,.375,.146,.371);
    const bottom=Math.min(-.24,ground.floor(x+tx,south+.8)-base-.218);
    f.box(m.stone,tx,(bottom-.06)/2,.8,.305,-bottom-.06,.305);
    pot(f,side*2.642,.094,.646,.94,side<0?number+1:number+2);
    f.box(m.copper,side*.981,1.453,.132,.038,.431,.068);
    for(const y of [1.227,1.686])f.box(m.bronze,side*.981,y,.107,.082,.074,.112);
    b.box(m.stone,u,base+.22,south+.087,2.14,.43,.095);
    b.box(m.beam,x+side*.834,base+1.35,south,.129,2.7,.27);
    b.box(m.beam,x+side*2.94,base+1.52,south,.15,3.05,.24);

    b.box(m.beam,x+side*2.23,base+1.49,south+.142,.055,1.57,.064);
    for(const dy of [.7,2.27])b.box(m.timber,x+side*2.23,base+dy,south+.135,.94,.091,.18);
    for(const ox of [-.42,.42])b.box(m.timber,x+side*2.23+ox,base+1.49,south+.135,.07,1.63,.125);
    b.box(m.beam,x+side*2.93,base+1.44,south+.8,.15,2.88,.15);
    lantern(b,m,x+side*1.42,level,south+.52,1.42);
  }
  b.box(m.timber,x,base+2.76,south,6,.49,.23);
  f.box(m.beam,0,-.016,.914,6.07,.178,.131);
  for(const u of [-1.3,1.3]){
    const bottom=Math.min(-.27,ground.floor(x+u,south+.812)-base-.18);
    f.box(m.stone,u,bottom/2,.806,.312,-bottom,.32);
  }
  b.box(m.beam,x,base+2.54,south+.13,2.08,.12,.16);
  b.box(m.timber,x-1.342,base+1.318,south-.123,.86,2.45,.082);
  b.box(m.brass,x-1.02,base+1.36,south-.068,.034,.48,.039);
  b.box(m.deck,x,base+.025,south+.45,6.02,.134,.9);
  for(let i=0;i<steps;i++){
    const v=south+.9+(i+.5)*run,y=level-(i+1)*rise;
    const foot=Math.min(y-.256,...[-1.14,0,1.14].map(a=>ground.floor(x+a,v)-.21));
    b.box(m.stone,x,(foot+y-.039)/2,v,2.28,y-.039-foot,run);
    b.box(m.slate,x,y-.037,v,2.36,.074,run+.018);
  }
  // Upholstered bed, headboard, bedside tables and reading lights.
  box(m.timber,0,.79,-3.62,3.88,1.58,.22);
  for(let j=0;j<39;j++)box(m.beam,(j-19)*.098,.83,-3.48,.057,1.46,.057);
  box(m.beam,0,.208,-2.405,1.99,.36,2.16);
  soft(m.linen,0,.502,-2.375,1.92,.28,2.09);
  m.fittings.place(b.group,'Bedding',[x,level,z-2.375],0,1,number===2);
  for(const s of [-1,1]){
    b.pillow(m.ivory,x+s*.453,level+.892,z-3.222,.88,.576,.326,s*.07,.335);
    b.pillow(m.weave,x+s*.412,level+.876,z-2.926,.642,.406,.314,-s*.115,.215);
    box(m.beam,s*1.42,.299,-3.145,.558,.571,.593);
    box(m.timber,s*1.42,.6,-3.145,.616,.054,.625);
    for(const h of [.243,.451]){
      box(m.timber,s*1.42,h,-2.842,.493,.181,.038);
      box(m.brass,s*1.42,h,-2.801,.147,.023,.046);
    }
    m.fittings.place(b.group,'Bedside',[x+s*1.42,level+.627,z-3.145],0,1.046);
    if(s>0){
      box(m.blue,1.245,.65,-2.978,.174,.027,.212);
      box(m.plaster,1.245,.67,-2.981,.169,.018,.205);
      box(m.timber,1.245,.687,-2.981,.18,.017,.217);
    }else{
      post(m.linen,-1.225,.633,.741,-2.996,.046,.052);
      post(m.beam,-1.225,.741,.743,-2.996,.047);
    }
  }
  m.fittings.place(b.group,'Rug',[x,level,z+.226],0,[3.937,1,2.62],number===2);
  // Flowering stem, tea service and towels on the oak console.
  const interior=entryFrame(b,m,(u,h,v)=>[x+u,level+h,z+v],0);
  pot(interior,2.483,.906,.399,.61,number);
  box(m.beam,2.433,.934,1.28,.471,.049,.716);
  for(const side of [-1,1]){
    const zz=1.28+side*.194;
    post(m.ivory,2.365,.96,.98,zz,.11,.112);
    post(m.ceramic,2.365,.98,1.079,zz,.046,.065);
    post(m.ebony,2.365,1.078,1.081,zz,.055);
    box(m.brass,2.507,.976,zz,.019,.009,.173);
  }
  for(let j=0;j<3;j++)soft(j===1?m.blue:m.ivory,2.471,.951+j*.091,1.917,.478,.094,.389);
  box(m.beam,-2.182,.248,.88,.79,.32,2.16);
  soft(m.linen,-2.097,.5,.88,.774,.237,2.126);
  soft(m.linen,-2.496,.794,.88,.235,.735,2.151);
  for(const s of [-1,1])b.pillow(s<0?m.weave:m.saffron,x-2.26,level+.779,z+.88+s*.703,.49,.486,.253,Math.PI/2+s*.176,-.213);
  post(m.bronze,-.93,.018,.4,1.05,.232,.114);
  post(m.timber,-.93,.396,.46,1.05,.444);
  post(m.ceramic,-.93,.46,.64,1.05,.081,.048);
  flowers(interior,-.93,.641,1.05,.62,number+1);
  box(m.beam,2.49,.421,1.16,.622,.826,2.04);
  box(m.plaster,2.47,.867,1.16,.69,.073,2.115);
  for(const dz of [.56,1.15,1.74]){
    box(m.timber,2.161,.407,dz,.033,.74,.551);
    box(m.brass,2.128,.669,dz,.052,.03,.199);
  }
  for(let i=0;i<7;i++)box(m.beam,0,2.748,-3.45+i*1.13,5.96,.195,.15);
  post(m.bronze,0,2.24,2.74,0,.016);
  m.fittings.place(b.group,'Pendant',[x,level+2.153,z],0,1.21);
}
