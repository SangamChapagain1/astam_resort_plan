import {createServer} from 'node:http';
import {createReadStream, existsSync, statSync} from 'node:fs';
import {join, extname} from 'node:path';
import {source, output, webFiles, legacy} from './web-files.mjs';

const [mode,...args]=process.argv.slice(2);
const root=mode==='preview'?output:source;
const option=(key,fallback)=>{
  const i=args.indexOf(key);
  if(i>=0)return args[i+1]?.startsWith('--') || !args[i+1] ? (key==='--host'?'0.0.0.0':'') : args[i+1];
  return args.find(arg=>arg.startsWith(key+'='))?.slice(key.length+1)??fallback;
};
const host=option('--host',process.env.HOST||'127.0.0.1');
const port=Number(option('--port',process.env.PORT||(mode==='dev'?5173:4173)));
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Use a port number between 1 and 65535.');
if(!existsSync(join(root,'index.html')))throw new Error('Run npm run build before npm run preview.');
const files=webFiles(root);
const types={
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp',
  '.glb':'model/gltf-binary','.mp3':'audio/mpeg','.txt':'text/plain; charset=utf-8'
};
const server=createServer((req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405,{Allow:'GET, HEAD'}).end();
  let key;
  try {key=decodeURIComponent(new URL(req.url,'http://localhost').pathname.slice(1));}
  catch {return res.writeHead(400).end();}
  if(!key||key===legacy)key='index.html';
  if(key==='favicon.ico')return res.writeHead(204).end();
  if(!files.has(key))return res.writeHead(404).end('Not found');
  const path=join(root,key);
  const stat=statSync(path,{throwIfNoEntry:false});
  if(!stat?.isFile())return res.writeHead(404).end('Not found');
  res.writeHead(200,{
    'Content-Type':types[extname(key)]||'application/octet-stream',
    'Content-Length':stat.size,'X-Content-Type-Options':'nosniff',
    'Cache-Control':mode==='preview'?'no-cache':'no-store',
    'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'
  });
  if(req.method==='HEAD')return res.end();
  const stream=createReadStream(path);
  stream.on('error',()=>res.destroy());
  res.on('close',()=>stream.destroy());
  stream.pipe(res);
});
server.on('error',error=>{
  if(error.code==='EADDRINUSE')console.error('Port '+port+' is already in use. Try --port '+(port+1)+' or stop the other server.');
  else console.error(error.message);
  process.exitCode=1;
});
server.listen(port,host,()=>{
  const address='http://'+(host.includes(':')?'['+host+']':host)+':'+port+'/';
  console.log('Astam '+mode+'  '+address+'#terraces');
  console.log('Press Ctrl+C to stop.');
});
