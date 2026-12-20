import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// No text smaller than 12 px (docs/ACCESSIBILITY.md). `font-size:0` hides a label visually and is not text.
const MIN=12;
const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('the stylesheets set no text under 12 px',()=>{
  for(const path of ['public/styles.css','public/site.css']){
    const css=read(path),small=[];
    for(const m of css.matchAll(/font(?:-size)?:\s*([0-9.]+)px/g)){
      const size=Number(m[1]);
      if(size!==0&&size<MIN)small.push(`${m[0]} at offset ${m.index}`);
    }
    assert.deepEqual(small,[],`${path} has text under ${MIN} px`);
  }
});

test('text drawn on the map is at least 12 px',()=>{
  for(const path of ['src/ui/map-frame.ts','src/ui/render.ts']){
    const code=read(path),small=[];
    // Fixed sizes in canvas font strings, such as '12px Iosevka, …'.
    for(const m of code.matchAll(/['"`](?:bold\s+)?([0-9.]+)px\s/g))if(Number(m[1])<MIN)small.push(m[0]);
    // Sizes that scale with the squares keep a floor: Math.max(floor, …)px.
    for(const m of code.matchAll(/Math\.max\(([0-9.]+),[^)]*\)\}px/g))if(Number(m[1])<MIN)small.push(m[0]);
    assert.deepEqual(small,[],`${path} draws text under ${MIN} px`);
  }
});
