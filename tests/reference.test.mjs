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
