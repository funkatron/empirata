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

test('End turn starts a grace period and the turn ends only when it runs out',()=>{
  assert.match(main,/const END_TURN_GRACE_MS=3000;/);
  const begin=body('beginEndTurnGrace');
  assert.match(begin,/endTurnGraceResolve=resolve;endTurnGraceOpponent=opponent;/);
  assert.match(begin,/endTurnGrace=window\.setTimeout\(resolveEndTurn,endTurnGraceMs\(\)\)/);
  assert.doesNotMatch(begin,/advanceLabRound|liveMatch/,'nothing moves and nothing is sent when the grace period starts');
  const resolve=body('resolveEndTurn');
  assert.match(resolve,/if\(endTurnGrace===null\|\|!resolve\)return;/,'a cancelled grace period never ends the turn');
  assert.match(body('computerTakesTurn'),/dispatch\(\(\)=>advanceLabRound\(game\),false,null\)/);
  assert.match(body('computerTakesTurn'),/undoStack=\[\]/,'once the computer has moved, earlier actions are final');
  assert.match(main,/beginEndTurnGrace\(computerTakesTurn,'red'\);/);
});

test('live matches use the same grace period and send End turn only after it (plan 4.3)',()=>{
  assert.match(main,/beginEndTurnGrace\(sendLiveEndTurn,seat\.you==='red'\?'blue':'red'\);/);
  assert.match(body('sendLiveEndTurn'),/void liveMatch\.command\(\{op:'endTurn'\}\)/);
  assert.equal((main.match(/op:'endTurn'/g)||[]).length,1,'no other path sends End turn');
  const dispatch=body('dispatch');
  assert.ok(dispatch.indexOf('endTurnGrace!==null')<dispatch.indexOf('liveMatch.command(command)'),'orders are refused during the grace period, live or not');
  const undo=body('undo');
  assert.ok(undo.indexOf('endTurnGrace!==null')<undo.indexOf('if(seated())return;'),'a live seat can undo End turn');
  assert.match(body('refreshSeat'),/if\(endTurnGrace!==null&&\(!seat\.yourTurn\|\|showStatus\)\)cancelEndTurnGrace\(\);/,'a turn that is no longer ours drops the grace period');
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
