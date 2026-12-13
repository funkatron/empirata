import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const html=read('../public/index.html'),css=read('../public/styles.css');

test('Undo end turn sits in the status line beside the turn-ended message',()=>{
  const busy=html.match(/<span id="mapBusy"[\s\S]*?<\/span>\n/)[0];
  assert.match(busy,/<span class="status-actions"><button id="undoEndTurn" type="button" data-icon="undo" hidden>Undo end turn<\/button><\/span>/);
  assert.match(css,/#undoEndTurn\[hidden\]\{display:none\}/);
});

test('the End turn slot keeps its place during the grace period',()=>{
  assert.match(css,/body\.turn-ended #nextRound\{visibility:hidden;pointer-events:none\}/,'the slot keeps its place');
  assert.match(css,/body\.turn-ended #turnStatus\{visibility:visible;pointer-events:auto\}/);
});
