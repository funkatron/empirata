import test from 'node:test';
import assert from 'node:assert/strict';
import {LINE_ICONS,lineIcon,gameIcon} from '../dist/ui/icons.js';
import {PLAYER} from '../dist/ui/palette.js';

const kinds=['army','fighter','destroyer','transport','submarine','cruiser','carrier','battleship','city','port'];

test('Game icons fill with the owner colour and fall back to neutral',()=>{
  for(const kind of kinds){
    for(const owner of ['blue','red','green'])assert.match(gameIcon(kind,owner),new RegExp(`fill="${PLAYER[owner]}"`),`${kind} ${owner}`);
    assert.match(gameIcon(kind,null),new RegExp(`fill="${PLAYER.neutral}"`));
  }
});

test('Icons take the design sizes and are decorative unless labelled',()=>{
  for(const size of [16,22,24,28])assert.match(lineIcon('undo',{size}),new RegExp(`width="${size}" height="${size}"`));
  assert.match(lineIcon('close'),/aria-hidden="true"/);
  const labelled=gameIcon('army','blue',{label:'Blue "1st" <Army>'});
  assert.match(labelled,/role="img" aria-label="Blue &quot;1st&quot; &lt;Army&gt;"/);
  assert.doesNotMatch(labelled,/aria-hidden/);
});

// Edward, 2027-01-02: panels use the flat form at every size (agents/unit-symbols-ooda-plan.md, Q1).
test('A game icon has the same shapes at every panel size',()=>{
  const shapes=markup=>[...markup.matchAll(/ d="([^"]+)"/g)].map(m=>m[1]);
  for(const kind of kinds){
    const largest=shapes(gameIcon(kind,'blue',{size:28}));
    assert.ok(largest.length>=2,`${kind}: an outline and its details`);
    for(const size of [16,24])assert.deepEqual(shapes(gameIcon(kind,'blue',{size})),largest,`${kind} ${size}`);
  }
});

test('Every line icon is a stroked shape in the current colour',()=>{
  for(const name of Object.keys(LINE_ICONS)){
    const markup=lineIcon(name);
    assert.match(markup,/stroke="currentColor"/);
    assert.match(markup,/<(path|circle|rect) /,name);
  }
});
