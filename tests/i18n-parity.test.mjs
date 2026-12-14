// Every translation must say the same things as English: the same keys, the same arguments,
// the same select cases, and every message must parse. Types already check the keys when
// TypeScript compiles; this test also covers what types cannot see inside the messages.
import test from 'node:test';
import assert from 'node:assert/strict';
import {IntlMessageFormat} from 'intl-messageformat';
import {catalogFor} from '../dist/i18n/catalog.js';
import {SUPPORTED_LOCALES} from '../dist/i18n/format.js';

// ICU element types (intl-messageformat AST): 1 argument, 2 number, 3 date, 4 time, 5 select, 6 plural.
const SELECT=5,PLURAL=6;
/** Arguments a message reads, and the cases each of its selects offers. */
function shape(message,locale){
  const args=new Set(),selects=new Map(),plurals=[];
  const walk=elements=>{for(const element of elements){
    if(element.type>=1&&element.type<=6)args.add(element.value);
    if(element.type===SELECT)selects.set(element.value,[...new Set([...(selects.get(element.value)??[]),...Object.keys(element.options)])].sort());
    if(element.type===PLURAL)plurals.push({name:element.value,cases:Object.keys(element.options)});
    if(element.options)for(const option of Object.values(element.options))walk(option.value);
  }};
  walk(new IntlMessageFormat(message,locale,undefined,{ignoreTag:true}).getAst());
  return {args,selects,plurals};
}

const english=catalogFor('en');
const translations=SUPPORTED_LOCALES.filter(locale=>locale!=='en');

test('there is at least one translation to check', ()=>{
  assert.ok(translations.length>0);
  for(const locale of translations)assert.notEqual(catalogFor(locale),english,`${locale} falls back to English`);
});

for(const locale of translations)test(`${locale}: same keys, arguments and select cases as English`, ()=>{
  const catalog=catalogFor(locale);
  for(const group of Object.keys(english)){
    assert.deepEqual(Object.keys(catalog[group]).sort(),Object.keys(english[group]).sort(),`${locale} ${group} keys`);
    for(const [key,source] of Object.entries(english[group])){
      const label=`${locale} ${group} ${key}`;
      let target;
      assert.doesNotThrow(()=>{target=shape(catalog[group][key],locale);},label);
      const base=shape(source,'en');
      // A translation may leave out an argument English needs only for its own grammar (the
      // ordinal ending {n}), but it may never read one the code does not pass.
      for(const arg of target.args)assert.ok(base.args.has(arg),`${label} reads {${arg}}, which English does not`);
      for(const arg of base.args)if(!target.args.has(arg))assert.ok(['n'].includes(arg),`${label} drops {${arg}}`);
      // Select cases are codes the program passes, never words to translate. A translation may
      // add cases, or a select where English prints the code as it is (a layout id), but never lose one.
      for(const [arg,cases] of target.selects){
        assert.ok(cases.includes('other'),`${label} select {${arg}} has no other case`);
        for(const wanted of base.selects.get(arg)??[])assert.ok(cases.includes(wanted),`${label} select {${arg}} lacks case ${wanted}`);
      }
      for(const {name,cases} of target.plurals)assert.ok(cases.includes('other'),`${label} plural {${name}} has no other case`);
    }
  }
});

for(const locale of translations)test(`${locale}: messages differ from English, so nothing was left untranslated by mistake`, ()=>{
  // Names that read the same in both languages are fine; a long sentence that matches is not.
  const catalog=catalogFor(locale),same=[];
  for(const group of Object.keys(english))for(const [key,source] of Object.entries(english[group]))
    if(catalog[group][key]===source&&/\s\w+\s\w+\s\w+/.test(source))same.push(`${group} ${key}`);
  assert.deepEqual(same,[]);
});
