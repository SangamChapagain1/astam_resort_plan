import * as T from '../vendor/three.module.min.js';
import {loadWorld,createGround,lightWorld} from './terrain.js';
import {center,buildSite,makeRoute,inside} from './site.js';
import {playView} from './play.js';
import {loadRealHiker} from './hiker.js';
import {createSky} from './sky.js';
import {forest} from './forest.js';
import {asset,loadMaterials} from './materials.js';
import {valleyBirds,terraceGuest} from './life.js';
import {fitPack} from './pack.js';
import {fittings,loadFittings} from './fittings.js';
import {loadLightField,illuminate} from './irradiance.js';
import {lens} from './lens.js';
import {mapDisplay} from './map.js';
import {studies} from './studies.js';

const byId=id=>document.getElementById(id);
const canvas=byId('scene');
const app=byId('app');
const modeButtons=[...document.querySelectorAll('[data-mode]')].filter(el=>el.tagName==='BUTTON');
const format=new Intl.NumberFormat('en',{maximumFractionDigits:1});
const keys=new Set(),arrowKeys={ArrowUp:'w',ArrowLeft:'a',ArrowDown:'s',ArrowRight:'d'};
const walkerStart=[-2.69,-15.48];

function savePhoto(blob,mode){
  const link=document.createElement('a');
  link.download='Astam-'+mode+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.jpg';
  link.href=URL.createObjectURL(blob);
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

function ambientSound(){
  const audio=new Audio();
  audio.loop=true;
  audio.volume=.31;
  const button=byId('audio');
  button.onclick=async()=>{
    if(audio.paused){
      if(!audio.src)audio.src=asset('birds.mp3');
      await audio.play();
    }else audio.pause();
    button.setAttribute('aria-pressed',String(!audio.paused));
    button.querySelector('use').setAttribute('href',audio.paused?'#mute':'#speaker');
  };
}

function info(world){
  const source=byId('source-text');
  source.innerHTML=`
    <p>Thulikuwa, Machhapuchhre Ward 6, Gandaki. The gold boundary follows the supplied Land polygon. Its horizontal area is about ${Math.round(world.fields.outlineArea).toLocaleString('en')} m². The original Area field reads ${world.boundary.area.toLocaleString('en')} with unconfirmed units. The Round Block, Gatehouse, Hall Extension and View Tower cross this line in the files.</p>
    <p><a href="${world.fields.url}" target="_blank" rel="noopener">NepalDTM v2.1</a> by Achyut Paudel, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. The parcel includes ${world.fields.sourceCells} stereo-derived cell centres at 8 m spacing. Their expected vertical errors range from ${world.fields.expectedErrorM[0]} to ${world.fields.expectedErrorM[2]} m. Heights reference EGM2008.</p>
    <p>The 0.5 m display mesh adds estimated terrace banks, building pads and driveway grading. The field layout was interpreted from the supplied aerial and checked against <a href="https://www.google.com/maps/@28.29413,83.90757,307m/data=!3m1!1e3" target="_blank" rel="noopener">Google Maps</a>. The wider landscape uses Copernicus GLO-30. Survey the banks and road before setting construction levels.</p>
    <p>We restored the <a href="https://www.openstreetmap.org/way/232100620" target="_blank" rel="noopener">mapped track</a> through the site and adjusted its centreline near the buildings. Part of the lane lies outside the parcel. The drop-off, parking layout and access spur are proposals. Confirm access and turning clearances on site.</p>
    <p>The parcel and footprints come from the supplied GIS layers. Exterior finishes, rooms, furniture, planting and paths are illustrative. The swing sits on a single terrace inside the proposed play area. Its exact position is a design choice.</p>
    <p>The surrounding 1.5 km square uses ${world.neighborhood.buildings.length} building outlines and nearby road and trail alignments from <a href="https://www.openstreetmap.org/#map=17/28.29370/83.90727" target="_blank" rel="noopener">OpenStreetMap</a>. Heights, roof forms, finishes and road widths are estimates. The latest building outline edit in this extract was in February 2022. The map may omit recent changes.</p>
    <p>The separate satellite layer adds ${world.neighborhood.satellite.buildings.length} likely structures from <a href="https://github.com/microsoft/GlobalMLBuildingFootprints" target="_blank" rel="noopener">Microsoft Global ML Building Footprints</a>. Nearby overlaps were removed. Image dates are unknown and some estimates may be incorrect.</p>
    <p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a> · ODbL · Microsoft CDLA Permissive 2.0 · <a id="map-data" download="astam-neighborhood.json">Map data</a></p>
    <p>Contains modified Copernicus Sentinel data (2025). Skies, surfaces, ferns and shrubs by Poly Haven. Trees by Daniel Greenheck. Walker and motion by Microsoft Rocketbox. Ambient birds by Thimras.</p>
    <p><a id="elevation-source" target="_blank" rel="noopener">Elevation source</a> · <a href="https://registry.opendata.aws/sentinel-2-l2a-cogs/" target="_blank" rel="noopener">Satellite imagery</a></p>
  `;
  byId('map-data').href=URL.createObjectURL(new Blob([JSON.stringify({...world.neighborhood,access:world.access})],{type:'application/json'}));
  byId('elevation-source').href=world.source.url;
  const attribution=document.createElement('p');
  attribution.textContent=world.source.attribution;
  source.append(attribution);
}

function setupPlan(){
  const dialog=byId('plan-view'),image=byId('plan-drawing'),zoom=byId('plan-zoom');
  const asset=document.getElementById('asset-parcel-plan.svg');
  const src=asset?URL.createObjectURL(new Blob([Uint8Array.from(atob(asset.textContent),c=>c.charCodeAt(0))],
    {type:'image/svg+xml'})):new URL('../data/parcel-plan.svg',import.meta.url).href;
  asset?.remove();
  byId('plan-save').href=src;
  image.src=src;
  function magnify(on){
    dialog.classList.toggle('magnified',on);
    zoom.textContent=on?'Fit plan':'Zoom in';
  }
  byId('plan-open').onclick=()=>{
    magnify(false);dialog.showModal();
    byId('plan-scroll').scrollTo(0,0);
  };
  byId('plan-close').onclick=()=>dialog.close();
  zoom.onclick=()=>magnify(!dialog.classList.contains('magnified'));
  image.onclick=event=>{
    const r=image.getBoundingClientRect();
    const u=(event.clientX-r.left)/r.width,v=(event.clientY-r.top)/r.height;
    zoom.onclick();
    const pad=byId('plan-scroll');
    pad.scrollTo(image.clientWidth*u-pad.clientWidth/2,image.clientHeight*v-pad.clientHeight/2);
  };
}

function contactShadow(){
  const material=new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v; void main(){float r=length(v-.5);gl_FragColor=vec4(.02,.014,.01,.69*(1.-smoothstep(.03,.49,r)));}`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(1.14,.8),material);
  mesh.rotation.x=-Math.PI/2;
  return mesh;
}

async function launch(){
  const world=await loadWorld();
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  const render=lens(renderer);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.AgXToneMapping;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.112,125000);
  byId('loading').querySelector('p').textContent='Lighting the valley';
  const [art,sky,character,guest,details,field]=await Promise.all([
    loadMaterials(renderer),createSky(T,scene,renderer,asset),loadRealHiker(T,asset('walker.glb')),
    loadRealHiker(T,asset('guest.glb')),loadFittings(),loadLightField()
  ]);
  art.fittings=fittings(details,art.images);
  const ground=createGround(scene,world.grids,art),lighting=lightWorld(scene,sky,renderer);
  const route=makeRoute(world,ground);
  const site=buildSite(scene,world,ground,route,art,lighting);
  const {groups,picks}=site;
  art.fittings.assemble(groups);
  const villas=world.zones.filter(f=>f.id===6).map((f,i)=>{
    const v=site.villas[i];
    return {feature:f,base:v.level,proposed:true,name:'Mini villa '+(i+1),floors:1,names:['Villa '+(i+1)],levelAt:()=>0,
      entry:[v.x,v.south+4.85],arrival:[v.x,v.south-.514],heading:Math.PI,
      contains:(x,z,porch)=>Math.abs(x-v.x)<3&&z>v.north&&z<v.south+(porch?.95:0),
      local:(x,z)=>[v.x-x,v.south-z],approach:4.85};
  });
  const rooms=[...site.rooms,...villas];
  const byFeature=new Map(rooms.map(r=>[r.feature,r]));
  const active=r=>groups[r.proposed?'concept':'existing'].visible;
  const currentRoom=(porch=false)=>mode==='walk'&&rooms.find(r=>active(r)&&r.contains(actor.x,actor.z,porch));
  const roomName=r=>r.name||({3:'Grandfather House',5:'Hay House',6:'Gatehouse',7:'Restaurant & Hall',services:'Pool services'})[r.id]||r.feature.name;
  fitPack(character.object,art.images.rough_linen);
  const birds=valleyBirds(scene);
  const visitTerrace=terraceGuest(scene,guest,site);
  const lamps=[new T.PointLight(0xffb669,0,3.25),new T.PointLight(0xffb669,0,3.25),new T.PointLight(0xffd691,0,4.7)];
  scene.add(...lamps);
  function localLights(){
    const cabin=mode==='walk'&&groups.concept.visible&&site.villas.find(v=>Math.abs(actor.x-v.x)<5.5&&Math.abs(actor.z-v.z)<10);
    const room=currentRoom(true);
    const sources=room?.lights?.filter(l=>l.level===room.levelAt(actor.y));
    const dist=({point:[x,y,z]})=>(actor.x-x)**2+(actor.y+1.3-y)**2+(actor.z-z)**2;
    sources?.sort((a,b)=>dist(a)-dist(b));
    // Reuse the same three lights for the closest outdoor lanterns. Path,
    // existing and proposed lights follow the visibility of their own layer.
    const outdoors=mode==='walk'&&!room&&!cabin;
    // Ease the third live light out as the fourth takes its place.
    // The baked diffuse contribution remains present throughout the room.
    const fade=(list,i,dist)=>list?.[3]?T.MathUtils.smoothstep(Math.sqrt(dist(list[3]))-Math.sqrt(dist(list[i])),0,1.18):1;
    const lit=outdoors?art.fittings.lanterns.filter(l=>l.layer.visible&&l.point.distanceToSquared(actor)<100):[];
    lit.sort((a,b)=>a.point.distanceToSquared(actor)-b.point.distanceToSquared(actor));
    for(const [i,lamp] of lamps.entries()){
      lamp.intensity=0;
      lamp.distance=i===2?4.7:3.25;
      if(sources?.[i]){
        lamp.position.set(...sources[i].point);
        lamp.distance=room.id===13?8.7:5.5;
        lamp.intensity=(sources[i].power??(room.id===13?11.4:5.67))*(golden?1.24:1)*fade(sources,i,dist);
      }else if(cabin){
        const sign=i===0?-1:1;
        lamp.position.set(cabin.x+(i===2?0:sign*1.42),cabin.level+(i===2?2.04:1.027),cabin.z+(i===2?0:-3.08));
        lamp.intensity=(i===2?6.31:2.64)*(golden?1.27:1);
      }else if(lit[i]){
        const pt=lit[i].point;
        lamp.position.copy(pt);
        lamp.distance=3.78;
        lamp.intensity=(golden?3.05:.94)*(1-T.MathUtils.smoothstep(pt.distanceTo(actor),4,10))*fade(lit,i,p=>p.point.distanceToSquared(actor));
      }
    }
  }
  byId('loading').querySelector('p').textContent='Preparing the resort';
  const canopy=await forest(scene,renderer,world,ground,site);
  const updateField=illuminate(scene,site,art,field);
  const contact=contactShadow();
  const contactAxis=new T.Vector3(0,0,1),contactNormal=new T.Vector3();
  const contactAnchor=new T.Vector3(Infinity,Infinity,Infinity);
  function placeShadow(){
    if(!contact.visible||contactAnchor.distanceToSquared(actor)<.0001)return;
    contactAnchor.copy(actor);
    contact.position.copy(actor);contact.position.y+=.033;
    // Tilt the soft contact shadow with the terrace, clamping at stair edges.
    const {x,y,z}=actor;
    const slope=(a,b)=>T.MathUtils.clamp(a-b,-.25,.25);
    contactNormal.set(slope(site.walkFloor(x-.18,z,y),site.walkFloor(x+.18,z,y)),.36,
      slope(site.walkFloor(x,z-.18,y),site.walkFloor(x,z+.18,y))).normalize();
    contact.quaternion.setFromUnitVectors(contactAxis,contactNormal);
  }
  scene.add(character.object,contact);
  const mapFrame=mapDisplay(world,ground,groups,route,rooms,site.neighborhood.estimates);
  info(world);
  setupPlan();
  ambientSound();

  const mouse=new T.Vector2(),picker=new T.Raycaster();
  const cameraGoal=new T.Vector3(),look=new T.Vector3(),lookGoal=new T.Vector3();
  const actor=new T.Vector3(),target=new T.Vector3(),worldPos=new T.Vector3();
  const compact=()=>canvas.clientWidth<620;
  const rows=new Map();
  let mode='walk',firstPerson=false,selected=null,drag=null,touring=false,nextNode=1,golden=false;
  let yaw=.25,pitch=.89,distance=211,heading=Math.PI-.306,velocity=0,orbitOffset=0,walkPitch=.102,followDistance=3.86;
  let lastMap=0,hintTimer,photo=false;
  function at(x,z){
    actor.set(x,site.walkFloor(x,z),z);
    velocity=0;
  }
  at(...walkerStart);
  const study=studies(scene,camera,ground,world,type=>{
    if(type==='fields'){
      showMode('walk');
      at(-35,13);heading=Math.PI+.45;orbitOffset=0;walkPitch=.125;
      if(firstPerson)changePerspective();
      cameraFrame(0);
    }else if(groups.concept.visible)visit(picks.find(p=>p.userData.feature===world.zones.find(f=>f.id===1)));
    else visit(picks.find(p=>p.userData.feature===world.buildings.find(f=>f.id===13)));
  },enabled=>{
    byId('concept').checked=enabled;
    byId('concept').dispatchEvent(new Event('change'));
  });

  function panel(id,show){
    byId(id).hidden=!show;
    byId(id==='site-panel'?'places':'help').setAttribute('aria-expanded',String(show));
  }
  function closePanels(){
    panel('site-panel',false);
    panel('info-panel',false);
  }
  function togglePanel(id){
    study.open('');
    const show=byId(id).hidden;
    select(null);
    closePanels();
    panel(id,show);
  }
  function clean(){
    const active=app.classList.toggle('clean');
    byId('restore').hidden=!active;
    closePanels();
  }
  function changePerspective(){
    if(mode!=='walk')return;
    firstPerson=!firstPerson;
    const button=byId('pov'),label=firstPerson?'Third person':'First person';
    button.title=label+' (V)';
    button.setAttribute('aria-label',label);
    button.setAttribute('aria-pressed',String(firstPerson));
    button.querySelector('use').setAttribute('href',firstPerson?'#walk-icon':'#eye');
    cameraFrame(0);
  }
  function instructions(){
    const controls=byId('controls');
    controls.innerHTML=mode==='walk'
      ? '<span><kbd>W A S D</kbd> Walk</span><span><kbd>Shift</kbd> Jog</span><span>Drag to look</span>'
      : '<span>Drag to orbit</span><span>Scroll to zoom</span><span>Click to inspect</span>';
    controls.classList.remove('dim');
    clearTimeout(hintTimer);
    hintTimer=setTimeout(()=>controls.classList.add('dim'),9000);
  }
  function resize(){
    const {clientWidth:w,clientHeight:h}=canvas;
    // Extra coverage for fine railings at 1×. Keep a pixel budget on large screens.
    const density=devicePixelRatio>1?Math.min(devicePixelRatio,2):1.25;
    renderer.setPixelRatio(Math.min(density,Math.max(.75,Math.sqrt(2950000/(w*h)))));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.fov=mode==='walk'?(w<700?64:54):(w<700?56:48);
    camera.near=mode==='walk'?.112:mode==='site'?.64:28;
    camera.updateProjectionMatrix();
  }
  function showMode(next){
    study.open('');
    mode=next;
    byId('site-links').hidden=mode!=='site';
    app.dataset.mode=mode;
    modeButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===mode)));
    byId('touch').hidden=byId('pov').hidden=mode!=='walk';
    const label=mode==='walk'?'Open site view':'Return to walk';
    byId('map-switch').setAttribute('aria-label',label);
    byId('map-switch').title=label;
    groups.boundary.visible=mode==='site';
    instructions();closePanels();keys.clear();select(null);
    if(mode!=='walk')stopTour();
    velocity=0;
    scene.fog.density=mode==='region'?.000038:mode==='walk'?.00082:.00046;
    if(mode==='site'){
      yaw=.19;pitch=1.025;distance=compact()?335:270;
      target.set(-1,ground.floor(-1,0)-1.8,0);
    }else if(mode==='region'){
      yaw=.09;pitch=.47;distance=compact()?33000:29800;
      target.set(-950,500,-9950);
    }
    resize();
  }

  function select(object){
    selected=object;
    const f=object?.userData.feature;
    const concept=object?.userData.kind==='Concept';
    byId('inspect').hidden=!object;
    byId('scene-label').hidden=true;
    for(const [feature,button] of rows)button.setAttribute('aria-pressed',String(f===feature));
    if(!object)return;
    study.open('');
    const parts=concept?world.zones.filter(p=>p.id===f.id&&!p.name.startsWith('Pool water')):[];
    const room=byFeature.get(f);
    byId('inside').hidden=!room;
    byId('visit').textContent=room?'At the door':'Walk here';
    byId('feature-kind').textContent=object.userData.kind;
    byId('feature-name').textContent=room?roomName(room):f.name;
    byId('feature-detail').textContent=parts.length>1
      ? `${parts.length} areas · ${format.format(parts.reduce((n,p)=>n+p.area,0))} m² total`
      : concept?`${format.format(f.area)} m² · ${f.spanE} × ${f.spanN} m listed`
      : `${f.type} · Area field ${format.format(f.area)}`;
    const [px,pz]=center(f.ring);
    byId('feature-detail').textContent+=' · Ground ≈ '+Math.round(ground.elevation(px,pz)).toLocaleString('en')+' m';
    if(!concept&&world.fields.crossings[f.name])byId('feature-detail').textContent+=' · Crosses supplied boundary';
    byId('scene-label').textContent=room?roomName(room):f.name;
  }
  function stopTour(){
    touring=false;
    byId('tour').querySelector('span').textContent='Guided walk';
    byId('tour').querySelector('use').setAttribute('href','#tour-icon');
    byId('tour').setAttribute('aria-label','Guided walk');
  }
  function toggleTour(){
    if(touring){stopTour();return;}
    showMode('walk');
    groups.trail.visible=byId('trail').checked=true;
    at(...route.path[0]);
    heading=Math.atan2(route.path[1][0]-actor.x,route.path[1][1]-actor.z);
    orbitOffset=0;nextNode=1;touring=true;
    byId('tour').querySelector('span').textContent='Stop walk';
    byId('tour').querySelector('use').setAttribute('href','#stop');
    byId('tour').setAttribute('aria-label','Stop guided walk');
    walkPitch=.14;
    cameraFrame(0);
  }
  function visit(object,enter=false){
    const f=object.userData.feature;
    const [x,z]=center(f.ring);
    stopTour();showMode('walk');
    const room=byFeature.get(f);
    if(room){
      at(...(enter?room.arrival:room.entry));
      heading=room.heading;
    }else if(f.status&&f.id===4){
      at(...walkerStart);
      heading=Math.PI-.306;
    }else if(f.status&&f.id===2&&f.part===2){
      at(-35,13);
      heading=Math.PI;
    }else if(f.status){
      const spot={1:[-13,-57],2:[-13,-75],3:playView.position,5:[-25,29.8],7:[-12.9,-13.8],8:[-6.8,83.8]}[f.id];
      at(...spot);
      const [toX,toZ]=f.id===3?playView.target:[f.id===5?-29.35:x,z];
      heading=Math.atan2(toX-actor.x,toZ-actor.z);
      if(f.id===3)heading+=compact()?.212:.175;
    }else{
      const view=route.nearest([x,z+Math.max(6,Math.sqrt(f.area)*.85)]);
      at(view.x,view.z);
      heading=Math.atan2(x-actor.x,z-actor.z);
    }
    orbitOffset=0;
    walkPitch=room?(enter?(room.id===13?-.056:.095):-.028):.102;
    if(room?.proposed&&f.id===6&&enter)walkPitch=.024;
    if(f.status&&f.id===3)walkPitch=.267;
    if(room?.id===9&&!enter)walkPitch=.124;
    if(room&&!enter&&room.floors>1)walkPitch=room.id===13?-.229:-.139;
    if(enter&&room?.id===7)heading+=.106;
    followDistance=room?(room.id===13?5.6:room.floors>1?4.55:3.75):3.86;
    if(compact()&&!enter&&(room||f.status&&f.id===3))followDistance+=1.86;
    cameraFrame(0);
    updateDoor();
  }
  function placeButton(list,feature,title,detail){
    const button=document.createElement('button');
    button.textContent=title;
    button.setAttribute('aria-label',title);
    if(detail){
      const small=document.createElement('small');
      small.textContent=detail;button.append(small);
    }
    button.setAttribute('aria-pressed','false');
    button.onclick=()=>{
      const layer=feature.status?'concept':'existing';
      groups[layer].visible=byId(layer).checked=true;
      const place=picks.find(p=>p.userData.feature===feature);
      if(mode==='walk')visit(place);
      else{
        showMode('site');select(place);
        target.copy(place.userData.anchor);
        pitch=.68;distance=compact()?71:58;
      }
    };
    if(!rows.has(feature))rows.set(feature,button);
    byId(list).append(button);
  }
  const order=[13,7,9,8,11,undefined,3,14,2,10,'services',6,4,5];
  for(const r of [...rooms].sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id))){
    placeButton('buildings-list',r.feature,roomName(r),r.floors>1?r.floors+' floors':r.proposed?'Proposed':'');
  }
  const seen=new Set();
  for(const zone of world.zones){
    if(!seen.has(zone.id))placeButton('stops',zone,zone.name);
    seen.add(zone.id);
  }
  function destinationTab(buildings){
    byId('buildings-list').hidden=!buildings;
    byId('stops').hidden=buildings;
    byId('buildings-tab').setAttribute('aria-pressed',String(buildings));
    byId('proposals-tab').setAttribute('aria-pressed',String(!buildings));
    byId('site-panel').scrollTop=0;
  }
  byId('buildings-tab').onclick=()=>destinationTab(true);
  byId('proposals-tab').onclick=()=>destinationTab(false);
  byId('village-view').onclick=()=>{
    showMode('site');
    byId('neighborhood').checked=groups.neighborhood.visible=true;
    byId('satellite').disabled=false;
    yaw=.64;pitch=.399;distance=compact()?365:251;
    target.set(54,-9,-17);
    cameraFrame(0);
  };
  function studyView(name){
    if(study.current===name){study.open('');return;}
    showMode('site');
    const fields=name==='fields';
    if(!fields){
      byId('neighborhood').checked=groups.neighborhood.visible=true;
      byId('satellite').disabled=false;
      byId('concept').checked=groups.concept.visible=true;
      byId('existing').checked=groups.existing.visible=true;
      if(site.blocked(actor.x,actor.z,actor.y))at(...walkerStart);
      actor.y=site.walkFloor(actor.x,actor.z,actor.y);
    }
    const mobile=canvas.clientWidth<=740;
    yaw=fields?-.82:-.12;pitch=fields?.61:1.18;
    distance=fields?(mobile?117:95):(mobile?190:137);
    const x=fields?(mobile?-25:-28):(mobile?40:24),z=fields?(mobile?3:-20):(mobile?-23:-45);
    target.set(x,fields?ground.floor(-34,0)+1:ground.floor(26,-44)+2,z);
    study.open(name,groups.concept.visible);cameraFrame(0);
  }
  for(const button of document.querySelectorAll('[data-study]'))button.onclick=()=>studyView(button.dataset.study);
  function doorTarget(){
    if(mode!=='walk'||touring)return null;
    const r=currentRoom();
    if(r)return {room:r,indoors:true};
    for(const room of rooms){
      if(!active(room))continue;
      const [u,d]=room.local(actor.x,actor.z);
      if(Math.abs(u)<1.95&&d<.05&&d>=-room.approach-1.05)return {room,indoors:false};
    }
    return null;
  }
  function updateDoor(){
    const target=doorTarget();
    byId('room-nav').hidden=!target;
    if(!target)return;
    const {room,indoors}=target;
    const label=indoors?'Exit':'Enter '+roomName(room);
    const floor=room.levelAt(actor.y);
    const next=(floor+1)%room.floors;
    const nextLabel=next===0?'Ground floor':room.floors===2?'Upstairs':'Floor '+(next+1);
    const buttons=byId('room-nav').querySelectorAll('span');
    if(buttons[0].textContent!==label)buttons[0].textContent=label;
    if(buttons[1].textContent!==nextLabel)buttons[1].textContent=nextLabel;
    byId('floor').hidden=!indoors||room.floors===1;
  }
  function useDoor(){
    const t=doorTarget();if(!t)return;
    const place=picks.find(p=>p.userData.feature===t.room.feature);
    visit(place,!t.indoors);
    if(t.indoors){heading+=Math.PI;walkPitch=.087;cameraFrame(0);}
    updateDoor();
  }
  function changeFloor(){
    const room=currentRoom();
    if(!room||room.floors<2)return;
    const k=(room.levelAt(actor.y)+1)%room.floors;
    // Land on the open floor beyond the guardrail, facing the room.
    const [u,d,turn]=room.landing;
    const [x,z]=room.point(u,d);
    actor.set(x,room.base+3.1*k,z);
    velocity=orbitOffset=0;heading=room.heading+turn;walkPitch=.08;
    closePanels();select(null);keys.clear();cameraFrame(0);updateDoor();
  }
  byId('floor').onclick=changeFloor;
  byId('door').onclick=useDoor;
  byId('visit').onclick=()=>{if(selected)visit(selected);};
  byId('inside').onclick=()=>{if(selected)visit(selected,true);};
  byId('clear').onclick=()=>select(null);
  byId('tour').onclick=toggleTour;
  byId('places').onclick=()=>togglePanel('site-panel');
  byId('help').onclick=()=>togglePanel('info-panel');
  byId('close-info').onclick=byId('close-sheet').onclick=closePanels;
  byId('cinema').onclick=byId('restore').onclick=clean;
  byId('pov').onclick=changePerspective;
  byId('photo').onclick=()=>{photo=true;};
  byId('map-switch').onclick=()=>showMode(mode==='walk'?'site':'walk');
  for(const button of modeButtons)button.onclick=()=>showMode(button.dataset.mode);
  for(const name of ['existing','concept','trail','neighborhood']){
    byId(name).onchange=e=>{
      groups[name].visible=e.target.checked;
      if(name==='neighborhood')byId('satellite').disabled=!e.target.checked;
      if(name==='concept')study.planState(e.target.checked);
      if(selected?.parent===groups[name]&&!e.target.checked)select(null);
      if(site.blocked(actor.x,actor.z,actor.y)){
        const nearest=route.nearest([actor.x,actor.z]);
        at(nearest.x,nearest.z);
      }
      actor.y=site.walkFloor(actor.x,actor.z,actor.y);
    };
  }
  byId('satellite').onchange=e=>{
    site.neighborhood.estimates.visible=e.target.checked;
    if(site.neighborhood.blocked(actor.x,actor.z))at(...walkerStart);
  };
  byId('light').onclick=e=>{
    golden=!golden;
    lighting.setLight(golden);
    art.villageGlass.emissiveIntensity=golden?.62:0;
    ground.paths.warmth.value=Number(golden);
    const button=e.currentTarget;
    button.setAttribute('aria-pressed',String(golden));
    const label=golden?'Daylight':'Golden hour';
    button.title=label;
    button.setAttribute('aria-label',label);
    button.querySelector('use').setAttribute('href',golden?'#sunset':'#sun');
  };

  function move(key){
    if(key!=='shift'&&touring)stopTour();
    if((key==='w'||key==='s'||(key==='a'||key==='d')&&currentRoom(true))&&orbitOffset){heading+=orbitOffset;orbitOffset=0;}
    keys.add(key);
  }
  addEventListener('keydown',e=>{
    const key=arrowKeys[e.key]??e.key.toLowerCase();
    if(e.ctrlKey||e.metaKey||e.altKey||byId('plan-view').open)return;
    if(key==='escape'){
      if(app.classList.contains('clean'))clean();
      closePanels();select(null);study.open('');stopTour();return;
    }
    if(key==='e'&&!e.repeat)useDoor();
    if(key==='r'&&!e.repeat)changeFloor();
    if(key==='v'&&!e.repeat)changePerspective();
    if(key==='h'&&!e.repeat)clean();
    if(key==='p'&&!e.repeat)photo=true;
    if(mode!=='walk'||!['w','a','s','d','shift'].includes(key))return;
    e.preventDefault();
    move(key);
  });
  addEventListener('keyup',e=>keys.delete(arrowKeys[e.key]??e.key.toLowerCase()));
  addEventListener('blur',()=>keys.clear());
  document.addEventListener('visibilitychange',()=>keys.clear());
  for(const button of document.querySelectorAll('[data-key]')){
    button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);move(button.dataset.key);};
    button.onlostpointercapture=()=>keys.delete(button.dataset.key);
  }

  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    closePanels();
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};
  };
  canvas.onpointermove=e=>{
    if(!drag)return;
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true;
    if(!drag.moved)return;
    const dx=e.clientX-drag.lastX,dy=e.clientY-drag.lastY;
    drag.lastX=e.clientX;drag.lastY=e.clientY;
    if(mode==='walk'){
      if(!touring&&(keys.has('w')||keys.has('s')||currentRoom(true)||firstPerson))heading-=dx*.006;
      else orbitOffset-=dx*.006;
      walkPitch=T.MathUtils.clamp(walkPitch+dy*.0045,-.65,1.09);
    }else{
      yaw-=dx*.006;
      pitch=T.MathUtils.clamp(pitch+dy*.005,.17,1.48);
    }
  };
  canvas.onpointerup=e=>{
    if(drag&&!drag.moved&&mode!=='region'&&!app.classList.contains('clean')){
      const box=canvas.getBoundingClientRect();
      mouse.set(2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height);
      picker.setFromCamera(mouse,camera);
      const hit=picker.intersectObjects(picks.filter(p=>p.parent.visible),true)[0];
      let object=hit?.object;
      while(object&&!object.userData.feature)object=object.parent;
      select(object?.userData.feature===currentRoom()?.feature?null:object??null);
    }
    drag=null;
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const factor=Math.exp(T.MathUtils.clamp(e.deltaY,-140,140)*.002);
    if(mode==='walk')followDistance=T.MathUtils.clamp(followDistance*factor,2.3,9);
    else if(mode==='site')distance=T.MathUtils.clamp(distance*factor,20,1020);
    else distance=T.MathUtils.clamp(distance*factor,5000,46000);
  },{passive:false});

  function updateActor(dt){
    if(mode!=='walk')return 0;
    if(touring){
      const p=route.path[nextNode];
      if(p){
        const dx=p[0]-actor.x,dz=p[1]-actor.z;
        const step=1.77*dt,d=Math.hypot(dx,dz);
        if(d<=step){actor.x=p[0];actor.z=p[1];nextNode++;}
        else{actor.x+=dx/d*step;actor.z+=dz/d*step;}
        const ahead=route.path[nextNode]??p;
        const a=Math.atan2(ahead[0]-actor.x,ahead[1]-actor.z);
        const delta=Math.atan2(Math.sin(a-heading),Math.cos(a-heading));
        heading+=delta*Math.min(1,dt*6);
        actor.y=site.walkFloor(actor.x,actor.z,actor.y);
        return 1.77;
      }
      stopTour();
    }
    heading+=((keys.has('a')?1:0)-(keys.has('d')?1:0))*dt*1.88;
    if(keys.has('a')||keys.has('d'))orbitOffset=T.MathUtils.damp(orbitOffset,0,4,dt);
    const drive=(keys.has('w')?1:0)-(keys.has('s')?1:0);
    velocity=T.MathUtils.damp(velocity,drive*(keys.has('shift')?3.9:1.73),9,dt);
    if(Math.abs(velocity)<.001)return 0;
    const dx=Math.sin(heading)*velocity*dt,dz=Math.cos(heading)*velocity*dt;
    const grid=ground.walkGrid;
    function advance(x,z){
      if(x<=grid.minX+2||x>=grid.maxX-2||z<=grid.minZ+2||z>=grid.maxZ-2||site.blocked(x,z,actor.y))return false;
      const y=site.walkFloor(x,z,actor.y);
      if(Math.abs(y-actor.y)>.24)return false;
      actor.set(x,y,z);
      return true;
    }
    const x=actor.x,z=actor.z;
    const n=Math.ceil(Math.hypot(dx,dz)/.065);
    for(let i=0;i<n;i++){
      const u=actor.x+dx/n,v=actor.z+dz/n;
      if(!advance(u,v)&&!advance(u,actor.z))advance(actor.x,v);
    }
    return Math.hypot(actor.x-x,actor.z-z)/dt;
  }

  const walls=[...world.buildings.filter(f=>f.id!==12),...world.zones.filter(f=>[6,7].includes(f.id))];
  function cameraFrame(dt){
    if(mode==='walk'){
      const room=currentRoom(true),inSuite=!!room;
      const villa=room?.proposed&&room.feature.id===6;
      // Match the fitted bedroom camera on a 16:10 screen, widening on phones.
      const villaLens=T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(.776/camera.aspect)),51.7,78);
      const fov=villa?villaLens:inSuite?(compact()?76:65):(canvas.clientWidth<700?64:54);
      if(camera.fov!==fov){
        camera.fov=fov;camera.near=inSuite?.052:.112;camera.updateProjectionMatrix();
      }
      const eyes=firstPerson||inSuite;
      if(byId('pov').hidden!==inSuite)byId('pov').hidden=inSuite;
      const a=heading+orbitOffset,dx=Math.sin(a),dz=Math.cos(a);
      const side=eyes?0:Math.min(.84,camera.aspect*.59);
      const follow=eyes?0:followDistance*Math.cos(walkPitch);
      const x=-dx*follow-dz*side,z=-dz*follow+dx*side;
      let fraction=1;
      if(!eyes){
        for(let j=1;j<=12;j++){
          const u=actor.x+x*j/12,v=actor.z+z*j/12;
          if(walls.some(f=>(f.status?groups.concept.visible:groups.existing.visible)&&inside(u,v,f.ring))){
            fraction=Math.max(.06,(j-2)/12);
            break;
          }
        }
      }
      cameraGoal.set(actor.x+x*fraction,actor.y+(eyes?(villa?1.395:1.65):1.54+Math.sin(walkPitch)*followDistance*fraction),actor.z+z*fraction);
      cameraGoal.y=Math.max(cameraGoal.y,site.walkFloor(cameraGoal.x,cameraGoal.z,actor.y)+.56);
      lookGoal.set(cameraGoal.x+dx*6,cameraGoal.y-6*Math.tan(walkPitch),cameraGoal.z+dz*6);
      character.object.visible=contact.visible=!eyes&&fraction>.24;
    }else{
      lookGoal.copy(target);
      const horizontal=distance*Math.cos(pitch);
      cameraGoal.set(target.x+horizontal*Math.sin(yaw),target.y+distance*Math.sin(pitch),target.z+horizontal*Math.cos(yaw));
      cameraGoal.y=Math.max(cameraGoal.y,ground.floor(cameraGoal.x,cameraGoal.z)+2.5);
      character.object.visible=contact.visible=mode==='site';
    }
    const entering=mode==='walk'&&!character.object.visible&&camera.position.distanceToSquared(cameraGoal)>1.5;
    const weight=dt&&!entering?1-Math.exp(-dt*(mode==='walk'?9:5)):1;
    camera.position.lerp(cameraGoal,weight);
    look.lerp(lookGoal,weight);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }

  function positionLabel(){
    const label=byId('scene-label');
    if(!selected&&mode!=='region'){label.hidden=true;return;}
    if(mode==='region'){
      worldPos.set(0,4,0);
      label.textContent='Astam Resort';
    }else worldPos.copy(selected.userData.anchor);
    worldPos.project(camera);
    label.hidden=worldPos.z>=1||Math.abs(worldPos.x)>.86||Math.abs(worldPos.y)>.94;
    label.style.left=(.5+worldPos.x*.5)*100+'%';
    label.style.top=(.5-worldPos.y*.5)*100+'%';
  }
  addEventListener('resize',resize);
  showMode('walk');cameraFrame(0);
  function openView(){
    const hash=location.hash;
    if(hash==='#terraces'||hash==='#parking'){
      const name=hash==='#terraces'?'fields':'road';
      if(study.current!==name)studyView(name);
    }else if(['#pool','#play','#round','#villa','#cottage','#suite','#lobby'].includes(hash)){
      const enter=hash==='#suite'||hash==='#lobby';
      const f=hash==='#pool'?world.zones.find(f=>f.id===4):hash==='#play'?world.zones.find(f=>f.id===3):
        (hash==='#villa'||hash==='#suite')?villas[0].feature:
        world.buildings.find(f=>f.id===(hash==='#cottage'?9:13));
      groups[f.status?'concept':'existing'].visible=byId(f.status?'concept':'existing').checked=true;
      visit(picks.find(p=>p.userData.feature===f),enter);
      if(hash==='#lobby'){
        const round=byFeature.get(f);
        at(...round.point(.9,7.32));walkPitch=-.152;cameraFrame(0);
      }
    }else if(hash==='#plan'){
      showMode('site');cameraFrame(0);byId('plan-open').click();
    }else if(hash==='#site')showMode('site');
    else if(hash==='#walk')showMode('walk');
  }
  openView();
  addEventListener('hashchange',openView);
  let previous=performance.now(),elapsed=0;
  renderer.setAnimationLoop(time=>{
    const dt=Math.min(Math.max((time-previous)/1000,.001),.085);
    previous=time;elapsed+=dt;
    const speed=updateActor(dt);
    character.object.position.copy(actor);
    character.object.rotation.y=heading;
    if(mode!=='region')character.update(elapsed,speed*2.23694,dt);
    cameraFrame(dt);placeShadow();positionLabel();study.update(app.classList.contains('clean'));
    if(time-lastMap>115){
      mapFrame(actor,mode,heading+orbitOffset,selected,currentRoom(),doorTarget()?.room);
      updateDoor();lastMap=time;
    }
    lighting.update(actor,mode,!!currentRoom(true),dt);
    birds(elapsed,mode);
    visitTerrace(dt,elapsed,mode,actor);
    if(groups.concept.visible&&mode!=='region')site.play.update(elapsed);
    art.fittings.update(camera.position,golden);
    localLights();
    ground.paths.visible.value=Number(groups.trail.visible);
    ground.paths.proposals.value=Number(groups.concept.visible);
    ground.paths.village.value=Number(groups.neighborhood.visible);
    byId('credit').hidden=!groups.neighborhood.visible;
    canopy(elapsed,camera,mode);
    updateField(renderer,camera,currentRoom(),actor,elapsed,golden);
    site.pool.render(renderer,scene,camera,elapsed,golden,mode);
    render(scene,camera,golden,lighting.direction,mode);
    if(photo){
      photo=false;
      const view=mode;
      canvas.toBlob(blob=>{if(blob)savePhoto(blob,view);},'image/jpeg',.965);
    }
    byId('loading').hidden=true;
  });
}

launch().catch(error=>{
  console.error(error);
  byId('loading').classList.add('error');
  byId('loading').querySelector('p').textContent='Unable to load Astam. '+error.message;
});
