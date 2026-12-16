import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCsv,reconcile} from '../src/reconcile.mjs';
const csv=(...rows)=>'fecha,referencia,monto_cop\n'+rows.join('\n');
const a='2026-12-15,A,90000', b='2026-12-15,B,-100';
test('lee BOM, CRLF, comillas escapadas y pesos negativos',()=>{
  const x=parseCsv('\ufeff'+csv('2026-12-15,"A, ""B""",-40').replaceAll('\n','\r\n'));
  assert.deepEqual(x,[{fecha:'2026-12-15',ref:'A, "B"',monto:-40n,registro:1}]);
});
test('rechaza encabezados, fechas imposibles y valores inválidos',()=>{
  for(const src of [csv('2025-02-29,A,1'),csv('2026-12-15,A,1.4'),csv('2026-12-15,"A,1'),'bad'])assert.throws(()=>parseCsv(src));
});
test('clasifica coincidencia unívoca, duplicados y pendientes en ambos lados',()=>{
  const out=reconcile(parseCsv(csv(a,b,b,'2026-12-15,C,75')),parseCsv(csv(a,b,'2026-12-15,D,7')));
  assert.deepEqual(out.map(g=>g.estado),['conciliado','ambiguo','pendiente','pendiente']);assert.equal(out[1].caja.length,2);
});
test('no hace coincidencias aproximadas por fecha, referencia o monto',()=>{
  for(const variant of ['2026-12-15,A,89999','2026-12-14,A,90000','2026-12-15,a,90000'])assert.deepEqual(reconcile(parseCsv(csv(a)),parseCsv(csv(variant))).map(g=>g.estado),['pendiente','pendiente']);
});
