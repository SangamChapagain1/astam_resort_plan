import * as T from '../vendor/three.module.min.js';
import {seededRandom} from './materials.js';
import {inside,center} from './site.js';

// Construct borders against the surveyed outlines. Stay outside the
// walkway, porch, parking and road masks even on the steep embankments.
export function borders(world,ground,site){
  const random=seededRandom(54271);
  const {data,width,height}=ground.paths.mask.value.image;
  const path=(x,z)=>data[Math.floor((.5+z/240)*height)*width+Math.floor((.5+x/160)*width)]>14;
  const parcels=[...world.buildings,...world.zones.filter(f=>f.id!==3)];
  const clear=(x,z)=>!path(x,z)&&!site.neighborhood.cleared(x,z)&&
    !parcels.some(f=>inside(x,z,f.ring))&&site.play.floor(x,z)===null&&
    !site.rooms.some(r=>r.floor(x,z)!==null)&&!site.villas.some(v=>v.floor(x,z)!==null)&&
    !site.blocked(x,z);
  const beds=[],flowering=[],rocks=[];
  function bed(x,z,h){
    if(!clear(x,z))return;
    beds.push([x,ground.floor(x,z)-.019,z,h]);
    if(random()<.44)flowering.push([x,ground.floor(x,z)-.012,z,h*(.69+random()*.49)]);
  }
  function rock(x,z,r){
    if(!clear(x,z))return;
    rocks.push([x,ground.floor(x,z),z,r]);
  }
  const round=site.rooms.find(r=>r.atrium);
  for(const s of [-1,1]){
    for(let j=0;j<38;j++){
      const d=-.81-(j+random())*(round.run-.62)/38;
      const u=round.width+1.12+random()*.609;
      bed(...round.point(u*s,d),.49+random()*.73);
      bed(...round.point((u+.624+random()*.83)*s,d-.37),.57+random()*.68);
      rock(...round.point(s*(u+.429+random()*.27),d+.112),.124+random()*.226);
    }
  }
  for(const f of [...world.buildings,...world.zones.filter(f=>[4,6,7].includes(f.id)&&!(f.id===4&&f.part===2))]){
    const [x,z]=center(f.ring);
    for(let i=1;i<f.ring.length;i++){
      const [a,c]=f.ring[i-1],[e,g]=f.ring[i];
      const len=Math.hypot(e-a,g-c);
      if(len<.55)continue;
      const dx=(e-a)/len,dz=(g-c)/len;
      const dir=Math.sign(dz*(a-x)-dx*(c-z));
      for(let t=random();t<len;t+=.52+random()*.29){
        if(random()<.29)continue;
        const width=dir*(1.27+random()*.734);
        const u=a+t*dx+width*dz,v=c+t*dz-width*dx;
        if(ground.fieldAt(u,v)>.5||!clear(u,v))continue;
        bed(u,v,.53+random()*.79);
        if(random()<.49)rock(u+.36*dx,v+.36*dz,.092+random()*.161);
      }
    }
  }
  for(const [x,z] of site.trails){
    if(random()>.43)continue;
    const a=random()*6.2832;
    const u=x+Math.cos(a)*.99,v=z+Math.sin(a)*.99;
    if(!clear(u,v))continue;
    for(let j=0;j<5;j++)rock(u+(random()-.5)*.51,v+(random()-.5)*.52,.018+random()**2*.086);
  }
  return {beds,flowering,rocks};
}

export function scatterStone(scene,rocks){
  const random=seededRandom(2984),temp=new T.Object3D(),tint=new T.Color();
  const geom=new T.IcosahedronGeometry(1,0);
  const pos=geom.attributes.position;
  const colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const cut=1+.134*Math.sin(3*x+3*y-4*z);
    pos.setXYZ(i,cut*x,cut*y,cut*z);
    const light=.58+.42*y;
    colors.push(light,light,light*.973);
  }
  geom.computeVertexNormals();
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  const batch=new T.InstancedMesh(geom,mat,rocks.length);
  batch.name='Fieldstone and path gravel';
  batch.receiveShadow=batch.castShadow=true;
  const tones=[0xada28a,0x9d937e,0x8b7e6b,0xc5bead,0x725f52,0x938976];
  for(const [i,[x,y,z,s]] of rocks.entries()){
    temp.position.set(x,y-.019*s,z);
    temp.rotation.set(random()*.53,random()*6.28,random()*.45);
    temp.scale.set(s*(1+random()*.32),s*(.44+random()*.34),s*(.63+random()*.34));
    temp.updateMatrix();
    batch.setMatrixAt(i,temp.matrix);
    batch.setColorAt(i,tint.setHex(tones[Math.floor(random()*tones.length)]));
  }
  scene.add(batch);
  return batch;
}

// A short cut crop on the mapped field beds. Use the same masks for the
// boundary, growing colour, terrace lip and contour rows as the land shader.
// Only build a walking-radius patch as the viewer changes grid cells.
export function cropRows(scene,ground,world,site,windTime){
  const vertices=[],tints=[],faces=[];
  const random=seededRandom(33286);
  for(let j=0;j<6;j++){
    const a=j*2.4,dx=Math.sin(a),dz=Math.cos(a);
    const reach=.23+random()*.26,base=random()*.31;
    const h=.49+random()*.62,w=.029+.029*random();
    const k=vertices.length/3;
    for(const [t,y,s] of [[base,0,-w],[base,0,w],[base+.105,h*.67,-w],[base+.105,h*.67,w],[base+reach,h,0]]){
      vertices.push(t*dx+s*dz,y,t*dz-s*dx);
      const l=.29+1.03*y;
      tints.push(l,l*.99,l*.82);
    }
    faces.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4);
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(faces);
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  geometry.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x202411});
  mat.onBeforeCompile=s=>{
    s.uniforms.cropTime=windTime;
    s.vertexShader='uniform float cropTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 centre=instanceMatrix[3].xyz;
      float wind=.15*sin(cropTime*1.97+centre.x*.64+centre.z*1.85)+.06*cos(cropTime*2.57+centre.x*2.54);
      transformed.x+=wind*position.y*position.y;
      transformed.y*=1.-smoothstep(11.,16.,length(cameraPosition-centre));
    `);
  };
  const batch=new T.InstancedMesh(geometry,mat,12800);
  batch.receiveShadow=true;
  batch.name='Terraced field stems';
  batch.frustumCulled=false;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(batch);
  const {data,width,height}=ground.paths.mask.value.image;
  const fields=[...world.buildings,...world.zones.filter(f=>f.id!==3)];
  const open=(x,z)=>!site.neighborhood.road(x,z)&&site.play.floor(x,z)===null&&
    !fields.some(f=>inside(x,z,f.ring))&&!site.rooms.some(r=>r.floor(x,z)!==null)&&
    !site.villas.some(v=>Math.abs(v.x-x)<4.14&&Math.abs(v.z-z)<5.27);
  const cache=new Map();
  function patch(i,j){
    const hash=i*1024+j;
    if(cache.has(hash))return cache.get(hash);
    const rand=seededRandom(Math.imul(hash,1217567)+6345);
    const items=[],dummy=new T.Object3D(),tint=new T.Color();
    if(Math.abs(i)<27&&Math.abs(j)<28)for(let k=0;k<380;k++){
      const x=4*(i+rand()),z=4*(j+rand());
      const field=ground.fieldAt(x,z),bank=ground.fieldAt(x,z,2);
      if(rand()>.96*field||bank>.56||data[Math.floor((.5+z/240)*height)*width+Math.floor((.5+x/160)*width)]>10||!open(x,z))continue;
      const dry=ground.fieldAt(x,z,1);
      const row=.5+.5*Math.cos(ground.fieldAt(x,z,3)*148.8);
      const cut=Math.abs(x+30)<5.7&&Math.abs(z+21)<6.7;
      const s=(cut?.068:.138)*(.79+.41*row+rand()*.42);
      dummy.position.set(x,ground.floor(x,z)-.014,z);
      dummy.scale.set(.191,s,.191);
      dummy.rotation.y=rand()*Math.PI*2;
      dummy.updateMatrix();
      tint.setHSL(.236-.105*dry,.373+rand()*.19,.322+.124*dry+rand()*.143,T.SRGBColorSpace);
      items.push({x,z,matrix:dummy.matrix.clone(),color:tint.clone()});
    }
    if(cache.size>212)cache.delete(cache.keys().next().value);
    cache.set(hash,items);
    return items;
  }
  return (camera,mode)=>{
    batch.visible=mode==='walk';
    if(!batch.visible)return;
    const col=Math.floor(camera.x/4),row=Math.floor(camera.z/4);
    let n=0;
    for(let r=0;r<=5;r++)for(let i=col-r;i<=col+r;i++)for(let j=row-r;j<=row+r;j++){
      if(Math.max(Math.abs(i-col),Math.abs(j-row))!==r)continue;
      for(const item of patch(i,j)){
        if((item.x-camera.x)**2+(item.z-camera.z)**2>17.1**2||n===batch.instanceMatrix.count)continue;
        batch.setMatrixAt(n,item.matrix);
        batch.setColorAt(n++,item.color);
      }
    }
    batch.count=n;
    batch.visible=n>0;
    batch.instanceMatrix.needsUpdate=true;
    if(batch.instanceColor)batch.instanceColor.needsUpdate=true;
  };
}
