import * as T from '../vendor/three.module.min.js';

const urls = new Map();

export function asset(name) {
  if (urls.has(name)) return urls.get(name);
  const embedded = document.getElementById('asset-art/' + name);
  if (!embedded) return new URL('../data/art/' + name + '?revision=3', import.meta.url).href;
  const raw = atob(embedded.textContent);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], {type: embedded.dataset.mime}));
  urls.set(name, url);
  embedded.remove();
  return url;
}

export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export async function loadMaterials(renderer) {
  const images = {};
  const loader = new T.TextureLoader();
  const files = [
    'grass_ground', 'grass_ground-n', 'japanese_stone_wall', 'japanese_stone_wall-n',
    'concrete_pavers', 'concrete_pavers-n', 'roof_slates_02', 'wood_floor_deck',
    'wood_floor_deck-n', 'white_plaster_02', 'oak_wood_planks', 'rough_linen','astam_wool.jpg',
    'marble_01', 'white_plaster_02-n', 'slate_floor-n', 'slate_floor', 'gravel_stones', 'bark_brown_01', 'himalaya.jpg', 'valley.jpg',
  ];
  await Promise.all(files.map(async key => {
    const texture = await loader.loadAsync(asset(key.includes('.') ? key : key + '.webp'));
    if (!key.endsWith('-n')) texture.colorSpace = T.SRGBColorSpace;
    if (!key.endsWith('.jpg')) texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = Math.min(12, renderer.capabilities.getMaxAnisotropy());
    images[key] = texture;
  }));

  return resortMaterials(images);
}

// A texture dictionary also lets the Blender exporter use the exact browser palette.
export function resortMaterials(images) {
  function surface(color, texture, size = 1, roughness = .86, strength = .65) {
    const options = {color, roughness, side:T.DoubleSide};
    if (texture) options.map = images[texture];
    if (images[texture + '-n']) {
      options.normalMap = images[texture + '-n'];
      options.normalScale = new T.Vector2(strength,strength);
    }
    const mat = new T.MeshStandardMaterial(options);
    mat.userData.meters = size;
    if(texture==='oak_wood_planks'||texture==='roof_slates_02'||texture==='bark_brown_01'){
      mat.bumpMap=images[texture];
      mat.bumpScale=texture==='roof_slates_02'?.036:texture==='oak_wood_planks'?.009:.025;
    }
    mat.userData.grain=texture==='oak_wood_planks';
    mat.userData.masonry=texture==='japanese_stone_wall';
    return mat;
  }

  const deck=surface(0xfff8eb,'wood_floor_deck',2.8,.53,.54);
  deck.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float timberLuma=dot(diffuseColor.rgb,vec3(.38,.51,.11));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(timberLuma),.303)*vec3(1.24,1.147,.977);
      float timberSheen=clamp(timberLuma*.98,.02,.164);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.056-timberSheen,.38,.65);`);
  };
  const tile=surface(0xe2d3ba,'marble_01',3.18,.71);
  tile.normalMap=images['white_plaster_02-n'];
  tile.normalScale=new T.Vector2(.21,.21);
  tile.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 grid=vMapUv*vec2(4.,3.);
      grid.x+=.5*mod(floor(grid.y),2.);
      vec2 dist=abs(fract(grid)-.5);
      float edge=max(dist.x,dist.y);
      float grout=smoothstep(.493-min(.025,fwidth(edge)*.40),.499,edge);
      float stone=fract(sin(dot(floor(grid),vec2(43.12,71.4)))*3412.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.59,.516,.417),.24)*(.78+.105*stone)*(1.-.41*grout);
    `);
  };
  // Woven diamond bands follow the cloth coordinates through every crease.
  const weave=surface(0x345c60,'rough_linen',.81,.92);
  weave.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 cloth=vMapUv;
      vec2 p=abs(fract(cloth*vec2(4.,3.)+.5)-.5);
      float diamond=p.x+p.y;
      float aa=max(.015,fwidth(diamond));
      float thread=1.-smoothstep(.026,.026+aa,abs(diamond-.32));
      float center=1.-smoothstep(.12,.12+aa,diamond);
      float seam=1.-smoothstep(.006,.013,abs(abs(cloth.y-.5)-.406));
      vec3 wool=texture2D(map,cloth*1.75).rgb;
      float fade=1.-smoothstep(.15,.44,aa);
      diffuseColor.rgb=mix(diffuseColor.rgb,wool*vec3(1.,.65,.31),.91*center*fade);
      diffuseColor.rgb=mix(diffuseColor.rgb,wool*vec3(.98,.83,.65),max(seam,thread*.86)*fade);
    `);
  };
  // Polished glazing stays transparent square-on and reflects the
  // environment at grazing angles, without a milky diffuse layer.
  const pane=new T.MeshPhysicalMaterial({color:0x263a37,roughness:.084,metalness:.04,
    clearcoat:.18,envMapIntensity:1.33,transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide});
  pane.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float oblique=1.-abs(dot(normalize(vViewPosition),normal));
      diffuseColor.a=.091+.49*pow(oblique,2.6);
      outgoingLight+=vec3(.029,.045,.048);
      #include <opaque_fragment>
    `);
  };
  const bath=new T.MeshPhysicalMaterial({color:0x194c4d,roughness:.165,clearcoat:1,envMapIntensity:1.21});
  return {
    images,deck,tile,pane,bath,weave,
    laurel:surface(0x395730),sprout:surface(0x789344),
    blossom:surface(0xe04142),marigold:surface(0xffac1c),cream:surface(0xffecc6),
    shutter:surface(0x598b85,'white_plaster_02',1.44,.64,.33),
    copper:new T.MeshStandardMaterial({color:0x956647,metalness:.57,roughness:.47,side:T.DoubleSide}),
    mulch:surface(0xd2a172,'gravel_stones',1.27,.94),
    rope:surface(0xe2c48c,'rough_linen',.22),
    ochre:surface(0xe7b77f,'white_plaster_02',2.55),
    sage:surface(0xabc3ba,'white_plaster_02',2.55),
    zinc:surface(0x6992a1,'roof_slates_02',2.2,.56),
    saffron:surface(0xd69743,'rough_linen',.65),
    madder:surface(0x9c3f2d,'rough_linen',.8),
    villageGlass:new T.MeshStandardMaterial({color:0x364849,roughness:.4,metalness:.19,emissive:0xffad5d,emissiveIntensity:0}),
    ivory:surface(0xfff2da,'rough_linen',.71),
    stone: surface(0xcebfad, 'japanese_stone_wall', 3.3, .92, .92),
    slate: surface(0xb0a59a, 'slate_floor', 2.9),
    plaster: surface(0xf5e6cf, 'white_plaster_02', 2.35),
    roof: surface(0x809098, 'roof_slates_02', 2.86, .68),
    rust: surface(0xb17858, 'roof_slates_02', 2.3),
    timber: surface(0xbd986c, 'oak_wood_planks', 2.46,.58),
    beam: surface(0x835839, 'oak_wood_planks', 1.92,.71),
    paving: surface(0xddd3c0,'concrete_pavers',2.75,.88,.33),
    path: surface(0xf6e9d0, 'gravel_stones', 1.9),
    bark: surface(0x978675, 'bark_brown_01', 1.7),
    linen: surface(0xffe0a5, 'rough_linen', .88),
    blue: surface(0x376566, 'rough_linen', .76),
    bronze: new T.MeshStandardMaterial({color:0x4b4136, metalness:.6,roughness:.4}),
    brass: new T.MeshStandardMaterial({color:0xc39960, metalness:.65,roughness:.28}),
    ebony: surface(0x282621),
    ceramic: surface(0x946049, 'white_plaster_02', 1),
    light: new T.MeshStandardMaterial({color:0xffd088,emissive:0xffad55,emissiveIntensity:3.94}),
    glass: new T.MeshPhysicalMaterial({color:0x374444, metalness:.26, roughness:.12,
      clearcoat:1, clearcoatRoughness:.055, envMapIntensity:1.15, side:T.DoubleSide}),
  };
}
