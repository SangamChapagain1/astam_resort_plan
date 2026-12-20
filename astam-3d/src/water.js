import * as T from '../vendor/three.module.min.js';

const ripples = `
  uniform sampler2D reflection;
  uniform vec3 sun;
  uniform float time;
  uniform float dusk;
  varying vec4 projector;
  varying vec3 point;
  varying vec2 vUv;
  float hash(vec2 p) {
    vec3 p3=fract(p.xyx*.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float field(vec2 p){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float wave(vec2 p){
    vec2 t=vec2(.53,.37)*time;
    return .54*field(p*vec2(2.6,5.3)-t)+.31*field(p*vec2(5.8,12.)+t.yx)
      +.15*field(p*vec2(19.2,23.6)-t*1.9);
  }
  float caustic(vec2 p,float t){
    vec2 w=p*vec2(3.8,4.2);
    w+=.62*sin(w.yx*1.51-t*.56)+.32*cos(w*.89+t*.72);
    float mesh=sin(w.x*1.24+t*.23)+cos(w.y*1.61-t*.26)+.53*sin(w.x+w.y+t*.33);
    return pow(max(0.,1.-abs(mesh)*.79),5.);
  }
  void main(){
    vec2 p=point.xz;
    vec3 eye=normalize(cameraPosition-point);
    float mid=wave(p);
    vec2 slope=vec2(wave(p+vec2(.021,0))-mid,wave(p+vec2(0,.021))-mid);
    vec3 n=normalize(vec3(slope.x*.95,1.,slope.y*.94));
    float f=clamp(dot(n,eye),0.,1.);
    float fresnel=.029+.96*pow(1.-f,4.46);
    vec2 coords=projector.xy/projector.w*.5+.5;
    vec2 warp=slope*vec2(.086,.27);
    vec3 mirror=texture2D(reflection,clamp(coords+warp,.002,.998)).rgb;
    // Refract the eye ray into the water and intersect the actual pool
    // box. Wall tiles meet the submerged floor at a stable depth as the
    // viewer moves around the coping.
    vec3 ray=refract(-eye,n,1./1.333);
    vec2 span=vec2(15.,6.);
    vec2 local=vec2(vUv.x,1.-vUv.y)*span;
    vec2 lengths=mix(local,span-local,step(vec2(0.),ray.xz))/max(abs(ray.xz),vec2(.0001));
    float bottom=1.29/max(.001,-ray.y);
    float travel=min(bottom,min(lengths.x,lengths.y));
    vec3 hit=vec3(local.x,0.,local.y)+travel*ray;
    bool wall=travel<bottom;
    vec2 surface=wall?vec2(lengths.x<lengths.y?hit.z:hit.x,hit.y):hit.xz;
    vec2 uv=surface*6.;
    vec2 deriv=fwidth(uv);
    vec2 grid=abs(fract(uv)-.5);
    float seam=smoothstep(.455,.491,max(grid.x,grid.y))*(1.-smoothstep(.055,.52,max(deriv.x,deriv.y)));
    float variation=hash(floor(uv));
    float net=caustic(hit.xz+hit.y*.68,time)+.44*caustic(hit.zx*.79+hit.y,-time);
    vec3 tile=mix(vec3(.047,.332,.358),vec3(.148,.514,.517),variation*.63);
    tile=mix(tile,vec3(.29,.53,.53),seam*.64);
    tile*=(wall?.53:1.)*(.84+.076*mid+.39*net);
    vec3 transmit=exp(-vec3(.94,.365,.236)*travel);
    vec3 pool=mix(vec3(.008,.143,.176),tile,transmit);
    float d=min(min(local.x,span.x-local.x),min(local.y,span.y-local.y));
    pool*=.61+.39*smoothstep(0.,.45,d+slope.x);
    pool*=mix(1.,.51,dusk);
    float sparkle=pow(max(0.,dot(reflect(-eye,n),sun)),520.);
    vec3 col=mix(pool,mirror,fresnel)+vec3(1.,.88,.65)*sparkle*5.;
    gl_FragColor = vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Reflect the live viewpoint across a horizontal surface. The oblique
// near plane keeps geometry below that level out of the reflection.
export function horizontalMirror(target){
  const virtual=new T.PerspectiveCamera(),matrix=new T.Matrix4();
  const aim=new T.Vector3(),clip=new T.Vector4(),q=new T.Vector4();
  const plane=new T.Plane(),up=new T.Vector3(0,1,0);
  function reflect(renderer,scene,camera,level){
    virtual.position.copy(camera.position);
    virtual.position.y=2*level-camera.position.y;
    camera.getWorldDirection(aim).add(camera.position);
    aim.y=2*level-aim.y;
    virtual.up.copy(camera.up);
    virtual.up.y*=-1;
    virtual.lookAt(aim);
    virtual.near=camera.near;
    virtual.far=camera.far;
    virtual.updateMatrixWorld();
    virtual.projectionMatrix.copy(camera.projectionMatrix);
    matrix.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse);
    plane.set(up,-level).applyMatrix4(virtual.matrixWorldInverse);
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const e=virtual.projectionMatrix.elements;
    q.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
    clip.multiplyScalar(2/clip.dot(q));
    e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1-.00005;e[14]=clip.w;
    virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert();
    const previous=renderer.getRenderTarget();
    const shadows=renderer.shadowMap.autoUpdate;
    try{
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);
      renderer.render(scene,virtual);
    }finally{
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate=shadows;
    }
  }
  return {matrix,reflect};
}

export function makePool(group, feature, height, lighting) {
  const [a,,c]=feature.ring;
  const level=height-.075;
  const target=new T.WebGLRenderTarget(896,560,{type:T.HalfFloatType,depthBuffer:true});
  const {matrix,reflect}=horizontalMirror(target);
  const uniforms={
    time:{value:0},dusk:{value:0},reflection:{value:target.texture},
    mirrorMatrix:{value:matrix},sun:{value:lighting.direction}
  };
  const surface=new T.Mesh(new T.PlaneGeometry(c[0]-a[0],a[1]-c[1]),new T.ShaderMaterial({
    uniforms, fragmentShader:ripples,
    vertexShader:`
      uniform mat4 mirrorMatrix;
      varying vec4 projector;
      varying vec3 point;
      varying vec2 vUv;
      void main() {
        vec4 world=modelMatrix*vec4(position,1.);
        point=world.xyz;
        vUv=uv;
        projector=mirrorMatrix*world;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`
  }));
  surface.position.set((a[0]+c[0])/2,level,(a[1]+c[1])/2);
  surface.rotation.x=-Math.PI/2;
  group.add(surface);
  const frustum=new T.Frustum();
  const depth=new T.Matrix4();
  let last=-1, lastDusk=false;
  function render(renderer,scene,camera,time,dusk,mode){
    uniforms.time.value=time;
    uniforms.dusk.value=Number(dusk);
    if(mode==='region'||!group.parent.visible||camera.position.y<=level+.03)return;
    if(time-last<(mode==='site'?.22:.064)&&lastDusk===dusk)return;
    camera.updateMatrixWorld();
    depth.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(depth);
    if(!frustum.intersectsObject(surface))return;
    lastDusk=dusk;
    last=time;
    surface.visible=false;
    try{reflect(renderer,scene,camera,level);}
    finally{surface.visible=true;}
  }
  return {render};
}
