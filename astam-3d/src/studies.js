import * as T from '../vendor/three.module.min.js';

const el=id=>document.getElementById(id);
const metres=n=>Math.round(n).toLocaleString('en')+' m';
const mint='#a9ecda',gold='#ffda97';

// Both traces on the profile use the same horizontal stations. The upper
// grid contains the interpreted landform. The coarser one is ungraded DTM.
export function studies(scene,camera,ground,world,onVisit,onPlan){
  const panel=el('study'),annotations=el('annotations'),chart=el('profile');
  const ctx=chart.getContext('2d'),overlay=new T.Group(),markers=[];
  const dot=new T.Mesh(new T.SphereGeometry(.52,16,12),
    new T.MeshBasicMaterial({color:0xffe3a6,depthTest:false,depthWrite:false,transparent:true}));
  dot.renderOrder=64;
  const projected=new T.Vector3();
  const curves=[];
  scene.add(overlay);overlay.add(dot);
  let current='',points=[],distance=0,low=0,high=0,focus=0;
  const {drive,spur,bay}=world.access;
  const junction=drive.reduce((a,p,i)=>Math.hypot(p[0]-spur[0][0],p[1]-spur[0][1])<
    Math.hypot(drive[a][0]-spur[0][0],drive[a][1]-spur[0][1])?i:a,0);
  function trace(coords,color,dashed=false){
    const positions=coords.map(([x,z])=>new T.Vector3(x,ground.floor(x,z)+.39,z));
    const geo=new T.BufferGeometry().setFromPoints(positions);
    const style={color,depthTest:false,depthWrite:false,transparent:true,opacity:.94};
    const line=new T.Line(geo,dashed?new T.LineDashedMaterial({...style,dashSize:1.9,gapSize:1.05}):new T.LineBasicMaterial(style));
    if(dashed)line.computeLineDistances();
    line.renderOrder=61;
    curves.push(line);overlay.add(line);
  }
  function label(text,x,z,offset=1.3,proposal=false){
    const node=document.createElement('span');
    node.textContent=text;
    if(proposal)node.className='proposal';
    annotations.append(node);
    markers.push({node,proposal,point:new T.Vector3(x,ground.floor(x,z)+offset,z)});
  }
  function profile(coords){
    distance=0;
    points=coords.map(([x,z],i)=>{
      if(i)distance+=Math.hypot(x-coords[i-1][0],z-coords[i-1][1]);
      return {x,z,d:distance,y:ground.elevation(x,z),raw:ground.raw(x,z)};
    });
    low=Math.floor(Math.min(...points.map(p=>Math.min(p.y,p.raw))));
    high=Math.ceil(Math.max(...points.map(p=>Math.max(p.y,p.raw))));
    draw(.48);
  }
  function draw(t){
    focus=Math.max(0,Math.min(1,t));
    const px=d=>7+d/distance*646,py=h=>139-(h-low)*119/(high-low);
    const at=points.reduce((a,b)=>Math.abs(a.d-distance*focus)<Math.abs(b.d-distance*focus)?a:b);
    dot.position.set(at.x,at.y-ground.base+.46,at.z);
    el('line-height').textContent='≈ '+metres(at.y);
    el('line-name').textContent=current==='fields'?'West to east · '+Math.round(distance)+' m':'From junction · '+Math.round(at.d)+' m';
    ctx.clearRect(0,0,660,188);
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.lineWidth=1;ctx.strokeStyle='#d3e8d134';
    for(let i=0;i<=3;i++){
      const y=20+i*39.67;
      ctx.beginPath();ctx.moveTo(7,y);ctx.lineTo(653,y);ctx.stroke();
    }
    function path(key){
      ctx.beginPath();
      for(const p of points)ctx.lineTo(px(p.d),py(p[key]));
    }
    const fill=ctx.createLinearGradient(0,12,0,148);
    fill.addColorStop(0,'#edca8147');fill.addColorStop(1,'#edca8106');
    path('y');ctx.lineTo(653,145);ctx.lineTo(7,145);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    path('raw');ctx.strokeStyle=mint;ctx.lineWidth=2.6;ctx.setLineDash([8,7]);ctx.stroke();ctx.setLineDash([]);
    path('y');ctx.strokeStyle=gold;ctx.lineWidth=4.4;ctx.stroke();
    const u=px(at.d),v=py(at.y);
    ctx.beginPath();ctx.moveTo(u,8);ctx.lineTo(u,145);ctx.strokeStyle='#ffedc7b0';ctx.lineWidth=1.6;ctx.stroke();
    ctx.beginPath();ctx.arc(u,v,6.9,0,Math.PI*2);ctx.fillStyle=gold;ctx.fill();
    ctx.font='25px system-ui';ctx.fillStyle='#d2dfd7';ctx.textAlign='left';
    ctx.fillText(metres(points[0].y),7,182);
    ctx.textAlign='right';ctx.fillText(metres(points.at(-1).y),653,182);
    ctx.textAlign='center';ctx.fillStyle='#b3c7b9';ctx.fillText(current==='fields'?'West → East':'Along the road',330,182);
  }
  const slide=e=>{
    if(!current)return;
    const r=chart.getBoundingClientRect();
    draw(((e.clientX-r.left)/r.width*660-7)/646);
  };
  chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);slide(e);};
  chart.onpointermove=slide;
  chart.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();draw(focus+(e.key==='ArrowLeft'?-.025:.025));
  };
  chart.tabIndex=0;
  function reset(){
    for(const line of curves){overlay.remove(line);line.geometry.dispose();line.material.dispose();}
    curves.length=markers.length=0;
    annotations.replaceChildren();
  }
  function planState(enabled){
    el('study-plan').checked=enabled;
    if(current==='road'){
      curves[1].visible=enabled;
      const entrance=spur.findIndex(([,z])=>z<=-56.354);
      profile(enabled?[...drive.slice(0,junction),...spur.slice(0,entrance+1)]:drive);
      el('study-visit').textContent=enabled?'Walk to the parking court':'Walk to the Round Block';
    }
  }
  function open(type,plan){
    reset();current=type;
    const fields=type==='fields';
    const active=!!type;
    el('study').hidden=!active;
    overlay.visible=active;
    for(const b of document.querySelectorAll('[data-study]'))b.setAttribute('aria-pressed',String(type===b.dataset.study));
    ground.paths.contours.value=Number(active&&el('isolines').checked);
    if(!active)return;
    panel.scrollTop=0;
    if(fields){
      el('study-kind').textContent='West slope · estimated elevations';
      el('study-title').textContent='Field terraces';
      el('study-copy').textContent='The 8 m grid gives the overall slope. The steps follow visible field edges. Move across the profile to check modeled heights. Individual rises need a survey.';
      const section=Array.from({length:165},(_,i)=>[-51+i*.25,-1]);
      trace(section,gold);
      for(const x of [-49,-38,-26,-13])label('≈ '+metres(ground.elevation(x,-1)),x,-1,.46);
      profile(section);
      el('study-visit').textContent='Walk through the terraces';
    }else{
      el('study-kind').textContent='Dhital Astam Path · east approach';
      el('study-title').textContent='Road & parking';
      el('study-copy').textContent='The lane curves south of the Round Block and crosses the property line. The dashed spur leads to five proposed spaces. The drop-off leaves the pool clear. Check grades, turning room and access rights on site.';
      trace(drive,gold);trace(spur,mint,true);
      label('Dhital Astam Path',96,-27,1.15);
      label('Round Block',30.5,-46.7,11.2);
      label('Drop-off',bay.x,bay.z,.35,true);
      label('5 spaces',-10,-72,1.1,true);
      label('Pool',6,-18,3.2,true);
    }
    planState(plan);
  }
  function update(hidden){
    const visible=!!current&&!hidden;
    overlay.visible=visible;annotations.hidden=!visible;
    ground.paths.contours.value=Number(visible&&el('isolines').checked);
    if(!visible)return;
    const rect=panel.getBoundingClientRect(),w=innerWidth,h=innerHeight,boxes=[];
    for(const {point,node,proposal} of markers){
      projected.copy(point).project(camera);
      const x=(.5+.5*projected.x)*w,y=(.5-.5*projected.y)*h-15;
      const margin=current==='fields'?32:51;
      const clipped=projected.z>=1||projected.z<=-1||x<margin||x>w-margin||y<97||y>h-44;
      const blocked=(x>rect.left-margin&&x<rect.right+margin&&y>rect.top-18&&y<rect.bottom+35)
        ||(Math.abs(x-w/2)<220&&y<151)||boxes.some(([a,b])=>Math.abs(x-a)<margin*2.2&&Math.abs(y-b)<37);
      node.hidden=clipped||blocked||(proposal&&!el('study-plan').checked);
      if(!node.hidden){node.style.left=x+'px';node.style.top=y+'px';boxes.push([x,y]);}
    }
  }
  el('study-plan').onchange=()=>{onPlan(el('study-plan').checked);};
  el('study-visit').onclick=()=>onVisit(current);
  el('study-close').onclick=()=>open('');
  open('');
  return {open,update,planState,get current(){return current;}};
}

