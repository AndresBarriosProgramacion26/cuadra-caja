import {parseCsv,reconcile,exportDifferences} from './reconcile.mjs';
const e=id=>document.getElementById(id), es=new Intl.NumberFormat('es-CO');
const labels={conciliado:'Conciliados',pendiente:'Pendientes',ambiguo:'Ambiguos'};
const muestra=xs=>'fecha,referencia,monto_cop\n'+xs.map(([ref,monto])=>`2026-12-15,${ref},${monto}`).join('\n');
let groups=[];
function tag(name,value){const x=document.createElement(name);x.textContent=value;return x;}
function draw(){
  const status=e('filtro').value, found=groups.filter(g=>status==='todos'||g.estado===status);
  const fragment=document.createDocumentFragment();
  for(const g of found){
    const x=g.caja[0]??g.banco[0], row=document.createElement('tr');
    const cells=[x.fecha,x.ref,es.format(x.monto),g.caja.length,g.banco.length,labels[g.estado]].map(v=>tag('td',v));
    cells[2].className='num';cells[5].className='badge '+g.estado;row.append(...cells);fragment.append(row);
  }
  e('filas').replaceChildren(fragment);e('tabla').hidden=!found.length;e('vacio').hidden=!!found.length;
}
function show(a,b){
  groups=reconcile(parseCsv(a),parseCsv(b));e('filtro').value='todos';
  const counts={conciliado:0,pendiente:0,ambiguo:0};groups.forEach(g=>counts[g.estado]++);
  e('metricas').replaceChildren(...Object.entries(labels).map(([k,n])=>{const card=document.createElement('div');card.append(tag('dt',n),tag('dd',counts[k]));return card;}));
  e('exportar').disabled = counts.pendiente + counts.ambiguo === 0;
  e('export-help').textContent = e('exportar').disabled
    ? 'No hay diferencias para descargar.'
    : 'Incluye pendientes y ambiguos, sin importar el filtro. Los números identifican registros de datos, sin contar el encabezado.';
  e('export-status').textContent = '';
  e('resultados').hidden=false;e('status').textContent=`${groups.length} grupos revisados. ${counts.pendiente+counts.ambiguo} requieren revisión.`;draw();
}
async function run(load){
  e('error').hidden=true;e('resultados').hidden=true;e('procesar').disabled=e('demo').disabled=true;e('status').textContent='Procesando archivos…';
  try{show(...await load());}catch(err){e('status').textContent='No se pudo completar la conciliación.';e('error').textContent=err.message;e('error').hidden=false;}finally{e('procesar').disabled=e('demo').disabled=false;}
}
e('carga').addEventListener('submit',event=>{event.preventDefault();run(()=>Promise.all(['caja','banco'].map(async id=>{
  const f=e(id).files[0];if(!f||f.size>2*1024*1024)throw Error('Selecciona un CSV de hasta 2 MB para cada fuente.');
  try{return new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());}catch{throw Error(`No se pudo leer ${id} como CSV UTF-8.`);}
})));});
e('demo').addEventListener('click',()=>run(()=>[muestra([['V-001',45000],['V-002',80000],['V-003',25000],['V-003',25000]]),muestra([['V-001',45000],['V-003',25000],['T-099',-12000]])]));
e('filtro').addEventListener('change',draw);

e('exportar').addEventListener('click', () => {
  if (e('exportar').disabled) return;
  const data = new Blob([exportDifferences(groups)], {type:'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'cuadra-caja-diferencias.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  e('export-status').textContent = 'Se solicitó la descarga del informe.';
});
