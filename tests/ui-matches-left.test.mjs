import test from 'node:test';
import assert from 'node:assert/strict';
import {matchLeftTitle,matchesLeftHtml,parseMatchLeftAction} from '../dist/ui/matches-left.js';

const match=(overrides={})=>({id:'m1',you:'blue',opponent:'computer',layout:'islands',round:14,finished:false,seenAt:1,...overrides});
const html=(rows,confirmRemove=null)=>matchesLeftHtml(rows,{confirmRemove,format:()=>'Dec 31, 5:20 PM'});

test('A row names your side, the opponent and, for Blue, the map',()=>{
  assert.equal(matchLeftTitle(match()),'Blue against the computer · Islands');
  assert.equal(matchLeftTitle(match({you:'red',opponent:'human',layout:null})),'Red against another player');
});

test('A row says the round and when it was last seen, and whether it is finished',()=>{
  assert.match(html([match()]),/>Round 14 · Dec 31, 5:20 PM</);
  assert.match(html([match({finished:true})]),/>Finished, round 14 · Dec 31, 5:20 PM</);
});

test('Each button names its match, and a first press on Remove asks again on that row only',()=>{
  const rows=[match(),match({id:'m2',round:3})];
  const calm=html(rows);
  assert.match(calm,/data-match="open:m1" aria-label="Open Blue against the computer · Islands, round 14, Dec 31, 5:20 PM"/);
  assert.match(calm,/data-match="remove:m2" aria-label="Remove Blue against the computer · Islands, round 3, Dec 31, 5:20 PM"/);
  const asking=html(rows,'m2');
  assert.match(asking,/data-match="remove:m2" aria-label="Remove\? Blue against the computer · Islands, round 3, Dec 31, 5:20 PM"/);
  assert.match(asking,/data-match="remove:m1" aria-label="Remove Blue/);
});

test('An id from damaged storage cannot add markup',()=>{
  assert.ok(!html([match({id:'"><img src=x>'})]).includes('<img'));
});

test('Actions parse, and anything else is ignored',()=>{
  assert.deepEqual(parseMatchLeftAction('open:m1'),{kind:'open',id:'m1'});
  assert.deepEqual(parseMatchLeftAction('remove:m1'),{kind:'remove',id:'m1'});
  for(const value of ['load:m1','open:','',undefined])assert.equal(parseMatchLeftAction(value),null);
});
