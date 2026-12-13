import test from 'node:test';
import assert from 'node:assert/strict';
import {currentGameNote} from '../dist/ui/game-menu.js';

const KEEPS=['server','device','saved','undo'];

test('the current-game note names the round and differs for each place the game is kept',()=>{
  const notes=KEEPS.map(keep=>currentGameNote(7,keep));
  for(const note of notes)assert.match(note,/\bRound 7\b/);
  assert.equal(new Set(notes).size,KEEPS.length,'one note per place');
});

test('the note says how to get back to the game',()=>{
  for(const keep of ['server','device'])assert.match(currentGameNote(3,keep),/Leave match/,`${keep}: Leave match returns to it`);
  assert.match(currentGameNote(3,'undo'),/Undo/,'a game that is not kept can still be undone');
});
