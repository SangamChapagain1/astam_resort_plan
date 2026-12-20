import {cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync} from 'node:fs';
import {basename, dirname, join} from 'node:path';
import {source, output, webFiles, legacy} from './web-files.mjs';
import {checkWeb} from './check_web.mjs';

// A temporary directory keeps a failed build from replacing a good preview.
// The output is native ES modules plus assets, with no app server at runtime.
if (existsSync(output)) {
  if (!lstatSync(output).isDirectory() || (readdirSync(output).length &&
      !(existsSync(join(output,'src/main.js')) && existsSync(join(output,'data/world.json'))))) {
    throw new Error('The dist path already contains unrelated files. Move those files before building.');
  }
}
const stage=mkdtempSync(join(dirname(output),'.astam-build-'));
try {
  const files=webFiles(source);
  let bytes=0,largest=0;
  for (const file of files) {
    const target=join(stage,file);
    mkdirSync(dirname(target),{recursive:true});
    cpSync(join(source,file),target);
    const size=statSync(target).size;
    bytes+=size;
    largest=Math.max(largest,size);
  }
  // Retain earlier bookmarks without duplicating the embedded offline copy.
  cpSync(join(stage,'index.html'),join(stage,legacy));
  checkWeb(stage);
  if (existsSync(output)) rmSync(output,{recursive:true});
  renameSync(stage,output);
  console.log('Built '+basename(output)+'/ with '+(files.size+1)+' files, '+(bytes/1048576).toFixed(1)+' MiB total. Largest file '+(largest/1048576).toFixed(1)+' MiB.');
} finally {
  if (existsSync(stage)) rmSync(stage,{recursive:true});
}
