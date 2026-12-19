// Serve the built page from dist/ on a free local port, for browser smokes.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

/** Content types for every file kind in dist/. An SVG sent as anything else will not load in an <img>. */
const TYPES={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml',
  '.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.mp3':'audio/mpeg'};

/** Serve `folder` (default: the built site in dist/). */
export function serve(folder=new URL('../dist/',import.meta.url)){
  const root=fileURLToPath(folder);
  const server=createServer(async(req,res)=>{
    try{
      const route=new URL(req.url??'/','http://localhost').pathname;
      const path=resolve(root,`.${route.endsWith('/')?`${route}index.html`:route}`);
      if(!path.startsWith(root.endsWith(sep)?root:root+sep))throw new Error('Invalid path');
      res.setHeader('Content-Type',TYPES[extname(path)]??'application/octet-stream');
      res.end(await readFile(path));
    }catch{res.writeHead(404);res.end();}
  });
  return new Promise(done=>server.listen(0,'127.0.0.1',()=>done(server)));
}
