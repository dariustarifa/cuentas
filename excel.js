// El Excel de Cuentas, sin librerías. La hoja «Movimientos» es la buena: la app la vuelve a leer.
// Las demás se calculan solas con fórmulas a partir de ella.
const M_ = typeof module !== 'undefined' ? require('./modelo.js') : null;
const modelo = () => M_ ?? { CATS, SUBS, MESES, totales, validar, reparto };

const COLUMNAS = ['Mes', 'Día', 'Tipo', 'Categoría', 'Detalle', 'Concepto', 'Importe', 'Se compensa con', 'Fuera del presupuesto', 'Cuenta', 'Descripción del banco', 'Id', 'De los cuales'];
const esDevolucion = i => i.bizum === true || i.cat === 'bizum';

function crearExcel(datos) {
  const { CATS, SUBS, MESES, totales, reparto } = modelo();
  const NEGRITA = 1, EURO = 2, EURO_N = 3, CABECERA = 4, TITULO = 5, DESTACADO = 6, FECHA = 7;
  const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const letra = n => String.fromCharCode(65 + n);
  const texto = (v, s = 0) => ref => `<c r="${ref}" t="inlineStr" s="${s}"><is><t>${xml(v)}</t></is></c>`;
  const numero = (v, s = EURO) => ref => `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
  const formula = (f, v, s = EURO) => ref => `<c r="${ref}" s="${s}"><f>${xml(f)}</f><v>${v}</v></c>`;
  // filas: lista de listas de celdas (null = hueco)
  const hoja = (anchos, filas, filtro) => `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join('')}</cols><sheetData>${filas.map((f, n) => `<row r="${n + 1}">${f.map((c, i) => c ? c(letra(i) + (n + 1)) : '').join('')}</row>`).join('')}</sheetData>${filtro ? `<autoFilter ref="A1:${letra(anchos.length - 1)}${filas.length}"/>` : ''}</worksheet>`;
  const cabeza = nombres => nombres.map(n => texto(n, CABECERA));

  const claves = Object.keys(datos.months).sort();
  const nombreMes = k => `${MESES[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
  const todos = claves.flatMap(k => datos.months[k].items.slice().sort((a, b) => a.date.localeCompare(b.date)).map(i => [k, i]));

  const movimientos = [cabeza(COLUMNAS), ...todos.map(([k, i]) => [
    texto(k),
    i.date ? numero(Date.parse(i.date) / 864e5 + 25569, FECHA) : null,
    texto(esDevolucion(i) ? (i.aporte ? 'Aporte de mamá' : i.medio === 'devuelto' ? 'Devolución' : 'Te devuelven') : i.envio ? 'Bizum enviado' : 'Gasto'),
    texto(CATS[i.cat][0]),
    texto(SUBS[i.cat]?.[i.sub] ?? ''),
    texto(i.name),
    numero((esDevolucion(i) ? -i.cents : i.cents) / 100),
    i.comp ? texto(i.comp) : null,
    i.fuera ? texto('Sí') : null,
    texto(i.cuenta ?? ''),
    texto(i.detalle ?? ''),
    texto(i.id),
    texto(Object.entries(i.partes ?? {}).map(([s, c]) => `${SUBS.compras[s]}: ${c.map(x => (x / 100).toFixed(2).replace('.', ',')).join(' + ')}`).join('; ')),
  ])];
  const fin = Math.max(2, movimientos.length);
  const col = c => `Movimientos!$${c}$2:$${c}$${fin}`;

  // Resumen: un mes por columna
  const t = claves.map(k => totales(datos.months[k]));
  const resumen = [[texto('Resumen', CABECERA), ...claves.map(k => texto(nombreMes(k), CABECERA))]];
  const fila = (nombre, celdas, estilo = NEGRITA) => resumen.push([texto(nombre, estilo), ...claves.map((k, c) => celdas(k, c, letra(c + 1)))]);
  const pos = k => `SUMIFS(${col('G')},${col('A')},"${k}",${col('G')},">0",${col('I')},"<>Sí"`;
  fila('Tope del mes', (k, c) => formula(`SUMIFS(Meses!$B:$B,Meses!$A:$A,"${k}")`, datos.months[k].budget / 100));
  fila('Aporte de tu madre', (k, c) => formula(`-SUMIFS(${col('G')},${col('A')},"${k}",${col('C')},"Aporte de mamá")`, t[c].aporte / 100));
  fila('Tienes en total', (k, c, l) => formula(`${l}2+${l}3`, (datos.months[k].budget + t[c].aporte) / 100));
  fila('Gastado (ya pagado)', (k, c, l) => formula(`${pos(k)})-${l}8`, (t[c].gastado - t[c].porPagar) / 100));
  fila('Te han devuelto (compensaciones)', (k, c) => formula(`-SUMIFS(${col('G')},${col('A')},"${k}",${col('G')},"<0",${col('I')},"<>Sí",${col('C')},"<>Aporte de mamá")`, (t[c].bizums - t[c].aporte) / 100));
  fila('Te queda ahora', (k, c, l) => formula(`MAX(0,${l}4-${l}5+${l}6)`, Math.max(0, t[c].queda + t[c].porPagar) / 100, DESTACADO));
  fila('Fijos que faltan por pagar', (k, c) => formula(`${pos(k)},${col('B')},"",${col('D')},"Fijos")`, t[c].porPagar / 100));
  fila('Te quedará al pagarlos', (k, c, l) => formula(`MAX(0,${l}4-${l}5+${l}6-${l}8)`, Math.max(0, t[c].queda) / 100));
  fila('Te has pasado', (k, c, l) => formula(`MAX(0,${l}5+${l}8-${l}6-${l}4)`, Math.max(0, -t[c].queda) / 100));
  fila('Sacado de tu hucha de Revolut', (k, c) => numero((datos.months[k].hucha ?? 0) / 100), 0);
  resumen.push([]);
  resumen.push([texto('En qué se va', CABECERA)]);
  const cats = Object.keys(CATS).filter(c => c !== 'bizum');
  const primera = resumen.length + 1;
  cats.forEach(cat => fila(CATS[cat][0], (k, c) => formula(`SUMIFS(${col('G')},${col('A')},"${k}",${col('D')},"${CATS[cat][0]}",${col('H')},"",${col('I')},"<>Sí",${col('B')},"<>")`, t[c].por[cat] / 100), 0));
  const ultima = resumen.length;
  fila('Lo que se compensa (lo que te cuesta)', (k, c) => formula(`SUMIFS(${col('G')},${col('A')},"${k}",${col('H')},"?*",${col('I')},"<>Sí")`, t[c].comp.reduce((s, g) => s + g.cuesta, 0) / 100), 0);
  fila('De lo gastado, invertido', (k, c) => formula(`SUMIFS(${col('G')},${col('A')},"${k}",${col('E')},"Inversión",${col('H')},"")`, t[c].guardado / 100), 0);
  resumen.push([]);
  resumen.push([texto('Dónde se va la compra (para tu dieta)', CABECERA)]);
  const comida = Object.entries(SUBS.compras).map(([s, n]) => [s, n]).concat([['', 'Sin detallar']]);
  const trozos = claves.map(k => { const por = {}; for (const i of datos.months[k].items) if (i.cat === 'compras' && !i.comp && !i.fuera) for (const [g, v] of reparto(i)) por[SUBS.compras[g] ? g : ''] = (por[SUBS.compras[g] ? g : ''] ?? 0) + v; return por; });
  comida.forEach(([s, n]) => fila(n, (k, c) => numero((trozos[c][s] ?? 0) / 100), 0));
  fila('Total de compras', (k, c) => numero(t[c].por.compras / 100));
  fila('Antojos', (k, c) => numero(t[c].por.caprichos / 100));
  resumen.push([]);
  fila('Fuera del presupuesto', (k, c) => formula(`SUMIFS(${col('G')},${col('A')},"${k}",${col('I')},"Sí",${col('G')},">0")`, t[c].fuera / 100));

  const compensan = [cabeza(['Mes', 'Qué', 'Pagaste', 'Te devolvieron', 'Te cuesta']),
    ...claves.flatMap((k, c) => t[c].comp.map(g => [texto(nombreMes(k)), texto(g.nombre, NEGRITA), numero(g.pagado / 100), numero(g.devuelto / 100), numero(g.cuesta / 100, EURO_N)]))];

  const sitios = [cabeza(['Mes', 'Dónde', 'Veces', 'Total']),
    ...claves.flatMap(k => {
      const m = new Map();
      for (const i of datos.months[k].items) if (!esDevolucion(i) && !i.fuera && !i.comp && i.sub !== 'inversion') {
        const s = m.get(i.name) ?? [0, 0];
        m.set(i.name, [s[0] + 1, s[1] + i.cents]);
      }
      return [...m].sort((a, b) => b[1][1] - a[1][1]).map(([n, [veces, total]]) => [texto(nombreMes(k)), texto(n), numero(veces, 0), numero(total / 100)]);
    })];

  const p = datos.plan;
  const meses = [cabeza(['Mes', 'Presupuesto', 'Colchón', 'Cada mes', 'Cada 3 meses', 'Desde', 'Sacado de tu hucha']), ...claves.map((k, c) => [texto(k), numero(datos.months[k].budget / 100), c ? null : numero((datos.meta ?? 0) / 100),
    ...(c || !p ? [null, null, null] : [numero(p.mes / 100), numero(p.tres / 100), texto(p.desde)]), datos.months[k].hucha ? numero(datos.months[k].hucha / 100) : null])];
  const fijos = [cabeza(['Gasto fijo', 'Importe', 'Cada cuántos meses', 'Desde', 'Detalle']),
    ...(datos.fijos ?? []).map(f => [texto(f.name), numero(f.cents / 100), numero(f.cada, 0), texto(f.desde), texto(SUBS.fijos[f.sub] ?? '')])];

  // una hoja por mes con todo lo que pasó, en orden (solo para mirar: la app no la lee)
  const porMes = claves.map(k => {
    const lista = datos.months[k].items.slice().sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
    const estado = i => i.fuera ? 'Fuera del presupuesto' : !i.date && i.cat === 'fijos' && !esDevolucion(i) ? 'Falta pagar' : i.comp ? `Compensa: ${i.comp}` : 'Pagado';
    const filas = [cabeza(['Día', 'Qué', 'Tipo', 'Categoría', 'Sale', 'Entra', 'Estado']), ...lista.map(i => [
      i.date ? numero(Date.parse(i.date) / 864e5 + 25569, FECHA) : null, texto(i.name || SUBS[i.cat]?.[i.sub] || CATS[i.cat][0]),
      texto(esDevolucion(i) ? (i.aporte ? 'Aporte de mamá' : 'Te devuelven') : i.envio ? 'Bizum enviado' : 'Gasto'), texto(CATS[i.cat][0]),
      esDevolucion(i) ? null : numero(i.cents / 100), esDevolucion(i) ? numero(i.cents / 100) : null, texto(estado(i))])];
    const n = filas.length;
    filas.push([], [null, texto('Total', NEGRITA), null, null, formula(`SUM(E2:E${n})`, lista.filter(i => !esDevolucion(i)).reduce((s, i) => s + i.cents, 0) / 100, EURO_N), formula(`SUM(F2:F${n})`, lista.filter(esDevolucion).reduce((s, i) => s + i.cents, 0) / 100, EURO_N)]);
    return [nombreMes(k), hoja([11, 40, 15, 14, 12, 12, 34], filas, false)];
  });
  const hojas = [
    ['Resumen', hoja([38, ...claves.map(() => 17)], resumen)],
    ...porMes,
    ['Movimientos', hoja([9, 12, 14, 13, 18, 38, 11, 25, 12, 15, 70, 12, 45], movimientos, true)],
    ['Por sitio', hoja([17, 40, 8, 13], sitios, true)],
    ['Se compensan', hoja([17, 30, 13, 16, 13], compensan)],
    ['Meses', hoja([10, 15, 12, 12, 15, 10, 18], meses)],
    ['Fijos', hoja([24, 12, 20, 10, 14], fijos)],
  ];

  const CABEZA = '<?xml version="1.0" encoding="UTF-8"?>';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const TIPOS = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const fuente = (extra = '') => `<font>${extra}<sz val="11"/><name val="Calibri"/></font>`;
  const xf = (num, font, fill) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`;
  const relleno = c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/></patternFill></fill>`;
  const estilos = `${CABEZA}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts><fonts count="4">${fuente()}${fuente('<b/>')}${fuente('<b/><color rgb="FFFFFFFF"/>')}<font><b/><sz val="16"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${relleno('FF0B0B0B')}${relleno('FFFFBFAC')}</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="8">${xf(0, 0, 0)}${xf(0, 1, 0)}${xf(164, 0, 0)}${xf(164, 1, 0)}${xf(0, 2, 2)}${xf(0, 3, 0)}${xf(164, 1, 3)}${xf(14, 0, 0)}</cellXfs></styleSheet>`;

  const archivos = [
    ['[Content_Types].xml', `${CABEZA}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPOS}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPOS}.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TIPOS}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${CABEZA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${CABEZA}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${hojas.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${CABEZA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', estilos],
    ...hojas.map(([, h], i) => [`xl/worksheets/sheet${i + 1}.xml`, h]),
  ];
  return zip(archivos);
}

// ---------- leerlo de vuelta ----------
// Vale el archivo tal cual sale de la app y también guardado otra vez desde Excel, Numbers o Google (que comprimen).
async function abrirZip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fin = bytes.length - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error('no es un Excel');
  const archivos = {};
  for (let n = 0, p = v.getUint32(fin + 16, true); n < v.getUint16(fin + 10, true); n++) {
    const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), largo = v.getUint16(p + 28, true), donde = v.getUint32(p + 42, true);
    const nombre = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + largo));
    const inicio = donde + 30 + v.getUint16(donde + 26, true) + v.getUint16(donde + 28, true);
    const crudo = bytes.subarray(inicio, inicio + tam);
    archivos[nombre] = async () => new TextDecoder().decode(metodo ? await new Response(new Blob([crudo]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer() : crudo);
    p += 46 + largo + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return archivos;
}
const sinEntidades = s => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (_, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e]);
const textoDe = x => sinEntidades([...x.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)</g)].map(m => m[1]).join(''));

async function hojasDe(bytes) {
  const a = await abrirZip(bytes);
  const compartidos = a['xl/sharedStrings.xml'] ? [...(await a['xl/sharedStrings.xml']()).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m => textoDe(m[1])) : [];
  const rels = Object.fromEntries([...(await a['xl/_rels/workbook.xml.rels']()).matchAll(/<Relationship\s[^>]*>/g)].map(([r]) => [r.match(/Id="([^"]+)"/)[1], r.match(/Target="([^"]+)"/)[1]]));
  const hojas = {};
  for (const [h] of (await a['xl/workbook.xml']()).matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)) {
    const nombre = sinEntidades(h.match(/name="([^"]+)"/)[1]);
    const destino = rels[h.match(/r:id="([^"]+)"/)[1]].replace(/^\/?(xl\/)?/, 'xl/');
    const filas = [];
    for (const [, f] of (await a[destino]()).matchAll(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const fila = [];
      for (const [, atr, dentro = ''] of (f ?? '').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const c = atr.match(/r="([A-Z]+)/)[1].split('').reduce((s, l) => s * 26 + l.charCodeAt(0) - 64, 0) - 1;
        const tipo = atr.match(/\bt="(\w+)"/)?.[1];
        const v = dentro.match(/<(?:\w+:)?v>([^<]*)</)?.[1];
        fila[c] = tipo === 's' ? compartidos[+v] : tipo === 'inlineStr' ? textoDe(dentro) : tipo === 'str' ? sinEntidades(v ?? '') : v === undefined ? undefined : +v;
      }
      filas.push(fila);
    }
    hojas[nombre] = filas;
  }
  return hojas;
}

async function leerExcel(bytes) {
  const { CATS, SUBS, validar } = modelo();
  const h = await hojasDe(bytes);
  if (!h.Movimientos) throw new Error('sin la hoja Movimientos');
  const cab = h.Movimientos[0];
  const col = n => cab.indexOf(n);
  const [cMes, cDia, cTipo, cCat, cSub, cNom, cImp, cComp, cFuera, cCuenta, cDet, cId, cPartes] = COLUMNAS.map(col);
  if (cImp < 0 || cCat < 0) throw new Error('faltan columnas');
  const llano = s => String(s ?? '').trim().toLowerCase();
  const claveDe = (tabla, nombre) => Object.keys(tabla).find(k => llano(Array.isArray(tabla[k]) ? tabla[k][0] : tabla[k]) === llano(nombre));
  const fecha = v => typeof v === 'number' ? new Date((v - 25569) * 864e5).toISOString().slice(0, 10) : /^\d{4}-\d\d-\d\d$/.test(v ?? '') ? v : '';
  const mesDe = v => typeof v === 'number' ? fecha(v).slice(0, 7) : String(v ?? '').trim();
  const d = { v: 1, months: {} };
  for (const f of h.Meses?.slice(1) ?? []) {
    if (!f[0]) continue;
    d.months[mesDe(f[0])] = { budget: Math.round((+f[1] || 0) * 100), items: [] };
    if (typeof f[6] === 'number') d.months[mesDe(f[0])].hucha = Math.round(f[6] * 100);
    if (typeof f[2] === 'number') d.meta = Math.round(f[2] * 100);
    if (typeof f[3] === 'number' && typeof f[4] === 'number') d.plan = { mes: Math.round(f[3] * 100), tres: Math.round(f[4] * 100), desde: mesDe(f[5]) };
  }
  h.Movimientos.slice(1).forEach((f, n) => {
    if (f[cImp] === undefined || f[cImp] === '') return;
    const dia = fecha(f[cDia]);
    const mes = mesDe(f[cMes]) || dia.slice(0, 7);
    const importe = Math.round(+f[cImp] * 100);
    const cat = claveDe(CATS, f[cCat]) ?? 'otros';
    const i = { id: String(f[cId] || `excel-${mes}-${n}`), cat, cents: Math.abs(importe), name: String(f[cNom] ?? ''), date: dia };
    const sub = claveDe(SUBS[cat] ?? {}, f[cSub]);
    if (sub) i.sub = sub;
    if (importe < 0) i.bizum = true; else if (llano(f[cTipo]) === 'bizum enviado') i.envio = true;
    if (f[cComp]) i.comp = String(f[cComp]);
    if (/^s[ií]/.test(llano(f[cFuera]))) i.fuera = true;
    if (f[cCuenta]) i.cuenta = String(f[cCuenta]);
    if (f[cDet]) i.detalle = String(f[cDet]);
    if (llano(f[cTipo]) === 'devolución') i.medio = 'devuelto';
    if (llano(f[cTipo]) === 'aporte de mamá') i.aporte = true;
    const partes = String(f[cPartes] ?? '').split(';').map(p => {
      const [nombre, cifras = ''] = p.split(':');
      return [claveDe(SUBS.compras, nombre), cifras.split('+').map(x => Math.round(parseFloat(x.replace(',', '.')) * 100)).filter(Boolean)];
    }).filter(p => p[0] && p[1].length);
    if (partes.length) i.partes = Object.fromEntries(partes);
    (d.months[mes] ??= { budget: 50000, items: [] }).items.push(i);
  });
  if (h.Fijos) d.fijos = h.Fijos.slice(1).filter(f => f[0]).map(f => ({ name: String(f[0]), cents: Math.round((+f[1] || 0) * 100), cada: +f[2] === 3 ? 3 : 1, desde: mesDe(f[3]), sub: claveDe(SUBS.fijos, f[4]) ?? 'cuota' }));
  if (!validar(d)) throw new Error('los datos no cuadran');
  return d;
}

// ZIP sin comprimir (lo mínimo que Excel necesita)
function zip(archivos) {
  const crc = b => {
    let c = ~0;
    for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return ~c >>> 0;
  };
  const le = (n, bytes) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * i)) & 255);
  const enc = new TextEncoder();
  const partes = [], indice = [];
  let pos = 0;
  for (const [nombre, contenido] of archivos) {
    const n = enc.encode(nombre), d = enc.encode(contenido);
    const comun = [...le(20, 2), ...le(0x800, 2), ...le(0, 2), ...le(0, 2), ...le(0x21, 2), ...le(crc(d), 4), ...le(d.length, 4), ...le(d.length, 4), ...le(n.length, 2), ...le(0, 2)];
    const local = new Uint8Array([...le(0x04034b50, 4), ...comun]);
    indice.push(new Uint8Array([...le(0x02014b50, 4), ...le(20, 2), ...comun, ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(pos, 4)]), n);
    partes.push(local, n, d);
    pos += local.length + n.length + d.length;
  }
  const largo = indice.reduce((s, p) => s + p.length, 0);
  const fin = new Uint8Array([...le(0x06054b50, 4), ...le(0, 4), ...le(archivos.length, 2), ...le(archivos.length, 2), ...le(largo, 4), ...le(pos, 4), ...le(0, 2)]);
  const todo = [...partes, ...indice, fin];
  const salida = new Uint8Array(todo.reduce((s, p) => s + p.length, 0));
  todo.reduce((p, parte) => (salida.set(parte, p), p + parte.length), 0);
  return salida;
}

if (typeof module !== 'undefined') module.exports = { crearExcel, leerExcel };
