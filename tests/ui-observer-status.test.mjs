import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');

test('Observer Play and +N live in the End turn slot, not in the status line or Overview',()=>{
  const slot=html.match(/<span class="turn-slot">[\s\S]*?<\/header>/)?.[0]??'';
  assert.match(slot,/<span id="observerActions" class="observer-actions" role="group" aria-label="Observer playback" hidden><button id="autoPlay" type="button" class="primary hdr-btn" aria-pressed="false" aria-label="Play">/);
  assert.match(slot,/<button id="advanceRounds" type="button" class="hdr-btn" data-icon="fastForward" aria-label="Advance 1 round"><span id="advanceRoundsLabel" class="lbl">\+1<\/span><\/button>/);
  const statusLine=html.slice(html.indexOf('id="statusLine"'),html.indexOf('id="targetCard"'));
  assert.ok(!statusLine.includes('id="autoPlay"')&&!statusLine.includes('id="advanceRounds"'),'the status line holds no playback controls');
  const overview=html.slice(html.indexOf('id="overviewCard"'),html.indexOf('id="labOrderGoals"'));
  assert.ok(!overview.includes('id="autoPlay"')&&!overview.includes('id="advanceRounds"'),'Overview keeps only the speed choice');
  assert.match(overview,/<select id="roundSpeed">/);
});

test('Playback progress shows in the strip with a spinner',()=>{
  const strip=html.match(/<section class="strip"[\s\S]*?<\/section>/)?.[0]??'';
  assert.match(strip,/<span id="stripBusy" class="strip-busy" hidden><span class="spin" aria-hidden="true"><\/span><span id="stripBusyText" class="strip-busy-text"><\/span><span id="stripBusyDetail" class="strip-count"><\/span><\/span>/);
});

test('Play toggles to Pause through plain properties; +N follows the speed choice; live seats hide the controls',()=>{
  assert.match(main,/function setPlayButton\(playing:boolean\):void \{\n  const button=el\('autoPlay'\);\n  el\('autoPlayLabel'\)\.textContent=playing\?'Pause':'Play';/);
  assert.match(main,/el\('advanceRoundsLabel'\)\.textContent=`\+\$\{roundsPerAdvance\}`;/);
  assert.match(main,/el\('observerActions'\)\.hidden=game\.scenario!=='ai-vs-ai';/);
  assert.match(main,/for\(const id of \['autoPlay','advanceRounds'\]\)\(el\(id\) as HTMLButtonElement\)\.disabled=true;\n  el\('observerActions'\)\.hidden=true;/);
});
