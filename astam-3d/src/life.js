// The animals face +Z. Each wing bends locally, independently of the flight path.
import * as T from '../vendor/three.module.min.js';


const sphere=new T.SphereGeometry(1,16,12);
function mesh(parent,geometry,material,x=0,y=0,z=0){
  const m=new T.Mesh(geometry,material);
  m.position.set(x,y,z);parent.add(m);return m;
}
function oval(parent,color,x,y,z,w,h,l){
  const o=mesh(parent,sphere,new T.MeshStandardMaterial({color}),x,y,z);
  o.scale.set(w,h,l);return o;
}

// Batch overlapping vanes with a raised shaft and a slight downward curl.
function plumage(root){
  const points=[],colors=[],indices=[];
  function feather(x,y,z,dx,dy,dz,width,tint){
    const start=points.length/3,len=Math.hypot(dx,dz);
    for(let i=0;i<=12;i++){
      const t=i/12,r=width*(.4+.6*t)*Math.sin(.1+3.04*t)**.44;
      for(let j=0;j<5;j++){
        const u=(j-2)*.5;
        points.push(x+t*dx+u*r*dz/len,y+t*dy+r*.2*(1-u*u)+.014*Math.sin(t*Math.PI),z+t*dz-u*r*dx/len);
        const scale=(j===2?1.17:.95)*(1-.5*t+.12*Math.sin(i*3))*(i===11?1.27:1);
        colors.push(...new T.Color(tint).multiplyScalar(scale).toArray());
        const k=start+i*5+j;
        if(i&&j)indices.push(k-6,k-1,k,k-6,k,k-5);
      }
    }
  }
  function finish(){
    const g=new T.BufferGeometry();g.setIndex(indices);
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
    mesh(root,g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}));
  }
  return {feather,finish};
}

export function eagle(root){
  oval(root,0x473120,0,0,0,.108,.093,.294);
  oval(root,0x926238,0,.026,.235,.078,.078,.134);
  oval(root,0x553727,0,.023,.304,.063,.061,.089);
  oval(root,0xc59238,0,.016,.381,.034,.027,.056);
  oval(root,0x302620,0,-.004,.418,.024,.035,.019).rotation.x=-.34;
  const tail=plumage(root),wings=[];
  for(let i=-6;i<=6;i++)tail.feather(0,.012,-.146,i*.027,-.021,-.35+i*i*.001,.042,0x463123);
  tail.finish();
  for(const s of [-1,1]){
    oval(root,0xba8b41,s*.058,.036,.334,.009,.012,.013);
    oval(root,0x130d08,s*.065,.036,.335,.005,.008,.008);
    oval(root,0x604029,s*.053,-.06,-.108,.034,.048,.114).rotation.x=-.18;
    oval(root,0x9a722f,s*.045,-.078,-.186,.019,.016,.047);
    const arm=new T.Group(),hand=new T.Group();
    root.add(arm);arm.add(hand);arm.scale.x=s;hand.position.set(.54,0,.045);
    const inner=plumage(arm),outer=plumage(hand);
    for(let i=0;i<16;i++){
      const u=i/15;
      inner.feather(.03+.51*u,.011,.184+.055*u,.05+.136*u,-.03,-.45-.04*Math.sin(u*3),.066,i%2?0x59412f:0x473426);
      inner.feather(.03+.51*u,.022,.192+.05*u,.071+.082*u,-.017,-.302,.064,0x755237);
      inner.feather(.028+.51*u,.041,.196+.05*u,.063,-.014,-.164,.048,0x533822);
    }
    // A continuous windward edge covers the roots of the flight feathers.
    oval(arm,0x4e3322,.296,.026,.117,.33,.048,.109).rotation.y=-.11;
    for(let i=0;i<11;i++){
      const u=i/10;
      outer.feather(-.056,.011,.16-u*.13,.464+.065*Math.sin(u*4.7)-.21*u*u,-.038+.081*(1-u)**4,.167-.488*u,.034+.023*u,0x382a22);
      outer.feather(-.078,.033,.18-u*.12,.35-.18*u*u,-.028,.038-.28*u,.061,0x573b27);
    }
    for(let i=0;i<19;i++){
      const u=i/18;
      inner.feather(.041+.50*u,-.003,.14+.045*u,.07+.02*u,-.034,-.25+.024*Math.cos(i*4),.037,0x775032);
    }
    inner.finish();outer.finish();wings.push({arm,hand});
  }
  return t=>{
    const beat=Math.max(0,Math.cos(.76*t))**4;
    for(const {arm,hand} of wings){
      arm.rotation.z=arm.scale.x*(.115+beat*.64*Math.sin(12*t));
      hand.rotation.z=.034+.32*beat*Math.sin(12*t-1.4);
    }
    return true;
  };
}

// Broad banking ellipses above the northern slope. The flight direction is
// the derivative of the path, so the body and wings stay aligned through turns.
export function valleyBirds(scene){
  const flock=[[-28,-92,48,37,19,.17],[24,-136,71,42,25,.123]];
  const birds=flock.map(()=>{
    const bird=new T.Group();
    scene.add(bird);
    return {bird,fly:eagle(bird)};
  });
  return (time,mode)=>{
    for(let i=0;i<birds.length;i++){
      const {bird,fly}=birds[i];
      bird.visible=mode==='walk';
      if(!bird.visible)continue;
      const [x,z,a,b,h,speed]=flock[i];
      const t=time*speed+.81+2.8*i;
      bird.position.set(x+a*Math.cos(t),h+2*Math.sin(2*t),z+b*Math.sin(t));
      bird.rotation.set(.027*Math.cos(t*2),Math.atan2(-a*Math.sin(t),b*Math.cos(t)),.25+.09*Math.sin(t),'YXZ');
      fly(time+i*1.9);
    }
  };
}

export function terraceGuest(scene,guest,site){
  const person=guest.object;
  person.traverse(mesh=>{
    if(/hydration|webbing|buckles/i.test(mesh.material?.name))mesh.visible=false;
  });
  scene.add(person);
  const left=.19,right=11.8;
  let x=left,target=right,pause=1.7,yaw=Math.PI;
  return (dt,time,mode,actor)=>{
    person.visible=site.groups.concept.visible&&mode!=='region';
    if(!person.visible)return;
    const distance=target-x;
    pause=Math.max(0,pause-dt);
    const heading=pause>.48?Math.PI:distance>0?Math.PI/2:Math.PI*1.5;
    yaw=T.MathUtils.damp(yaw,heading,4,dt);
    const yieldWay=(actor.x-x)*distance>0&&Math.hypot(actor.x-x,actor.z+28.55)<1.17;
    const step=pause>0||yieldWay?0:Math.min(Math.abs(distance),dt*1.06)*Math.sign(distance);
    x+=step;
    if(Math.abs(x-target)<.012){target=target===left?right:left;pause=6.7;}
    person.position.set(x,site.level,-28.55);
    person.rotation.y=yaw;
    guest.update(time,Math.abs(step)/dt*2.23694,dt);
  };
}
