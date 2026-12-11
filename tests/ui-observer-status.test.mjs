import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');

test('Observer Play and +N live in the status line, not in Overview (rev 7 Observer)',()=>{
  assert.match(html,/<span id="observerActions" class="status-part status-actions observer-actions" role="group" aria-label="Observer playback" hidden><button id="autoPlay" type="button" aria-pressed="false" aria-label="Play">.*<span id="autoPlayLabel" class="lbl">Play<\/span><\/button><button id="advanceRounds" type="button" data-icon="fastForward" aria-label="Advance 1 round"><span id="advanceRoundsLabel">\+1<\/span><\/button><\/span>/);
  const overview=html.slice(html.indexOf('id="overviewCard"'),html.indexOf('id="labOrderGoals"'));
  assert.ok(!overview.includes('id="autoPlay"')&&!overview.includes('id="advanceRounds"'),'Overview keeps only the speed choice');
  assert.match(overview,/<select id="roundSpeed">/);
});

test('Play toggles to Pause through plain properties; +N follows the speed choice; live seats hide the controls',()=>{
  assert.match(main,/function setPlayButton\(playing:boolean\):void \{\n  const button=el\('autoPlay'\);\n  el\('autoPlayLabel'\)\.textContent=playing\?'Pause':'Play';/);
  assert.match(main,/el\('advanceRoundsLabel'\)\.textContent=`\+\$\{roundsPerAdvance\}`;/);
  assert.match(main,/el\('observerActions'\)\.hidden=game\.scenario!=='ai-vs-ai';/);
  assert.match(main,/for\(const id of \['autoPlay','advanceRounds'\]\)\(el\(id\) as HTMLButtonElement\)\.disabled=true;\n  el\('observerActions'\)\.hidden=true;/);
});
