import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCsv,reconcile,exportDifferences} from '../src/reconcile.mjs';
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
test('exporta pendientes y ambiguos con su procedencia sin incluir coincidencias',()=>{
  const result=reconcile(
    parseCsv(csv(a,b,b,'2026-12-15,C,75')),
    parseCsv(csv(a,b,'2026-12-15,D,7')),
  );
  const lines=exportDifferences(result).split('\r\n');
  assert.match(lines[0],/^\uFEFF"fecha","referencia","monto_cop","estado"/);
  assert.ok(!lines.some(line=>line.includes('"conciliado"')));
  assert.ok(lines.includes('"2026-12-15","B","-100","ambiguo","2","1","2|3","2"'));
  assert.ok(lines.includes('"2026-12-15","C","75","pendiente","1","0","4",""'));
  assert.ok(lines.includes('"2026-12-15","D","7","pendiente","0","1","","3"'));
});
test('protege referencias que parecen fórmulas y escapa comillas',()=>{
  const groups=reconcile(parseCsv(csv('2026-12-15,"=X, ""A""",5','2026-12-15,+1,8','2026-12-15,@TOTAL,9','2026-12-15,-SUM,10')),[]);
  const out=exportDifferences(groups);
  assert.match(out,/"'=X, ""A""","5"/);
  for(const name of ['+1','@TOTAL','-SUM'])assert.ok(out.includes(`"'${name}"`));
});
