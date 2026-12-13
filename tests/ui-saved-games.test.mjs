import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeCampaignMap,makeCloseQuartersLab} from '../dist/engine/index.js';
import {SAVED_GAMES_CAP,parseSavedAction,removeSavedGame,savedGameTitle,savedGamesCount,savedGamesHtml,shouldKeep,upsertSavedGame} from '../dist/ui/saved-games.js';

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/ui/main.ts',import.meta.url),'utf8');
const meta=(id,round=5,savedAt=1)=>({id,title:`Game ${id}`,round,savedAt});

test('Titles name the map or the lab fixture',()=>{
  assert.equal(savedGameTitle(makeCampaignMap('islands',83,'user-vs-computer',false,{})),'Campaign · Islands · seed 83');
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

test('The list shows the current game first without Load, and hides its own slot',()=>{
  const index=[meta('a'),meta('b')];
  const out=savedGamesHtml(index,'a',{title:'Campaign · Islands · seed 83',round:18},null,()=>'Dec 11');
  assert.match(out,/^<li class="saved-game saved-game--current">.*Round 18 · playing now<\/span><\/span>.*Keep copy<\/button><\/span><\/li>/);
  assert.ok(!out.includes('data-saved="load:a"'),'the current slot is not listed twice');
  assert.match(out,/data-saved="load:b"/);
  assert.equal(savedGamesCount(index,'a',{title:'x',round:1}),2);
  assert.equal(savedGamesCount(index,null,{title:'x',round:1}),3);
  assert.match(savedGamesHtml([],null,null),/No saved games yet/);
});

test('Delete asks again on the same button',()=>{
  const out=savedGamesHtml([meta('b')],null,null,'b',()=>'Dec 11');
  assert.match(out,/class="danger" data-saved="delete:b" aria-label="Confirm delete Game b, round 5">Delete\?<\/button>/);
  assert.deepEqual(parseSavedAction('delete:b'),{kind:'delete',id:'b'});
  assert.deepEqual(parseSavedAction('load:x-1'),{kind:'load',id:'x-1'});
  assert.equal(parseSavedAction('cancel'),null);
});

test('Titles are escaped',()=>{
  assert.ok(!savedGamesHtml([{...meta('c'),title:'<b>'}],null,null,null,()=>'').includes('<b><'));
});

test('Game menu holds a Saved games disclosure with the list and the JSON files',()=>{
  assert.match(html,/<details class="game-submenu saved-games" id="savedGamesMenu"><summary id="savedGamesSummary">Saved games · <span id="savedGamesCount">/);
  assert.match(html,/<ul class="saved-games-list" id="savedGamesList"><\/ul>.*<button id="exportSave" type="button">Export JSON<\/button><button id="importSave" type="button">Import JSON<\/button>/s);
});

test('New starts, loads and imports all keep the outgoing game',()=>{
  assert.match(main,/function rememberReplacedGame\(\):void \{\n  replacedSlot=keepCurrentGame\(\);/);
  assert.match(main,/async function loadSlot[\s\S]*?rememberReplacedGame\(\);\n  setCurrentSlot\(id\);/);
  assert.match(main,/el\('saveFile'\)[\s\S]*?rememberReplacedGame\(\);/);
});

test('A player name shows in place of the title and survives a later save of the same slot',async()=>{
  const {displayTitle,renameSavedGame}=await import('../dist/ui/saved-games.js');
  let index=[meta('a'),meta('b')];
  index=renameSavedGame(index,'b','  Big   push  ');
  assert.equal(index[1].name,'Big push');
  assert.equal(displayTitle(index[1]),'Big push');
  assert.deepEqual(index.map(m=>m.id),['a','b'],'renaming does not reorder');
  const out=savedGamesHtml(index,null,null,null,()=>'Dec 11');
  assert.match(out,/<b>Big push<\/b>/);
  assert.match(out,/aria-label="Rename Big push, round 5">Rename<\/button>/);
  assert.equal(renameSavedGame(index,'b','   ')[1].name,undefined,'an empty name clears it');
  assert.equal(displayTitle(renameSavedGame(index,'b','')[1]),'Game b');
  assert.equal(renameSavedGame(index,'b','x'.repeat(80))[1].name.length,60);
});

test('The rename row shows a name field with Save and Cancel, for kept games and the current game',async()=>{
  const {CURRENT_ROW}=await import('../dist/ui/saved-games.js');
  const index=[{...meta('a'),name:'Mine'},meta('b')];
  const kept=savedGamesHtml(index,null,null,null,()=>'',' b'.trim());
  assert.match(kept,/<form class="saved-game-rename" data-rename="b"><input name="name" type="text" maxlength="60" value=""/);
  assert.match(kept,/<button type="submit">Save<\/button><button type="button" data-saved="cancel:b">Cancel<\/button>/);
  assert.ok(!kept.includes('data-saved="load:b"'),'the row being renamed hides Load and Delete');
  const current=savedGamesHtml(index,'a',{title:'Mine',round:4},null,()=>'',CURRENT_ROW);
  assert.match(current,/data-rename="current"><input[^>]*value="Mine"/);
  assert.deepEqual(parseSavedAction('rename:current'),{kind:'rename',id:'current'});
  assert.deepEqual(parseSavedAction('cancel:b'),{kind:'cancel',id:'b'});
});

test('The current game row offers Rename and Keep copy, and no Load or Delete',()=>{
  const out=savedGamesHtml([],null,{title:'Campaign · Islands · seed 83',round:18},null,()=>'');
  assert.match(out,/data-saved="rename:current" aria-label="Rename the current game, Campaign · Islands · seed 83, round 18">Rename<\/button>/);
  assert.match(out,/data-saved="copy:current" aria-label="Keep a copy of the current game, Campaign · Islands · seed 83, round 18">Keep copy<\/button>/);
  assert.ok(!/data-saved="(load|delete):/.test(out));
  assert.deepEqual(parseSavedAction('copy:current'),{kind:'copy',id:'current'});
});

test('Names in the list and the field are escaped',async()=>{
  const {renameSavedGame}=await import('../dist/ui/saved-games.js');
  const index=renameSavedGame([meta('a')],'a','<img src=x>"');
  assert.ok(!savedGamesHtml(index,null,null,null,()=>'').includes('<img'));
  assert.ok(!savedGamesHtml(index,null,null,null,()=>'','a').includes('<img'));
});
