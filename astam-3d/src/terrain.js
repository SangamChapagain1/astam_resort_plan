import * as T from '../vendor/three.module.min.js';

export async function loadWorld() {
  const read = async file => {
    const embedded = document.getElementById('asset-' + file);
    if (embedded) {
      const bytes = Uint8Array.from(atob(embedded.textContent), character => character.charCodeAt(0));
      return new Response(bytes);
    }
    const response = await fetch(new URL('../data/' + file, import.meta.url));
    if (!response.ok) throw new Error('Cannot load ' + file);
    return response;
  };
  const world = await (await read('world.json')).json();
  world.neighborhood=await (await read('neighborhood.json')).json();
  await Promise.all(world.grids.map(async grid => {
    const data = new DataView(await (await read(grid.file)).arrayBuffer());
    if (data.byteLength !== grid.width * grid.height * 4) throw new Error('Invalid elevation grid');
    grid.values = Float32Array.from({length: grid.width * grid.height}, (_, i) => data.getFloat32(i * 4, true));
    if (grid.values.some(value => !Number.isFinite(value))) throw new Error('Incomplete elevation grid');
    if(grid.mask){
      grid.fields=new Uint8Array(await (await read(grid.mask)).arrayBuffer());
      if(grid.fields.length!==data.byteLength)throw new Error('Invalid field mask');
    }
    grid.maxX = grid.minX + (grid.width - 1) * grid.step;
    grid.maxZ = grid.minZ + (grid.height - 1) * grid.step;
  }));
  return world;
}

const contains = (g, x, z) => x >= g.minX && x <= g.maxX && z >= g.minZ && z <= g.maxZ;

function sample(g, x, z) {
  const u = T.MathUtils.clamp((x - g.minX) / g.step, 0, g.width - 1);
  const v = T.MathUtils.clamp((z - g.minZ) / g.step, 0, g.height - 1);
  const i = Math.min(Math.floor(u), g.width - 2), j = Math.min(Math.floor(v), g.height - 2);
  const a = u - i, b = v - j, p = j * g.width + i;
  const nw = g.values[p], ne = g.values[p + 1], sw = g.values[p + g.width], se = g.values[p + g.width + 1];
  return a + b <= 1 ? nw + a * (ne - nw) + b * (sw - nw) : se + (1-a) * (sw-se) + (1-b) * (ne-se);
}

export function createGround(scene, grids, art) {
  const order = [...grids].sort((a,b) => a.step - b.step);
  const base = sample(order[0], 0, 0);
  // Make the adjoining edges identical, using the same triangle interpolation for walking.
  for (let n = order.length - 2; n >= 0; n--) {
    const grid = order[n], outer = order[n+1];
    for (let j = 0; j < grid.height; j++) for (let i = 0; i < grid.width; i++) {
      const edge = Math.min(i,j,grid.width-1-i,grid.height-1-j);
      if (edge >= 4) continue;
      const p = j * grid.width + i;
      const coarse = sample(outer, grid.minX + i*grid.step, grid.minZ + j*grid.step);
      grid.values[p] = T.MathUtils.lerp(coarse, grid.values[p], T.MathUtils.smoothstep(edge,0,4));
    }
  }
  const elevation = (x,z) => sample(order.find(grid => contains(grid,x,z)) ?? order.at(-1), x,z);
  const floor = (x,z) => elevation(x,z) - base;
  const parcel=order[0], terrain=order.find(g=>g.id==='hills')??parcel;
  const fieldMap=new T.DataTexture(parcel.fields??new Uint8Array(4),parcel.fields?parcel.width:1,parcel.fields?parcel.height:1,T.RGBAFormat);
  fieldMap.minFilter=T.LinearMipmapLinearFilter;
  fieldMap.magFilter=T.LinearFilter;
  fieldMap.generateMipmaps=fieldMap.needsUpdate=true;
  const fieldAt=(x,z,band=0)=>{
    if(!parcel.fields||!contains(parcel,x,z))return 0;
    const i=Math.round((x-parcel.minX)/parcel.step),j=Math.round((z-parcel.minZ)/parcel.step);
    return parcel.fields[4*(j*parcel.width+i)+band]/255;
  };
  const paths={fields:{value:fieldMap},proposals:{value:1},contours:{value:0},datum:{value:base},roads:{value:null},village:{value:1},mask:{value:null},visible:{value:1},warmth:{value:0}};
  const meadow = land(art, true,paths), mountains = land(art, false,paths);
  order.forEach((g,n) => {
    const inner = order[n-1];
    const aligned = inner && [inner.minX-g.minX,inner.maxX-g.minX,inner.minZ-g.minZ,inner.maxZ-g.minZ]
      .every(distance => Math.abs(distance/g.step-Math.round(distance/g.step)) < 1e-7);
    const positions = new Float32Array(g.values.length*3);
    const triangles = [];
    for (let j=0;j<g.height;j++) for (let i=0;i<g.width;i++) {
      const p=j*g.width+i, x=g.minX+i*g.step, z=g.minZ+j*g.step;
      positions.set([x, g.values[p]-base-(n && !aligned ? .035 : 0), z],p*3);
      if (i===g.width-1 || j===g.height-1 || (aligned && contains(inner,x+g.step*.5,z+g.step*.5))) continue;
      triangles.push(p,p+g.width,p+1,p+1,p+g.width,p+g.width+1);
    }
    const geom = new T.BufferGeometry();
    geom.setAttribute('position',new T.BufferAttribute(positions,3));
    geom.setIndex(triangles);
    geom.computeVertexNormals();
    const local=g.step<=6;
    const mesh = new T.Mesh(geom, local ? meadow : mountains);
    mesh.receiveShadow = local;
    mesh.name='Ground · '+g.id;
    scene.add(mesh);
  });
  return {floor,elevation,base,paths,fieldAt,local:parcel,raw:(x,z)=>sample(terrain,x,z),
          walkGrid:order.find(g=>g.id==='local')??parcel,extent:order.at(-1)};
}

// The terrain and the two reprojected optical rasters share one metre grid.
function land(art, close,paths) {
  const material = new T.MeshLambertMaterial({color:0xffffff});
  material.customProgramCacheKey=()=>close?'meadow':'region';
  material.onBeforeCompile = shader => {
    shader.uniforms.warmLight=paths.warmth;
    shader.uniforms.trailMask=paths.mask;
    shader.uniforms.villageMap=paths.roads;
    shader.uniforms.fieldMap=paths.fields;
    shader.uniforms.showProposals=paths.proposals;
    shader.uniforms.showContours=paths.contours;
    shader.uniforms.groundDatum=paths.datum;
    shader.uniforms.showVillage=paths.village;
    shader.uniforms.showTrails=paths.visible;
    shader.uniforms.highlands={value:art.images['himalaya.jpg']};
    shader.uniforms.valley={value:art.images['valley.jpg']};
    shader.uniforms.grass={value:art.images.grass_ground};
    shader.uniforms.detail={value:art.images['grass_ground-n']};
    shader.uniforms.soil={value:art.images.gravel_stones};
    shader.vertexShader = 'varying vec3 terrainPos;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nterrainPos=position;');
    shader.fragmentShader = `
      varying vec3 terrainPos;
      uniform sampler2D highlands, valley, grass, detail, soil, trailMask;
      uniform float showTrails,warmLight,showVillage;
      uniform sampler2D villageMap,fieldMap;
      uniform float showProposals,showContours,groundDatum;
      float hash(vec2 p){
        vec3 p3=fract(p.xyx*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float field(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      vec2 p=terrainPos.xz;
      float dist=max(abs(p.x),abs(p.y));
      vec2 largeUV=vec2(.5+p.x/92160.,(40320.-p.y)/86400.);
      vec3 albedo=texture2D(highlands,largeUV).rgb;
      float coverage = smoothstep(0.,.02,largeUV.y)*smoothstep(.0003,.004,dot(albedo,vec3(1.)));
      float noiseLarge=field(p*.0017)*.55+field(p*.0083)*.45;
      vec3 farm=mix(vec3(.044,.071,.028),vec3(.167,.188,.087),noiseLarge);
      albedo=mix(farm,albedo,coverage);
      if(dist<7620.) {
        vec3 nearRGB=texture2D(valley,vec2(.5)+p*vec2(1.,-1.)/15360.).rgb;
        albedo=mix(nearRGB,albedo,smoothstep(6300.,7600.,dist));
      }
      vec3 enhanced=albedo*vec3(1.02,1.13,.93);
      float forest=1.-smoothstep(.06,.33,albedo.r+albedo.g+albedo.b);
      enhanced=mix(enhanced,enhanced*vec3(.84,1.14,.83)+vec3(.006,.011,.003),forest*.82);
      diffuseColor.rgb=enhanced;
      ${close ? `
        float cover=field(p*.034)*.55+field(p*.16)*.28+field(p*.49)*.17;
        vec3 tuft=texture2D(grass,p*.23).rgb;
        vec3 tufts=texture2D(grass,mat2(.54,-.84,.84,.54)*p*.069).rgb;
        float dryness=field(p*.127)*.51+field(p*1.03)*.29+field(p*3.81)*.2;
        vec3 lawn=(tuft*.76+tufts*.24)*mix(vec3(.178,.633,.42),vec3(.736,1.385,.924),cover);
        // Vary the scale and direction of the thatch. A darker understory
        // shows through the fine blades in wetter patches.
        vec3 shoots=texture2D(grass,mat2(.44,.897,-.897,.44)*p*.469).rgb;
        lawn*=.48+dryness*.67;
        lawn*=clamp(.49+shoots*vec3(2.21,2.19,3.07),.58,1.48);
        lawn=mix(lawn,vec3(.026,.068,.019)*(.78+1.4*shoots),.49*(1.-smoothstep(.23,.63,cover)));
        lawn=mix(lawn,lawn*vec3(1.54,.99,.85),.5*smoothstep(.51,.79,dryness));
        vec3 dirt=texture2D(soil,p*.53).rgb*vec3(.53,.52,.38);
        lawn=mix(lawn,dirt,smoothstep(.69,.95,cover)*.53);
        // One continuous material across level beds, sunlit lips and steep earth faces.
        vec4 plot=texture2D(fieldMap,p/264.5+.5);
        float edgeNoise=field(p*2.1)*.49+field(p*.60)*.51;
        float bank=smoothstep(.13,.93,plot.b+(edgeNoise-.5)*.36)*plot.r;
        float grain=plot.a*12.0+field(p*.29)*.082;
        float rows=(.5+.5*cos(grain*12.4))*(1.-smoothstep(.04,.29,fwidth(grain)));
        vec3 leaf=mix(vec3(.026,.093,.026),vec3(.234,.234,.061),plot.g);
        vec3 crop=leaf*(.66+dryness*.44+rows*.17+edgeNoise*.26);
        crop=mix(crop,crop*tufts*4.3,.53)+tuft*vec3(.071,.12,.046);
        crop*=.66+.36*edgeNoise+.27*field(p*3.04);
        // Preserve the crop rows while breaking up flat bands at walking height.
        float closeUp=1.-smoothstep(18.,56.,length(terrainPos-cameraPosition));
        vec3 stubble=texture2D(grass,p*1.044).rgb;
        vec3 fine=clamp(.55+stubble*vec3(2.66,2.32,2.68),.63,1.48);
        lawn=mix(lawn,crop,.84*plot.r);
        lawn*=mix(vec3(1.),fine,closeUp*.92);
        vec3 bankSoil=mix(dirt*vec3(.91,.68,.52),vec3(.05,.083,.023)*(.55+dryness),smoothstep(.36,.66,edgeNoise));
        lawn=mix(lawn,bankSoil*.73,bank*.94);
        vec2 pathUV=p/vec2(160.,240.)+.5;
        float track=texture2D(trailMask,pathUV).r*showTrails;
        track=smoothstep(.10,.72,track+((field(p*5.)*.61+field(p*13.)*.39)-.5)*.52);
        vec3 grit=texture2D(soil,p*.332).rgb;
        vec3 shale=texture2D(soil,mat2(.82,.57,-.57,.82)*p*.121).rgb;
        grit=mix(grit,shale,.23+.38*smoothstep(.25,.83,edgeNoise));
        float fleck=dot(grit,vec3(.25,.64,.11));
        grit*=clamp(.64+fleck*2.54,.62,1.42);
        vec3 gravel=grit*vec3(.92,.85,.716)*(.79+dryness*.4)+vec3(.017,.012,.008);
        float verge=abs(track-.5)*2.;
        gravel*=.75+.29*edgeNoise+.24*field(p*1.49);
        lawn=mix(lawn,gravel,track);
        lawn=mix(lawn,dirt*.83,(1.-verge)*.6);
        lawn*=1.-.14*track*(1.-track)*4.;
        float edge=smoothstep(62.,210.,length(p*vec2(1.,.7))+cover*42.);
        diffuseColor.rgb=mix(lawn,enhanced*(.88+.24*cover),edge);
        vec4 roads=texture2D(villageMap,p/1536.+.5);
        vec2 road=roads.rg*showVillage;
        vec3 stoneRoad=mix(vec3(.115,.105,.091),grit*.55,.44);
        vec3 earthRoad=gravel*vec3(.96,.81,.66);
        diffuseColor.rgb=mix(diffuseColor.rgb,earthRoad,road.r);
        diffuseColor.rgb=mix(diffuseColor.rgb,stoneRoad,road.g);
        float arrival=max(roads.b*showVillage,roads.a*showProposals);
        vec3 fineTrack=mix(gravel*vec3(1.04,1.,.927),vec3(.27,.225,.166),.18);
        fineTrack*=.76+.29*cover+.17*edgeNoise;
        diffuseColor.rgb=mix(diffuseColor.rgb,fineTrack,arrival);
        float metres=terrainPos.y+groundDatum;
        float delta=max(.015,fwidth(metres));
        float major=abs(fract(metres*.2+.5)-.5)*5.;
        float minor=abs(fract(metres+.5)-.5);
        float contour=(1.-smoothstep(.0,1.22*delta,major))*.92;
        contour=max(contour,(1.-smoothstep(.0,.79*delta,minor))*.49*(1.-smoothstep(.16,.66,delta)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.71,.37),contour*showContours*(1.-smoothstep(90.,119.,dist)));
      ` : ''}
    `);
    if(close) shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      vec3 ripple = texture2D(detail,p*.23).xyz*2.-1.;
      ripple=mix(ripple,texture2D(detail,p*1.044).xyz*2.-1.,closeUp*.37);
      // Perturb gravel normals in surface coordinates from the stone
      // texture. The physical path and survey elevations stay untouched.
      vec3 dxLand=dFdx(terrainPos),dyLand=dFdy(terrainPos);
      vec3 nLand=transpose(mat3(viewMatrix))*normal;
      vec3 rx=cross(dyLand,nLand),ry=cross(nLand,dxLand);
      float detLand=dot(dxLand,rx);
      vec3 stoneSlope=(rx*dFdx(fleck)+ry*dFdy(fleck))*.026*sign(detLand)/max(.000001,abs(detLand));
      float hard=max(track,max(max(road.x,road.y),arrival));
      vec3 grainNormal=mix(vec3(ripple.x,0.,ripple.y)*.81,clamp(-stoneSlope,vec3(-.51),vec3(.51)),hard);
      normal=normalize(normal+mat3(viewMatrix)*grainNormal*(.41+.59*closeUp));
    `);
    // Preserve shadow detail in satellite imagery. The optical data already
    // contains contrast from the mountain faces and the acquisition sun.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float altitude=smoothstep(900.,3900.,terrainPos.y);
      float remote=smoothstep(160.,2000.,length(p));
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*1.05,remote*.56);
      float air=length(terrainPos-cameraPosition);
      float haze=(1.-exp(-air*.000033)) * mix(.82,.43,altitude);
      float mist=exp(-abs(terrainPos.y+250.)*.0011)*smoothstep(700.,10000.,air);
      float aerial=smoothstep(400.,2800.,cameraPosition.y);
      haze=clamp(haze+mist*.148,0.,.72)*mix(1.,.223,aerial);
      outgoingLight*=mix(1.,1.115,aerial);
      vec3 skyAir=mix(vec3(.304,.42,.54),vec3(.426,.554,.68),altitude);
      vec3 twilight=mix(vec3(.472,.306,.253),vec3(.78,.491,.349),altitude);
      float late=warmLight;
      skyAir=mix(skyAir,twilight,late*.75);
      outgoingLight*=mix(vec3(1.),vec3(1.25,.88,.705),late*remote);
      outgoingLight=mix(outgoingLight,skyAir,haze);
      #include <opaque_fragment>
    `);
  };
  material.fog=false;
  return material;
}

export function lightWorld(scene, sky, renderer) {
  const sun=new T.DirectionalLight(0xffedd3,3.3);
  const fill=new T.HemisphereLight(0xc4daec,0x9d855c,.46);
  scene.fog=new T.FogExp2(0xc8d6df,.00054);
  sun.castShadow=true;
  sun.shadow.mapSize.setScalar(Math.min(3072,renderer.capabilities.maxTextureSize));
  sun.shadow.bias=-.00012;
  sun.shadow.normalBias=.018;
  sun.shadow.radius=2;
  scene.add(sun,sun.target,fill);
  const direction=new T.Vector3();
  let skyFill=.72,outsideExposure=1;
  function setLight(dusk){
    sky.update(dusk);
    direction.copy(sky.sunDir);
    direction.normalize();
    sun.color.set(dusk?0xffb06d:0xffe4bb);
    sun.intensity=dusk?3.79:4.62;
    scene.environmentIntensity=dusk?.47:.755;
    skyFill=dusk?.79:.68;
    scene.fog.color.set(dusk?0xc6997c:0xbdced7);
    renderer.toneMappingExposure=outsideExposure=dusk?1.73:1.87;
  }
  setLight(false);
  let reach=0,insideLight=0;
  const outsideSky=fill.color.clone(),outsideGround=fill.groundColor.clone();
  const windowLight=new T.Color(0xffecce),floorBounce=new T.Color(0xcb986f);
  function update(actor,mode,indoors=false,dt=0){
    // Ease the existing sky fill toward the warmer indirect light of the
    // timber interior. Preserve the physical direction of the afternoon sun.
    insideLight+=(Number(indoors)-insideLight)*(1-Math.exp(-dt*6));
    fill.color.lerpColors(outsideSky,windowLight,insideLight);
    fill.groundColor.lerpColors(outsideGround,floorBounce,insideLight);
    fill.intensity=skyFill+insideLight*.35;
    // Exposure settles after crossing a threshold, like an eye adapting
    // to the change from the sunlit terrace to the interior.
    renderer.toneMappingExposure=outsideExposure*(1.+.31*insideLight);
    const close=mode==='walk';
    const r=close?24:135;
    if(reach!==r){
      reach=r;
      Object.assign(sun.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:1,far:550});
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias=close?.011:.082;
    }
    if(close) sun.target.position.set(Math.round(actor.x/3)*3,Math.round(actor.y/3)*3,Math.round(actor.z/3)*3);
    else sun.target.position.set(0,0,0);
    sun.position.copy(sun.target.position).addScaledVector(direction,260);
    sun.target.updateMatrixWorld();
  }
  return {setLight,update,direction};
}
