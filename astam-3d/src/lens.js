import * as T from '../vendor/three.module.min.js';

// One linear-light colour and depth pass. Keep the ground-contact radius in
// world metres, so the halo doesn't grow with the resolution of the display.
export function lens(renderer){
  const size=new T.Vector2();
  const enabled=renderer.extensions.has('EXT_color_buffer_float');
  if(!enabled)return (scene,camera)=>renderer.render(scene,camera);
  const target=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthBuffer:true,samples:Math.min(2,renderer.capabilities.maxSamples),
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
  });
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2);
  const uniforms={
    frame:{value:target.texture},zMap:{value:target.depthTexture},pixel:{value:new T.Vector2()},
    nearFar:{value:new T.Vector2()},focal:{value:1},dusk:{value:0},sunPixel:{value:new T.Vector2()},
    scatter:{value:0}
  };
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D frame,zMap;
      uniform vec2 pixel,nearFar,sunPixel;
      uniform float focal,dusk,scatter;
      float grain(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float depth(vec2 uv){
        float z=texture2D(zMap,uv).r;
        return nearFar.x*nearFar.y/(nearFar.y-z*(nearFar.y-nearFar.x));
      }
      // Opposing samples cancel out on a planar surface, even on slopes.
      float occlusion(float z){
        float coverage=0.;
        float theta=grain(floor(gl_FragCoord.xy))*.75;
        vec2 axis=vec2(cos(theta),sin(theta));
        mat2 spin=mat2(-.737,.676,-.676,-.737);
        for(int i=0;i<7;i++){
          float t=(float(i)+1.)/7.;
          float radius=.027+.49*t*t;
          vec2 stepUv=axis*pixel*clamp(radius*focal/z,1.2,36.);
          vec2 pair=vec2(z-depth(coord+stepUv),z-depth(coord-stepUv));
          vec2 valid=1.-smoothstep(vec2(radius*1.8),vec2(radius*3.6),abs(pair));
          vec2 slope=clamp(pair/(radius+.008),-1.,1.)*valid;
          coverage+=max(0.,slope.x+slope.y-.074)*(1.-t*.24);
          axis=spin*axis;
        }
        return min(coverage*.126,.50);
      }
      void main(){
        float z=depth(coord);
        vec3 c=texture2D(frame,coord).rgb;
        // Restrained local contrast in linear light. Reduce the gain on strong
        // silhouettes to keep bright skies from leaving halos along the eaves.
        if(z<120.){
          vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
          vec3 east=texture2D(frame,coord+dx).rgb,west=texture2D(frame,coord-dx).rgb;
          vec3 north=texture2D(frame,coord+dy).rgb,south=texture2D(frame,coord-dy).rgb;
          vec3 low=min(min(east,west),min(north,south));
          vec3 high=max(max(east,west),max(north,south));
          vec3 delta=c-.25*(east+west+north+south);
          vec3 weight=(c+.031)/(high-low+c+.031);
          vec3 gain=clamp(.47*delta*weight,-c*.12,c*.15);
          c+=gain*(1.-smoothstep(52.,120.,z));
        }
        if(z<62.) c*=1.-occlusion(z)*(1.-smoothstep(22.,62.,z))*.99;
        vec3 glint=vec3(0.);
        vec2 d=pixel*2.21;
        for(int i=0;i<8;i++){
          float a=2.39996*float(i);
          vec3 tap=texture2D(frame,coord+d*vec2(cos(a),sin(a))*(1.+float(i)*.73)).rgb;
          glint+=clamp(tap-.98,0.,5.);
        }
        c+=glint*.013;
        if(scatter>.001){
          vec2 ray=(sunPixel-coord)*.045;
          vec2 p=coord+ray*grain(gl_FragCoord.xy);
          float fog=0.;
          for(int i=0;i<14;i++){
            p+=ray;
            fog+=(1.-smoothstep(.000003,.000021,1.-texture2D(zMap,p).r))*(1.-float(i)*.051);
          }
          c+=vec3(1.,.724,.396)*scatter*fog*.009;
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 film=gl_FragColor.rgb;
        float light=dot(film,vec3(.26,.63,.11));
        film=mix(film,film*film*(3.-2.*film),.278);
        film+=vec3(-.006,.001,.009)*(1.-smoothstep(.0,.51,light));
        film+=vec3(.012,.004,-.009)*smoothstep(.49,.98,light)*(1.+dusk);
        film=mix(vec3(dot(film,vec3(.26,.63,.11))),film,1.16);
        vec2 lens=coord-.5;
        film*=1.-dot(lens,lens)*.254;
        film+=(grain(gl_FragCoord.xy)-.5)*.004;
        gl_FragColor=vec4(film,1.);
      }`
  }));
  quad.frustumCulled=false;
  scene.add(quad);
  const projected=new T.Vector3();
  return (world,view,golden,sun,mode)=>{
    renderer.getDrawingBufferSize(size);
    if(target.width!==size.x||target.height!==size.y){
      target.setSize(size.x,size.y);
      uniforms.pixel.value.set(1/size.x,1/size.y);
    }
    uniforms.nearFar.value.set(view.near,view.far);
    uniforms.focal.value=size.y*view.projectionMatrix.elements[5]*.5;
    uniforms.dusk.value=Number(golden);
    projected.copy(view.position).addScaledVector(sun,600).project(view);
    uniforms.sunPixel.value.set(.5+.5*projected.x,.5+.5*projected.y);
    const edge=Math.max(Math.abs(projected.x),Math.abs(projected.y));
    uniforms.scatter.value=mode==='walk'&&projected.z<1?(golden?.98:.56)*(1-T.MathUtils.smoothstep(edge,.88,1.35)):0;
    renderer.setRenderTarget(target);
    renderer.render(world,view);
    renderer.setRenderTarget(null);
    renderer.render(scene,camera);
  };
}
