import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/jsm/loaders/GLTFLoader.js';
import {asset,seededRandom} from './materials.js';

async function loadSpecies(name,uniforms){
  const [gltf,cutout]=await Promise.all([
    new GLTFLoader().loadAsync(asset(name+'.glb')),
    new T.TextureLoader().loadAsync(asset(name+'-alpha.png'))
  ]);
  cutout.flipY=false;
  cutout.anisotropy=4;
  const models=[];
  gltf.scene.traverse(node=>{
    if(!node.isMesh)return;
    const geo=node.geometry.clone().applyQuaternion(node.quaternion);
    geo.computeBoundingBox();
    const h=geo.boundingBox.max.y-geo.boundingBox.min.y;
    geo.translate(0,-geo.boundingBox.min.y,0);
    geo.scale(1/h,1/h,1/h);
    // Share native UVs between the detailed diffuse, normal and leaf cutout maps.
    const mat=node.material;
    mat.alphaMap=cutout;mat.alphaTest=.37;mat.alphaToCoverage=true;
    mat.side=T.DoubleSide;
    mat.roughness=.91;
    mat.map.anisotropy=4;
    mat.emissiveMap=mat.map;
    mat.emissive.set(0x3b4820);
    mat.onBeforeCompile=shader=>{
      shader.uniforms.windTime=uniforms.windTime;
      shader.vertexShader='uniform float windTime;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 anchor=vec3(instanceMatrix[3]);
        transformed.x+=sin(windTime*2.35+dot(anchor.xz,vec2(.69,.42))+position.z*3.)*.025*position.y*position.y;
      `);
    };
    models.push({geo,mat});
  });
  return models;
}

// Render one batch per plant variant near the viewer, avoiding a draw per shrub.
function patch(models,sites,parent,rand,amount){
  const dummy=new T.Object3D();
  const groups=models.map(({geo,mat})=>{
    const mesh=new T.InstancedMesh(geo,mat,Math.max(1,Math.min(sites.length,amount)));
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    parent.add(mesh);
    return {mesh,points:[]};
  });
  for(const [x,y,z,h] of sites){
    const part=groups[Math.floor(rand()*groups.length)];
    dummy.rotation.y=rand()*Math.PI*2;
    dummy.position.set(x,y-h*.056,z);
    dummy.scale.set(h*(.87+.25*rand()),h,h);
    dummy.updateMatrix();
    const tone=new T.Color().setScalar(.86+rand()*.31);
    tone.g*=.98+.15*rand();
    part.points.push({x,z,matrix:dummy.matrix.clone(),tone});
  }
  return (camera,mode)=>{
    for(const {mesh,points} of groups){
      mesh.visible=mode==='walk'||(mode==='site'&&camera.y<80);
      if(!mesh.visible)continue;
      let i=0;
      // Keep the closest stems when the detail budget is reached.
      const near=points.filter(p=>(p.range=(camera.x-p.x)**2+(camera.z-p.z)**2)<43*43);
      if(near.length>mesh.instanceMatrix.count)near.sort((a,b)=>a.range-b.range);
      for(const p of near){
        mesh.setMatrixAt(i,p.matrix);
        mesh.setColorAt(i++,p.tone);
        if(i===mesh.instanceMatrix.count)break;
      }
      mesh.count=i;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  };
}

export async function understory(site,beds,scene,uniforms){
  const rand=seededRandom(801);
  const [fern,shrub]=await Promise.all(['fern_02','shrub_02'].map(n=>loadSpecies(n,uniforms)));
  const low=[],hedge=[];
  for(const [x,y,z,h] of beds){
    if(rand()<.55)low.push([x,y,z,h*.66]);
    else hedge.push([x,y,z,h*1.26]);
  }
  const pots=site.planters.map(([x,y,z,h])=>[x,y+.015,z,h*.51]);
  const update=[
    patch(fern,site.rooms.filter(r=>!r.proposed).flatMap(r=>r.plants),site.groups.existing,rand,80),
    patch(fern,site.rooms.filter(r=>r.proposed).flatMap(r=>r.plants),site.groups.concept,rand,10),
    patch(fern,pots,site.groups.concept,rand,135),
    patch(fern,low,scene,rand,67),
    patch(shrub,hedge,scene,rand,41)
  ];
  return (camera,mode)=>{for(const fn of update)fn(camera,mode);};
}
