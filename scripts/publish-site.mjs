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

/** Pages stay at the top with stable addresses; they are the only files a visitor asks for by name. */
export const PAGES=['index.html','terrain-showcase.html'];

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
/** Point a page's own-site addresses (`./…` in src, href and the import map) into the fingerprinted folder. */
export function rewritePage(html,folder){
  let count=0;
  const moved=html.replace(/(["'])\.\/(?!\.)/g,(_,quote)=>{count++;return `${quote}./${folder}/`;});
  if(count===0)throw new Error('The page names no files of its own; nothing was fingerprinted.');
  return moved;
}
export function publish(source,output){
  const folder=`v/${fingerprint(source)}`;
  rmSync(output,{recursive:true,force:true});
  mkdirSync(join(output,folder),{recursive:true});
  cpSync(source,join(output,folder),{recursive:true,filter:path=>!PAGES.includes(relative(source,path))});
  for(const page of PAGES)writeFileSync(join(output,page),rewritePage(readFileSync(join(source,page),'utf8'),folder));
  return folder;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const output=process.argv[2];
  if(!output){console.error('Usage: node scripts/publish-site.mjs <output folder>');process.exit(1);}
  const folder=publish(fileURLToPath(new URL('../dist/',import.meta.url)),output);
  console.log(`Staged the site in ${output}/ with its files under ${folder}/.`);
}
