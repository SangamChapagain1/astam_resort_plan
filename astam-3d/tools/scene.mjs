// Offline tools and the browser construct the same scene in local metres.
import fs from 'node:fs';
import * as T from '../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/jsm/loaders/GLTFLoader.js';
import {fittings} from '../src/fittings.js';
import {createGround} from '../src/terrain.js';
import {resortMaterials} from '../src/materials.js';
import {makeRoute,buildSite} from '../src/site.js';

export async function buildOffline(){
  const read=name=>fs.readFileSync(new URL('../data/'+name,import.meta.url));
  const world=JSON.parse(read('world.json'));
  world.neighborhood=JSON.parse(read('neighborhood.json'));
  for(const grid of world.grids){
    const raw=read(grid.file);
    grid.values=new Float32Array(raw.buffer,raw.byteOffset,raw.byteLength/4);
    grid.maxX=grid.minX+(grid.width-1)*grid.step;
    grid.maxZ=grid.minZ+(grid.height-1)*grid.step;
    if(grid.mask)grid.fields=new Uint8Array(read(grid.mask));
  }
  const images={};
  for(const name of fs.readdirSync(new URL('../data/art/',import.meta.url))){
    if(!/\.(jpg|webp)$/.test(name))continue;
    const tex=new T.Texture();
    tex.name=name;
    images[name.replace(/\.webp$/,'')]=tex;
  }
  const art=resortMaterials(images);
  for(const [name,mat] of Object.entries(art))if(mat.isMaterial)mat.name=name;
  const file=read('art/astam_fittings.glb');
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  art.fittings=fittings(gltf,images);
  const scene=new T.Scene(),ground=createGround(scene,world.grids,art);
  const site=buildSite(scene,world,ground,makeRoute(world,ground),art,{direction:new T.Vector3()});
  art.fittings.assemble(site.groups);
  return {world,site,art,ground};
}
