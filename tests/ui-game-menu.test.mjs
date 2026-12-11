import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const source=readFileSync(new URL('../src/ui/game-menu.ts',import.meta.url),'utf8');

test('Game menu states what happens to the current game beside Start new campaign',()=>{
  assert.match(html,/id="currentGameCallout"><span><b>Current game:<\/b> <span id="currentGameNote"><\/span><\/span><\/div>\s*<div class="game-dialog-footer game-dialog-start"><button class="primary" id="startCampaign" type="button" data-icon="endTurn">Start new campaign<\/button>/);
  assert.ok(!html.includes('replaces the current autosave'),'the callout replaces the old hint');
  assert.match(html,/id="scenarioName"/);
});

test('The current-game note has one sentence set per place the game is kept',()=>{
  assert.match(source,/Round \$\{round\} of this match stays on the server\. Starting a new campaign does not delete it\./);
  assert.match(source,/Round \$\{round\} stays on this device\. Starting a new campaign does not delete it\./);
  assert.match(source,/Round \$\{round\} stays in Saved games\. Starting a new campaign does not delete it\./);
  assert.match(source,/Round \$\{round\} is not kept in Saved games\. Undo restores it until you give your first order\./);
});
