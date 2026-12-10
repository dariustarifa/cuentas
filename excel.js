// Crea un .xlsx sin librerías: una hoja por mes con la misma forma que la tabla original
// (con sus fórmulas), una hoja «Comida» y antojos por grupos, y una «Detalle» con cada apunte.
function crearExcel(datos) {
  const MESES = 'Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ');
  const COLUMNAS = [['B', 'fijos', 'Gastos fijos'], ['C', 'imprevistos', 'Imprevistos'], ['D', 'compras', 'Compras'], ['E', 'caprichos', 'Caprichos'],
    ['F', 'restaurante', 'Restaurante'], ['G', 'transporte', 'Transporte'], ['H', 'otros', 'Gastos restantes'], ['J', 'bizum', 'BIZUMS']];
  const TIPO = Object.fromEntries(COLUMNAS.map(c => [c[1], c[1] === 'bizum' ? 'Bizum recibido' : c[2]]));
  const subs = typeof SUBS !== 'undefined' ? SUBS : require('./modelo.js').SUBS;
  const esBizum = i => i.bizum === true || i.cat === 'bizum';
  const deColumna = (items, cat) => items.filter(i => cat === 'bizum' ? esBizum(i) : i.cat === cat && !esBizum(i));
  // estilos (índices de styles.xml)
  const NEGRITA = 1, EURO = 2, EURO_N = 3, CABECERA = 4, TITULO = 5, DESTACADO = 6, FECHA = 7;

  const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const texto = (ref, v, s = 0) => `<c r="${ref}" t="inlineStr" s="${s}"><is><t>${xml(v)}</t></is></c>`;
  const numero = (ref, v, s = EURO) => `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
  const formula = (ref, f, v, s = EURO_N) => `<c r="${ref}" s="${s}"><f>${f}</f><v>${v}</v></c>`;
  const hoja = (anchos, filas) => `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join('')}</cols><sheetData>${Object.keys(filas).sort((a, b) => a - b).map(n => `<row r="${n}">${filas[n].join('')}</row>`).join('')}</sheetData></worksheet>`;

  const meses = Object.keys(datos.months).sort();
  const hojas = meses.map(k => {
    const m = datos.months[k], nombre = `${MESES[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
    const listas = COLUMNAS.map(([, cat]) => deColumna(m.items, cat));
    const n = Math.max(1, ...listas.map(l => l.length));
    const ultima = 3 + n, rotulo = ultima + 2, total = ultima + 3;
    const filas = {};
    filas[3] = COLUMNAS.map(([col, , t]) => texto(col + 3, t, CABECERA));
    for (let f = 0; f < n; f++) {
      const r = f + 4;
      filas[r] = [];
      if (listas[0][f]?.name) filas[r].push(texto('A' + r, listas[0][f].name, NEGRITA));
      COLUMNAS.forEach(([col], c) => { if (listas[c][f]) filas[r].push(numero(col + r, listas[c][f].cents / 100)); });
    }
    const sumas = listas.map(l => l.reduce((s, i) => s + i.cents, 0));
    const bruto = sumas.slice(0, 7).reduce((a, b) => a + b, 0), real = bruto - sumas[7];
    filas[rotulo] = [texto('I' + rotulo, 'TOTAL', CABECERA), texto('J' + rotulo, 'TOTAL REAL', CABECERA)];
    filas[total] = COLUMNAS.slice(0, 7).map(([col], c) => formula(col + total, `SUM(${col}4:${col}${ultima})`, sumas[c] / 100));
    filas[total].push(formula('I' + total, `SUM(B${total}:H${total})`, bruto / 100), formula('J' + total, `I${total}-SUM(J4:J${ultima})`, real / 100, DESTACADO));
    filas[1] = [texto('A1', `Mes de ${nombre}.`, TITULO), numero('C1', m.budget / 100, EURO_N), texto('D1', 'PRESUPUESTO RESTANTE', NEGRITA), formula('E1', `C1-J${total}`, (m.budget - real) / 100, DESTACADO)];
    return [nombre, hoja([22, 15, 15, 25, 15, 15, 15, 18, 15, 15], filas)];
  });

  // Comida por grupos y antojos, un mes por columna
  const nombreCorto = k => `${MESES[+k.slice(5) - 1]} ${k.slice(0, 4)}`;
  const letra = n => (n >= 26 ? letra(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26);
  const grupos = [...Object.entries(subs.compras).map(([k, n]) => [n, i => i.cat === 'compras' && i.sub === k]),
    ['Compra sin detallar', i => i.cat === 'compras' && !subs.compras[i.sub]],
    ...Object.entries(subs.caprichos).map(([k, n]) => [`Antojo · ${n}`, i => i.cat === 'caprichos' && i.sub === k]),
    ['Antojo · sin detallar', i => i.cat === 'caprichos' && !subs.caprichos[i.sub]]];
  const comida = { 1: [texto('A1', 'En qué', CABECERA), ...meses.map((k, c) => texto(letra(c + 1) + 1, nombreCorto(k), CABECERA))] };
  const importe = (k, filtro) => datos.months[k].items.filter(i => filtro(i)).reduce((s, i) => s + (esBizum(i) ? -i.cents : i.cents), 0);
  grupos.forEach(([n, filtro], f) => { comida[f + 2] = [texto('A' + (f + 2), n, NEGRITA), ...meses.map((k, c) => numero(letra(c + 1) + (f + 2), importe(k, filtro) / 100))]; });
  const fin = grupos.length + 1;
  comida[fin + 1] = [texto('A' + (fin + 1), 'TOTAL', CABECERA), ...meses.map((k, c) => formula(letra(c + 1) + (fin + 1), `SUM(${letra(c + 1)}2:${letra(c + 1)}${fin})`, importe(k, i => i.cat === 'compras' || i.cat === 'caprichos') / 100, DESTACADO))];
  hojas.push(['Comida y antojos', hoja([28, ...meses.map(() => 17)], comida)]);

  const detalle = { 1: ['Mes', 'Día', 'Tipo', 'Subtipo', 'Concepto', 'Importe'].map((t, i) => texto('ABCDEF'[i] + 1, t, CABECERA)) };
  let r = 1, suma = 0;
  meses.forEach(k => datos.months[k].items.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(i => {
    r++;
    const v = esBizum(i) ? -i.cents : i.cents; // el Bizum resta, así la suma es el total real
    suma += v;
    detalle[r] = [texto('A' + r, nombreCorto(k)),
      i.date ? numero('B' + r, Date.parse(i.date) / 864e5 + 25569, FECHA) : texto('B' + r, ''),
      texto('C' + r, esBizum(i) ? 'Bizum recibido' : TIPO[i.cat]),
      texto('D' + r, esBizum(i) ? (i.cat === 'bizum' ? '' : TIPO[i.cat]) : i.envio ? 'Bizum enviado' : subs[i.cat]?.[i.sub] ?? ''),
      texto('E' + r, i.name), numero('F' + r, v / 100)];
  }));
  detalle[r + 2] = [texto('E' + (r + 2), 'TOTAL REAL', CABECERA), formula('F' + (r + 2), `SUM(F2:F${r + 1})`, suma / 100, DESTACADO)];
  hojas.push(['Detalle', hoja([18, 13, 20, 22, 30, 15], detalle)]);

  const CABEZA = '<?xml version="1.0" encoding="UTF-8"?>';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const TIPOS = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const fuente = (extra = '') => `<font>${extra}<sz val="${extra.includes('sz') ? 16 : 11}"/><name val="Calibri"/></font>`;
  const xf = (num, font, fill) => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`;
  const relleno = c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/></patternFill></fill>`;
  const estilos = `${CABEZA}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts><fonts count="4">${fuente()}${fuente('<b/>')}${fuente('<b/><color rgb="FFFFFFFF"/>')}<font><b/><sz val="16"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${relleno('FF0B0B0B')}${relleno('FFFA6542')}</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="8">${xf(0, 0, 0)}${xf(0, 1, 0)}${xf(164, 0, 0)}${xf(164, 1, 0)}${xf(0, 2, 2)}${xf(0, 3, 0)}${xf(164, 1, 3)}${xf(14, 0, 0)}</cellXfs></styleSheet>`;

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

if (typeof module !== 'undefined') module.exports = crearExcel;
