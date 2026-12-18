function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

export function reconciliationPeriod(start = '', end = '') {
  if ((start !== '' && !isCalendarDate(start)) || (end !== '' && !isCalendarDate(end)))
    throw Error('Escribe una fecha válida en el período.');
  if (start && end && start > end)
    throw Error('La fecha Desde no puede ser posterior a Hasta.');
  return { start, end };
}

export function recordsInPeriod(records, {start, end}) {
  return records.filter(({fecha}) => (!start || fecha >= start) && (!end || fecha <= end));
}

export function parseCsv(source) {
  const input=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const rows=[]; let row=[], field='', mode='bare';
  for(let i=0;i<=input.length;i++){
    const ch=i===input.length?'\n':input[i];
    if(mode==='quoted'){
      if(i===input.length)throw Error('Campo sin comillas de cierre.');
      if(ch==='"' && input[i+1]==='"'){field+='"';i++;}
      else if(ch==='"')mode='closed'; else field+=ch;
    }else if(ch===',' || ch==='\n'){
      row.push(field);field='';mode='bare';
      if(ch==='\n'){if(row.length>1 || row[0]!=='')rows.push(row);row=[];}
    }else if(mode==='closed'){throw Error('Hay caracteres después de las comillas de cierre.');}
    else if(ch==='"'){if(field)throw Error('Comillas inesperadas.');mode='quoted';}
    else field+=ch;
  }
  const [header,...records]=rows;
  if(!header || header.join(',')!=='fecha,referencia,monto_cop')throw Error('Encabezado esperado: fecha,referencia,monto_cop.');
  if(records.length>10000)throw Error('Máximo 10.000 movimientos por archivo.');
  return records.map((r,i)=>{
    const [fecha,raw,monto]=r;
    if(r.length!==3)throw Error(`Registro ${i+1}: se esperan 3 columnas.`);
    const ref=raw.trim();
    if(!isCalendarDate(fecha))throw Error(`Registro ${i+1}: fecha inválida (AAAA-MM-DD).`);
    if(!ref || ref.length>100 || /[\u0000-\u001f]/.test(ref))throw Error(`Registro ${i+1}: referencia inválida.`);
    if(!/^-?(0|[1-9]\d{0,14})$/.test(monto))throw Error(`Registro ${i+1}: usa pesos enteros sin separadores.`);
    return {fecha,ref,monto:BigInt(monto),registro:i+1};
  });
}
export function reconcile(caja,banco){
  const groups=new Map();
  for(const [lado,registros] of [['caja',caja],['banco',banco]])for(const r of registros){
    const k=JSON.stringify([r.fecha,r.ref,r.monto.toString()]);
    if(!groups.has(k))groups.set(k,{caja:[],banco:[]});
    groups.get(k)[lado].push(r);
  }
  return [...groups.values()].map(g=>({...g,estado:!g.caja.length||!g.banco.length?'pendiente':g.caja.length===1&&g.banco.length===1?'conciliado':'ambiguo'}));
}

// Spreadsheet applications can treat a quoted CSV field as a formula.
function quoteCell(value, protect = false) {
  let text = String(value);
  if (protect && /^[=+@-]/.test(text.trimStart())) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function exportDifferences(groups) {
  const header = [
    'fecha', 'referencia', 'monto_cop', 'estado',
    'cantidad_caja', 'cantidad_banco', 'registros_caja', 'registros_banco',
  ];
  const rows = [header.map(value => quoteCell(value)).join(',')];
  for (const group of groups) {
    if (group.estado === 'conciliado') continue;
    const record = group.caja[0] ?? group.banco[0];
    const cells = [
      record.fecha, record.ref, record.monto, group.estado,
      group.caja.length, group.banco.length,
      group.caja.map(row => row.registro).join('|'),
      group.banco.map(row => row.registro).join('|'),
    ];
    rows.push(cells.map((value, index) => quoteCell(value, index === 1)).join(','));
  }
  return '\uFEFF' + rows.join('\r\n') + '\r\n';
}

// These decisions apply only to the exact groups from the current comparison.
export function manuallyPair(original, decisions, group, caja, banco) {
  const source=original[group];
  if(!source||source.estado!=='ambiguo'||!source.caja.some(r=>r.registro===caja)||!source.banco.some(r=>r.registro===banco))
    throw Error('Selecciona dos registros del mismo grupo ambiguo.');
  if(decisions.some(d=>d.group===group&&(d.caja===caja||d.banco===banco)))
    throw Error('Uno de los registros ya está vinculado.');
  return [...decisions,{group,caja,banco}];
}

// Keep only the original row numbers: no amounts, references, dates or file names.
export function exportManualPairs(decisions){
  const rows=[['registro_caja','registro_banco'],...decisions.map(({caja,banco})=>[caja,banco])];
  return '\uFEFF'+rows.map(row=>row.map(value=>quoteCell(value)).join(',')).join('\r\n')+'\r\n';
}

export function applyManualPairs(original,decisions){
  const paired=new Map();
  for(const d of decisions){
    if(!paired.has(d.group))paired.set(d.group,{caja:new Set(),banco:new Set()});
    const p=paired.get(d.group);
    p.caja.add(d.caja);p.banco.add(d.banco);
  }
  return original.map((group,index)=>{
    const p=paired.get(index);
    if(!p)return group;
    const caja=group.caja.filter(r=>!p.caja.has(r.registro)), banco=group.banco.filter(r=>!p.banco.has(r.registro));
    const estado=caja.length&&banco.length?'ambiguo':caja.length||banco.length?'pendiente':'conciliado';
    return {...group,caja,banco,estado,source:group.caja[0]??group.banco[0]};
  });
}

export function reconciliationSummary(original,current,decisions){
  const out={caja:0,banco:0,automaticos:0,manuales:decisions.length,gruposPendientes:0,gruposAmbiguos:0,cajaPorRevisar:0,bancoPorRevisar:0};
  for(const group of original){
    out.caja+=group.caja.length;out.banco+=group.banco.length;
    if(group.estado==='conciliado')out.automaticos++;
  }
  for(const group of current){
    if(group.estado==='conciliado')continue;
    if(group.estado==='pendiente')out.gruposPendientes++;
    if(group.estado==='ambiguo')out.gruposAmbiguos++;
    out.cajaPorRevisar+=group.caja.length;out.bancoPorRevisar+=group.banco.length;
  }
  return out;
}
const summaryOrder=[
  ['caja','Registros de Caja','Registros'],
  ['banco','Registros de Banco','Registros'],
  ['automaticos','Coincidencias automáticas','Parejas'],
  ['manuales','Vínculos manuales activos','Parejas'],
  ['gruposPendientes','Grupos pendientes','Grupos'],
  ['gruposAmbiguos','Grupos ambiguos','Grupos'],
  ['cajaPorRevisar','Caja por revisar','Registros'],
  ['bancoPorRevisar','Banco por revisar','Registros'],
];
export function summaryRows(summary){return summaryOrder.map(([key,label,unit])=>[label,unit,summary[key]]);}
export function exportSummary(summary){
  return '\uFEFF'+[['Métrica','Unidad','Total'],...summaryRows(summary)].map(row=>row.map(x=>quoteCell(x)).join(',')).join('\r\n')+'\r\n';
}

const absoluteAmount = row => row.monto < 0n ? -row.monto : row.monto;

export function amountRange(minimum, maximum) {
  const parse = value => {
    if (value === '') return null;
    if (!/^[0-9]{1,15}$/.test(value)) throw new Error('Usa hasta 15 dígitos, sin signo ni separadores.');
    return BigInt(value);
  };
  const min = parse(minimum), max = parse(maximum);
  if (min !== null && max !== null && min > max) throw new Error('El mínimo no puede superar al máximo.');
  return {min, max};
}

export function filterGroups(groups, status, reference = '', {min = null, max = null} = {}, sign = 'todos') {
  const normalize = text => text.normalize('NFC').toLocaleLowerCase('es-CO');
  const query = normalize(reference.trim());
  return groups.filter(group => {
    if (status === 'pendiente-caja') {
      if (group.estado !== 'pendiente' || !group.caja.length || group.banco.length) return false;
    } else if (status === 'pendiente-banco') {
      if (group.estado !== 'pendiente' || !group.banco.length || group.caja.length) return false;
    } else if (status !== 'todos' && group.estado !== status) return false;
    const row = group.caja[0] ?? group.banco[0] ?? group.source;
    if ((sign === 'positivo' && row.monto <= 0n)
        || (sign === 'negativo' && row.monto >= 0n)
        || (sign === 'cero' && row.monto !== 0n)) return false;
    const amount = absoluteAmount(row);
    return (min === null || amount >= min) && (max === null || amount <= max)
      && (!query || normalize(row.ref).includes(query));
  });
}


// Visual ordering only. Keep the original order for equal magnitudes.
export function orderGroups(groups, order) {
  const representative = group => group.caja[0] ?? group.banco[0] ?? group.source;
  if (order === 'fecha-reciente' || order === 'fecha-antigua') {
    const direction = order === 'fecha-reciente' ? -1 : 1;
    return groups.map(group => ({group, date: representative(group).fecha}))
      .sort((a,b)=>a.date===b.date ? 0 : (a.date<b.date ? -1 : 1)*direction)
      .map(({group})=>group);
  }
  if (order !== 'monto') return groups;
  const magnitude = group => absoluteAmount(representative(group));
  return groups.map(group => ({group, amount: magnitude(group)})).sort((a,b)=>
    a.amount === b.amount ? 0 : a.amount > b.amount ? -1 : 1
  ).map(({group})=>group);
}
