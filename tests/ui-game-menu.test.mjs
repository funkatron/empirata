import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {currentGameNote} from '../dist/ui/game-menu.js';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');

test('Game menu: the current-game callout sits directly above Start new campaign',()=>{
  assert.match(html,/<div class="callout current-game" id="currentGame"><span><b>Current game:<\/b> <span id="scenarioName">[^<]*<\/span>\. <span id="currentGameNote">[^<]*<\/span><\/span><\/div>\s*<div class="game-dialog-footer game-dialog-start"><button class="primary" id="startCampaign" type="button" data-icon="endTurn" aria-describedby="currentGame">Start new campaign<\/button>/);
  assert.ok(!html.includes('replaces the current autosave'),'the old hint is replaced by the callout');
  assert.ok(!/Start campaign/.test(html+main),'every mention uses the new button name');
});

test('Game menu: the note says what a new campaign does to the game on screen',()=>{
  assert.equal(currentGameNote({round:18,live:false,finished:false}),'Round 18. Starting a new campaign replaces it. Undo restores it until you give an order in the new game or reload the page.');
  assert.match(currentGameNote({round:40,live:false,finished:true}),/^Round 40, finished\. Starting a new campaign replaces it\. Undo restores it/);
  const live=currentGameNote({round:7,live:true,finished:false});
  assert.match(live,/^Round 7\. The match stays on the server/);
  assert.doesNotMatch(live,/Undo/,'a live match is not restored by Undo');
});

test('Game menu: the promise in the note is kept by the start paths',()=>{
  // Both local start paths keep the outgoing game for Undo before replacing it.
  assert.equal(main.match(/rememberReplacedGame\(\);/g)?.length,2);
  assert.match(main,/const entry=undoStack\.pop\(\)\?\?replacedGame;/);
  assert.match(main,/uiMessage\(restoringGame\?'Previous game restored\.'/);
});
