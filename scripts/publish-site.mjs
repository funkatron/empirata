// Stage the built site for publishing, with fingerprinted addresses.
//
// dist/ is what the tests run against. A browser that cached some of its files from the last release and fetches
// the rest fresh would run a mix of two versions. To prevent that, every file except the pages moves into
// v/<fingerprint>/, where the fingerprint is a hash of all those files. A new release has a new folder, so the
// page either names the old files or the new ones, never some of each.
//
// Usage: node scripts/publish-site.mjs <output folder>
import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,readdirSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

/** Pages keep stable addresses; they are the only files a visitor asks for by name. The game is at play/. */
export const PAGES=['index.html','play/index.html','terrain-showcase.html','unit-showcase.html'];

function files(folder,root=folder){
  return readdirSync(folder).sort().flatMap(name=>{
    const path=join(folder,name);
    return statSync(path).isDirectory()?files(path,root):[relative(root,path).split(sep).join('/')];
  });
}
/** A hash of every published file except the pages: path and content, in a fixed order. */
export function fingerprint(source){
  const hash=createHash('sha256');
  for(const file of files(source)){
    if(PAGES.includes(file))continue;
    hash.update(file).update('\0').update(readFileSync(join(source,file))).update('\0');
  }
  return hash.digest('hex').slice(0,12);
}
/**
 * Point a page's addresses of moved files (`./…` or `../…` in src, href and the import map) into the fingerprinted
 * folder. `page` is the page's path in the site and `moved` tells whether a site path is a moved file, so links
 * to other pages (`./play/`, `../`) stay as they are.
 */
export function rewritePage(html,folder,page='index.html',moved=()=>true){
  const depth=page.split('/').length-1;
  let count=0;
  const result=html.replace(/(["'])((?:\.\.\/)+|\.\/)([^"'?#]*)/g,(match,quote,up,path)=>{
    const ups=up==='./'?0:up.length/3;
    if(ups!==depth||!path||!moved(path))return match;
    count++;
    return `${quote}${up}${folder}/${path}`;
  });
  if(count===0)throw new Error(`${page} names no files of its own; nothing was fingerprinted.`);
  return result;
}
export function publish(source,output){
  const folder=`v/${fingerprint(source)}`;
  rmSync(output,{recursive:true,force:true});
  mkdirSync(join(output,folder),{recursive:true});
  const isPage=path=>PAGES.includes(relative(source,path).split(sep).join('/'));
  cpSync(source,join(output,folder),{recursive:true,filter:path=>!isPage(path)});
  rmSync(join(output,folder,'play'),{recursive:true,force:true});
  const kept=new Set(files(source).filter(file=>!PAGES.includes(file)));
  for(const page of PAGES){
    mkdirSync(join(output,page,'..'),{recursive:true});
    writeFileSync(join(output,page),rewritePage(readFileSync(join(source,page),'utf8'),folder,page,path=>kept.has(path)));
  }
  return folder;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const output=process.argv[2];
  if(!output){console.error('Usage: node scripts/publish-site.mjs <output folder>');process.exit(1);}
  const folder=publish(fileURLToPath(new URL('../dist/',import.meta.url)),output);
  console.log(`Staged the site in ${output}/ with its files under ${folder}/.`);
}
