import test from 'node:test';
import assert from 'node:assert/strict';
import {amountRange,filterGroups,parseCsv,reconcile,exportDifferences} from '../src/reconcile.mjs';

test('inclusive and exact magnitude bounds compose without changing export',()=>{
  const csv = 'fecha,referencia,monto_cop\n';
  const rows = reconcile(parseCsv(csv+'2026-12-15,AB-0,0\n2026-12-15,AB-1,900000000000000'),parseCsv(csv+'2026-12-15,AB-2,-900000000000000\n2026-12-15,Z-3,999999999999999'));
  const report=exportDifferences(rows);
  const refs=items=>items.map(g=>(g.caja[0]??g.banco[0]??g.source).ref);
  assert.deepEqual(refs(filterGroups(rows,'todos','',amountRange('0','0'))),['AB-0']);
  assert.deepEqual(refs(filterGroups(rows,'pendiente-banco','ab',amountRange('900000000000000','900000000000000'))),['AB-2']);
  assert.deepEqual(refs(filterGroups(rows,'todos','',amountRange('999999999999999',''))),['Z-3']);
  assert.equal(exportDifferences(rows),report);
});

test('rejects reversed bounds and anything other than up to 15 digits',()=>{
  for(const input of ['-1','1.000','+5','1e3',' ', '1000000000000000']) assert.throws(()=>amountRange(input,''));
  assert.throws(()=>amountRange('2','1'));
  assert.deepEqual(amountRange('',''),{min:null,max:null});
});
