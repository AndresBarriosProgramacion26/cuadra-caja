import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCsv,reconcile,manuallyPair,applyManualPairs,reconciliationSummary,exportSummary} from '../src/reconcile.mjs';
const fixture=names=>parseCsv('fecha,referencia,monto_cop\n'+names.map(x=>'2026-12-15,'+x+',98765').join('\n'));
test('separa parejas de grupos y conserva el total de registros por fuente',()=>{
 const original=reconcile(fixture(['PRIVADO','PAR','PAR','PARCIAL','PARCIAL','HUÉRFANO']),fixture(['PRIVADO','PAR','PAR','PARCIAL']));
 let decisions=[];
 const check=(manuales,gruposPendientes,gruposAmbiguos,cajaPorRevisar,bancoPorRevisar)=>{
  const report=reconciliationSummary(original,applyManualPairs(original,decisions),decisions);
  assert.deepEqual(report,{caja:6,banco:4,automaticos:1,manuales,gruposPendientes,gruposAmbiguos,cajaPorRevisar,bancoPorRevisar});
  assert.equal(report.automaticos+report.manuales+report.cajaPorRevisar,report.caja);
  assert.equal(report.automaticos+report.manuales+report.bancoPorRevisar,report.banco);
  return exportSummary(report);
 };
 check(0,1,2,5,3);
 decisions=manuallyPair(original,decisions,1,2,2);check(1,1,2,4,2);
 decisions=manuallyPair(original,decisions,1,3,3);check(2,1,1,3,1);
 decisions=manuallyPair(original,decisions,2,4,4);
 const csv=check(3,2,0,2,0);
 assert(csv.includes('"Vínculos manuales activos","Parejas","3"'));
 assert.equal(csv.trimEnd().split('\r\n').length,9);
 assert(!/PRIVADO|PARCIAL|2026-12-15|98765/.test(csv));
 decisions=decisions.slice(1);check(2,2,1,3,1);
});
test('exporta los conteos aunque todos los registros coincidan',()=>{
 const original=reconcile(fixture(['PRIVADO']),fixture(['PRIVADO']));
 const csv=exportSummary(reconciliationSummary(original,original,[]));
 assert(csv.includes('"Coincidencias automáticas","Parejas","1"'));
 assert(csv.includes('"Caja por revisar","Registros","0"'));
});
