import {parseCsv,reconcile,exportDifferences,manuallyPair,applyManualPairs,reconciliationSummary,summaryRows,exportSummary,exportManualPairs,reconciliationPeriod,recordsInPeriod,filterGroups,orderGroups,amountRange} from './reconcile.mjs';
const e=id=>document.getElementById(id), es=new Intl.NumberFormat('es-CO');
const labels={conciliado:'Conciliados',pendiente:'Pendientes',ambiguo:'Ambiguos'};
const muestra=xs=>'fecha,referencia,monto_cop\n'+xs.map(([ref,monto])=>`2026-12-15,${ref},${monto}`).join('\n');
const PAGE_SIZE=50;
let original=[],groups=[],decisions=[],summary=null,page=1,appliedAmount=amountRange('','');
function setAmountRange(next){
  appliedAmount=next;
  e('monto-error').hidden=true;e('monto-error').textContent='';
  const {min,max}=appliedAmount;
  e('monto-aplicado').textContent=min!==null&&max!==null?`Rango aplicado: ${es.format(min)} a ${es.format(max)} COP.`:
    min!==null?`Rango aplicado: desde ${es.format(min)} COP.`:
    max!==null?`Rango aplicado: hasta ${es.format(max)} COP.`:'Sin rango de monto aplicado.';
}
function clearAmountRange(){
  e('monto-min').value=e('monto-max').value='';
  setAmountRange(amountRange('',''));
}
function tag(name,value){const x=document.createElement(name);x.textContent=value;return x;}
function draw(){
  const status=e('filtro').value, query=e('buscar-referencia').value;
  const sign=e('filtro-signo').value;
  const found=orderGroups(filterGroups(groups,status,query,appliedAmount,sign),e('orden').value);
  e('limpiar-referencia').disabled=!query;
  const shown=`Mostrando ${es.format(found.length)} de ${es.format(groups.length)} grupos.`;
  if (e('conteo-visible').textContent!==shown) e('conteo-visible').textContent=shown;
  const pages=Math.max(1,Math.ceil(found.length/PAGE_SIZE));
  page=Math.min(page,pages);
  const start=(page-1)*PAGE_SIZE,end=Math.min(start+PAGE_SIZE,found.length);
  e('paginacion').hidden=pages===1;
  e('pagina-anterior').disabled=page===1;
  e('pagina-siguiente').disabled=page===pages;
  const range=pages>1?`Página ${es.format(page)} de ${es.format(pages)} · Grupos ${es.format(start+1)} a ${es.format(end)}.`:'';
  if(e('pagina-rango').textContent!==range)e('pagina-rango').textContent=range;
  const fragment=document.createDocumentFragment();
  for(const g of found.slice(start,end)){
    const x=g.caja[0]??g.banco[0]??g.source, row=document.createElement('tr');
    const cells=[x.fecha,x.ref,es.format(x.monto),g.caja.length,g.banco.length,labels[g.estado]].map(v=>tag('td',v));
    cells[2].className='num';cells[5].className='badge '+g.estado;row.append(...cells);fragment.append(row);
  }
  e('filas').replaceChildren(fragment);e('tabla').hidden=!found.length;e('vacio').hidden=!!found.length;
  const pendingSide=status==='pendiente-caja'?'Caja':status==='pendiente-banco'?'Banco':'';
  e('vacio').textContent=!groups.length?'No hay movimientos en la comparación seleccionada.'
    :(appliedAmount.min!==null||appliedAmount.max!==null)?'No hay grupos que coincidan con el rango de monto y los otros filtros.'
    :sign!=='todos'?'No hay grupos que coincidan con el signo del monto y los otros filtros.'
    :query.trim()?'No hay referencias que coincidan con la búsqueda y el estado.'
    :pendingSide?`No hay grupos pendientes solo en ${pendingSide}.`:'No hay grupos con este estado.';
}
function show(a,b,period){
  const allCaja=parseCsv(a),allBanco=parseCsv(b);
  const caja=recordsInPeriod(allCaja,period),banco=recordsInPeriod(allBanco,period);
  original=reconcile(caja,banco);
  const {start,end}=period, excluded=allCaja.length+allBanco.length-caja.length-banco.length;
  const scope=start&&end?`${start} a ${end}`:start?`desde ${start}`:end?`hasta ${end}`:'todos los movimientos';
  e('period-result').textContent=`Período aplicado: ${scope}. Fuera del período: ${es.format(excluded)}.`;
  clearAmountRange();decisions=[];page=1;e('filtro').value='todos';e('filtro-signo').value='todos';e('orden').value='original';e('buscar-referencia').value='';e('manual-status').textContent='';refresh();
}
function refresh(){
  groups=applyManualPairs(original,decisions);
  summary=reconciliationSummary(original,groups,decisions);
  e('summary-metrics').replaceChildren(...summaryRows(summary).map(([label,unit,total])=>{const card=document.createElement('div');card.append(tag('dt',label),tag('dd',es.format(total)+' · '+unit.toLowerCase()));return card;}));
  e('summary-status').textContent='';
  const counts={conciliado:0,pendiente:0,ambiguo:0};groups.forEach(g=>counts[g.estado]++);
  e('metricas').replaceChildren(...Object.entries(labels).map(([k,n])=>{const card=document.createElement('div');card.append(tag('dt',n),tag('dd',counts[k]));return card;}));
  e('exportar').disabled = counts.pendiente + counts.ambiguo === 0;
  e('export-help').textContent = e('exportar').disabled
    ? 'No hay diferencias para descargar.'
    : 'Incluye pendientes y ambiguos, sin importar el filtro. Los números identifican registros de datos, sin contar el encabezado.';
  e('export-status').textContent = '';
  e('resultados').hidden=false;e('status').textContent=`${groups.length} grupos revisados. ${counts.pendiente+counts.ambiguo} requieren revisión.`;draw();drawManual();
}
async function run(load){
  e('error').hidden=true;e('resultados').hidden=true;e('procesar').disabled=e('demo').disabled=true;e('status').textContent='Procesando archivos…';
  try{
    const from=e('period-start'), to=e('period-end');
    if (from.validity.badInput || to.validity.badInput) throw Error('Escribe una fecha válida en el período.');
    const period=reconciliationPeriod(from.value,to.value);
    show(...await load(),period);
  }catch(err){e('status').textContent='No se pudo completar la conciliación.';e('error').textContent=err.message;e('error').hidden=false;}finally{e('procesar').disabled=e('demo').disabled=false;}
}
e('carga').addEventListener('submit',event=>{event.preventDefault();run(()=>Promise.all(['caja','banco'].map(async id=>{
  const f=e(id).files[0];if(!f||f.size>2*1024*1024)throw Error('Selecciona un CSV de hasta 2 MB para cada fuente.');
  try{return new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());}catch{throw Error(`No se pudo leer ${id} como CSV UTF-8.`);}
})));});
e('demo').addEventListener('click',()=>run(()=>[muestra([['V-001',45000],['V-002',80000],['V-003',25000],['V-003',25000]]),muestra([['V-001',45000],['V-003',25000],['T-099',-12000]])]));
function redrawFromStart(){page=1;draw();}
e('rango-monto').addEventListener('submit',event=>{
  event.preventDefault();
  try{
    setAmountRange(amountRange(e('monto-min').value,e('monto-max').value));redrawFromStart();
  }catch(err){
    e('monto-error').hidden=false;
    e('monto-error').textContent=err.message+' Se mantiene el rango anterior.';
  }
});
e('limpiar-monto').addEventListener('click',()=>{
  clearAmountRange();e('monto-min').focus();redrawFromStart();
});
e('filtro').addEventListener('change',redrawFromStart);
e('filtro-signo').addEventListener('change',redrawFromStart);
e('orden').addEventListener('change',redrawFromStart);
e('buscar-referencia').addEventListener('input',redrawFromStart);
e('limpiar-referencia').addEventListener('click',()=>{
  e('buscar-referencia').value='';e('buscar-referencia').focus();redrawFromStart();
});
for(const [id,step,other] of [['pagina-anterior',-1,'pagina-siguiente'],['pagina-siguiente',1,'pagina-anterior']]){
  e(id).addEventListener('click',()=>{
    if(e(id).disabled)return;
    page+=step;draw();
    if(e(id).disabled)e(other).focus();
  });
}

function downloadCSV(text,filename){
  const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
e('exportar').addEventListener('click',()=>{
  if(e('exportar').disabled||e('resultados').hidden)return;
  downloadCSV(exportDifferences(groups),'cuadra-caja-diferencias.csv');
  e('export-status').textContent='Se solicitó la descarga del informe.';
});
e('download-summary').addEventListener('click',()=>{
  if(!summary||e('resultados').hidden)return;
  downloadCSV(exportSummary(summary),'cuadra-caja-resumen.csv');
  e('summary-status').textContent='Resumen de conciliación preparado para descargar.';
});

const labelGroup=(row)=>`${row.fecha} · ${row.ref} · ${es.format(row.monto)} COP`;
function drawPicks(){
  const id=e('manual-grupo').value;
  if(id==='')return;
  const group=groups[Number(id)];
  for(const side of ['caja','banco']){
    const options=group[side].map(r=>new Option(`Registro ${r.registro}`,String(r.registro)));
    e('manual-'+side).replaceChildren(new Option('Elige un registro',''),...options);
  }
  updateLinkButton();
}
function updateLinkButton(){
  e('manual-vincular').disabled=!e('manual-caja').value||!e('manual-banco').value;
}
function drawManual(){
  const selected=e('manual-grupo').value;
  const available=groups.flatMap((g,id)=>g.estado==='ambiguo'?[new Option(labelGroup(g.caja[0]),String(id))]:[]);
  e('manual-form').hidden=!available.length;e('manual-vacio').hidden=!!available.length;
  e('manual-grupo').replaceChildren(...available);
  if(available.some(o=>o.value===selected))e('manual-grupo').value=selected;
  drawPicks();
  e('manual-no-audit').hidden=!!decisions.length;
  e('download-manual').disabled=!decisions.length;
  e('manual-export-status').textContent='';
  e('manual-auditoria').replaceChildren(...decisions.map((d,index)=>{
    const li=tag('li',`${labelGroup(original[d.group].caja[0])} · Caja ${d.caja} ↔ Banco ${d.banco} `);
    const undo=tag('button','Deshacer vínculo');undo.type='button';undo.className='secondary';
    undo.setAttribute('aria-label',`Deshacer vínculo Caja ${d.caja} con Banco ${d.banco}`);
    undo.addEventListener('click',()=>{
      decisions=decisions.filter((_,i)=>i!==index);refresh();
      e('manual-grupo').value=String(d.group);drawPicks();e('manual-grupo').focus();
      e('manual-status').textContent=`Vínculo deshecho: Caja ${d.caja} y Banco ${d.banco}.`;
    });li.append(undo);return li;
  }));
}
e('download-manual').addEventListener('click',()=>{
  if(!decisions.length||e('resultados').hidden)return;
  downloadCSV(exportManualPairs(decisions),'cuadra-caja-vinculos-manuales.csv');
  const count=decisions.length;
  e('manual-export-status').textContent=`CSV preparado con ${count} ${count===1?'vínculo activo':'vínculos activos'}.`;
});
e('manual-grupo').addEventListener('change',drawPicks);
for(const side of ['caja','banco'])e('manual-'+side).addEventListener('change',updateLinkButton);
e('manual-form').addEventListener('submit',event=>{
  event.preventDefault();
  if(e('manual-vincular').disabled)return;
  try{
    const group=Number(e('manual-grupo').value),caja=Number(e('manual-caja').value),banco=Number(e('manual-banco').value);
    decisions=manuallyPair(original,decisions,group,caja,banco);refresh();
    e('manual-status').textContent=`Vínculo registrado: Caja ${caja} y Banco ${banco}.`;
    (e('manual-form').hidden?e('revision-manual'):e('manual-grupo')).focus();
  }catch(err){e('manual-status').textContent=err.message;}
});
