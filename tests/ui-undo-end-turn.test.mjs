import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const main=read('../src/ui/main.ts'),html=read('../public/index.html'),css=read('../public/styles.css');
const body=(name)=>{const i=main.indexOf(`function ${name}(`);assert.ok(i>=0,name);return main.slice(i,main.indexOf('\n}\n',i));};

test('Undo end turn sits in the status line beside the turn-ended message',()=>{
  const busy=html.match(/<span id="mapBusy"[\s\S]*?<\/span>\n/)[0];
  assert.match(busy,/<span class="status-actions"><button id="undoEndTurn" type="button" data-icon="undo" hidden>Undo end turn<\/button><\/span>/);
  assert.match(css,/#undoEndTurn\[hidden\]\{display:none\}/);
});

test('End turn starts a grace period and the computer moves only when it runs out',()=>{
  assert.match(main,/const END_TURN_GRACE_MS=2500;/);
  const begin=body('beginEndTurnGrace');
  assert.match(begin,/endTurnGrace=window\.setTimeout\(resolveEndTurn,endTurnGraceMs\(\)\)/);
  assert.match(begin,/setMapActivity\('Turn ended\.','Red has not moved yet\.'\)/);
  assert.doesNotMatch(begin,/advanceLabRound/,'the round does not advance when the grace period starts');
  const resolve=body('resolveEndTurn');
  assert.match(resolve,/if\(endTurnGrace===null\)return;/,'a cancelled grace period never moves the computer');
  assert.match(resolve,/dispatch\(\(\)=>advanceLabRound\(game\),false,null\)/);
  assert.match(resolve,/undoStack=\[\]/,'once the computer has moved, earlier actions are final');
  assert.match(main,/startRoundPlayback\(false\);\n    return;\n  \}\n  beginEndTurnGrace\(\);/,'only games against the computer use the grace period');
});

test('undoing returns the turn without touching the game',()=>{
  const cancel=body('cancelEndTurnGrace');
  assert.match(cancel,/window\.clearTimeout\(endTurnGrace\);endTurnGrace=null;/);
  assert.doesNotMatch(cancel,/game=|dispatch\(/);
  assert.match(body('undo'),/if\(endTurnGrace!==null\)\{undoEndTurn\(\);return;\}/,'Undo and Ctrl\/⌘+Z undo End turn first');
  assert.match(body('syncUndoButton'),/if\(endTurnGrace!==null\)\{\n    button\.disabled=false;button\.title='Undo end turn'/);
});

test('the turn is closed during the grace period',()=>{
  assert.match(body('dispatch'),/if\(endTurnGrace!==null\)\{uiMessage\('Your turn has ended\. Undo end turn to keep playing\.'\);return false;\}/);
  assert.match(body('startOrderMode'),/if\(endTurnGrace!==null\)\{uiMessage\('Your turn has ended\. Undo end turn to keep playing\.'\);return;\}/,'no order previews either');
  assert.match(body('applyEndTurn'),/disabled=endTurnBlocked\|\|!!orderMode\|\|endTurnGrace!==null/);
  assert.match(css,/body\.turn-ended #nextRound\{visibility:hidden;pointer-events:none\}/,'the slot keeps its place');
  assert.match(css,/body\.turn-ended #turnStatus\{visibility:visible;pointer-events:auto\}/);
  for(const name of ['rememberReplacedGame','syncSeatMode'])assert.match(body(name),/cancelEndTurnGrace\(\);/,`${name} drops a pending End turn`);
});
