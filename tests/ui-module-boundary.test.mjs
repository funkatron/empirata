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

/** Test files that read the given source, by name. */
function testsReading(pattern){
  const dir=fileURLToPath(new URL('./',import.meta.url));
  const self=fileURLToPath(import.meta.url).split('/').pop();
  return readdirSync(dir).filter(name=>name.endsWith('.mjs')&&name!==self)
    .filter(name=>pattern.test(readFileSync(resolve(dir,name),'utf8')));
}
const BRITTLE='Test behaviour, not source text; see AGENTS.md "Brittle tests" and agents/brittle-ui-tests-ooda-plan.md.';

test('no test reads main.ts as text',()=>{
  assert.deepEqual(testsReading(/new URL\(\s*['"][^'"]*src\/ui\/main\.ts['"]/),[],BRITTLE);
});

test('only real-data checks read the page or stylesheet source',()=>{
  // Favicon bytes, contrast token values, and the page the match server sends.
  const allowed=['match-server.test.mjs','ui-contrast.test.mjs','ui-structure.test.mjs'];
  assert.deepEqual(testsReading(/new URL\(\s*['"][^'"]*public\/(index\.html|styles\.css)['"]/).filter(name=>!allowed.includes(name)),[],BRITTLE);
});

test('no new test reads TypeScript source as text',()=>{
  // Map drawing and the match client: a separate plan (follow-ups in agents/brittle-ui-tests-ooda-plan.md).
  const allowed=['coastline-diagonal.test.mjs','coastline-mask.test.mjs','match-client.test.mjs'];
  assert.deepEqual(testsReading(/new URL\(\s*['"][^'"]*src\/[^'"]+\.ts['"]/).filter(name=>!allowed.includes(name)),[],BRITTLE);
});
