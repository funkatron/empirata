// Which language the interface picks: the stored choice, else the browser's first supported language.
import test from 'node:test';
import assert from 'node:assert/strict';
import {browserLocale,localeForTag,storedLocaleChoice,storeLocaleChoice,uiLocale,LOCALE_STORAGE_KEY} from '../dist/ui/locale.js';

test('a regional tag picks its language', ()=>{
  assert.equal(localeForTag('de-AT'),'de');
  assert.equal(localeForTag('EN-gb'),'en');
  assert.equal(localeForTag('fr-FR'),null);
});

test('the browser order decides; unsupported languages are skipped; English is the fallback', ()=>{
  assert.equal(browserLocale(['fr-FR','de-CH','en-US']),'de');
  assert.equal(browserLocale(['en-US','de-DE']),'en');
  assert.equal(browserLocale(['ja','fr']),'en');
  assert.equal(browserLocale([]),'en');
});

test('outside a page the interface is English whatever the machine language is', ()=>{
  assert.equal(uiLocale(),'en');
});

test('a stored choice is read back; automatic clears it; bad or blocked storage means automatic', ()=>{
  const store=new Map();
  globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  try {
    assert.equal(storedLocaleChoice(),'auto');
    assert.ok(storeLocaleChoice('de'));
    assert.equal(store.get(LOCALE_STORAGE_KEY),'de');
    assert.equal(storedLocaleChoice(),'de');
    assert.ok(storeLocaleChoice('auto'));
    assert.equal(storedLocaleChoice(),'auto');
    store.set(LOCALE_STORAGE_KEY,'xx');
    assert.equal(storedLocaleChoice(),'auto');
    globalThis.localStorage={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');},removeItem(){throw new Error('blocked');}};
    assert.equal(storedLocaleChoice(),'auto');
    assert.equal(storeLocaleChoice('de'),false);
  } finally {delete globalThis.localStorage;}
});
