import * as T from '../vendor/three.module.min.js';
import {horizontalMirror} from './water.js';
import {asset} from './materials.js';

// Lay out the horizontal surfaces in one texture at 4 cm per pixel.
// Each floor gets a separate rect, even where its footprint overlaps the
// storey below. The offline solver and vertex UVs share this layout.
export function floorSheets(site){
  const surfaces=[];
  for(const obj of site.picks){
    const feature=obj.userData.feature;
    const room=site.rooms.find(r=>r.feature===feature);
    const villa=feature.status&&feature.id===6?site.villas[feature.part-1]:null;
    const pool=feature.status&&feature.id===4&&feature.part===1;
    if(!room&&!villa&&!pool)continue;
    const base=pool?site.level:villa?villa.level:room.base;
    const xs=feature.ring.map(p=>p[0]),zs=feature.ring.map(p=>p[1]);
    const x=Math.min(...xs)-1,z=Math.min(...zs)-1;
    const w=Math.ceil((Math.max(...xs)+1-x)*25);
    const h=Math.ceil((Math.max(...zs)+1-z)*25);
    for(let k=0;k<(room?.floors??1);k++)surfaces.push({obj,x,y:base+k*3.1,z,w,h});
  }
  const width=2048;
  let col=0,row=0,last=0;
  for(const s of surfaces.sort((a,b)=>b.h-a.h)){
    if(col+s.w>width){col=0;row=last;}
    s.u=col;s.v=row;col+=s.w+2;last=Math.max(last,row+s.h+2);
  }
  return {surfaces,width,height:last};
}

// Two metre bricks with a shared sample on each boundary. Only occupied
// bricks are present, so the texture covers buildings at very different
// altitudes without storing a quarter-metre grid over the whole valley.
export function decodeField(buffer){
  const [tag,x,y,z,w,h,d,edge]=new Uint32Array(buffer,0,8);
  const bytes=4*x*y*z;
  const end=32+bytes+4*w*h*d;
  if(tag!==0x41535432||x!==64||y!==18||z!==96||edge!==9||
      [w,h,d].some(n=>!n||n>256||n%edge)||buffer.byteLength<end+12)
    throw new Error('Unexpected Astam light volume dimensions');
  const [width,height,count]=new Uint32Array(buffer,end,3);
  if(width!==2048||height===0||height>4096||buffer.byteLength!==end+12+2*width*height)
    throw new Error('Unexpected floor atlas dimensions');
  const contacts=new T.DataTexture(new Uint8Array(buffer,end+12),width,height,T.RGFormat);
  contacts.generateMipmaps=true;
  contacts.magFilter=T.LinearFilter;
  contacts.minFilter=T.LinearMipmapLinearFilter;
  contacts.needsUpdate=true;
  const volume=(data,a,b,c,filter)=>{
    const texture=new T.Data3DTexture(data,a,b,c);
    texture.minFilter=texture.magFilter=filter;
    texture.needsUpdate=true;
    return texture;
  };
  return {
    index:volume(new Uint8Array(buffer,32,bytes),x,y,z,T.NearestFilter),
    field:volume(new Uint8Array(buffer,32+bytes,4*w*h*d),w,h,d,T.LinearFilter),
    contacts,count
  };
}

export async function loadLightField(){
  try{
    const file=await fetch(asset('illumination.bin'));
    if(!file.ok)throw new Error('Lighting file unavailable');
    const raw=file.body.pipeThrough(new DecompressionStream('gzip'));
    return decodeField(await new Response(raw).arrayBuffer());
  }catch(error){
    console.warn('Falling back to live sky and lamps.',error);
    return null;
  }
}

const lookup=`
  varying vec3 resortPoint;
  uniform highp sampler3D resortIndex;
  uniform highp sampler3D resortField;
  uniform vec3 lightLayers;
  vec4 indirectAt(vec3 point){
    vec3 tile=(point+vec3(64.,16.,96.))*.5;
    vec4 openSky=vec4(1.,.21,.29,0.);
    if(any(lessThan(tile,vec3(0.)))||any(greaterThanEqual(tile,vec3(64.,18.,96.))))return openSky;
    vec4 code=floor(texelFetch(resortIndex,ivec3(tile),0)*255.+.5);
    int layers=int(code.a)&3;
    if(code.a<.5||(layers==1&&lightLayers.x<.5)||(layers==2&&lightLayers.y<.5))return openSky;
    vec3 atlas=(code.rgb*9.+fract(tile)*8.+.5)/vec3(textureSize(resortField,0));
    return textureLod(resortField,atlas,0.);
  }
`;

// Keep the moving sun, BRDF and specular highlights separate from the
// diffuse bounce. Sampling towards the face normal prevents light leaking
// from the other side of a wall or from beneath an elevated floor.
const shade=`
  vec3 faceWorld=normalize(transpose(mat3(viewMatrix))*normal);
  vec4 energy=indirectAt(resortPoint+faceWorld*.165);
  float daylight=smoothstep(.035,.93,energy.r);
  float tight=smoothstep(.22,.63,energy.g);
  float lamplight=energy.a*energy.a;
  float evening=lightLayers.z;
  #ifdef ASTAM_MEADOW
    float indirect=mix(.36,1.,smoothstep(.11,.82,energy.r))*(1.-.54*tight);
    reflectedLight.indirectDiffuse*=indirect;
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.72,.405,.14)*lamplight*(.38+evening*.78);
  #else
    float indirect=mix(.51,1.,daylight)*(1.-.66*tight);
    reflectedLight.indirectDiffuse*=mix(vec3(1.14,.907,.742),vec3(1.),daylight)*indirect;
    reflectedLight.indirectSpecular*=mix(.4,1.,daylight)*(1.-.63*tight);
    vec3 bounced=vec3(1.,.755,.525)*energy.b*(.53-.18*evening)*(1.-daylight);
    bounced+=vec3(1.,.535,.202)*lamplight*(.72+.51*evening);
    reflectedLight.indirectDiffuse+=diffuseColor.rgb*bounced*(1.-.74*tight);
  #endif
`;

// Store the correct floor UVs on the static floors only. A counter or a
// soffit can share the surface finish, so also check the height per pixel.
function bindFloors(site,art,volume){
  const {width,height,surfaces}=floorSheets(site);
  const variants=new Map(),rooms=new Map();
  if(volume.count!==surfaces.length||height!==volume.contacts.image.height){
    console.warn('Floor layout changed. Run node tools/bake.mjs to update the light field.');
    return new Set();
  }
  for(const s of surfaces){
    if(!rooms.has(s.obj))rooms.set(s.obj,[]);
    rooms.get(s.obj).push(s);
  }
  for(const [obj,floors] of rooms){
    for(const mesh of obj.children){
      const m=mesh.material;
      if(m!==art.deck&&m!==art.tile)continue;
      if(!variants.has(m)){
        const copy=m.clone();
        copy.onBeforeCompile=m.onBeforeCompile;
        variants.set(m,copy);
      }
      const position=mesh.geometry.attributes.position;
      const address=new T.BufferAttribute(new Float32Array(position.count*3),3);
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        const s=floors.reduce((a,b)=>Math.abs(a.y-y)<Math.abs(b.y-y)?a:b);
        address.setXYZ(i,(s.u+(x-s.x)*25)/width,(s.v+(z-s.z)*25)/height,s.y);
      }
      mesh.geometry.setAttribute('floorAddress',address);
      mesh.material=variants.get(m);
    }
  }
  return new Set(variants.values());
}

const floorShade=`
  vec2 floorEnergy=texture2D(closeShadow,vFloor.xy).rg;
  float atFloor=(1.-smoothstep(.026,.087,abs(resortPoint.y-vFloor.z)))*smoothstep(.54,.84,faceWorld.y);
  float chairShade=pow(1.-min(floorEnergy.r,.965),2.79);
  float support=mix(1.,.094+.906*chairShade,atFloor);
  reflectedLight.directDiffuse*=mix(1.,support,.42);
  reflectedLight.directSpecular*=mix(1.,support,.68);
  reflectedLight.indirectDiffuse*=support*mix(1.,.63+smoothstep(.018,.59,floorEnergy.g)*.42,atFloor);
  reflectedLight.indirectSpecular*=support*mix(1.,.52+floorEnergy.g,atFloor);
  if(atFloor>.01&&abs(mirrorHeight-vFloor.z)<.03){
    vec4 proj=floorMirror*vec4(resortPoint,1.);
    vec2 uv=proj.xy/proj.w*.5+.5;
    vec2 edge=min(uv,1.-uv);
    float fade=smoothstep(0.,.061,min(edge.x,edge.y));
    vec3 view=normalize(cameraPosition-resortPoint);
    float fresnel=.049+.269*pow(1.-max(view.y,0.),3.);
    vec2 grain=faceWorld.xz*.053;
    vec3 reflection=textureLod(floorRadiance,clamp(uv+grain,.003,.997),1.14+roughnessFactor*5.42).rgb;
    float strength=fresnel*fade*atFloor*support;
    reflectedLight.indirectSpecular+=min(reflection,vec3(2.25))*strength*vec3(.95,.864,.776);
  }
`;

export function illuminate(scene,site,art,volume){
  if(!volume)return ()=>{};
  const {groups}=site;
  const floors=bindFloors(site,art,volume);
  const target=new T.WebGLRenderTarget(384,240,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const mirror=horizontalMirror(target);
  const extra={floorRadiance:{value:null},floorMirror:{value:mirror.matrix},mirrorHeight:{value:-1000},closeShadow:{value:volume.contacts}};
  const layers=new T.Vector3(1,1,0);
  const uniforms={resortField:{value:volume.field},resortIndex:{value:volume.index},lightLayers:{value:layers}};
  const processed=new Set();
  function apply(material,terrain=false){
    if(!material||processed.has(material)||material.transparent||
       !(material.isMeshStandardMaterial||material.isMeshLambertMaterial))return;
    processed.add(material);
    const floor=floors.has(material);
    const key=material.customProgramCacheKey(),compile=material.onBeforeCompile;
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer);
      Object.assign(shader.uniforms,uniforms);
      if(floor){
        Object.assign(shader.uniforms,extra);
        shader.vertexShader='attribute vec3 floorAddress; varying vec3 vFloor;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\n vFloor=floorAddress;');
        shader.fragmentShader='varying vec3 vFloor; uniform sampler2D closeShadow,floorRadiance; uniform mat4 floorMirror; uniform float mirrorHeight;\n'+shader.fragmentShader;
      }
      shader.vertexShader='varying vec3 resortPoint;\n'+shader.vertexShader.replace(
        '#include <project_vertex>',`#include <project_vertex>
        resortPoint=cameraPosition+transpose(mat3(viewMatrix))*mvPosition.xyz;`);
      shader.fragmentShader=(terrain?'#define ASTAM_MEADOW\n':'')+lookup+
        shader.fragmentShader.replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+shade+(floor?floorShade:''));
    };
    material.customProgramCacheKey=()=>key+'|lightfield-'+Number(terrain)+'-'+Number(floor);
    material.needsUpdate=true;
  }
  for(const layer of [groups.existing,groups.concept,groups.trail]){
    layer.traverse(obj=>{if(obj.isMesh)apply(obj.material);});
  }
  for(const obj of scene.children)if(obj.name.startsWith('Ground · ')&&obj.receiveShadow)apply(obj.material,true);
  // Reuse the previous reflection between updates. A rough varnish only
  // needs low frequencies, so we can sample a small, mip-filtered view.
  const oldPos=new T.Vector3(),oldLook=new T.Quaternion();
  let last=-1,oldRoom=null,oldDusk=false,oldFov=0,oldAspect=0;
  return (renderer,camera,room,actor,time,golden)=>{
    layers.set(Number(groups.existing.visible),Number(groups.concept.visible),Number(golden));
    const y=room&&room.base+room.levelAt(actor.y)*3.1;
    if(!room||!floors.size||camera.position.y<=y+.11||!renderer.extensions.has('EXT_color_buffer_float')){
      extra.mirrorHeight.value=-1000;
      oldRoom=null;
      return;
    }
    if(oldRoom===room&&y===extra.mirrorHeight.value&&golden===oldDusk&&oldFov===camera.fov&&oldAspect===camera.aspect){
      if(time-last<.115)return;
      if(time-last<1.25&&oldPos.distanceToSquared(camera.position)<.0025&&oldLook.angleTo(camera.quaternion)<.026)return;
    }
    oldRoom=room;oldDusk=golden;oldFov=camera.fov;oldAspect=camera.aspect;last=time;
    oldPos.copy(camera.position);oldLook.copy(camera.quaternion);
    extra.floorRadiance.value=null;
    extra.mirrorHeight.value=-1000;
    mirror.reflect(renderer,scene,camera,y);
    extra.mirrorHeight.value=y;
    extra.floorRadiance.value=target.texture;
  };
}
