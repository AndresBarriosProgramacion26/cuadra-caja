import test from 'node:test';
import assert from 'node:assert/strict';
import {filterGroups,orderGroups,reconcile,applyManualPairs} from '../src/reconcile.mjs';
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

test('ordena por magnitud exacta, deja empates estables y no altera los grupos originales',()=>{
  const move=(ref,monto,registro)=>({fecha:'2026-12-15',ref,monto,registro});
  const caja=[move('cero',0n,1),move('primero',9007199254740993n,2),move('menor',9007199254740992n,3)];
  const banco=[move('empate negativo',-9007199254740993n,1),move('mayor negativo',-9007199254740994n,2)];
  const groups=applyManualPairs(reconcile(caja,banco),[]);
  const names=xs=>xs.map(g=>(g.caja[0]??g.banco[0]??g.source).ref);
  assert.deepEqual(names(orderGroups(groups,'monto')),['mayor negativo','primero','empate negativo','menor','cero']);
  assert.deepEqual(names(groups),['cero','primero','menor','empate negativo','mayor negativo']);
  assert.strictEqual(orderGroups(groups,'original'),groups);
  const resolved={estado:'conciliado',caja:[],banco:[],source:move('resuelto',-9007199254740995n,1)};
  assert.equal(names(orderGroups([...groups,resolved],'monto'))[0],'resuelto');
  assert.deepEqual(names(orderGroups(filterGroups(groups,'pendiente-banco'),'monto')),['mayor negativo','empate negativo']);
});

test('ordena fechas civiles en ambos sentidos y mantiene empates y enlaces resueltos',()=>{
  const row=(ref,fecha,registro)=>({ref,fecha,monto:100n,registro});
  const entries=[
    row('Junio','2026-06-02',1),row('Antiguo','2025-12-31',2),
    row('Junio 2','2026-06-02',3)
  ];
  const bank=row('Reciente','2027-01-01',1);
  const resolved={estado:'conciliado',caja:[],banco:[],source:row('Vinculado','2026-01-01',1)};
  const groups=[...applyManualPairs(reconcile(entries,[bank]),[]),resolved];
  const names=xs=>xs.map(g=>(g.caja[0]??g.banco[0]??g.source).ref);
  assert.deepEqual(names(orderGroups(groups,'fecha-reciente')),['Reciente','Junio','Junio 2','Vinculado','Antiguo']);
  assert.deepEqual(names(orderGroups(groups,'fecha-antigua')),['Antiguo','Vinculado','Junio','Junio 2','Reciente']);
  assert.deepEqual(names(groups),['Junio','Antiguo','Junio 2','Reciente','Vinculado']);
});
