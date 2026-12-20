import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';
import {join, posix, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {webFiles,source,legacy} from './web-files.mjs';

export function checkWeb(root) {
  const paths=webFiles(root);
  const text=file=>readFileSync(join(root,file),'utf8');
  const html=text('index.html');
  assert(html.includes('src="./src/main.js"') && html.includes('href="./styles.css"'));
  assert(!html.includes('id="asset-art/'),'Hosted HTML must use separate assets');
  if(root!==source)assert.equal(text(legacy),html);
  const world=JSON.parse(text('data/world.json'));
  assert.equal(world.boundary.name,'Astam parcel','Review private survey labels before publishing.');
  for (const grid of world.grids) {
    for (const filename of [grid.file,grid.mask].filter(Boolean)) {
      assert.equal(statSync(join(root,'data',filename)).size,4*grid.height*grid.width,filename);
    }
  }
  for (const path of paths) {
    assert(statSync(join(root,path)).size>0,'Empty file: '+path);
    if(!path.endsWith('.js')) continue;
    for(const [,specifier] of text(path).matchAll(/\bfrom\s*['"](\.\.?\/[^'"]+\.js)['"]/g)){
      const target=posix.normalize(posix.join(posix.dirname(path),specifier));
      assert(paths.has(target),path+' imports missing file '+target);
    }
  }
  const art=['sky_day.hdr','sky_dusk.hdr','illumination.bin','astam_fittings.glb','walker.glb','guest.glb','birds.mp3',
    'shrub_02.glb','shrub_02-alpha.png','fern_02.glb','fern_02-alpha.png'];
  const textureNames=text('src/materials.js').match(/const files\s*=\s*\[([^\]]+)\]/);
  assert(textureNames,'Check the list of runtime textures');
  for(const [,key] of textureNames[1].matchAll(/['"]([^'"]+)['"]/g))art.push(key.includes('.')?key:key+'.webp');
  for(const file of art)assert(paths.has('data/art/'+file),'Missing art: '+file);
  console.log('Verified ES module paths, runtime assets, viewer metadata and elevation grids.');
}
if (resolve(process.argv[1])===fileURLToPath(import.meta.url)) checkWeb(source);
