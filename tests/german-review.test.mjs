// The German review sheet must hold every message as the catalogs have it.
// When this fails: run `node scripts/german-review.mjs`, make the changes it
// lists in the sheet (see docs/LOCALIZATION.md), then run it with --write.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {catalogRows,drift,fingerprint,readRecord} from '../scripts/german-review.mjs';

const rows=await catalogRows();

test('the German review sheet record matches the catalogs', ()=>{
  const {added,changed,removed}=drift(rows,readRecord());
  const lines=[
    ...added.map(row=>`missing from the sheet: ${row.key}`),
    ...changed.map(row=>`changed since the sheet: ${row.key}`),
    ...removed.map(key=>`no longer in the game: ${key}`),
  ];
  assert.deepEqual(lines,[],'Run node scripts/german-review.mjs, update the sheet, then run it with --write.');
});

test('the check notices a new, a changed and a removed message', ()=>{
  const dir=mkdtempSync(join(tmpdir(),'german-review-'));
  const path=join(dir,'de.tsv');
  const [first,second,...rest]=rows;
  writeFileSync(path,[
    '# test',
    `${second.key}\t${second.area}\t${fingerprint(second.en,'something else')}`,
    ...rest.map(row=>`${row.key}\t${row.area}\t${row.print}`),
    'gone.key\tPage\t000000000000',
  ].join('\n'));
  const {added,changed,removed}=drift(rows,readRecord(path));
  assert.deepEqual(added.map(row=>row.key),[first.key]);
  assert.deepEqual(changed.map(row=>row.key),[second.key]);
  assert.deepEqual(removed,['gone.key']);
});

test('every catalog area reaches the sheet', ()=>{
  assert.deepEqual([...new Set(rows.map(row=>row.area))],['Names','Page','Messages','Reports']);
  assert.ok(rows.every(row=>row.de!==''),'every message has a German draft');
});
