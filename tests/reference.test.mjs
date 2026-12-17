import test from 'node:test';
import assert from 'node:assert/strict';
import {filterGroups} from '../src/reconcile.mjs';
const rows=[
  {estado:'conciliado',caja:[{ref:'M-001'}],banco:[]},
  {estado:'pendiente',caja:[],banco:[{ref:'V-003'}]},
  {estado:'conciliado',caja:[],banco:[],source:{ref:'CAFE\u0301'}}
];
test('busca referencia parcial sin distinguir el caso y combina el estado',()=>{
  assert.deepEqual(filterGroups(rows,'todos',' v-00 '),[rows[1]]);
  assert.deepEqual(filterGroups(rows,'conciliado','v-00'),[]);
  assert.deepEqual(filterGroups(rows,'todos','v00'),[]);
  assert.deepEqual(filterGroups(rows,'todos','cafÉ'),[rows[2]]);
  assert.deepEqual(filterGroups(rows,'todos',' '),rows);
});

test('distingue pendientes por fuente sin mezclar ambiguos ni vínculos resueltos',()=>{
  const caja={estado:'pendiente',caja:[{ref:'ABC-1'},{ref:'ABC-1'}],banco:[]};
  const banco={estado:'pendiente',caja:[],banco:[{ref:'ABC-2'}]};
  const ambiguo={estado:'ambiguo',caja:[{ref:'ABC-3'}],banco:[{ref:'ABC-3'}]};
  const conciliado={estado:'conciliado',caja:[],banco:[],source:{ref:'ABC-4'}};
  const all=[caja,banco,ambiguo,conciliado];
  assert.deepEqual(filterGroups(all,'pendiente'),[caja,banco]);
  assert.deepEqual(filterGroups(all,'pendiente-caja','abc'),[caja]);
  assert.deepEqual(filterGroups(all,'pendiente-banco','abc'),[banco]);
  assert.deepEqual(filterGroups(all,'pendiente-caja','abc-2'),[]);
  assert.deepEqual(filterGroups(all,'pendiente-banco','abc-3'),[]);
});
