// The German review sheet (an artifact, outside the repo) holds one row per
// catalog message: English, German, the reviewer's columns, Area and Key.
// `docs/german-review.tsv` records what the sheet holds: each key, its area and a
// fingerprint of its English and German text. `tests/german-review.test.mjs`
// fails when the catalogs drift from it.
//
//   node scripts/german-review.mjs          rows to add or rewrite in the sheet, and keys to delete
//   node scripts/german-review.mjs --write  then record the catalogs as the sheet now holds them
//
// Run `npm run build` first: the catalogs are read from dist/.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const ROOT=new URL('..',import.meta.url);
export const RECORD=fileURLToPath(new URL('docs/german-review.tsv',ROOT));
/** Catalog file → the sheet's Area column, in the sheet's order. */
const AREAS=[['names','Names'],['page','Page'],['ui','Messages'],['reports','Reports']];

export function fingerprint(en,de){
  return createHash('sha256').update(`${en}\u0000${de}`).digest('hex').slice(0,12);
}

/** Every message as the sheet shows it, in catalog order. */
export async function catalogRows(){
  const rows=[];
  for(const [file,area] of AREAS){
    const pick=module=>Object.values(module).find(value=>value&&typeof value==='object'&&!Array.isArray(value));
    const en=pick(await import(new URL(`dist/i18n/en/${file}.js`,ROOT)));
    const de=pick(await import(new URL(`dist/i18n/de/${file}.js`,ROOT)));
    for(const key of Object.keys(en))rows.push({key,area,en:en[key],de:de[key]??'',print:fingerprint(en[key],de[key]??'')});
  }
  return rows;
}

export function readRecord(path=RECORD){
  const recorded=new Map();
  for(const line of readFileSync(path,'utf8').split('\n')){
    if(!line||line.startsWith('#'))continue;
    const [key,area,print]=line.split('\t');
    recorded.set(key,{area,print});
  }
  return recorded;
}

/** What the sheet lacks (`added`), shows out of date (`changed`) or still shows (`removed`). */
export function drift(rows,recorded){
  const added=[],changed=[];
  for(const row of rows){
    const seen=recorded.get(row.key);
    if(!seen)added.push(row);
    else if(seen.print!==row.print||seen.area!==row.area)changed.push(row);
  }
  const keys=new Set(rows.map(row=>row.key));
  const removed=[...recorded.keys()].filter(key=>!keys.has(key));
  return {added,changed,removed};
}

function record(rows){
  return ['# German review sheet: key, area, fingerprint of English and German. Written by scripts/german-review.mjs --write.',
    ...rows.map(row=>`${row.key}\t${row.area}\t${row.print}`),''].join('\n');
}

/** A row ready to paste into the sheet (tab-separated: English, German, Status, Suggested German, Comment, Area, Key). */
const sheetRow=row=>[row.en,row.de,'','','',row.area,row.key].map(cell=>cell.replace(/[\t\n]/g,' ')).join('\t');

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const rows=await catalogRows();
  const {added,changed,removed}=drift(rows,readRecord());
  const show=(title,list)=>{if(list.length)console.log(`\n${title} (${list.length}):\n${list.join('\n')}`);};
  show('Add to the sheet',added.map(row=>sheetRow(row)));
  show('Rewrite these rows (English and German changed)',changed.map(row=>sheetRow(row)));
  show('Delete these keys from the sheet',removed);
  if(!added.length&&!changed.length&&!removed.length)console.log('The sheet is up to date.');
  if(process.argv.includes('--write')){writeFileSync(RECORD,record(rows));console.log(`\nRecorded ${rows.length} messages in ${RECORD}.`);}
}
