import {HDRLoader} from '../vendor/jsm/loaders/HDRLoader.js';

// Where the sun should stand over the real valley: afternoon from the south-southwest,
// sunset low in the west. The HDR photographs are rotated to put their sun there.
const SUN_BEARING = {day: [-.83, .55], dusk: [-.88, -.48]};
const SUN_CAP = 7;

function analyse(texture) {
  const {width, height, data} = texture.image;
  const stride = data.length / (width * height);
  let best = 0, at = 0;
  for (let i = 0; i < width * height; i++) {
    const k = i * stride, l = data[k] * .2126 + data[k + 1] * .7152 + data[k + 2] * .0722;
    if (l > best) {
      best = l;
      at = i;
    }
  }
  const col = at % width, row = Math.floor(at / width);
  const k = at * stride, peak = Math.max(data[k], data[k + 1], data[k + 2]);
  return {
    u: (col + .5) / width, v: 1 - (row + .5) / height,
    color: [data[k] / peak, data[k + 1] / peak, data[k + 2] / peak],
    stride, width, height,
  };
}

// Rotate about the vertical axis (a column shift in equirect) and pull the sun out of the
// light probe so the shadow-casting directional light owns direct sunlight.
function orient(T, texture, info, bearing) {
  const {width, height, stride} = info;
  const src = texture.image.data;
  const targetU = Math.atan2(bearing[1], bearing[0]) / (2 * Math.PI) + .5;
  const shift = Math.round((targetU - info.u) * width);
  const out = new Float32Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const from = (row * width + col) * stride;
      const to = (row * width + ((col + shift) % width + width) % width) * 4;
      let r = src[from], g = src[from + 1], b = src[from + 2];
      const l = r * .2126 + g * .7152 + b * .0722;
      if (l > SUN_CAP) {
        const s = SUN_CAP / l;
        r *= s;
        g *= s;
        b *= s;
      }
      out[to] = r;
      out[to + 1] = g;
      out[to + 2] = b;
      out[to + 3] = 1;
    }
  }
  const tex = new T.DataTexture(out, width, height, T.RGBAFormat, T.FloatType);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.LinearSRGBColorSpace;
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.wrapS = T.RepeatWrapping;
  tex.flipY = true;
  tex.needsUpdate = true;
  const az = (targetU - .5) * 2 * Math.PI, el = (info.v - .5) * Math.PI;
  const dir = new T.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  let horizon = [0, 0, 0], n = 0;
  const lo = Math.floor(height * .42), hi = Math.floor(height * .47);
  for (let row = lo; row < hi; row++) for (let col = 0; col < width; col += 8) {
    const k = (row * width + col) * 4;
    horizon[0] += out[k];
    horizon[1] += out[k + 1];
    horizon[2] += out[k + 2];
    n++;
  }
  horizon = horizon.map(v => v / n);
  return {texture: tex, data: out, dir, color: new T.Color(...info.color), horizon: new T.Color(...horizon)};
}

export async function createSky(T, scene, renderer, asset) {
  const loader = new HDRLoader().setDataType(T.FloatType);
  const [dayRaw, duskRaw] = await Promise.all(['sky_day.hdr', 'sky_dusk.hdr'].map(n => loader.loadAsync(asset(n))));
  const day = orient(T, dayRaw, analyse(dayRaw), SUN_BEARING.day);
  const duskSky = orient(T, duskRaw, analyse(duskRaw), SUN_BEARING.dusk);
  dayRaw.dispose();
  duskRaw.dispose();

  const sunDir = new T.Vector3(), sunColor = new T.Color(), fogColor = new T.Color();
  const material = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      dayMap: {value: day.texture}, duskMap: {value: duskSky.texture}, blend: {value: 0},
      sunDir: {value: sunDir}, sunColor: {value: sunColor}, fogColor: {value: fogColor}, exposure: {value: 1},
    },
    vertexShader: `varying vec3 vDir;
      void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }`,
    fragmentShader: `uniform sampler2D dayMap, duskMap; uniform float blend, exposure; uniform vec3 sunDir, sunColor, fogColor;
      varying vec3 vDir;
      vec2 eq(vec3 d){ return vec2(atan(d.z, d.x) * .1591549 + .5, asin(clamp(d.y, -1., 1.)) * .3183099 + .5); }
      void main(){
        vec3 d = normalize(vDir);
        vec3 q = normalize(vec3(d.x, max(d.y, .012), d.z));
        vec3 c = mix(texture2D(dayMap, eq(q)).rgb, texture2D(duskMap, eq(q)).rgb, blend);
        float a = dot(d, sunDir);
        c += sunColor * (smoothstep(.99988, .99994, a) * 400. + pow(max(a, 0.), 900.) * 8. + pow(max(a, 0.), 60.) * .35);
        c = mix(c, fogColor, (1.-smoothstep(-.04, .095, d.y)) * .66);
        gl_FragColor = vec4(c * exposure, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(1000, 48, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = -100;
  dome.onBeforeRender = (_r, _s, camera) => { dome.position.copy(camera.position); dome.updateMatrixWorld(); };
  scene.add(dome);

  const pmrem = new T.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const environments = new Map();
  function update(dusk) {
    const sky = dusk ? duskSky : day;
    material.uniforms.blend.value = Number(dusk);
    material.uniforms.exposure.value = dusk ? .325 : 1.06;
    // The ray-traced daylight pass uses this same late-afternoon direction.
    const [sx,sz]=dusk?SUN_BEARING.dusk:SUN_BEARING.day;
    sunDir.set(sx,dusk?.225:.56,sz).normalize();
    sunColor.copy(sky.color);
    fogColor.copy(sky.horizon).lerp(new T.Color(dusk ? 0xf6c0a0 : 0xc1d9e7),.46);
    if (!environments.has(sky)) environments.set(sky, pmrem.fromEquirectangular(sky.texture));
    scene.environment = environments.get(sky).texture;
  }
  update(false);
  return {update, sunDir, sunColor, fogColor, dome};
}
