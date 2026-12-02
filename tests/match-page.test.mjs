import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/ui/main.ts', import.meta.url), 'utf8');

test('the menu reserves an opponent row, an email row, and a turn-status slot', () => {
  assert.match(html, /id="campaignOpponent"/);
  assert.match(html, /id="campaignEmail"/);
  assert.match(html, /id="campaignOpponent"[^>]*disabled/);
  assert.match(html, /id="turnStatus"/);
  assert.match(html, /id="copyMapSeed"/);
});

test('a live match hides undo and the waiting next-round control without display:none', () => {
  const rule = css.match(/body\.live-match #undoButton,[\s\S]*?\}/);
  assert.ok(rule, 'live-match visibility rule');
  assert.match(rule[0], /body\.live-match:not\(\.your-turn\) #nextRound/);
  assert.match(rule[0], /body\.live-match\.your-turn #turnStatus/);
  assert.match(rule[0], /visibility:\s*hidden/);
  assert.match(rule[0], /pointer-events:\s*none/);
  assert.doesNotMatch(rule[0], /display:\s*none/);
});

test('a live match removes import, export, and the lab list from the menu', () => {
  const rule = css.match(/body\.live-match #importSave[\s\S]*?\}/);
  assert.ok(rule, 'live-match menu rule');
  assert.match(rule[0], /#exportSave/);
  assert.match(rule[0], /#importMapRecipe/);
  assert.match(rule[0], /#testScenariosMenu/);
  assert.match(rule[0], /#labSection/);
  assert.match(rule[0], /#resultExport/);
  assert.match(rule[0], /#endgameExport/);
  assert.match(rule[0], /display:\s*none/);
  assert.doesNotMatch(rule[0], /#undoButton/);
  assert.doesNotMatch(rule[0], /#copyMapSeed/);
});

test('the page boots through attachLiveMatch and does not import the session', () => {
  assert.match(main, /attachLiveMatch/);
  assert.doesNotMatch(main, /multiplayer-match-session/);
  assert.doesNotMatch(main, /multiplayer-match-client/);
});
