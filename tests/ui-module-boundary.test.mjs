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

/** Test and smoke files whose text matches the pattern, as `folder/name`. This file is left out. */
function testsReading(pattern,folders=['tests']){
  const self=fileURLToPath(import.meta.url);
  return folders.flatMap(folder=>{
    const dir=fileURLToPath(new URL(`../${folder}/`,import.meta.url));
    return readdirSync(dir).filter(name=>name.endsWith('.mjs')&&resolve(dir,name)!==self)
      .filter(name=>pattern.test(readFileSync(resolve(dir,name),'utf8')))
      .map(name=>folders.length>1?`${folder}/${name}`:name);
  });
}
const BRITTLE='Test behaviour, not source text; see AGENTS.md "Brittle tests" and agents/brittle-ui-tests-ooda-plan.md.';

test('only real-data checks read the page or stylesheet source',()=>{
  // Favicon bytes, contrast token values, and the page the match server sends.
  // page-text checks the page's English against the English page catalog (data against data, not layout).
  const allowed=['match-server.test.mjs','page-text.test.mjs','ui-contrast.test.mjs','ui-structure.test.mjs'];
  assert.deepEqual(testsReading(/new URL\(\s*['"][^'"]*public\/(index\.html|styles\.css)['"]/).filter(name=>!allowed.includes(name)),[],BRITTLE);
});

test('no test or smoke names a TypeScript source file',()=>{
  // Any quoted path to a .ts file under src/, however the file is then opened. Comments may mention one.
  // ci-scope passes such paths to the CI scope rules as data and never opens them.
  const allowed=['tests/ci-scope.test.mjs'];
  const quotedSourcePath=/['"`][^'"`\n]*\bsrc\/[^'"`\n]*\.ts['"`]/;
  assert.deepEqual(testsReading(quotedSourcePath,['tests','smoke']).filter(name=>!allowed.includes(name)),[],BRITTLE);
});

test('the guard sees a source path however it is written',()=>{
  const quotedSourcePath=/['"`][^'"`\n]*\bsrc\/[^'"`\n]*\.ts['"`]/;
  for(const line of ["read('src/ui/render.ts')","new URL('../src/ui/main.ts',import.meta.url)",'for(const path of ["src/ui/map-frame.ts"])','`../src/engine/game.ts`'])
    assert.match(line,quotedSourcePath,line);
  for(const line of ['// Replaces regexes on src/ui/main.ts (see the plan).',"import('../dist/ui/gestures.js')"])
    assert.doesNotMatch(line,quotedSourcePath,line);
});

test('tests find reports by code, not by English wording',()=>{
  // tests/report-match.mjs matches a report's code and the ids in its arguments. unit-names checks the rendered
  // text itself: that a report shows the unit's name.
  const allowed=['unit-names.test.mjs'];
  const wording=/\b(e|ev|event|report)\.message\??\.(includes|match)\(|\.test\((e|ev|event|report)\.message\)/;
  assert.deepEqual(testsReading(wording).filter(name=>!allowed.includes(name)),[],
    'Match reports with tests/report-match.mjs; see AGENTS.md "Brittle tests".');
});
