// The pages' own English (the webpage, public/index.html, and the game, public/play/index.html) and the
// English page catalog must say the same thing:
// translatePage() replaces each marked text with the catalog's, so a drift would change the English page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PAGE_EN} from '../dist/i18n/en/page.js';
import {UI_EN} from '../dist/i18n/en/ui.js';
import {formatMessage} from '../dist/i18n/format.js';
import {IntlMessageFormat} from 'intl-messageformat';

const PAGES=['../public/index.html','../public/play/index.html'].map(path=>readFileSync(new URL(path,import.meta.url),'utf8'));
const VOID=new Set(['area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr']);
const decode=s=>s.replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
const attributes=tag=>Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],decode(m[2])]));

/** Each marked element: its key, its first non-blank own text (as translatePage finds it), its attributes. */
function marked(){
  return PAGES.flatMap(markedIn);
}
function markedIn(html){
  const out=[];
  const tags=/<(\/?)([a-zA-Z][\w-]*)([^>]*)>/g;
  for(const m of html.matchAll(tags)){
    if(m[1]||!/data-i18n/.test(m[3]))continue;
    const attrs=attributes(m[3]);
    let text=null;
    if(attrs['data-i18n']){
      // Walk the element's children and take the first non-blank text at depth zero.
      let depth=0,at=m.index+m[0].length;
      const inner=new RegExp(tags.source,'g');inner.lastIndex=at;
      for(let next;(next=inner.exec(html));){
        const between=html.slice(at,next.index);
        if(depth===0&&between.trim()){text=decode(between).trim();break;}
        at=next.index+next[0].length;
        const name=next[2].toLowerCase();
        if(VOID.has(name)||next[3].trim().endsWith('/'))continue;
        if(next[1]){if(depth===0)break;depth--;}else depth++;
      }
    }
    out.push({tag:m[0],attrs,text});
  }
  return out;
}

test('every marked page text is in the English page catalog, word for word', ()=>{
  const elements=marked().filter(e=>e.attrs['data-i18n']);
  assert.ok(elements.length>100,`expected the page to mark its text, found ${elements.length}`);
  for(const e of elements){
    const key=e.attrs['data-i18n'];
    assert.ok(Object.hasOwn(PAGE_EN,key),`${key} missing from PAGE_EN`);
    assert.ok(e.text!==null,`${key}: element has no text of its own`);
    assert.equal(formatMessage('en',PAGE_EN[key]).trim(),e.text,key);
  }
});

test('every marked attribute is in the English page catalog, word for word', ()=>{
  const elements=marked().filter(e=>e.attrs['data-i18n-attr']);
  assert.ok(elements.length>0);
  for(const e of elements)for(const pair of e.attrs['data-i18n-attr'].split(',')){
    const [attribute,key]=pair.split('=');
    assert.ok(Object.hasOwn(PAGE_EN,key),`${key} missing from PAGE_EN`);
    assert.equal(formatMessage('en',PAGE_EN[key]),e.attrs[attribute],`${attribute}=${key}`);
  }
});

test('every page key is used, so the catalog has no dead text for translators', ()=>{
  const used=new Set();
  for(const e of marked()){
    if(e.attrs['data-i18n'])used.add(e.attrs['data-i18n']);
    for(const pair of (e.attrs['data-i18n-attr']??'').split(',').filter(Boolean))used.add(pair.split('=')[1]);
  }
  assert.deepEqual(Object.keys(PAGE_EN).filter(k=>!used.has(k)),[]);
});

test('every interface message parses as ICU MessageFormat', ()=>{
  for(const [key,message] of [...Object.entries(PAGE_EN),...Object.entries(UI_EN)])
    assert.doesNotThrow(()=>new IntlMessageFormat(message,'en',undefined,{ignoreTag:true}),key);
});
