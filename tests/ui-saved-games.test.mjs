import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCampaignMap,makeCloseQuartersLab} from '../dist/engine/index.js';
import {SAVED_GAMES_CAP,parseSavedAction,removeSavedGame,savedGameTitle,savedGamesCount,savedGamesHtml,shouldKeep,upsertSavedGame} from '../dist/ui/saved-games.js';

const meta=(id,round=5,savedAt=1)=>({id,title:`Game ${id}`,round,savedAt});

test('Titles name the map or the lab fixture',()=>{
  assert.equal(savedGameTitle(makeCampaignMap('islands',83,'user-vs-computer',false,{algorithm:'organic-v1'})),'Campaign · Islands · seed 83');
  assert.equal(savedGameTitle(makeCloseQuartersLab()),'Close Quarters · lab');
});

test('Round-1 games without a slot are not kept; anything with a slot or past round 1 is',()=>{
  const g=makeCloseQuartersLab();
  assert.equal(shouldKeep(g,null),g.round>1);
  assert.equal(shouldKeep({...g,round:1},'abc'),true);
  assert.equal(shouldKeep({...g,round:2},null),true);
});

test('Upsert puts the entry first, replaces its own id, and drops the oldest past the cap',()=>{
  let index=[];
  for(let i=0;i<SAVED_GAMES_CAP;i++)index=upsertSavedGame(index,meta(`s${i}`)).index;
  assert.equal(index.length,SAVED_GAMES_CAP);
  assert.equal(index[0].id,`s${SAVED_GAMES_CAP-1}`);
  const again=upsertSavedGame(index,meta('s0',9));
  assert.equal(again.index[0].id,'s0');assert.equal(again.index[0].round,9);
  assert.deepEqual(again.dropped,[]);
  assert.equal(again.index.filter(m=>m.id==='s0').length,1);
  const over=upsertSavedGame(again.index,meta('new'));
  assert.equal(over.index.length,SAVED_GAMES_CAP);
  assert.deepEqual(over.dropped,['s1']);
  assert.deepEqual(removeSavedGame(over.index,'new').map(m=>m.id).includes('new'),false);
});

const opts=(o={})=>({format:()=>'Dec 11',...o});

test('The list shows the current game first without Load, and hides its own slot',()=>{
  const index=[meta('a'),meta('b')];
  const out=savedGamesHtml(index,'a',{title:'Campaign · Islands · seed 83',round:18},opts());
  assert.match(out,/^<li class="saved-game saved-game--current">.*Round 18 · playing now<\/span><\/span><span class="saved-game-load"><span class="saved-game-open">Open now<\/span><\/span>/);
  assert.ok(!out.includes('data-saved="load:a"'),'the current slot is not listed twice');
  assert.match(out,/data-saved="load:b" aria-label="Load Game b, round 5">/);
  assert.equal(savedGamesCount(index,'a',{title:'x',round:1}),2);
  assert.equal(savedGamesCount(index,null,{title:'x',round:1}),3);
  assert.match(savedGamesHtml([],null,null),/No saved games yet/);
});

test('Every row has a closed ⋯ button named for its game; the menu shows only while open',()=>{
  const index=[meta('b')];
  const closed=savedGamesHtml(index,null,{title:'Now',round:3},opts());
  assert.match(closed,/data-saved="menu:current" aria-haspopup="menu" aria-expanded="false" aria-label="More for Now, round 3">/);
  assert.match(closed,/data-saved="menu:b" aria-haspopup="menu" aria-expanded="false" aria-label="More for Game b, round 5">/);
  assert.ok(!closed.includes('role="menu"'));
  assert.ok(!/data-saved="(rename|delete|copy):/.test(closed),'Rename, Keep copy and Delete live in the menu');
  const open=savedGamesHtml(index,null,{title:'Now',round:3},opts({menu:'b'}));
  assert.match(open,/id="savedMenu-b-button" data-saved="menu:b" aria-haspopup="menu" aria-expanded="true" aria-controls="savedMenu-b"/);
  assert.match(open,/<div class="saved-game-menu" role="menu" id="savedMenu-b" aria-labelledby="savedMenu-b-button"><button type="button" role="menuitem" tabindex="-1" data-saved="rename:b">Rename<\/button><button type="button" role="menuitem" tabindex="-1" data-saved="delete:b">Delete<\/button><\/div>/);
  assert.equal((open.match(/role="menu"/g)??[]).length,1,'one menu at a time');
  assert.deepEqual(parseSavedAction('menu:b'),{kind:'menu',id:'b'});
});

test('Delete asks again on the same menu item',()=>{
  const out=savedGamesHtml([meta('b')],null,null,opts({confirmDelete:'b',menu:'b'}));
  assert.match(out,/role="menuitem" tabindex="-1" class="danger" data-saved="delete:b">Delete\?<\/button>/);
  assert.deepEqual(parseSavedAction('delete:b'),{kind:'delete',id:'b'});
  assert.deepEqual(parseSavedAction('load:x-1'),{kind:'load',id:'x-1'});
  assert.equal(parseSavedAction('cancel'),null);
});

test('Titles are escaped',()=>{
  assert.ok(!savedGamesHtml([{...meta('c'),title:'<b>'}],null,null,opts({menu:'c'})).includes('<b><'));
});

test('A player name shows in place of the title and survives a later save of the same slot',async()=>{
  const {displayTitle,renameSavedGame}=await import('../dist/ui/saved-games.js');
  let index=[meta('a'),meta('b')];
  index=renameSavedGame(index,'b','  Big   push  ');
  assert.equal(index[1].name,'Big push');
  assert.equal(displayTitle(index[1]),'Big push');
  assert.deepEqual(index.map(m=>m.id),['a','b'],'renaming does not reorder');
  const out=savedGamesHtml(index,null,null,opts());
  assert.match(out,/<b>Big push<\/b>/);
  assert.match(out,/aria-label="More for Big push, round 5"/);
  assert.equal(renameSavedGame(index,'b','   ')[1].name,undefined,'an empty name clears it');
  assert.equal(displayTitle(renameSavedGame(index,'b','')[1]),'Game b');
  assert.equal(renameSavedGame(index,'b','x'.repeat(80))[1].name.length,60);
});

test('The rename row shows a name field with Save and Cancel, for kept games and the current game',async()=>{
  const {CURRENT_ROW}=await import('../dist/ui/saved-games.js');
  const index=[{...meta('a'),name:'Mine'},meta('b')];
  const kept=savedGamesHtml(index,null,null,opts({renaming:'b'}));
  assert.match(kept,/<form class="saved-game-rename" data-rename="b"><input name="name" type="text" maxlength="60" value=""/);
  assert.match(kept,/<button type="submit">Save<\/button><button type="button" data-saved="cancel:b">Cancel<\/button>/);
  assert.ok(!kept.includes('data-saved="load:b"')&&!kept.includes('data-saved="menu:b"'),'the row being renamed hides Load and ⋯');
  const current=savedGamesHtml(index,'a',{title:'Mine',round:4},opts({renaming:CURRENT_ROW}));
  assert.match(current,/data-rename="current"><input[^>]*value="Mine"/);
  assert.deepEqual(parseSavedAction('rename:current'),{kind:'rename',id:'current'});
  assert.deepEqual(parseSavedAction('cancel:b'),{kind:'cancel',id:'b'});
});

test('The current game menu offers Rename and Keep copy, and no Load or Delete',()=>{
  const out=savedGamesHtml([],null,{title:'Campaign · Islands · seed 83',round:18},opts({menu:'current'}));
  assert.match(out,/data-saved="rename:current">Rename<\/button><button type="button" role="menuitem" tabindex="-1" data-saved="copy:current">Keep copy<\/button><\/div>/);
  assert.ok(!/data-saved="(load|delete):/.test(out));
  assert.deepEqual(parseSavedAction('copy:current'),{kind:'copy',id:'current'});
});

test('Names in the list and the field are escaped',async()=>{
  const {renameSavedGame}=await import('../dist/ui/saved-games.js');
  const index=renameSavedGame([meta('a')],'a','<img src=x>"');
  assert.ok(!savedGamesHtml(index,null,null,opts({menu:'a'})).includes('<img'));
  assert.ok(!savedGamesHtml(index,null,null,opts({renaming:'a'})).includes('<img'));
});
