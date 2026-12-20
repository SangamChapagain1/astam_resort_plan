// Dev, preview and deployment expose the same small set of web assets.
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

export const source = fileURLToPath(new URL('../', import.meta.url));
export const output = join(process.cwd(), 'dist');
export const legacy = 'Astam Resort 3D.html';

export function webFiles(root) {
  const paths = new Set(['index.html','styles.css','data/world.json','data/neighborhood.json','data/parcel-plan.svg']);
  function collect(folder, allow) {
    for (const entry of readdirSync(join(root,folder), {withFileTypes:true})) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const path = folder + '/' + entry.name;
      if (entry.isDirectory()) collect(path, allow);
      if (entry.isFile() && allow.test(entry.name)) paths.add(path);
    }
  }
  collect('src', /\.js$/);
  collect('vendor', /(?:\.js$|^LICENSE(?:-.+\.txt)?$)/);
  collect('data/art', /\.(?:webp|png|jpg|mp3|hdr|glb|bin)$/);
  const world = JSON.parse(readFileSync(join(root,'data/world.json'),'utf8'));
  for (const grid of world.grids) {
    for (const name of [grid.file,grid.mask].filter(Boolean)) {
      if (!/^[\w-]+\.(?:f32|rgba)$/.test(name)) throw new Error('Unexpected grid name: ' + name);
      paths.add('data/' + name);
    }
  }
  return paths;
}
