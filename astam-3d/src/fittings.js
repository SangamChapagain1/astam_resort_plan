import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/jsm/loaders/GLTFLoader.js';
import {asset} from './materials.js';

export const loadFittings=()=>new GLTFLoader().loadAsync(asset('astam_fittings.glb'));

// The jacquard pattern follows the original cloth coordinates even when the
// wool hangs over the end of a mattress. Filter fine threads at a distance.
function embroidery(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec2 p=vMapUv;
    vec3 wool=texture2D(map,p*vec2(4.5,.92)).rgb;
    float border=min(p.y,1.-p.y);
    vec2 tile=abs(fract((p-.5)*vec2(12.,2.16)+.5)-.5);
    float d=tile.x+tile.y;
    float aa=max(.007,fwidth(d)*.72);
    float line1=1.-smoothstep(.035,.035+aa,abs(d-.37));
    float line2=1.-smoothstep(.023,.023+aa,abs(d-.244));
    float stitch=1.-smoothstep(.087,.093+aa,d);
    float stripe=1.-smoothstep(.011,.011+aa*.44,min(abs(border-.033),abs(border-.205)));
    float hem=1.-smoothstep(.017,.018+aa*.44,abs(border-.08));
    float crest=1.-smoothstep(.01,.01+.36*aa,abs(border-.139-.039*abs(fract(p.x*49.)-.5)*2.));
    float detail=1.-smoothstep(.085,.37,aa);
    float inset=smoothstep(.21,.23,border);
    vec3 ground=wool*diffuse;
    ground=mix(ground,wool*vec3(.94,.66,.32),max(hem,max(crest,stitch*inset)*detail));
    diffuseColor.rgb=mix(ground,wool*vec3(1.,.908,.755),max(stripe,max(.8*line1,line2)*inset*detail));
  `);
}

// The GLB holds one copy of each fitting and the baked crevice shadows.
// Keep scene layers independent and batch static pieces near the camera.
export function fittings(gltf,images){
  const models=new Map(),items=[],lanterns=[],batches=[];
  const channels=new Map();
  for(const root of gltf.scene.children){
    models.set(root.name,root.children);
    for(const {material:mat} of root.children){
      if(channels.has(mat.name))continue;
      channels.set(mat.name,mat);
      const key=mat.name;
      if(key==='Honeywood'||key==='Walnut'){
        mat.map=images.oak_wood_planks;
        mat.bumpMap=mat.map;mat.bumpScale=.007;
        mat.color.set(key==='Honeywood'?0xf5bd7d:0xb9885d);
      }else if(key==='Knotted'){
        mat.map=images['astam_wool.jpg'];
        mat.bumpMap=images.rough_linen;
        mat.bumpScale=.008;
        mat.color.set(0xfff5e9);
      }else if(['Cane','Coir','Percale','Jacquard','Fringe','Paper'].includes(key)){
        mat.map=images.rough_linen;
        mat.bumpMap=mat.map;
        mat.bumpScale=key==='Percale'?.0028:.0017;
        if(key==='Jacquard')mat.onBeforeCompile=embroidery;
        if(key==='Paper'){
          mat.emissiveMap=mat.map;
          mat.emissive.set(0xffbc77);
          mat.emissiveIntensity=1.65;
        }
      }
    }
  }
  function meshProps(mesh,key){
    mesh.name='Astam '+key+' · '+mesh.material.name;
    mesh.castShadow=mesh.material.name!=='Paper';
    mesh.receiveShadow=true;
  }
  function place(parent,key,position,yaw=0,size=1,warm=false){
    const marker=new T.Object3D();
    marker.position.set(...position);
    marker.rotation.y=yaw;
    if(Array.isArray(size))marker.scale.set(...size);
    else marker.scale.setScalar(size);
    marker.updateMatrix();
    items.push({parent,key,matrix:marker.matrix,point:marker.position,warm});
  }
  function swing(hanger,length){
    for(const {geometry,material} of models.get('Swing')){
      const mesh=new T.Mesh(geometry,material);
      meshProps(mesh,'Swing');
      mesh.position.y=-length;
      // The centre of the upper eye is the actual animated pivot.
      mesh.scale.y=length/2.049;
      hanger.add(mesh);
    }
  }
  const limits={Rug:42,Bedside:25,Bedding:32,Portal:62,Pendant:36,Lantern:68};
  function assemble(groups){
    const layers=new Set(Object.values(groups)),sets=new Map();
    for(const piece of items){
      let layer=piece.parent;
      while(layer&&!layers.has(layer))layer=layer.parent;
      if(!layer)throw new Error('Fitting outside the resort layers: '+piece.key);
      const name=piece.key+'_'+layer.id+'_'+piece.warm;
      if(!sets.has(name))sets.set(name,{layer,key:piece.key,parts:[]});
      sets.get(name).parts.push(piece);
      if(piece.key==='Lantern'){
        const point=new T.Vector3(0,.595,0).applyMatrix4(piece.matrix);
        lanterns.push({point,layer});
      }
    }
    for(const batch of sets.values()){
      const {layer,key,parts}=batch;
      batch.meshes=models.get(key).map(({geometry,material})=>{
        if(parts[0].warm&&material.name==='Jacquard'){
          material=material.clone();
          material.onBeforeCompile=embroidery;
          material.color.set(0x913c2b);
        }
        if(parts[0].warm&&material.name==='Knotted'){
          material=material.clone();
          material.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
              #include <map_fragment>
              vec3 dye=diffuseColor.rgb;
              float warm=smoothstep(.002,.039,dye.g-dye.r);
              diffuseColor.rgb=mix(dye,dye.g*vec3(1.59,.478,.286),warm);
            `);
          };
        }
        const mesh=new T.InstancedMesh(geometry,material,parts.length);
        meshProps(mesh,key);
        mesh.frustumCulled=false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        layer.add(mesh);
        return mesh;
      });
      batch.last=[];
      batches.push(batch);
    }
    items.length=0;
  }
  // Only upload instance matrices when a placement crosses the distance limit.
  function update(camera,golden,all=false){
    channels.get('Paper').emissiveIntensity=golden?9.25:7.95;
    for(const {layer,key,parts,meshes,last} of batches){
      if(!layer.visible)continue;
      let count=0,changed=false;
      for(const item of parts){
        if(!all&&item.point.distanceToSquared(camera)>limits[key]**2)continue;
        if(last[count]!==item){
          for(const mesh of meshes)mesh.setMatrixAt(count,item.matrix);
          last[count]=item;changed=true;
        }
        count++;
      }
      for(const mesh of meshes){
        mesh.count=count;mesh.visible=count>0;
        if(changed)mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
  return {place,swing,assemble,update,lanterns};
}
