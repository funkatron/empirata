import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

// No text smaller than 12 px (docs/ACCESSIBILITY.md). `font-size:0` hides a label visually and is not text.
const MIN=12;
// The size is the first px value in a declaration, after any style or weight in a `font` shorthand:
// `font-size:12px`, `font:12px/1.4 …`, `font:700 12px/1.4 …`.
const CSS_SIZE=/font(?:-size)?:[^;}"]*?([0-9.]+)px/g;
const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('the stylesheets set no text under 12 px',()=>{
  for(const path of ['public/styles.css','public/site.css']){
    const css=read(path),small=[];
    for(const m of css.matchAll(CSS_SIZE)){
      const size=Number(m[1]);
      if(size!==0&&size<MIN)small.push(`${m[0]} at offset ${m.index}`);
    }
    assert.deepEqual(small,[],`${path} has text under ${MIN} px`);
  }
});

test('the design system sets no text under 12 px',()=>{
  const dir='docs/design/rev7/design-system';
  const tokens=JSON.parse(read(`${dir}/tokens.json`)),small=[];
  for(const group of tokens.type.groups)for(const style of group.styles){
    if(parseFloat(style.fontSize)<MIN)small.push(`token ${style.name}: ${style.fontSize}`);
  }
  const files=[`${dir}/bundle.css`,...readdirSync(new URL(`../${dir}/components`,import.meta.url))
    .map(name=>`${dir}/components/${name}/preview.html`)];
  for(const path of files){
    let text;try{text=read(path);}catch{continue;}
    for(const m of text.matchAll(CSS_SIZE)){
      if(Number(m[1])!==0&&Number(m[1])<MIN)small.push(`${path}: ${m[0]}`);
    }
  }
  assert.deepEqual(small,[],`the design system has text under ${MIN} px`);
});

test('text drawn on the map is at least 12 px',()=>{
  for(const path of ['src/ui/map-frame.ts','src/ui/render.ts']){
    const code=read(path),small=[];
    // Fixed sizes in canvas font strings, such as '12px Iosevka, …' or 'bold 12px …'.
    for(const m of code.matchAll(/['"`](?:[a-z0-9]+\s+)*?([0-9.]+)px\s/g))if(Number(m[1])<MIN)small.push(m[0]);
    // Sizes that scale with the squares keep a floor: Math.max(floor, …)px.
    for(const m of code.matchAll(/Math\.max\(([0-9.]+),[^)]*\)\}px/g))if(Number(m[1])<MIN)small.push(m[0]);
    assert.deepEqual(small,[],`${path} draws text under ${MIN} px`);
  }
});
