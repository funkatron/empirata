import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {dirname,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const dist=fileURLToPath(new URL('../dist/',import.meta.url));
const entry=resolve(dist,'ui/main.js');

/** Relative module specifiers a compiled file loads: static imports, re-exports and dynamic imports. */
function importsOf(file){
  const source=readFileSync(file,'utf8');
  const specifiers=[
    ...source.matchAll(/^\s*(?:import|export)\b[^'"]*?\bfrom\s*['"]([^'"]+)['"]/gm),
    ...source.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm),
    ...source.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g),
  ].map(m=>m[1]).filter(s=>s.startsWith('.'));
  return specifiers.map(s=>resolve(dirname(file),s));
}
/** Every module the page loads, from dist/ui/main.js. */
function reachable(){
  const seen=new Set(),queue=[entry];
  while(queue.length){const file=queue.pop();if(seen.has(file))continue;seen.add(file);queue.push(...importsOf(file));}
  return [...seen].map(file=>relative(dist,file));
}

test('the page talks to a match only through multiplayer-match-page',()=>{
  const direct=importsOf(entry).map(file=>relative(dist,file)).filter(path=>path.startsWith('multiplayer/'));
  assert.deepEqual(direct,['multiplayer/multiplayer-match-page.js']);
});

test('the server-side match session never reaches the page',()=>{
  const modules=reachable();
  assert.ok(modules.includes('multiplayer/multiplayer-match-page.js'),'sanity: the walk follows imports');
  assert.ok(modules.length>10,`sanity: the walk found ${modules.length} modules`);
  assert.ok(!modules.includes('multiplayer/multiplayer-match-session.js'));
});

test('no test reads main.ts as text; test behaviour instead (AGENTS.md, Brittle tests)',()=>{
  const dir=fileURLToPath(new URL('./',import.meta.url));
  const self=fileURLToPath(import.meta.url).split('/').pop();
  const readers=readdirSync(dir).filter(name=>name.endsWith('.mjs')&&name!==self)
    .filter(name=>/new URL\(\s*['"][^'"]*src\/ui\/main\.ts['"]/.test(readFileSync(resolve(dir,name),'utf8')));
  assert.deepEqual(readers,[],'Test behaviour, not main.ts text; see AGENTS.md "Brittle tests".');
});
