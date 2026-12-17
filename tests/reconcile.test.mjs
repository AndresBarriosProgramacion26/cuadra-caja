import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCsv,reconcile,exportDifferences,exportManualPairs,manuallyPair} from '../src/reconcile.mjs';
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

test('vínculos exactos, sin reutilizar; residuo bilateral sigue ambiguo',async()=>{
 const {manuallyPair,applyManualPairs}=await import('../src/reconcile.mjs');
 const csv='fecha,referencia,monto_cop\n2026-12-15,A,50\n2026-12-15,A,50\n2026-12-15,B,90\n';
 const original=reconcile(parseCsv(csv),parseCsv(csv));
 const one=manuallyPair(original,[],0,1,2);
 assert.throws(()=>manuallyPair(original,one,0,1,1),/ya está/);
 assert.throws(()=>manuallyPair(original,one,0,2,2),/ya está/);
 assert.throws(()=>manuallyPair(original,one,0,3,1),/mismo grupo/);
 assert.throws(()=>manuallyPair(original,one,1,3,3),/ambiguo/);
 const remaining=applyManualPairs(original,one);
 assert.equal(remaining[0].estado,'ambiguo');
 assert.deepEqual(remaining[0].caja.map(r=>r.registro),[2]);
 assert.deepEqual(remaining[0].banco.map(r=>r.registro),[1]);
 assert.match(exportDifferences(remaining),/"ambiguo","1","1","2","1"/);
 const two=manuallyPair(original,one,0,2,1);
 assert.equal(applyManualPairs(original,two)[0].estado,'conciliado');
 assert.equal(exportDifferences(applyManualPairs(original,two)).trim().split('\r\n').length,1);
 assert.equal(applyManualPairs(original,[])[0].caja.length,2);
});
test('residuo unilateral se exporta como pendiente con su número original',async()=>{
 const {manuallyPair,applyManualPairs}=await import('../src/reconcile.mjs');
 const csv='fecha,referencia,monto_cop\n2026-12-15,A,50\n';
 for(const [caja,banco] of [[csv+'2026-12-15,A,50\n',csv],[csv,csv+'2026-12-15,A,50\n']]){
  const original=reconcile(parseCsv(caja),parseCsv(banco));
  const after=applyManualPairs(original,manuallyPair(original,[],0,1,1));
  assert.equal(after[0].estado,'pendiente');
  assert.deepEqual([...after[0].caja,...after[0].banco].map(r=>r.registro),[2]);
  assert.match(exportDifferences(after),/"pendiente","[01]","[01]","2?","2?"/);
 }
});

test('exporta solo los números originales de vínculos activos, en orden de registro',()=>{
 const original=reconcile(parseCsv(csv(a,b,b)),parseCsv(csv(a,b,b)));
 const one=manuallyPair(original,[],1,3,2);
 const both=manuallyPair(original,one,1,2,3);
 const header='\uFEFF"registro_caja","registro_banco"\r\n';
 assert.equal(exportManualPairs(both),header+'"3","2"\r\n"2","3"\r\n');
 assert.equal(exportManualPairs(both.slice(1)),header+'"2","3"\r\n');
 assert.equal(exportManualPairs([]),header);
 assert.equal(both.length,2);
});
