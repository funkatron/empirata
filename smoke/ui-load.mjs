import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';

/** Minimal default-CI smoke: the built page (`dist/play/index.html`, after `npm run build`) exposes the Priority 1 shell ids. No browser. */
const distHtml=new URL('../dist/play/index.html',import.meta.url);
const publicHtml=new URL('../public/play/index.html',import.meta.url);
const source=existsSync(distHtml)?distHtml:publicHtml;
const html=readFileSync(source,'utf8');

test('The page exposes Game menu, map canvas, and map-local viewport toolbar',()=>{
  for(const id of ['gameMenu','gameMenuDialog','map','fitWorld','zoomIn','zoomOut','recenter'])
    assert.match(html,new RegExp(`id="${id}"`));
  assert.match(html,/aria-label="Fit entire world"/);
  assert.ok(!html.includes('id="startSkirmish"'),'scenario start stays out of map toolbar');
});