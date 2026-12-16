import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportDifferences, parseCsv, reconcile, reconciliationPeriod, recordsInPeriod } from '../src/reconcile.mjs';

const rows = parseCsv('fecha,referencia,monto_cop\n2026-01-31,A,10\n2026-02-01,B,20\n2026-02-28,C,30\n2026-03-01,D,40\n');
const ids = (from, to) => recordsInPeriod(rows,reconciliationPeriod(from,to)).map(r=>r.registro);

test('the date window is inclusive with either or both limits',()=>{
  assert.deepEqual(ids('2026-02-01','2026-02-28'),[2,3]);
  assert.deepEqual(ids('2026-02-28','2026-02-28'),[3]);
  assert.deepEqual(ids('2026-02-28',''),[3,4]);
  assert.deepEqual(ids('','2026-02-01'),[1,2]);
  assert.deepEqual(ids('',''),[1,2,3,4]);
  assert.deepEqual(ids('2027-01-01',''),[]);
});

test('invalid and reversed calendar limits are rejected',()=>{
  for(const value of ['2026-02-29','2026-04-31','2026-2-01','2026-01-01T00:00Z'])
    assert.throws(()=>reconciliationPeriod(value,''),/fecha válida/);
  assert.doesNotThrow(()=>reconciliationPeriod('2028-02-29','2028-02-29'));
  assert.throws(()=>reconciliationPeriod('2026-03-01','2026-02-28'),/posterior/);
});

test('exports preserve source positions after excluding dates',()=>{
  const period=reconciliationPeriod('2026-02-28','2026-02-28');
  const result=exportDifferences(reconcile(recordsInPeriod(rows,period),[]));
  assert.match(result,/"2026-02-28","C","30","pendiente","1","0","3",""/);
  assert.doesNotMatch(result,/"A"|"B"|"D"/);
});
