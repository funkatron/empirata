import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The rest of the page structure is checked in a browser: smoke/page-structure.mjs.
test('each page ships its own icon, so nothing requests /favicon.ico',()=>{
  for(const path of ['../public/index.html','../public/play/index.html']){
    const page=readFileSync(new URL(path,import.meta.url),'utf8');
    const icon=page.match(/<link rel="icon" type="image\/png" sizes="64x64" href="data:image\/png;base64,([A-Za-z0-9+/=]+)"\/>/);
    assert.ok(icon,`${path}: an inline PNG icon in <head>`);
    const bytes=Buffer.from(icon[1],'base64');
    assert.deepEqual([...bytes.subarray(0,8)],[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a],'a real PNG');
    assert.ok(bytes.length<2048,'small enough to inline');
    assert.ok(page.indexOf('rel="icon"')<page.indexOf('</head>'));
  }
});
