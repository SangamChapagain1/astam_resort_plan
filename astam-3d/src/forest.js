import {shadeTrees} from './play.js';
import {forestSites} from './trees.js';
import * as T from '../vendor/three.module.min.js';
import {Tree, TreePreset} from '../vendor/ez-tree/ez-tree.es.js';
import {borders,scatterStone,cropRows} from './landscape.js';
import {understory} from './understory.js';
import {inside} from './site.js';
import {seededRandom} from './materials.js';

// EZ-Tree canopy capture and wind shader.
async function textureReady(texture, timeout = 8000) {
  const started = performance.now();
  while (!texture?.image && performance.now() - started < timeout) await new Promise(r => setTimeout(r, 30));
}

function grow(T, spec) {
  const tree = new Tree();
  tree.options.copy(structuredClone(TreePreset[spec.preset]));
  const o = tree.options;
  o.seed = spec.seed;
  // Fewer rings per branch keep a whole forest within budget; silhouettes barely change.
  for (const level of [0, 1, 2, 3]) {
    o.branch.sections[level] = Math.max(3, Math.round(o.branch.sections[level] * .6));
    o.branch.segments[level] = Math.max(3, Math.round(o.branch.segments[level] * .75));
  }
  // Mature valley conifers self-prune: bare trunk for the lower third, crown above.
  if (spec.crownStart) o.branch.start[1] = Math.max(o.branch.start[1], spec.crownStart);
  o.leaves.count = spec.leaves;
  o.leaves.size *= spec.size;
  o.branch.children[0] = spec.branches;
  o.branch.children[1] = spec.forks;
  o.branch.levels = spec.depth ?? 2;
  tree.generate();
  const branches = tree.branchesMesh.geometry, leaves = tree.leavesMesh.geometry;
  const box = new T.Box3().setFromBufferAttribute(branches.attributes.position)
    .union(new T.Box3().setFromBufferAttribute(leaves.attributes.position));
  const height = box.max.y - box.min.y;
  const width = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  for (const geo of [branches, leaves]) {
    geo.translate(0, -box.min.y, 0);
    geo.scale(1 / height, 1 / height, 1 / height);
  }
  // Crown-shaped normals light foliage cards as one soft volume instead of flat planes.
  const p = leaves.attributes.position, n = leaves.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    const v = new T.Vector3(x, .55 * r + .06 + (y - .55) * .25, z).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
  const barkSource = tree.branchesMesh.material, leafSource = tree.leavesMesh.material;
  return {tree, branches, leaves, aspect: width / height, barkSource, leafSource, spec};
}

function swayMaterial(material, uniforms) {
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = uniforms.windTime;
    shader.uniforms.siteOrbit = uniforms.siteOrbit;
    shader.fragmentShader='uniform float siteOrbit;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      diffuseColor.a = mix(diffuseColor.a,min(1.,diffuseColor.a*3.2),siteOrbit);
      #include <alphatest_fragment>
      if(length(vViewPosition)<1.45) discard;
    `);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = vec3(instanceMatrix[3]);
          float bend = position.y * position.y;
          float gust = sin(windTime * 1.3 + root.x * .07 + root.z * .05) * .6 + sin(windTime * 2.9 + root.z * .13) * .25;
          transformed.x += bend * gust * .012;
          transformed.z += bend * gust * .008;
          transformed += sin(windTime * 6. + position * 9.) * .0018 * position.y;
        #endif`);
  };
}

// Camera-facing cut-outs for distant trees, captured from the real tree mesh at load.
function impostorMaterial(T, map, uniforms) {
  const mat = new T.MeshStandardMaterial({map, fog:false, emissive:0x18231d, emissiveMap:map, emissiveIntensity:1.45, alphaTest: .42, roughness: 1, side: T.DoubleSide});
  mat.onBeforeCompile = shader => {
    shader.uniforms.nearFade = uniforms.nearFade;
    shader.uniforms.siteOrbit = uniforms.siteOrbit;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float nearFade,siteOrbit; varying float vShade;')
      .replace('#include <beginnormal_vertex>', `
        vec3 origin = vec3(instanceMatrix[3]);
        vec3 toCam = cameraPosition - origin;
        vec3 facing = normalize(vec3(toCam.x, 0., toCam.z) + 1e-5);
        vec3 right = vec3(facing.z, 0., -facing.x);
        vec3 objectNormal = normalize(facing * .55 + vec3(0., .8, 0.));`)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize(mat3(viewMatrix) * objectNormal);')
      .replace('#include <begin_vertex>', `
        vec3 transformed = origin + right * position.x * instanceMatrix[0].x + vec3(0., position.y * instanceMatrix[1].y, 0.);
        float elevation = max(0.,normalize(toCam).y);
        transformed -= facing * (position.y-.5) * instanceMatrix[1].y * elevation * .84;
        float dist=mix(length(toCam),length(origin.xz*vec2(1.21,.71)),siteOrbit);
        if(siteOrbit>.5 && cameraPosition.y>74.)dist+=nearFade;
        if (dist < nearFade) transformed = vec3(0.);
        vShade = position.y;`)
      .replace('#include <project_vertex>', `
        vec4 mvPosition = viewMatrix * vec4(transformed, 1.);
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vShade;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= mix(.36, .88, smoothstep(.0, .85, vShade));`)
      .replace('#include <opaque_fragment>',`
        float distanceToEye=length(vViewPosition);
        outgoingLight=mix(outgoingLight,vec3(.112,.156,.116),.64*smoothstep(275.,1560.,distanceToEye));
        #include <opaque_fragment>`);
  };
  return mat;
}

function captureImpostor(T, renderer, kind) {
  const target = new T.WebGLRenderTarget(Math.max(64, Math.round(512 * Math.min(1.6, kind.aspect))), 512, {
    generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter,
  });
  const scene = new T.Scene();
  const bark = new T.MeshBasicMaterial({map: kind.barkSource.map, color: 0x9a8a7a});
  const leaf = new T.MeshBasicMaterial({map: kind.leafSource.map, alphaTest: .5, side: T.DoubleSide, color: kind.spec.leafTint ?? 0xa9b391});
  scene.add(new T.Mesh(kind.branches, bark), new T.Mesh(kind.leaves, leaf));
  const half = kind.aspect / 2;
  const camera = new T.OrthographicCamera(-half, half, 1, 0, -2, 2);
  camera.position.set(0, 0, 1);
  const previous = {target: renderer.getRenderTarget(), color: new T.Color(), alpha: renderer.getClearAlpha()};
  renderer.getClearColor(previous.color);
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x2c3a24, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(previous.target);
  renderer.setClearColor(previous.color, previous.alpha);
  bark.dispose();
  leaf.dispose();
  return target.texture;
}

const species = [
  {preset:'Ash Small',seed:78813,branches:12,forks:4,leaves:14,size:1.68,leafTint:0xb4c881},
  {preset:'Oak Small',seed:557,branches:8,forks:4,leaves:19,size:2.2,leafTint:0xadc68e},
  {preset:'Aspen Medium',seed:1471,branches:15,forks:4,leaves:11,size:1.75,leafTint:0x93a66f},
  {preset:'Pine Small',seed:93,branches:30,forks:3,leaves:9,size:2.39,leafTint:0x748f68},
];

function groundShade(scene,sites,ground) {
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({
    transparent:true, depthWrite:false, polygonOffset:true,polygonOffsetFactor:-1,
    vertexShader:`
      varying vec2 vCoord;
      void main(){
        vCoord=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 vCoord;
      void main(){
        float r=dot(vCoord,vCoord);
        gl_FragColor=vec4(.05,.068,.032,.45*pow(1.-smoothstep(0.,1.,r),2.));
      }`
  });
  const group=new T.InstancedMesh(geometry,material,sites.length);
  const d=new T.Object3D(),n=new T.Vector3(),up=new T.Vector3(0,1,0);
  let index=0;
  for(const {x,y,z,h} of sites){
    if(Math.abs(x)>300||Math.abs(z)>300)continue;
    n.set(ground.floor(x-1,z)-ground.floor(x+1,z),2,ground.floor(x,z-1)-ground.floor(x,z+1)).normalize();
    d.position.set(x,y+.10,z);
    d.quaternion.setFromUnitVectors(up,n);
    d.scale.set(h*.74,1,h*.74);d.updateMatrix();
    group.setMatrixAt(index++,d.matrix);
  }
  group.count=index;
  scene.add(group);
}

function layerFor(kind, sites, renderer, scene, uniforms) {
  const {branches,leaves,leafSource,barkSource,spec}=kind;
  const bark=new T.MeshStandardMaterial({map:barkSource.map,color:0xa99a85,roughness:.91});
  const leaf=new T.MeshLambertMaterial({map:leafSource.map,side:T.DoubleSide,
    alphaTest:.39,alphaToCoverage:true,color:spec.leafTint,emissive:0x243016,emissiveMap:leafSource.map,emissiveIntensity:1.15});
  swayMaterial(leaf,uniforms);
  const near=[new T.InstancedMesh(branches,bark,150),new T.InstancedMesh(leaves,leaf,150)];
  for(const obj of near){
    obj.castShadow=true;
    obj.receiveShadow=true;
    obj.frustumCulled=false;
    scene.add(obj);
  }
  const impostor=captureImpostor(T,renderer,kind);
  const plane=new T.PlaneGeometry(1,1).translate(0,.50,0);
  const far=new T.InstancedMesh(plane,impostorMaterial(T,impostor,uniforms),sites.length);
  const dummy=new T.Object3D();
  sites.forEach(({x,y,z,h,tone},i)=>{
    dummy.position.set(x,y-.08,z);
    dummy.scale.set(kind.aspect*h,h,1);
    dummy.updateMatrix();
    far.setMatrixAt(i,dummy.matrix);
    far.setColorAt(i,tone);
  });
  far.frustumCulled=false;
  scene.add(far);
  const candidates=sites.filter(p=>Math.abs(p.x)<870&&Math.abs(p.z)<870);
  return (camera,mode)=>{
    far.visible=mode!=='region';
    let count=0;
    for(const s of candidates){
      const distance=mode==='site'?(s.x*1.21)**2+(s.z*.71)**2:
        (s.x-camera.x)**2+(s.y-camera.y)**2+(s.z-camera.z)**2;
      if((mode==='site'&&camera.y>74)||distance>uniforms.nearFade.value**2||count>=150)continue;
      dummy.position.set(s.x,s.y-.085,s.z);
      dummy.scale.set(s.h,s.h,s.h);
      dummy.rotation.y=s.yaw;
      dummy.updateMatrix();
      for(const obj of near){
        obj.setMatrixAt(count,dummy.matrix);
        obj.setColorAt(count,s.tone);
      }
      count++;
    }
    for(const obj of near){
      obj.count=count;
      obj.visible=count>0;
      obj.instanceMatrix.needsUpdate=true;
      if(obj.instanceColor)obj.instanceColor.needsUpdate=true;
    }
  };
}

const TAU=Math.PI*2;
function planting(items,scene,uniforms,flowers) {
  const rand=seededRandom(10287);
  const positions=[],colors=[],indices=[];
  const leafColor=new T.Color();
  function vertex(x,y,z,light) {
    positions.push(x,y,z);
    colors.push(leafColor.r*light,leafColor.g*light,leafColor.b*light);
  }
  for(const [x,y,z,size] of items){
    const tint=rand();
    const blades=flowers?11:10;
    for(let i=0;i<blades;i++){
      const a=rand()*TAU,dx=Math.cos(a),dz=Math.sin(a);
      if(flowers){
        // Stems sprout through the scanned fern foliage, each with a ring of
        // overlapping petals, a tilted face and a small raised seed centre.
        const reach=rand()*.36*size;
        const h=(.4+rand()*.32)*size-reach*.24;
        const px=x+dx*reach,py=y+h,pz=z+dz*reach;
        const r=(.021+.031*rand())*size;
        const k=positions.length/3;
        leafColor.set(0x608037);
        const w=.0039*size;
        for(const side of [-1,1])vertex(x+dx*reach*.53-side*w*dz,y,z+dz*reach*.53+side*w*dx,.55);
        for(const side of [-1,1])vertex(px-side*w*dz,py,pz+side*w*dx,1);
        indices.push(k,k+1,k+2,k+1,k+3,k+2);
        const lean=rand()*.91,tilt=rand()*TAU;
        const petal=(u,v,up,light)=>{
          const a=u*Math.cos(lean)+up*Math.sin(lean);
          vertex(px+a*Math.cos(tilt)-v*Math.sin(tilt),py-u*Math.sin(lean)+up*Math.cos(lean),
                 pz+a*Math.sin(tilt)+v*Math.cos(tilt),light);
        };
        leafColor.set(tint>.8?0xe65e32:tint>.51?0xffac2f:tint>.23?0xffdf99:0xbd6190);
        for(let j=0;j<9;j++){
          const i=positions.length/3,theta=j*TAU/9;
          const u=Math.cos(theta)*r,v=Math.sin(theta)*r;
          petal(.1*u,.1*v,0,.74);
          petal(.74*u-.3*v,.74*v+.3*u,.21*r,1.07);
          petal(.74*u+.3*v,.74*v-.3*u,.22*r,1);
          petal(u,v,(.12+.24*rand())*r,1.13);
          indices.push(i,i+1,i+2,i+2,i+1,i+3);
        }
        leafColor.set(0xe79b1d);
        const middle=positions.length/3;
        petal(0,0,.34*r,1);
        for(let j=0;j<=7;j++){
          petal(.37*r*Math.cos(TAU*j/7),.37*r*Math.sin(TAU*j/7),.09*r,.85);
          if(j)indices.push(middle,middle+j,middle+j+1);
        }
        continue;
      }
      const spread=rand(),length=(.39+.61*rand())*size;
      const base=.44*size*spread;
      const end=base+(.12+.38*spread)*size;
      const w=.026*size, h=length*(1-spread*.46);
      const idx=positions.length/3;
      leafColor.setHSL(.197+tint*.062+rand()*.04,.34+rand()*.20,.21+rand()*.22,T.SRGBColorSpace);
      vertex(x+dx*base,y,z+dz*base,.39);
      for(const s of [-1,1])vertex(x+dx*(base+.036*size)-s*w*dz,y+h*.48,z+dz*(base+.036*size)+s*w*dx,.79);
      for(const s of [-1,1])vertex(x+dx*(end*.67+base*.33)-s*w*.74*dz,y+h*.88,z+dz*(end*.67+base*.33)+s*w*.74*dx,1.15);
      vertex(x+dx*end,y+h*(1.13-.42*spread),z+dz*end,1.22);
      indices.push(idx,idx+1,idx+2,idx+1,idx+3,idx+2,idx+2,idx+3,idx+4,idx+3,idx+5,idx+4);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.windTime=uniforms.windTime;
    shader.vertexShader='uniform float windTime;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.x += .016 * sin(2.5*windTime+position.x*1.87+position.z*1.36);
    `);
  };
  const mesh=new T.Mesh(geo,material);
  mesh.castShadow=flowers;
  mesh.receiveShadow=true;
  scene.add(mesh);
  return mesh;
}

// Small clumps of tapered grass, with each root sampled from the same
// triangulated elevation as the walker. Reuse a single clump within 32 m.
function vergeGrass(scene,ground,world,site,uniforms) {
  const rng=seededRandom(812516),pts=[],tints=[],index=[];
  for(let j=0;j<13;j++){
    const a=TAU*rng(),dx=Math.cos(a),dz=Math.sin(a),r=.68*rng();
    const h=.46+.58*rng(),w=.036+rng()*.03;
    const k=pts.length/3;
    for(const [t,y,s] of [[r,0,-w],[r,0,w],[r+.085,h*.58,-w*.59],[r+.085,h*.58,w*.59],[r+.33,h,0]]){
      pts.push(t*dx-s*dz,y,t*dz+s*dx);
      const light=.29+.85*y;
      tints.push(light*.95,light,light*.74);
    }
    index.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  geo.setIndex(index);geo.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x1b230f});
  mat.onBeforeCompile=s=>{
    s.uniforms.windTime=uniforms.windTime;
    s.vertexShader='uniform float windTime;\n'+s.vertexShader;
    s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      float gust=sin(root.z*1.03+root.x*.46+windTime*2.18);
      transformed.x+=.125*position.y*position.y*gust;
      transformed.y*=1.-smoothstep(18.,31.,length(root-cameraPosition));
    `);
  };
  const cells=new Map(),key=(i,j)=>1000*i+j;
  const mesh=new T.InstancedMesh(geo,mat,9250);
  mesh.receiveShadow=true;mesh.frustumCulled=false;
  scene.add(mesh);
  const dummy=new T.Object3D(),tint=new T.Color();
  const add=(x,z,h,seed)=>{
    const i=key(Math.floor(x/8),Math.floor(z/8));
    if(!cells.has(i))cells.set(i,[]);
    dummy.position.set(x,ground.floor(x,z)-.013,z);
    dummy.rotation.y=TAU*rng();
    dummy.scale.set(h*1.48,h,h*1.48);dummy.updateMatrix();
    tint.setHSL(.19+seed*.072,.337+rng()*.236,.341+rng()*.193,T.SRGBColorSpace);
    cells.get(i).push({matrix:dummy.matrix.clone(),tone:tint.clone(),x,z});
  };
  const {data,width,height}=ground.paths.mask.value.image;
  const byTrail=(x,z)=>data[Math.floor((.5+x/160)*width)+Math.floor((.5+z/240)*height)*width]>10;
  const clear=(x,z)=>site.neighborhood.road(x,z)||world.buildings.some(f=>inside(x,z,f.ring))||
    world.zones.some(f=>f.id!==3&&inside(x,z,f.ring))||
    site.play.floor(x,z)!==null||site.blocked(x,z)||byTrail(x,z)||
    site.rooms.some(r=>r.floor(x,z)!==null)||site.villas.some(v=>v.floor(x,z)!==null);
  // The densest bands follow path shoulders, garden banks and terrace lips.
  for(const [a,c] of site.trails)for(let k=0;k<12;k++){
    const angle=rng()*TAU,r=1.05+rng()*.91;
    const x=a+Math.cos(angle)*r,z=c+Math.sin(angle)*r;
    if(!clear(x,z))add(x,z,.078+rng()**2*.149,rng());
  }
  for(let i=0;i<5300;i++){
    const x=rng()*105-48,z=rng()*169-86;
    if(clear(x,z))continue;
    const patch=rng(),seed=rng(),bank=ground.fieldAt(x,z,2);
    const h=.082+patch*.103+bank*.086;
    for(let k=0;k<6;k++){
      const u=x+rng()*.722-.361,v=z+rng()*.57-.285;
      if(!clear(u,v))add(u,v,h*(.56+.57*rng()),seed);
    }
  }
  // Shorter ground cover around the buildings. Fade the taller seed
  // heads over several metres in the shader.
  for(let i=0;i<25600;i++){
    const x=rng()*84-45,z=rng()*145-77;
    if(ground.fieldAt(x,z)>.58||clear(x,z))continue;
    const patch=.5+.5*Math.sin(x*3.2+z*.43)*Math.cos(z*.85-x*1.13);
    const seed=rng();
    for(let j=0;j<3;j++){
      const a=x+rng()*.31-.16,c=z+rng()*.3-.15;
      if(!byTrail(a,c)&&site.play.floor(a,c)===null)add(a,c,.056+.088*patch*rng(),seed);
    }
  }
  return (view,mode)=>{
    mesh.visible=mode==='walk';
    if(!mesh.visible)return;
    const i=Math.floor(view.x/8),j=Math.floor(view.z/8);
    let n=0;
    // Fill nearer cells first if a very dense garden reaches the instance cap.
    for(let r=0;r<=4;r++)for(let x=i-r;x<=i+r;x++)for(let z=j-r;z<=j+r;z++){
      if(Math.max(Math.abs(i-x),Math.abs(j-z))!==r)continue;
      for(const item of cells.get(key(x,z))??[]){
        if(n===mesh.instanceMatrix.count||(item.x-view.x)**2+(item.z-view.z)**2>32**2)continue;
        mesh.setMatrixAt(n,item.matrix);mesh.setColorAt(n++,item.tone);
      }
    }
    mesh.count=n;
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  };
}

export async function forest(scene,renderer,world,ground,site) {
  const uniforms={windTime:{value:0},nearFade:{value:56},siteOrbit:{value:0}};
  const kinds=species.map(spec=>grow(T,spec));
  await Promise.all(kinds.flatMap(k=>[textureReady(k.barkSource.map),textureReady(k.leafSource.map)]));
  // An indoor tree uses the same textured branches and leaf cards as the
  // canopy, anchored to the timber planter instead of the outdoor elevation.
  const lobby=site.rooms.find(p=>p.atrium);
  if(lobby){
    const {u,d}=lobby.atrium;
    const [x,y,z]=lobby.xyz(u,.59,d);
    const tree=kinds[1];
    const leaves=new T.MeshLambertMaterial({map:tree.leafSource.map,side:T.DoubleSide,
      alphaTest:.32,color:0xadc773,emissiveMap:tree.leafSource.map,emissive:0x364c19,emissiveIntensity:1.52});
    const bark=new T.MeshStandardMaterial({map:tree.barkSource.map,color:0x997456,roughness:.94});
    const scale=Math.min(3.83,3.58/tree.aspect);
    for(const [geometry,material] of [[tree.branches,bark],[tree.leaves,leaves]]){
      const mesh=new T.Mesh(geometry,material);
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.scale.set(scale,3.98,scale);mesh.position.set(x,y,z);
      site.groups.existing.add(mesh);
    }
  }
  const plots=forestSites(world,ground,site);
  // A pair of small shade trees frames the play area without closing the view.
  for(const [x,z,h,type] of shadeTrees){
    const {branches,leaves,leafSource,barkSource,spec}=kinds[type];
    const leaf=new T.MeshLambertMaterial({map:leafSource.map,side:T.DoubleSide,alphaTest:.4,
      color:spec.leafTint,emissive:0x283619,emissiveMap:leafSource.map});
    for(const [geo,mat] of [[leaves,leaf],[branches,new T.MeshStandardMaterial({map:barkSource.map,color:0x967859})]]){
      const tree=new T.Mesh(geo,mat);
      tree.position.set(x,ground.floor(x,z)-.12,z);
      tree.scale.setScalar(h);
      tree.castShadow=tree.receiveShadow=true;
      site.groups.concept.add(tree);
    }
  }
  const update=kinds.map((kind,i)=>layerFor(kind,plots.filter(s=>s.type===i),renderer,scene,uniforms));
  groundShade(scene,plots,ground);
  const rand=seededRandom(11422);
  const beds=[],grass=[];
  const excluded=[...world.buildings,...world.zones];
  const clear=(x,z)=>site.neighborhood.cleared(x,z)||ground.fieldAt(x,z)>.3||excluded.some(f=>inside(x,z,f.ring))||
    site.villas.some(v=>Math.abs(v.x-x)<4&&Math.abs(v.z-z)<4.88);
  for(let i=0;i<6800;i++){
    const x=rand()*147-74,z=rand()*217-108;
    if(clear(x,z))continue;
    if(site.trails.some(([u,v])=>(x-u)**2+(z-v)**2<1.13))continue;
    const h=ground.floor(x,z)-.02;
    if(rand()<.045)beds.push([x,h,z,.44+rand()*.61]);
    else grass.push([x,h,z,.115+rand()**2*.22]);
  }
  for(const [x,z] of site.trails){
    if(rand()>.56)continue;
    const u=x+(rand()>.5?1:-1)*(1.13+rand()*.56);
    if(clear(u,z)||site.trails.some(([a,b])=>(a-u)**2+(b-z)**2<.91))continue;
    beds.push([u,ground.floor(u,z),z,.46+rand()*.37]);
  }
  // Denser planting along the veranda edges, with clear stair approaches.
  for(const villa of site.villas){
    for(const sign of [-1,1])for(let i=0;i<8;i++){
      const x=villa.x+sign*(1.65+i*.43),z=villa.south+1.26+.41*rand();
      if(site.trails.some(([a,b])=>(a-x)**2+(b-z)**2<1.06))continue;
      beds.push([x,ground.floor(x,z),z,.53+rand()*.66]);
    }
  }
  // Sparse meadow patches interrupt the lawn around paths and garden edges.
  for(let j=0;j<1700;j++){
    const u=rand()*110-55,v=rand()*184-92;
    if(clear(u,v)||site.trails.some(([x,z])=>(x-u)**2+(z-v)**2<2.2))continue;
    const length=.081+rand()*.127;
    for(let k=0;k<7;k++){
      const x=u+rand()*.67-.335,z=v+rand()*.67-.335;
      grass.push([x,ground.floor(x,z)-.009,z,length*(.68+rand()*.54)]);
    }
  }
  // Close tufts on the earthen lips visually tie the risers to their shadows.
  for(let n=0;n<14500;n++){
    const x=rand()*92-80,z=rand()*135-48;
    const embankment=ground.fieldAt(x,z,2);
    if(ground.fieldAt(x,z)<.35||embankment<.21||site.neighborhood.cleared(x,z))continue;
    if(excluded.some(f=>inside(x,z,f.ring))||site.trails.some(([a,c])=>(a-x)**2+(c-z)**2<1.06))continue;
    const h=ground.floor(x,z);
    if(rand()<.047)beds.push([x,h-.035,z,.39+rand()*.34]);
    else grass.push([x,h-.027,z,.13+rand()*.29]);
  }
  const border=borders(world,ground,site);
  const stems=cropRows(scene,ground,world,site,uniforms.windTime);
  const stone=scatterStone(scene,border.rocks);
  const blossoms=planting(border.flowering,scene,uniforms,true);
  const thicket=await understory(site,[...border.beds,...beds],scene,uniforms);
  planting(site.planters,site.groups.concept,uniforms,true);
  const wild=planting(beds.filter((_,i)=>i%4===0),scene,uniforms,true);
  const blades=planting(grass,scene,uniforms,false);
  const verge=vergeGrass(scene,ground,world,site,uniforms);
  const last=new T.Vector3(Infinity,0,0);
  let oldMode='';
  return (time,camera,mode)=>{
    uniforms.windTime.value=time;
    if((last.distanceToSquared(camera.position)<1||mode==='region')&&oldMode===mode)return;
    last.copy(camera.position);
    oldMode=mode;
    uniforms.siteOrbit.value=Number(mode==='site');
    uniforms.nearFade.value=mode==='walk'?53:mode==='site'?73:0;
    thicket(camera.position,mode);
    verge(camera.position,mode);
    stems(camera.position,mode);
    blades.visible=mode==='walk';
    wild.visible=stone.visible=blossoms.visible=mode!=='region';
    for(const draw of update)draw(camera.position,mode);
  };
}
