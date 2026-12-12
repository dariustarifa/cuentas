// Cuentas: la pantalla. Todo se guarda en este dispositivo.
const KEY = 'cuentas-v1';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmt = c => (c / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, useGrouping: 'always' });
const eur = c => fmt(c) + ' €';
const redondo = c => Math.round(c / 100).toLocaleString('es-ES', { useGrouping: 'always' }) + ' €';
const enCampo = c => fmt(c).replace(/\./g, '').replace(',00', '');
const hoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const esteMes = () => hoy().slice(0, 7);
const nombreMes = k => MESES[+k.slice(5) - 1].toLowerCase();
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const icono = k => `<span class="ico" style="--c:${CATS[k][1]}">${svg(CATS[k][2])}</span>`;
const X = '<button class="redondo" data-accion="cerrar" aria-label="Cerrar">' + svg('<path d="M6 6l12 12M18 6L6 18"/>') + '</button>';
const cabecera = t => `<div class="cab"><h2 id="hoja-titulo">${t}</h2>${X}</div>`;
const CAPTURA = '<rect class="f" x="3.500" y="3.500" width="17" height="17" rx="5"/><circle cx="9" cy="9" r="1.600"/><path d="M4.500 17.500l4.700-4.200a2 2 0 012.600 0l2 1.700 1.700-1.500a2 2 0 012.600 0l2 1.700"/>';
const FLECHA = '<path d="M9 5l7 7-7 7"/>';
const CAMARA = '<path class="f" d="M3.500 10a3 3 0 013-3h1l1.300-2.100a1.500 1.500 0 011.300-.700h3.800a1.500 1.500 0 011.300.700L16.500 7h1a3 3 0 013 3v6.500a3 3 0 01-3 3h-11a3 3 0 01-3-3z"/><circle cx="12" cy="13" r="3.500"/>';

// por dónde entró el dinero, según lo que dice el banco; lo apuntado a mano es un Bizum
const MEDIOS = {
  bizum: ['Bizum', () => CATS.bizum[2]],
  traspaso: ['Traspaso', () => '<path class="f" d="M3.500 9.500L12 4l8.500 5.500z"/><path d="M6.500 12.500v4M12 12.500v4M17.500 12.500v4M4 20h16"/>'],
  devuelto: ['Devolución', () => '<circle class="f" cx="12" cy="12" r="9"/><path d="M10 7.500L7.500 10l2.500 2.500M7.500 10H13a3.200 3.200 0 010 6.400h-2"/>'],
};
function medio(i) {
  if (i.medio) return i.medio;
  const d = i.detalle ?? '';
  if (!d || /bizum/i.test(d)) return 'bizum';
  if (/^devol/i.test(d)) return 'devuelto';
  return /trsf|transf|traspaso|payment from/i.test(d) ? 'traspaso' : 'devuelto';
}
const dibujoMedio = i => svg(MEDIOS[medio(i)][1]());

// "1.234,50", "12.5", "3€" → céntimos (null si no es un número)
function centimos(texto) {
  let t = String(texto).replace(/[€\s]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  return /^\d+(\.\d{0,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}

let datos = { v: 1, months: {} };
try { datos = validar(JSON.parse(localStorage.getItem(KEY))) || datos; } catch {}
const conDatos = () => Object.keys(datos.months).sort();

function guardar() {
  try { localStorage.setItem(KEY, JSON.stringify(datos)); }
  catch { avisar('No se pudo guardar en este navegador'); }
}
let tAviso;
function avisar(t) { $('#aviso').textContent = t; clearTimeout(tAviso); tAviso = setTimeout(() => $('#aviso').textContent = '', 3000); }

// Al abrir: si hay cuentas y este mes aún no existe, se crea solo con sus fijos.
function preparar() {
  completar(datos, hoy());
  if (conDatos().length && !datos.months[esteMes()] && conDatos()[0] < esteMes()) crearMes(datos, esteMes());
  guardar();
}
preparar();

let mes = datos.months[esteMes()] ? esteMes() : conDatos().pop() || esteMes();
let tab = 'inicio', apunte = null, ticket = null;
let ver = 'tipo', busca = '', filtro = 'todo', antesQueda = null;

/* ---------- pantallas ---------- */
function frenos(m) {
  const t = totales(m);
  const salvo = Math.max(0, Math.min(t.queda, datos.meta));
  const linea = (nombre, nota, v) => `<li><span><b>${nombre}</b>${nota ? `<small>${nota}</small>` : ''}</span>${v === undefined ? '' : `<strong class="num">${v}</strong>`}</li>`;
  const colchon = linea(salvo >= datos.meta ? 'de colchón' : `de ${redondo(datos.meta)} de colchón`, '', redondo(salvo));
  if (mes !== esteMes()) return `<ul class="frenos">${linea('Antojos', `en ${nombreMes(mes)}`, eur(t.por.caprichos))}${colchon}</ul>`;
  const tope = topeHoy(m, datos.meta, hoy());
  const dias = racha(datos, hoy());
  // sin cifra a propósito: ver «puedes gastar X» invita a gastarlo
  const calma = tope.alDia <= 0 ? ['Con calma', 'Estos días, tira de lo que hay en casa']
    : tope.hoy < tope.alDia ? ['Por hoy ya está', 'Mañana se empieza de nuevo']
    : ['Hoy no hace falta gastar', 'Todo en orden, tu colchón sigue a salvo'];
  return `<ul class="frenos">
    ${linea(...calma)}
    ${linea('sin antojos', '', dias === 1 ? '1 día' : `${dias} días`)}
    ${colchon}
  </ul>`;
}

// los fijos ya están restados, pero hasta que no tienen día no se han pagado
let verPagados = false;
function porPagar(m) {
  const fijos = m.items.filter(i => i.cat === 'fijos' && !esBizum(i) && !i.fuera && i.cents > 0);
  if (!fijos.length) return '';
  const faltan = fijos.filter(i => !i.date), hechos = fijos.filter(i => i.date);
  const linea = i => `<li><button class="pago" data-pago="${esc(i.id)}" aria-pressed="${!!i.date}"><i>${svg('<path d="M6 12.500l4 4 8-9"/>')}</i><span>${esc(i.name || 'Fijo')}</span><b class="num">${eur(i.cents)}</b></button></li>`;
  const q = totales(m).queda;
  return `<section class="pagos vidrio">
    <h2><span>${faltan.length ? 'Te falta pagar' : 'Fijos pagados'}</span>${faltan.length ? `<b class="num">${eur(sumar(faltan))}</b>` : ''}</h2>
    ${faltan.length ? `<ul>${faltan.map(linea).join('')}</ul><p class="tras">Al pagarlo te ${q >= 0 ? `quedan ${eur(q)}` : `pasas ${eur(-q)}`}</p>` : ''}
    ${hechos.length ? `<button class="enlace" data-accion="pagados" aria-expanded="${verPagados}">${verPagados ? 'ocultar pagados' : `${hechos.length} ya ${hechos.length === 1 ? 'pagado' : 'pagados'}`}</button>${verPagados ? `<ul>${hechos.map(linea).join('')}</ul>` : ''}` : ''}
  </section>`;
}

function vistaInicio(m) {
  const t = totales(m);
  const ahora = t.queda + t.porPagar; // lo que tienes de verdad hoy: lo que falta por pagar sigue en tu cuenta
  const parte = m.budget ? Math.max(0, Math.min(1, ahora / (m.budget + t.aporte))) * 100 : 0;
  const [e, d] = fmt(Math.max(0, ahora)).split(',');
  return `<button class="deposito" data-tab="gastos" aria-label="Te quedan ${eur(Math.max(0, ahora))}${ahora < 0 ? `, te has pasado ${eur(-ahora)}` : ''}. Ver en qué se ha ido">
      <span class="voz">Te quedan</span>
      <strong class="cifra num">${e}<small>,${d} €</small></strong>
      <span class="barra"><i style="--w:${parte}%"></i></span>
      <span class="pie">${ahora < 0 ? `Te has pasado ${eur(-ahora)} del dinero del mes` : `de ${eur(m.budget + t.aporte)}${t.aporte ? ` (tope ${eur(m.budget)} + ${eur(t.aporte)} de tu madre)` : ''}`}</span>
    </button>
    ${porPagar(m)}
    ${frenos(m)}
    <div class="acciones">
      <button data-accion="ticket" aria-label="Leer un ticket">${svg(CAMARA)}</button>
      <button data-accion="bizum" aria-label="Apuntar un Bizum">${svg(CATS.bizum[2])}</button>
      <button data-accion="captura" aria-label="Guardar capturas">${svg(CAPTURA)}</button>
    </div>
`;
}

const filaBarra = (attr, ico, nombre, cantidad, mayor, color) => `<li><button class="fila vidrio" ${attr}>${ico}<span><b>${nombre}</b><span class="barra" style="--c:${color}"><i style="--w:${Math.max(0, cantidad) / mayor * 100}%"></i></span></span><span class="num">${eur(cantidad)}</span></button></li>`;

// Tonos del quesito: un abanico alrededor del color de la app (si es naranja, cálidos; si es azul, fríos).
// Cada tipo tiene siempre el mismo sitio en el abanico.
const ORDEN_TONO = ['fijos', 'compras', 'caprichos', 'otros', 'restaurante', 'transporte', 'imprevistos', 'bizum'];
const ABANICO = [[0, 55], [26, 63], [-22, 47], [12, 69], [-34, 58], [34, 44], [-10, 73], [20, 51]]; // [giro de matiz, luminosidad]
function matizAcento() {
  const h = getComputedStyle(document.documentElement).getPropertyValue('--acento').trim().replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let m = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: m * 60, s: Math.min(85, Math.max(58, d / (1 - Math.abs(mx + mn - 1) || 1) * 100)) };
}
const tonoDe = (i, dl = 0) => { const { h, s } = matizAcento(), [g, l] = ABANICO[i % ABANICO.length]; return `hsl(${((h + g) % 360 + 360) % 360} ${s.toFixed(0)}% ${l + dl}%)`; };
const tonoTipo = k => ORDEN_TONO.indexOf(k) < 0 ? 0 : ORDEN_TONO.indexOf(k);
// gráfico circular (un quesito): trozos = [[nombre, céntimos, color]]
let circulo = localStorage.getItem('cuentas-grafica') === 'circulo';
function quesito(trozos, nota) {
  const lista = trozos.filter(t => t[1] > 0), total = sumaDe(lista.map(t => t[1]));
  if (!total) return '';
  const punto = f => [50 + 47 * Math.cos(f * 2 * Math.PI - Math.PI / 2), 50 + 47 * Math.sin(f * 2 * Math.PI - Math.PI / 2)].map(n => n.toFixed(2));
  let antes = 0;
  const defs = lista.map(([, , i], k) => `<radialGradient id="q${k}" gradientUnits="userSpaceOnUse" cx="38" cy="34" r="72"><stop offset="0" stop-color="${tonoDe(i, 12)}"/><stop offset="1" stop-color="${tonoDe(i, -14)}"/></radialGradient>`).join('');
  const cuñas = lista.map(([n, v], k) => {
    const f = v / total, titulo = `<title>${esc(n)}: ${eur(v)} (${Math.round(f * 100)} %)</title>`;
    let cuña;
    if (f > .9999) cuña = `<circle cx="50" cy="50" r="47" style="fill:url(#q${k})">${titulo}</circle>`;
    else { const [x0, y0] = punto(antes), [x1, y1] = punto(antes + f); cuña = `<path d="M50 50L${x0} ${y0}A47 47 0 ${f > .5 ? 1 : 0} 1 ${x1} ${y1}Z" style="fill:url(#q${k})">${titulo}</path>`; }
    antes += f; return cuña;
  }).join('');
  return `<figure class="quesito"><svg viewBox="0 0 100 100" role="img" aria-label="Gráfico circular de ${esc(nota)}"><defs>${defs}</defs>${cuñas}</svg><figcaption><b class="num">${eur(total)}</b><small>${esc(nota)}</small></figcaption></figure>`;
}
const interruptorGrafica = () => `<div class="segmentos mini" role="group" aria-label="Cómo dibujarlo">${[['barras', 'Barras'], ['circulo', 'Círculo']].map(([k, n]) => `<button data-grafica="${k}" aria-pressed="${(k === 'circulo') === circulo}">${n}</button>`).join('')}</div>`;

function vistaGastos(m) {
  const t = totales(m);
  const cats = Object.keys(CATS).filter(k => k !== 'bizum' && t.por[k]).sort((a, b) => t.por[b] - t.por[a]);
  const mayor = Math.max(1, ...cats.map(k => t.por[k]));
  const casa = sumaDe(m.items.filter(i => i.cat === 'compras' && !i.comp && !i.fuera).flatMap(reparto).filter(p => p[0] === 'casa').map(p => p[1]));
  const comida = t.por.compras - casa;
  const cabeza = `<div class="segmentos" role="group" aria-label="Cómo verlo">${[['tipo', 'Por tipo'], ['sitio', 'Por sitio'], ['dia', 'Día a día'], ['extras', 'Extras']].map(([k, n]) => `<button data-ver="${k}" aria-pressed="${ver === k}">${n}</button>`).join('')}</div>`;
  if (ver === 'extras') return cabeza + vistaExtras(t);
  if (ver === 'sitio') return `${cabeza}<ul class="lista">${sitios(m).map(([n, x]) => filaBarra(`data-sitio="${esc(n)}"`, icono(x.cat), `${esc(n)}${x.lista.length > 1 ? ` <em>×${x.lista.length}</em>` : ''}`, x.total, sitios(m)[0][1].total, CATS[x.cat][1])).join('') || '<li class="hueco">Todavía no has gastado nada.</li>'}</ul>`;
  if (ver === 'dia') return `${cabeza}<input class="buscar" type="search" placeholder="Buscar un gasto" aria-label="Buscar un gasto" value="${esc(busca)}"><div id="dias">${diaADia(m)}</div>`;
  return `${cabeza}
    ${interruptorGrafica()}
    ${circulo ? quesito(cats.map(k => [CATS[k][0], t.por[k], tonoTipo(k)]), 'gastado') : ''}
    <ul class="cuentas vidrio">${cuentasDelMes(m, t)}</ul>
    <div class="versus vidrio"><span><small>Compra de comida</small><b class="num">${eur(comida)}</b></span><span><small>Antojos</small><b class="num rosa">${eur(t.por.caprichos)}</b></span></div>
    <ul class="lista">${cats.map((k, n) => filaBarra(`data-cat="${k}"`, icono(k), `${circulo ? `<i class="punto" style="--c:${tonoDe(tonoTipo(k))}"></i>` : ''}${CATS[k][0]}`, t.por[k], mayor, CATS[k][1])).join('') || '<li class="voz">Todavía no has gastado nada.</li>'}
    ${t.por.bizum ? filaBarra('data-cat="bizum"', icono('bizum'), 'Bizums sin categoría', t.por.bizum, mayor, CATS.bizum[1]) : ''}</ul>
    ${m.items.some(i => i.fuera) ? `<h3 class="dia"><span>Fuera del presupuesto</span><span class="num">${eur(t.fuera)}</span></h3><ul class="lista">${recientes(m.items.filter(i => i.fuera)).map(fila).join('')}</ul>` : ''}`;
}

// las cuentas del mes en cuatro líneas: lo que tenías, lo que has gastado tú, lo que te cuestan los extras y lo que falta
function cuentasDelMes(m, t) {
  const tuyos = sumaDe(Object.keys(CATS).filter(k => k !== 'bizum').map(k => t.por[k])) - t.por.bizum;
  const extras = t.comp.reduce((s, g) => s + g.cuesta, 0);
  const resta = c => `${c < 0 ? '+' : '−'}${eur(Math.abs(c))}`;
  const linea = (n, v, cl = '') => `<li class="${cl}"><span>${n}</span><b class="num">${v}</b></li>`;
  return linea(t.aporte ? `Tienes (tope + ${eur(t.aporte)} de tu madre)` : 'Tienes este mes', eur(m.budget + t.aporte))
    + linea('Lo que has gastado tú', resta(tuyos))
    + (t.comp.length ? linea('Coste real de los extras', resta(extras)) : '')
    + (t.porPagar ? linea('Falta por pagar', resta(t.porPagar)) : '')
    + linea(t.queda < 0 ? 'Te has pasado' : t.porPagar ? 'Al pagarlo te quedan' : 'Te quedan', eur(Math.abs(t.queda)), 'total')
    + (m.hucha ? linea('Este mes sacaste de tu hucha de Revolut', eur(m.hucha), 'nota') : '');
}

// lo que no es gasto normal: entra dinero para algo y se ve al lado lo que pagaste por ello
function vistaExtras(t) {
  if (!t.comp.length) return '<p class="hueco">Este mes no hay gastos que te compensen.</p>';
  const pagado = t.comp.reduce((s, g) => s + g.pagado, 0), devuelto = t.comp.reduce((s, g) => s + g.devuelto, 0);
  const saldo = c => c === 0 ? 'Coste real: nada' : c > 0 ? `Coste real: ${eur(c)}` : `Te sobran ${eur(-c)}`;
  return `<div class="versus vidrio"><span><small>Te han dado</small><b class="num">${eur(devuelto)}</b></span><span><small>Has pagado</small><b class="num">${eur(pagado)}</b></span><p>${pagado - devuelto === 0 ? 'Los extras no te cuestan nada' : pagado > devuelto ? `Lo que de verdad te cuestan los extras: ${eur(pagado - devuelto)}` : `Te sobran ${eur(devuelto - pagado)} de los extras`}</p></div>
    <ul class="lista">${t.comp.map(g => `<li><button class="grupo" data-comp="${esc(g.nombre)}">
      <span><b>${esc(g.nombre)}</b><em>${saldo(g.cuesta)}</em></span>
      ${g.items.slice().sort((a, b) => esBizum(b) - esBizum(a)).map(i => `<span class="mov"><span>${esBizum(i) ? dibujoMedio(i) : ''}${esc(i.name || CATS[i.cat][0])}</span><span class="num">${esBizum(i) ? '+' : '−'}${eur(i.cents)}</span></span>`).join('')}
    </button></li>`).join('')}</ul>`;
}

// cuánto se va en cada sitio (sin lo que se compensa ni lo de fuera)
function sitios(m) {
  const por = new Map();
  for (const i of m.items) {
    if (esBizum(i) || i.comp || i.fuera || i.sub === 'inversion') continue;
    const n = i.name || CATS[i.cat][0];
    const x = por.get(n) ?? por.set(n, { total: 0, cat: i.cat, lista: [] }).get(n);
    x.total += i.cents; x.lista.push(i);
  }
  for (const x of por.values()) x.cat = x.lista.reduce((a, b) => b.cents > a.cents ? b : a).cat;
  return [...por].sort((a, b) => b[1].total - a[1].total);
}

function diaADia(m) {
  const q = sinTildes(busca.trim());
  const lista = recientes(m.items.filter(i => !q || sinTildes(`${i.name} ${nombreSub(i)} ${CATS[i.cat][0]} ${i.detalle ?? ''} ${i.cuenta ?? ''} ${i.comp ?? ''}`).includes(q)));
  if (!lista.length) return `<p class="hueco">${q ? 'No hay nada con ese nombre.' : 'Todavía no has apuntado nada.'}</p>`;
  const dias = [...new Set(lista.map(i => i.date))];
  return dias.map(d => {
    const suyos = lista.filter(i => i.date === d), n = sumar(suyos.filter(i => !i.fuera));
    return `<h3 class="dia"><span>${fechaCorta(d) || 'Falta por pagar'}</span><span class="num">${n < 0 ? '+' : ''}${eur(Math.abs(n))}</span></h3><ul class="lista">${suyos.map(fila).join('')}</ul>`;
  }).join('');
}

/* ---------- archivo de tickets y capturas (la lista aquí, las imágenes en IndexedDB) ---------- */
const ARCHIVO = 'cuentas-archivo';
function archivo() {
  let lista = [];
  try { lista = JSON.parse(localStorage.getItem(ARCHIVO)) || []; } catch {}
  // los tickets guardados antes de existir el archivo
  for (const i of Object.values(datos.months).flatMap(m => m.items)) if (i.foto && !lista.some(a => a.id === i.foto)) lista.push({ id: i.foto, tipo: 'ticket', fecha: i.date });
  return lista.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
const ponerArchivo = lista => localStorage.setItem(ARCHIVO, JSON.stringify(lista));

function vistaArchivo() {
  const lista = archivo().filter(a => filtro === 'todo' || a.tipo === filtro);
  return `<div class="subir">
      <button data-accion="ticket" aria-label="Leer un ticket">${svg(CAMARA)}</button>
      <button data-accion="captura" aria-label="Guardar capturas">${svg(CAPTURA)}</button>
    </div>
    <div class="segmentos" role="group" aria-label="Filtrar">${[['todo', 'Todo'], ['ticket', 'Tickets'], ['captura', 'Capturas']].map(([k, n]) => `<button data-filtro="${k}" aria-pressed="${filtro === k}">${n}</button>`).join('')}</div>
    ${lista.length ? [...new Set(lista.map(a => a.fecha.slice(0, 7)))].map(k => {
      const suyas = lista.filter(a => a.fecha.slice(0, 7) === k);
      return `<h3 class="dia"><span>${k ? `${MESES[+k.slice(5) - 1]} ${k.slice(0, 4)}` : 'Sin día'}</span><span>${suyas.length}</span></h3><ul class="galeria">${suyas.map(miniatura).join('')}</ul>`;
    }).join('') : '<p class="hueco">Aquí se quedan tus tickets y capturas. No salen de tu móvil.</p>'}`;
}
const miniatura = a => `<li><button data-doc="${esc(a.id)}" aria-label="${a.tipo === 'ticket' ? 'Ticket' : 'Captura'} ${fechaCorta(a.fecha)}"><img data-img="${esc(a.id)}" alt=""><span>${a.fecha ? `${+a.fecha.slice(8)} ${nombreMes(a.fecha.slice(0, 7)).slice(0, 3)}` : 'sin día'}</span></button></li>`;

let urls = [];
function cargarMiniaturas() {
  urls.forEach(URL.revokeObjectURL); urls = [];
  document.querySelectorAll('[data-img]').forEach(async img => {
    try { const b = await sacarFoto(img.dataset.img); if (b) { urls.push(img.src = URL.createObjectURL(b)); } } catch {}
  });
}

async function guardarCapturas(archivos) {
  const nuevas = [];
  for (const a of archivos) {
    try { const id = crypto.randomUUID(); await guardarFoto(id, await reducir(a)); nuevas.push({ id, tipo: 'captura', fecha: hoy() }); } catch {}
  }
  if (!nuevas.length) return avisar('No se pudo guardar');
  ponerArchivo([...nuevas, ...archivo()]);
  filtro = 'todo'; ir('archivo');
  avisar(nuevas.length === 1 ? 'Captura guardada' : `${nuevas.length} capturas guardadas`);
}

async function verFoto(id) {
  let blob;
  try { blob = await sacarFoto(id); } catch {}
  if (!blob) return avisar('La foto no está en este dispositivo');
  const doc = archivo().find(a => a.id === id) ?? { id, tipo: 'ticket', fecha: '' };
  const url = URL.createObjectURL(blob);
  abrir(`${cabecera(doc.tipo === 'ticket' ? 'Ticket' : 'Captura')}
    <label class="campo">Día <input type="date" data-fechadoc="${esc(id)}" value="${doc.fecha}"></label>
    <img class="foto" src="${url}" alt="${doc.tipo === 'ticket' ? 'Foto del ticket' : 'Captura guardada'}">
    <button class="peligro" data-accion="borrarfoto" data-foto="${esc(id)}">Borrar esta imagen</button>`);
  $('.foto').onload = () => URL.revokeObjectURL(url);
}

/* ---------- menú ---------- */
function vistaMas() {
  const fila = (accion, color, dibujo, titulo) => `<li><button data-accion="${accion}"><span class="ico" style="--c:var(--${color})">${svg(dibujo)}</span><b>${titulo}</b>${svg(FLECHA)}</button></li>`;
  return `<ul class="menu">
    ${fila('aspecto', 'sol', '<circle class="f" cx="12" cy="12" r="8.500"/><path d="M12 3.500v17a8.500 8.500 0 000-17z"/>', 'Aspecto')}
    ${fila('presupuesto', 'sol', '<rect class="f" x="3.500" y="6" width="17" height="13.500" rx="4"/><path d="M6 6l9-2.500 1 2.500M16 13h.01"/>', 'Presupuesto')}
    ${fila('fijos', 'lila', CATS.fijos[2], 'Gastos fijos')}
    ${fila('subir', 'sol', '<rect class="f" x="4" y="14" width="16" height="6.500" rx="3"/><path d="M12 15V4M7.500 8L12 3.500 16.500 8"/>', 'Subir Excel')}
    ${fila('excel', 'menta', '<rect class="f" x="4" y="14" width="16" height="6.500" rx="3"/><path d="M12 3.500v11M7.500 10.500L12 15l4.500-4.500"/>', 'Descargar Excel')}
    ${fila('copias', 'sol', '<path class="f" d="M12 3.500l7.500 3v5c0 4.500-3 7.700-7.500 9-4.500-1.300-7.500-4.500-7.500-9v-5z"/><path d="M8.8 12l2.300 2.300 4.200-4.300"/>', 'Copia de seguridad')}
  </ul>`;
}

function vistaVacia() {
  return `<section class="vacio vidrio">
    <h2>Empezamos ${nombreMes(mes)}</h2>
    <p class="voz">${conDatos().length ? 'Con tus gastos fijos ya puestos.' : 'De cero, o con tu Excel.'}</p>
    <button class="principal" data-accion="empezar">Empezar</button>
    <button class="secundario" data-accion="subir">Subir mi Excel</button>
    <label class="secundario">Traer una copia<input type="file" accept=".json,application/json" data-importar class="oculto"></label>
  </section>`;
}

function pintar() {
  const m = datos.months[mes];
  const seccion = { archivo: 'Archivo', mas: 'Más' }[tab];
  $('#mes').textContent = seccion ?? MESES[+mes.slice(5) - 1];
  $('#anio').textContent = seccion ? '' : mes.slice(2, 4);
  $('.meses').style.visibility = seccion ? 'hidden' : '';
  $('#vista').innerHTML = tab === 'archivo' ? vistaArchivo() : tab === 'mas' ? vistaMas() : !m ? vistaVacia() : tab === 'inicio' ? vistaInicio(m) : vistaGastos(m);
  $('nav').dataset.en = tab;
  if (tab === 'archivo') cargarMiniaturas();
  if (tab === 'inicio' && m) { const t = totales(m); contar(Math.max(0, t.queda + t.porPagar)); }
  document.querySelectorAll('nav [data-tab]').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}

// la cifra grande corre desde lo que había hasta lo que queda
function contar(hasta) {
  const desde = antesQueda ?? 0;
  antesQueda = hasta;
  const el = $('.cifra');
  if (!el || desde === hasta || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return;
  const poner = v => { const [e, d] = fmt(Math.abs(v)).split(','); el.innerHTML = `${e}<small>,${d} €</small>`; };
  const t0 = performance.now();
  poner(desde);
  requestAnimationFrame(function paso(t) {
    const p = Math.min(1, Math.max(0, (t - t0) / 700));
    poner(Math.round(desde + (hasta - desde) * (1 - (1 - p) ** 3)));
    if (p < 1 && el.isConnected) requestAnimationFrame(paso);
  });
}

// vuelve a lanzar la entrada de las piezas de la pantalla
let tEntra;
function animar() {
  const v = $('#vista');
  v.classList.remove('entra'); void v.offsetWidth; v.classList.add('entra');
  clearTimeout(tEntra); tEntra = setTimeout(() => v.classList.remove('entra'), 1100);
}
function ir(donde) { tab = donde; if (tab === 'inicio') antesQueda = null; scrollTo(0, 0); pintar(); animar(); }

// separación entre un mes y el siguiente en la rueda: un ancho de pantalla, para que el nuevo entre justo cuando el otro sale
const PASO = 26;
const RUEDA = () => [$('header h1'), $('#vista')];
// el eje de la rueda: centrado y por debajo de la pantalla, el mismo para el título y el contenido
function ponerEje() {
  for (const el of RUEDA()) {
    el.style.rotate = ''; el.style.transition = 'none';
    const r = el.getBoundingClientRect();
    el.style.transformOrigin = `${innerWidth / 2 - r.left}px ${innerHeight * 1.25 - r.top}px`;
  }
}
function girar(grados, vuelve) {
  for (const el of RUEDA()) {
    el.style.transition = vuelve ? 'rotate .5s cubic-bezier(.22,1,.36,1), opacity .5s' : 'none';
    el.style.rotate = grados ? `${grados}deg` : '';
    el.style.opacity = grados ? 1 - Math.abs(grados) / (PASO * 2) : '';
  }
}
let girando = false;
function cambiarMes(n, desde = 0) {
  if (girando) return;
  const pasar = () => { girar(0); mes = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5) - 1 + n, 1)).toISOString().slice(0, 7); ir(tab); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return pasar();
  girando = true;
  if (!desde) ponerEje();
  // el mes que se va sigue girando hasta salir; el nuevo llega tumbado y se pone vertical
  const salen = RUEDA().map(el => el.animate([{ rotate: `${desde}deg`, opacity: 1 - Math.abs(desde) / (PASO * 2) }, { rotate: `${-n * PASO}deg`, opacity: .5 }], { duration: 230, easing: 'cubic-bezier(.5,0,.9,.55)', fill: 'forwards' }));
  setTimeout(() => {
    pasar();
    salen.forEach(a => a.cancel());
    ponerEje();
    RUEDA().forEach(el => el.animate([{ rotate: `${n * PASO}deg`, opacity: .5 }, { opacity: 1, offset: .4 }, { rotate: '0deg', opacity: 1 }], { duration: 680, easing: 'cubic-bezier(.1,.75,.2,1)' }));
    setTimeout(() => { girando = false; navigator.vibrate?.(18); }, 380);
  }, 230);
}

/* ---------- hojas ---------- */
let tCierre;
function abrir(html) {
  const h = $('#hoja');
  clearTimeout(tCierre); h.classList.remove('baja');
  h.innerHTML = html;
  if (!h.open) h.showModal();
  h.scrollTop = 0;
}
function cerrar() {
  const h = $('#hoja');
  h.classList.add('baja');
  clearTimeout(tCierre);
  tCierre = setTimeout(() => { h.close(); h.classList.remove('baja'); }, 200);
}

const nombreSub = i => SUBS[i.cat]?.[i.sub] ?? '';
const recientes = lista => lista.slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
const fechaCorta = f => f ? `${+f.slice(8)} de ${MESES[+f.slice(5, 7) - 1].toLowerCase()}` : '';
const fila = i => {
  const titulo = i.name || nombreSub(i) || CATS[i.cat][0];
  const sub = [i.fuera ? 'Fuera' : '', esBizum(i) ? MEDIOS[medio(i)][0] : '', !esBizum(i) && titulo !== CATS[i.cat][0] ? CATS[i.cat][0] : '', i.date ? `${+i.date.slice(8)} ${nombreMes(i.date.slice(0, 7)).slice(0, 3)}` : ''].filter((v, n, a) => v && v !== titulo && a.indexOf(v) === n).join(' · ');
  return `<li><button class="fila vidrio" data-id="${esc(i.id)}">${esBizum(i) ? `<span class="ico" style="--c:var(--t3)">${dibujoMedio(i)}</span>` : icono(i.cat)}<span><b>${esc(titulo)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="num">${esBizum(i) ? '+' : ''}${eur(i.cents)}</span></button></li>`;
};

// solo: un grupo («carne»; '-' es lo sin detallar) y la lista enseña solo esa parte de cada compra
function hojaCategoria(k, solo) {
  const lista = datos.months[mes].items.filter(i => !i.comp && !i.fuera && (k === 'bizum' ? i.cat === 'bizum' : i.cat === k));
  const por = new Map();
  for (const [s, v] of lista.flatMap(reparto)) { const g = SUBS[k]?.[s] ? s : '-'; por.set(g, (por.get(g) ?? 0) + v); }
  const total = sumar(lista);
  const grupos = [...por].filter(g => g[1]).sort((a, b) => b[1] - a[1]);
  const porNombre = new Map();
  for (const i of lista) { const n = i.name || nombreSub(i) || CATS[k][0]; porNombre.set(n, (porNombre.get(n) ?? 0) + valor(i)); }
  const nombres = [...porNombre].filter(p => p[1] > 0).sort((a, b) => b[1] - a[1]);
  const hay = grupos.some(g => g[0] !== '-');
  const porGrupos = hay && k === 'compras'; // en el círculo, la comida va por grupos y lo demás por nombre
  const mayor = Math.max(1, ...grupos.map(g => g[1]));
  const parteDe = i => sumaDe(reparto(i).filter(p => (SUBS[k]?.[p[0]] ? p[0] : '-') === solo).map(p => p[1]));
  const visibles = solo ? lista.filter(parteDe).map(i => ({ ...i, cents: Math.abs(parteDe(i)) })) : lista;
  abrir(`${cabecera(CATS[k][0])}
    ${lista.length ? interruptorGrafica() : ''}
    ${circulo ? quesito((porGrupos ? grupos.map(([g, v]) => [SUBS[k][g] ?? 'Sin detallar', v]) : nombres).map(([n, v], i) => [n, v, i]), CATS[k][0].toLowerCase()) : ''}
    ${circulo && !porGrupos ? `<ul class="reparto">${nombres.map(([n, v], i) => `<li><div class="rep"><span><i class="punto" style="--c:${tonoDe(i)}"></i>${esc(n)}</span><b class="num">${eur(v)}</b></div></li>`).join('')}</ul>` : ''}
    ${hay && (!circulo || porGrupos) ? `<ul class="reparto">${grupos.map(([g, v], n) => `<li><button data-parte="${g}" data-de="${k}" aria-pressed="${g === solo}"><span>${circulo ? `<i class="punto" style="--c:${tonoDe(n)}"></i>` : ''}${SUBS[k][g] ?? 'Sin detallar'}${total > 0 && v > 0 ? ` <em>${Math.round(v / total * 100)} %</em>` : ''}</span><b class="num">${eur(v)}</b><span class="barra"><i style="--w:${Math.max(0, v) / mayor * 100}%"></i></span></button></li>`).join('')}</ul>` : ''}
    <ul class="lista">${recientes(visibles).map(fila).join('')}</ul>`);
}

function hojaGrupo(titulo, lista) {
  abrir(`${cabecera(esc(titulo))}<ul class="lista">${recientes(lista).map(fila).join('')}</ul>`);
}

/* ---------- apuntar ---------- */
function hojaApunte(item, cat) {
  if (!datos.months[mes]) return avisar('Primero empieza el mes');
  const bizum = item ? esBizum(item) || item.envio === true : cat === 'bizum';
  apunte = {
    item,
    cat: bizum ? 'bizum' : item?.cat ?? cat ?? 'caprichos',
    sub: item?.sub ?? '',
    de: bizum && item && item.cat !== 'bizum' ? item.cat : '', // de qué era el Bizum
    sentido: bizum && item ? (item.envio ? 'enviado' : medio(item) === 'devuelto' ? 'devuelto' : 'recibido') : '',
    texto: item ? enCampo(item.cents) : '',
    partes: Object.fromEntries(Object.entries(item?.partes ?? {}).map(([s, c]) => [s, c.map(enCampo).join('+')])),
    campo: '', // dónde escribe el teclado: '' es el total, o un grupo de la compra
    directo: bizum, // abierto como Bizum: no hace falta elegir tipo
    fuera: item?.fuera === true,
    aporte: item?.aporte === true, // dinero que tu madre añade al mes (lo demás que entra son compensaciones)
  };
  const fecha = item ? item.date : (mes === esteMes() ? hoy() : '');
  abrir(`${cabecera('Cambiar')}
    <output class="importe num" aria-live="polite"></output>
    <p class="cuenta voz"></p>
    ${item?.detalle ? `<p class="origen"><b>${esc(item.cuenta ?? 'Del banco')}</b>${esc(item.detalle)}</p>` : ''}
    <div class="tipos" role="group" aria-label="Tipo">${Object.keys(CATS).map(k => `<button data-tipo="${k}">${icono(k)}${CATS[k][0]}</button>`).join('')}</div>
    <div class="sentido" role="group" aria-label="Qué ha pasado"><button data-sentido="enviado">Enviado</button><button data-sentido="recibido">Recibido</button><button data-sentido="devuelto">Devolución</button></div>
    <div class="subs"></div>
    <p class="renuncia" hidden></p>
    <div class="teclado">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0'].map(n => `<button data-tecla="${n}">${n}</button>`).join('')}<button data-tecla="borrar" aria-label="Borrar cifra">${svg('<path d="M9 6h11v12H9l-6-6zM12 9.500l5 5M17 9.500l-5 5"/>')}</button>${[['+', 'Sumar'], ['−', 'Restar'], ['×', 'Multiplicar'], ['=', 'Dejar el total']].map(([o, n]) => `<button class="op" data-tecla="${o}" aria-label="${n}">${o}</button>`).join('')}</div>
    <details class="extra"><summary>añadir nota o cambiar día</summary>
      <label class="campo">Nota <input id="nota" maxlength="60" autocomplete="off" value="${esc(item?.name ?? '')}"></label>
      <label class="campo">Día <input id="dia" type="date" value="${fecha}"></label>
      <label class="campo">Grupo <input id="comp" maxlength="40" autocomplete="off" placeholder="si te lo compensan" value="${esc(item?.comp ?? '')}"></label>
      <button class="chip" data-fuera aria-pressed="${apunte.fuera}">Fuera del presupuesto</button>
      <button class="chip" data-aporte aria-pressed="${apunte.aporte}" hidden>Aporte de mi madre al mes</button>
    </details>
    <button class="principal" data-accion="guardar"></button>
    ${item?.foto ? '<button class="enlace centro" data-accion="verfoto">ver la foto del ticket</button>' : ''}
    ${item ? '<button class="peligro" data-accion="borrar">Borrar este apunte</button>' : ''}`);
  refrescarApunte();
}

// Lo que cuesta de verdad un antojo, antes de guardarlo.
function renuncia(cents) {
  const alAnio = cents * DIAS_DE_CLASE;
  const cuota = datos.fijos?.find(f => f.sub !== 'inversion' && f.cents > cents && f.cada === 1);
  return `Cada día de clase serían <b>${redondo(alAnio)} al año</b>.${cuota ? ` Con ${Math.ceil(cuota.cents / cents)} así pagas un mes de ${esc(cuota.name.toLowerCase())}.` : ''}`;
}

function refrescarApunte() {
  const compra = apunte.cat === 'compras';
  if (!compra) apunte.campo = '';
  const texto = apunte.campo ? apunte.partes[apunte.campo] ?? '' : apunte.texto;
  const o = $('.importe');
  o.innerHTML = `${texto || '0'}<small>€</small>`;
  o.classList.toggle('cero', !texto);
  o.classList.toggle('largo', texto.length > 7);
  o.classList.toggle('muylargo', texto.length > 13);
  if (o.dataset.antes !== undefined && o.dataset.antes !== texto) { o.classList.remove('pulso'); void o.offsetWidth; o.classList.add('pulso'); }
  o.dataset.antes = texto;
  const total = sumaTexto(apunte.texto);
  const parte = n => `${eur(n)}${total ? ` · ${Math.round(n / total * 100)} % de ${eur(total)}` : ''}`;
  $('.cuenta').textContent = apunte.campo === 'antojo' ? `Antojos: ${parte(sumaTexto(texto))}. Salen de la compra y se apuntan aparte`
    : apunte.campo ? `${SUBS.compras[apunte.campo]}: ${parte(sumaTexto(texto))}`
    : conCuenta(texto) ? `En total ${eur(sumaTexto(texto))}` : '';
  document.querySelectorAll('[data-tipo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tipo === apunte.cat));
  const bizum = apunte.cat === 'bizum';
  $('#hoja-titulo').textContent = apunte.item ? 'Cambiar' : !bizum ? 'Has gastado' : { enviado: 'Has enviado', recibido: 'Te han enviado', devuelto: 'Te han devuelto' }[apunte.sentido] ?? 'Bizum';
  $('.sentido').hidden = !bizum;
  $('[data-aporte]').hidden = !(bizum && apunte.sentido !== 'enviado' && apunte.sentido !== 'devuelto');
  $('.tipos').hidden = apunte.directo;
  document.querySelectorAll('[data-sentido]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sentido === apunte.sentido));
  const opciones = bizum ? Object.entries(CATS).filter(([k]) => k !== 'bizum').map(([k, v]) => [k, v[0]]) : Object.entries(SUBS[apunte.cat] ?? {});
  const elegida = bizum ? apunte.de : apunte.sub;
  $('.subs').innerHTML = compra
    ? `<span class="voz">De los cuales</span>${[...opciones, ['antojo', 'Antojos']].map(([k, n]) => `<button class="chip${apunte.partes[k] ? ' con' : ''}" data-sub="${k}" aria-pressed="${k === apunte.campo}">${n}${sumaTexto(apunte.partes[k]) ? ` ${eur(sumaTexto(apunte.partes[k]))}` : ''}</button>`).join('')}`
    : opciones.length ? `${bizum ? '<span class="voz">¿De qué era?</span>' : ''}${opciones.map(([k, n]) => `<button class="chip" data-sub="${k}" aria-pressed="${k === elegida}">${n}</button>`).join('')}` : '';
  const cents = total;
  const aviso = $('.renuncia');
  aviso.hidden = !(apunte.cat === 'caprichos' && cents);
  if (!aviso.hidden) aviso.innerHTML = renuncia(cents);
  $('[data-accion=guardar]').textContent = !bizum ? `Guardar en ${CATS[apunte.cat][0]}` : apunte.sentido === 'devuelto' ? 'Guardar devolución' : apunte.item && medio(apunte.item) !== 'bizum' ? 'Guardar' : 'Guardar Bizum';
}

// «6,75+3,93» → 1068 céntimos
// «3×1,25+2−0,5» → céntimos (la × va antes que + y −; un signo suelto al final no cuenta)
const calcula = t => String(t ?? '').replace(/[+−×]+$/, '').split(/(?=[+−])/).reduce((s, term) => {
  if (!term) return s;
  const [a, ...resto] = term.replace(/^[+−]/, '').split('×').map(x => Number(x.replace(',', '.')) || 0);
  const v = Math.round(a * 100 * resto.reduce((p, x) => p * x, 1));
  return s + (term[0] === '−' ? -v : v);
}, 0);
const sumaTexto = t => Math.max(0, calcula(t));
const conCuenta = t => /[+−×]/.test(t);
// lo escrito en un grupo, como lista de importes (si hay − o ×, un solo importe ya calculado)
const trozos = t => /[−×]/.test(t) ? [sumaTexto(t)].filter(Boolean) : t.split('+').map(x => centimos(x) ?? 0).filter(Boolean);

function teclear(k) {
  let t = apunte.campo ? apunte.partes[apunte.campo] ?? '' : apunte.texto;
  const ultimo = t.split(/[+−×]/).pop();
  if (k === 'borrar') t = t.slice(0, -1);
  else if ('+−×'.includes(k)) t = /\d$/.test(t) ? t + k : /[+−×]$/.test(t) ? t.slice(0, -1) + k : t;
  else if (k === '=') t = conCuenta(t) ? (sumaTexto(t) ? enCampo(sumaTexto(t)) : '') : t;
  else if (k === ',') t = ultimo.includes(',') ? t : t + (ultimo ? ',' : '0,');
  else if (/^\d{0,6}(,\d{0,2})?$/.test(ultimo)) t = ultimo === '0' ? t.slice(0, -1) + k : t + k;
  if (apunte.campo) apunte.partes[apunte.campo] = t; else apunte.texto = t;
  refrescarApunte();
}

function guardarApunte() {
  const bizum = apunte.cat === 'bizum';
  const partes = apunte.cat !== 'compras' ? [] : Object.entries(apunte.partes).filter(([s]) => s !== 'antojo').map(([s, t]) => [s, trozos(t)]).filter(p => p[1].length);
  const antojo = apunte.cat === 'compras' ? sumaTexto(apunte.partes.antojo) : 0; // sale de la compra y se apunta aparte
  const repartido = sumaDe(partes.flatMap(p => p[1]));
  const total = sumaTexto(apunte.texto) || repartido + antojo;
  if (!total) return avisar('Escribe cuánto');
  if (repartido + antojo > total) return avisar('Las partes suman más que el total');
  if (antojo === total) return avisar('Todo sería antojo: apúntalo como Antojos');
  const cents = total - antojo;
  const { item } = apunte;
  const enviado = bizum && apunte.sentido === 'enviado';
  if (bizum && !apunte.sentido) return avisar('Elige enviado, recibido o devolución');
  if (bizum && !apunte.de && !(item && item.cat === 'bizum' && !enviado)) return avisar('Elige de qué era');
  const nuevo = { id: item?.id ?? crypto.randomUUID(), cat: bizum ? apunte.de || 'bizum' : apunte.cat, cents, name: $('#nota').value.trim(), date: $('#dia').value };
  if (enviado) nuevo.envio = true;
  else if (bizum) nuevo.bizum = true;
  else if (SUBS[nuevo.cat]?.[apunte.sub]) nuevo.sub = apunte.sub;
  if (partes.length) nuevo.partes = Object.fromEntries(partes);
  if (apunte.sentido === 'devuelto') nuevo.medio = 'devuelto';
  else if (apunte.sentido === 'recibido' && item?.medio && item.medio !== 'devuelto') nuevo.medio = item.medio;
  if (item?.foto) nuevo.foto = item.foto;
  if (item?.cuenta) nuevo.cuenta = item.cuenta;
  if (item?.detalle) nuevo.detalle = item.detalle;
  if ($('#comp').value.trim()) nuevo.comp = $('#comp').value.trim();
  if (apunte.fuera) nuevo.fuera = true;
  if (apunte.aporte && bizum && !enviado) nuevo.aporte = true;
  const destino = nuevo.date ? nuevo.date.slice(0, 7) : mes; // si el día es de otro mes, va a ese mes
  if (!datos.months[destino]) datos.months[destino] = { budget: presupuestoDe(datos, destino) ?? datos.months[mes].budget, items: [] };
  const lista = datos.months[destino].items;
  if (antojo) lista.push({ id: crypto.randomUUID(), cat: 'caprichos', sub: 'super', cents: antojo, name: nuevo.name ? `Antojo (${nuevo.name})` : 'Antojo', date: nuevo.date });
  if (item && destino === mes) lista[lista.indexOf(item)] = nuevo;
  else { if (item) datos.months[mes].items = datos.months[mes].items.filter(i => i !== item); lista.push(nuevo); }
  guardar();
  cerrar();
  const movido = destino !== mes;
  mes = destino; tab = 'inicio'; scrollTo(0, 0); pintar();
  avisar(movido ? `Guardado en ${nombreMes(destino)}` : !item && nuevo.cat === 'caprichos' && !bizum && nuevo.date === hoy() ? 'Apuntado. La racha vuelve a cero' : 'Guardado');
}

/* ---------- ticket ---------- */
const GRUPOS = SUBS.compras;

async function nuevoTicket(archivo) {
  if (!datos.months[mes]) return avisar('Primero empieza el mes');
  let foto;
  try { foto = await reducir(archivo); } catch { return avisar('No se pudo abrir esa foto'); }
  const este = ticket = { foto, url: URL.createObjectURL(foto), fecha: mes === esteMes() ? hoy() : `${mes}-01`, total: '', lineas: [], estado: 'Leyendo el ticket' };
  pintarTicket();
  try {
    const leido = leerLineas(await leerFoto(foto, p => { if (ticket === este && $('.estado')) $('.estado').textContent = `Leyendo el ticket: ${Math.round(p * 100)} %`; }));
    if (ticket !== este) return;
    if (leido.total) ticket.total = enCampo(leido.total);
    ticket.lineas.push(...leido.lineas.map(lineaLeida));
    ticket.estado = leido.lineas.length ? 'Repasa y toca «Antojo» donde toque' : 'No he podido leer las líneas. Escribe el total y añade los antojos';
  } catch {
    if (ticket !== este) return;
    ticket.estado = 'Sin conexión para leerlo. Escribe el total y añade los antojos';
  }
  if ($('.estado') && $('#hoja').open) pintarTicket();
}

// lo leído, pasado por lo que ya me hayas corregido otras veces
function lineaLeida(l) {
  const sabido = recordar(datos.aprendido, l.nombre);
  const grupo = l.grupo === 'antojo' ? 'comida' : l.grupo;
  return { leido: l.nombre, nombre: sabido?.nombre ?? l.nombre, importe: enCampo(l.cents), grupo: sabido?.grupo ?? grupo, antojo: sabido?.antojo ?? l.grupo === 'antojo' };
}

function pegarTicket(texto) {
  const leido = leerLineas(texto);
  if (!leido.lineas.length) return avisar('No veo precios en ese texto');
  ticket.lineas = leido.lineas.map(lineaLeida);
  if (leido.total) ticket.total = enCampo(leido.total);
  ticket.estado = `${leido.lineas.length === 1 ? 'Un producto' : `${leido.lineas.length} productos`}. Repasa y corrige: me lo aprendo`;
  repintarTicket();
}

function pintarTicket() {
  abrir(`${cabecera('Tu ticket')}
    <div class="cabticket"><img src="${ticket.url}" alt="Foto del ticket"><p class="estado voz" role="status">${ticket.estado}</p></div>
    <details class="extra"><summary>¿lee mal? pega el texto</summary>
      <p class="voz">En Fotos, mantén el dedo sobre el ticket, toca «Seleccionar todo» y «Copiar». Luego pégalo aquí.</p>
      <textarea id="pegado" rows="3" aria-label="Texto del ticket" placeholder="Pega aquí"></textarea>
    </details>
    <label class="campo">Total <input data-t="total" inputmode="decimal" placeholder="67,50" value="${esc(ticket.total)}"></label>
    <label class="campo">Día <input data-t="fecha" type="date" value="${ticket.fecha}"></label>
    <ul class="lineas">${ticket.lineas.map((l, n) => `<li data-n="${n}" class="${l.antojo ? 'es' : ''}">
      <input data-l="nombre" aria-label="Producto" value="${esc(l.nombre)}" placeholder="Producto" maxlength="60">
      <input data-l="importe" aria-label="Precio" inputmode="decimal" value="${esc(l.importe)}" placeholder="0,00">
      <button class="chip" data-antojo="${n}" aria-pressed="${l.antojo}">Antojo</button>
      ${l.antojo ? '<span></span>' : `<select data-l="grupo" aria-label="Grupo">${Object.entries(GRUPOS).map(([k, v]) => `<option value="${k}"${k === l.grupo ? ' selected' : ''}>${v}</option>`).join('')}</select>`}
      <button class="quitar" data-quitar="${n}" aria-label="Quitar línea">${svg('<path d="M6 6l12 12M18 6L6 18"/>')}</button>
    </li>`).join('')}</ul>
    <div class="botones"><button class="secundario" data-accion="linea">Añadir producto</button><button class="secundario" data-accion="antojo">Añadir antojo</button></div>
    <div class="versus resumen"></div>
    <button class="principal" data-accion="guardarticket">Guardar ticket</button>`);
  resumenTicket();
}

function cuentasTicket() {
  const lineas = ticket.lineas.map(l => ({ ...l, cents: centimos(l.importe) ?? 0 })).filter(l => l.cents > 0);
  const detallado = lineas.reduce((s, l) => s + l.cents, 0);
  const total = centimos(ticket.total) || detallado;
  return { lineas, total, resto: total - detallado, antojos: lineas.filter(l => l.antojo).reduce((s, l) => s + l.cents, 0) };
}

function resumenTicket() {
  const c = cuentasTicket();
  $('.resumen').innerHTML = `<span><small>Compra real</small><b class="num">${eur(c.total - c.antojos)}</b></span><span><small>Antojos</small><b class="num rosa">${eur(c.antojos)}</b></span>
    ${c.resto > 0 && c.lineas.length ? `<p>${eur(c.resto)} sin detallar: irán a «Otra comida».</p>` : ''}${c.resto < 0 ? `<p class="mal">Las líneas suman ${eur(-c.resto)} más que el total.</p>` : ''}`;
}

async function guardarTicket() {
  const c = cuentasTicket();
  if (!c.total) return avisar('Escribe el total');
  if (c.resto < 0) return avisar('Las líneas suman más que el total');
  const fecha = ticket.fecha || hoy();
  const destino = fecha.slice(0, 7);
  const foto = crypto.randomUUID();
  const { foto: blob, url } = ticket;
  const base = () => ({ id: crypto.randomUUID(), date: fecha, foto });
  const nuevos = c.lineas.map(l => ({ ...base(), cat: l.antojo ? 'caprichos' : 'compras', sub: l.antojo ? 'super' : l.grupo, cents: l.cents, name: l.nombre.trim() }));
  if (c.resto > 0) nuevos.push({ ...base(), cat: 'compras', sub: 'comida', cents: c.resto, name: c.lineas.length ? 'Resto del ticket' : 'Compra' });
  if (!datos.months[destino]) datos.months[destino] = { budget: presupuestoDe(datos, destino) ?? datos.months[mes].budget, items: [] };
  datos.months[destino].items.push(...nuevos);
  for (const l of c.lineas) if (l.leido && clave(l.leido)) (datos.aprendido ??= {})[clave(l.leido)] = { nombre: l.nombre.trim(), grupo: l.grupo, antojo: l.antojo };
  guardar();
  ponerArchivo([{ id: foto, tipo: 'ticket', fecha }, ...archivo().filter(a => a.id !== foto)]);
  ticket = null; cerrar(); URL.revokeObjectURL(url);
  mes = destino; tab = 'inicio'; scrollTo(0, 0); pintar();
  avisar(c.antojos ? `Guardado. ${eur(c.antojos)} eran antojos` : 'Guardado. Ni un antojo');
  try { await guardarFoto(foto, blob); } catch { avisar('Apuntado, pero la foto no se pudo guardar'); }
}

/* ---------- ajustes ---------- */
function hojaPresupuesto() {
  const m = datos.months[mes];
  const cantidad = (id, titulo, v) => `<section><label for="${id}"><h2>${titulo}</h2></label><div class="presu"><input id="${id}" inputmode="decimal" value="${fmt(v)}"><b>€</b></div></section>`;
  abrir(`${cabecera('Presupuesto')}
    ${m ? cantidad('presu', `Para ${nombreMes(mes)}`, m.budget) : ''}
    ${cantidad('meta', 'Colchón de cada mes', datos.meta)}`);
}
function hojaFijos() {
  const m = datos.months[mes];
  abrir(`${cabecera('Gastos fijos')}
    <section><p>Se apuntan solos al empezar cada mes. Los trimestrales, cada tres.</p>
      <ul class="fijos">${(datos.fijos ?? []).map((f, n) => `<li data-f="${n}">
        <input data-campo="name" aria-label="Nombre" value="${esc(f.name)}" maxlength="40">
        <input data-campo="cents" aria-label="Importe" inputmode="decimal" placeholder="cuánto" value="${f.cents ? enCampo(f.cents) : ''}">
        <button class="chip" data-trimestre="${n}" aria-pressed="${f.cada === 3}">Cada 3 meses</button>
        <button class="quitar" data-sinfijo="${n}" aria-label="Quitar ${esc(f.name)}">${svg('<path d="M6 6l12 12M18 6L6 18"/>')}</button>
        ${f.cada === 3 ? `<label class="campo">Toca en <input data-campo="desde" type="month" value="${f.desde}"></label>` : ''}
      </li>`).join('')}</ul>
      <div class="botones"><button class="secundario" data-accion="nuevofijo">Añadir fijo</button>${m ? `<button class="secundario" data-accion="fijosya">Apuntar los que faltan en ${nombreMes(mes)}</button>` : ''}</div>
    </section>`);
}
/* ---------- copia completa: cuentas, tickets, capturas y aspecto en un solo archivo ---------- */
const aTexto = blob => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = mal; r.readAsDataURL(blob); });
async function hacerCopia() {
  const fotos = {};
  for (const a of archivo()) {
    try { const b = await sacarFoto(a.id); if (b) fotos[a.id] = await aTexto(b); } catch {}
  }
  return JSON.stringify({ ...datos, archivo: archivo(), fotos, aspecto: leerAspecto() });
}
async function traerImagenes(lista, fotos) {
  const buenas = (Array.isArray(lista) ? lista : []).filter(a => typeof a?.id === 'string')
    .map(a => ({ id: a.id, tipo: a.tipo === 'ticket' ? 'ticket' : 'captura', fecha: /^\d{4}-\d\d-\d\d$/.test(a.fecha) ? a.fecha : '' }));
  let fallos = 0;
  for (const [id, url] of Object.entries(fotos ?? {})) {
    if (!String(url).startsWith('data:image/')) continue;
    try { await guardarFoto(id, await (await fetch(url)).blob()); } catch { fallos++; }
  }
  ponerArchivo([...buenas, ...archivo().filter(a => !buenas.some(b => b.id === a.id))]);
  return fallos;
}

// el archivo se prepara al abrir: el iPhone solo deja compartir si no hay espera entre el toque y la hoja
let copiaLista = null;
async function hojaCopias() {
  copiaLista = null;
  abrir(`${cabecera('Copia de seguridad')}
    <section><p>Todo se guarda dentro de la app. La copia lleva tus cuentas y tus tickets: guárdala y tráela si cambias de móvil.</p><div class="botones">
      <button class="principal" data-accion="copia" disabled>Preparando…</button>
      <label class="secundario">Traer copia<input type="file" accept=".json,application/json" data-importar class="oculto"></label>
    </div><p id="cuantas"></p></section>`);
  copiaLista = await hacerCopia();
  const b = $('[data-accion=copia]');
  if (!b) return;
  b.disabled = false; b.textContent = 'Guardar copia';
  const n = archivo().length;
  $('#cuantas').textContent = n === 1 ? 'Incluye 1 imagen.' : `Incluye ${n} imágenes.`;
}
// repinta ajustes sin perder el sitio
function reajustes() { const y = $('#hoja').scrollTop; hojaFijos(); $('#hoja').scrollTop = y; pintar(); }

async function entregar(contenido, nombre, tipo) {
  const archivo = new File([contenido], nombre, { type: tipo });
  // en el móvil, la hoja de compartir permite guardarlo en Archivos; en el ordenador se descarga
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [archivo] })) {
    try { return await navigator.share({ files: [archivo] }); }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(archivo);
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function hojaAspecto() {
  const a = leerAspecto();
  abrir(`${cabecera('Aspecto')}
    <div class="segmentos" role="group" aria-label="Claro u oscuro">${[['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']].map(([k, n]) => `<button data-tema="${k}" aria-pressed="${a.tema === k}">${n}</button>`).join('')}</div>
    <div class="colores" role="group" aria-label="Color">${Object.entries(COLORES).map(([k, v]) => `<button class="color" data-color="${k}" style="--m:${v}" aria-label="${k}" aria-pressed="${a.color === k}"></button>`).join('')}</div>`);
}

/* ---------- eventos ---------- */
const ACCIONES = {
  cerrar,
  guardar: guardarApunte,
  bizum: () => hojaApunte(null, 'bizum'),
  presupuesto: hojaPresupuesto,
  fijos: hojaFijos,
  copias: hojaCopias,
  aspecto: hojaAspecto,
  ticket: () => $('#foto-ticket').click(),
  captura: () => $('#foto-captura').click(),
  subir: () => $('#excel').click(),
  borrarfoto: async b => { // dos toques: el primero pregunta
    if (!b.dataset.seguro) { b.dataset.seguro = 1; return b.textContent = 'Toca otra vez para borrarla'; }
    const id = b.dataset.foto;
    ponerArchivo(archivo().filter(a => a.id !== id));
    Object.values(datos.months).forEach(m => m.items.forEach(i => { if (i.foto === id) delete i.foto; }));
    ponerArchivo(archivo().filter(a => a.id !== id));
    guardar(); cerrar(); pintar(); avisar('Imagen borrada');
    try { await quitarFoto(id); } catch {}
  },
  excel: () => {
    entregar(crearExcel(datos), `cuentas-${hoy()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    avisar('Creando tu Excel');
  },
  copia: () => copiaLista && entregar(copiaLista, `cuentas-${hoy()}.json`, 'application/json'),
  empezar: () => { crearMes(datos, mes); guardar(); ir('inicio'); },
  verfoto: () => verFoto(apunte.item.foto),
  linea: () => { ticket.lineas.push({ nombre: '', importe: '', grupo: 'comida', antojo: false }); repintarTicket(); },
  antojo: () => { ticket.lineas.push({ nombre: '', importe: '', grupo: 'comida', antojo: true }); repintarTicket(); },
  guardarticket: guardarTicket,
  nuevofijo: () => { (datos.fijos ??= []).push({ name: 'Nuevo fijo', cents: 0, cada: 1, desde: esteMes(), sub: 'cuota' }); guardar(); reajustes(); },
  pagados: () => { verPagados = !verPagados; pintar(); },
  fijosya: () => { const n = ponerFijos(datos, mes); guardar(); pintar(); avisar(n ? `Apuntados: ${n}` : 'No faltaba ninguno'); },
  borrar: b => { // dos toques: el primero pregunta
    if (!b.dataset.seguro) { b.dataset.seguro = 1; return b.textContent = 'Toca otra vez para borrarlo'; }
    const m = datos.months[mes];
    m.items = m.items.filter(i => i !== apunte.item);
    guardar(); cerrar(); pintar(); avisar('Borrado');
  },
};
function repintarTicket() { const y = $('#hoja').scrollTop; pintarTicket(); $('#hoja').scrollTop = y; }

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (b.id === 'mas') hojaApunte(null);
  else if (d.tab) { if (d.tab !== tab) ir(d.tab); }
  else if (d.ver) { ver = d.ver; busca = ''; pintar(); animar(); }
  else if (b.hasAttribute('data-aporte')) { apunte.aporte = !apunte.aporte; b.setAttribute('aria-pressed', apunte.aporte); }
  else if (b.hasAttribute('data-fuera')) { apunte.fuera = !apunte.fuera; b.setAttribute('aria-pressed', apunte.fuera); }
  else if (d.sitio) hojaGrupo(d.sitio, sitios(datos.months[mes]).find(x => x[0] === d.sitio)[1].lista);
  else if (d.comp) hojaGrupo(d.comp, datos.months[mes].items.filter(i => i.comp === d.comp));
  else if (d.filtro) { filtro = d.filtro; pintar(); animar(); }
  else if (d.doc) verFoto(d.doc);
  else if (d.mes) cambiarMes(+d.mes);
  else if (d.tema || d.color) {
    const clave = d.tema ? 'tema' : 'color';
    ponerAspecto({ [clave]: d[clave] });
    if (clave === 'color' && circulo) pintar();
    document.querySelectorAll(`[data-${clave}]`).forEach(x => x.setAttribute('aria-pressed', x === b));
  }
  else if (d.tecla) teclear(d.tecla);
  else if (d.tipo) { if (d.tipo !== apunte.cat) apunte.sub = ''; apunte.cat = d.tipo; refrescarApunte(); }
  else if (d.sentido) { apunte.sentido = d.sentido; refrescarApunte(); }
  else if (d.pago) {
    const i = datos.months[mes].items.find(x => x.id === d.pago);
    if (i.date && i.cuenta) return avisar('Ese ya lo cobró el banco');
    i.date = i.date ? '' : mes === esteMes() ? hoy() : `${mes}-01`;
    guardar(); pintar(); avisar(i.date ? `${i.name}: pagado` : `${i.name}: pendiente`);
  }
  else if (d.grafica) {
    circulo = d.grafica === 'circulo'; localStorage.setItem('cuentas-grafica', d.grafica);
    const abierta = $('#hoja').open && $('#hoja .reparto');
    if (abierta) { const y = $('#hoja').scrollTop; hojaCategoria(document.querySelector('.reparto button').dataset.de, document.querySelector('.reparto [aria-pressed=true]')?.dataset.parte); $('#hoja').scrollTop = y; } else { pintar(); animar(); }
  }
  else if (d.parte) hojaCategoria(d.de, b.getAttribute('aria-pressed') === 'true' ? undefined : d.parte);
  else if (d.sub && apunte.cat === 'compras') { apunte.campo = apunte.campo === d.sub ? '' : d.sub; refrescarApunte(); }
  else if (d.sub) {
    const campo = apunte.cat === 'bizum' ? 'de' : 'sub';
    apunte[campo] = apunte[campo] === d.sub ? '' : d.sub;
    refrescarApunte();
  }
  else if (d.antojo) { const l = ticket.lineas[d.antojo]; l.antojo = !l.antojo; repintarTicket(); }
  else if (d.quitar) { ticket.lineas.splice(d.quitar, 1); repintarTicket(); }
  else if (d.trimestre) { const f = datos.fijos[d.trimestre]; f.cada = f.cada === 3 ? 1 : 3; guardar(); reajustes(); }
  else if (d.sinfijo) { datos.fijos.splice(d.sinfijo, 1); guardar(); reajustes(); }
  else if (d.cat) hojaCategoria(d.cat);
  else if (d.id) hojaApunte(datos.months[mes].items.find(i => i.id === d.id));
  else if (d.accion) ACCIONES[d.accion](b);
});
$('#hoja').addEventListener('close', () => { if (!$('#hoja').open) ticket = null; });

// teclado del ordenador en la hoja de apuntar
document.addEventListener('keydown', e => {
  if (!$('#hoja').open || !$('.importe') || e.target.matches('input')) return;
  if (/^\d$/.test(e.key)) teclear(e.key);
  else if (e.key === ',' || e.key === '.') teclear(',');
  else if ('+×=*x'.includes(e.key) && e.key.length === 1) teclear(e.key === '*' || e.key === 'x' ? '×' : e.key);
  else if (e.key === '-') teclear('−');
  else if (e.key === 'Backspace') teclear('borrar');
  else if (e.key === 'Enter' && !e.target.matches('button, summary')) guardarApunte();
});

document.addEventListener('input', e => {
  const el = e.target;
  if (el.matches('.buscar')) { busca = el.value; return $('#dias').innerHTML = diaADia(datos.months[mes]); }
  if (!ticket) return;
  if (el.id === 'pegado') { if (el.value.includes('\n')) pegarTicket(el.value); }
  else if (el.dataset.t) ticket[el.dataset.t] = el.value;
  else if (el.dataset.l) ticket.lineas[el.closest('[data-n]').dataset.n][el.dataset.l] = el.value;
  else return;
  resumenTicket();
});

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.id === 'presu' || el.id === 'meta') {
    const c = centimos(el.value);
    const antes = el.id === 'meta' ? datos.meta : datos.months[mes].budget;
    if (c === null) { el.value = fmt(antes); return avisar('Eso no es un número'); }
    if (el.id === 'meta') datos.meta = c; else datos.months[mes].budget = c;
    guardar(); el.value = fmt(c); pintar(); avisar('Guardado');
  }
  if (el.dataset.campo) {
    const f = datos.fijos[el.closest('[data-f]').dataset.f], campo = el.dataset.campo;
    if (campo === 'name') f.name = el.value.trim() || f.name;
    if (campo === 'desde' && el.value) f.desde = el.value;
    if (campo === 'cents') {
      const c = el.value.trim() ? centimos(el.value) : 0;
      if (c === null) return avisar('Eso no es un número');
      f.cents = c;
    }
    guardar();
  }
  if (el.id === 'foto-ticket' && el.files[0]) { const a = el.files[0]; el.value = ''; nuevoTicket(a); }
  if (el.id === 'foto-captura' && el.files[0]) { const a = [...el.files]; el.value = ''; guardarCapturas(a); }
  if (el.dataset.fechadoc) { const lista = archivo(); lista.find(a => a.id === el.dataset.fechadoc).fecha = el.value; ponerArchivo(lista); pintar(); }
  if ((el.matches('[data-importar]') || el.id === 'excel') && el.files[0]) {
    const esExcel = el.id === 'excel';
    let d = null, extra = null;
    try {
      if (esExcel) d = await leerExcel(new Uint8Array(await el.files[0].arrayBuffer()));
      else {
        const { fotos, archivo: lista, aspecto, ...cuentas } = JSON.parse(await el.files[0].text());
        d = validar(cuentas); extra = { fotos, lista, aspecto };
      }
    } catch {}
    el.value = '';
    if (!d) return avisar(esExcel ? 'Ese Excel no es de Cuentas' : 'Ese archivo no es una copia de Cuentas');
    const pisa = Object.keys(d.months).filter(k => datos.months[k]?.items.some(i => i.cat !== 'fijos')).length;
    if (pisa && !confirm(`La copia sustituye ${pisa === 1 ? 'un mes que ya tienes' : `${pisa} meses que ya tienes`}. ¿Seguir?`)) return;
    // el Excel no lleva fotos: se conserva el enlace con las que ya había
    const conFoto = new Map(Object.values(datos.months).flatMap(m => m.items).filter(i => i.foto).map(i => [i.id, i.foto]));
    for (const i of Object.values(d.months).flatMap(m => m.items)) if (!i.foto && conFoto.has(i.id)) i.foto = conFoto.get(i.id);
    const fallos = extra ? await traerImagenes(extra.lista, extra.fotos) : 0;
    if (extra?.aspecto) ponerAspecto(extra.aspecto);
    Object.assign(datos.months, d.months);
    if (d.fijos) datos.fijos = d.fijos;
    if (d.plan) datos.plan = d.plan;
    if (d.aprendido) datos.aprendido = { ...datos.aprendido, ...d.aprendido };
    if (d.meta !== undefined) datos.meta = d.meta;
    preparar(); if ($('#hoja').open) cerrar(); mes = datos.months[esteMes()] ? esteMes() : conDatos().pop(); ir('inicio'); const n = Object.keys(d.months).length; avisar(fallos ? `Traído, pero ${fallos} imágenes no cupieron` : n === 1 ? 'Un mes actualizado' : `${n} meses actualizados`);
  }
});

ir('inicio');

/* ---------- vibración al tocar ---------- */
// iPhone: solo vibra cuando el dedo toca la etiqueta de un interruptor de verdad (desde iOS 26.5 un toque simulado no vale).
// La etiqueta, invisible, cubre el botón; el interruptor mide 1 px para que no frene el desplazamiento.
if (matchMedia('(pointer: coarse)').matches) {
  const BOTONES = '.color, .teclado button, .tipos button, .chip, .sentido button, .segmentos button, .acciones button, .subir button, .menu button, nav button, .principal:not(label), button.secundario, .redondo, .quitar, .peligro, .enlace, .pago, .reparto button';
  const poner = () => document.querySelectorAll(BOTONES).forEach(b => {
    if (b.querySelector(':scope > .toque')) return;
    const etiqueta = Object.assign(document.createElement('label'), { className: 'toque' });
    const s = Object.assign(document.createElement('input'), { type: 'checkbox', tabIndex: -1 });
    s.setAttribute('switch', '');
    s.addEventListener('click', e => e.stopPropagation()); // el botón ya recibe el toque de la etiqueta
    etiqueta.setAttribute('aria-hidden', 'true');
    etiqueta.append(s);
    b.append(etiqueta);
  });
  new MutationObserver(poner).observe(document.body, { childList: true, subtree: true });
  poner();
  document.addEventListener('click', e => { if (e.target.closest('button')) navigator.vibrate?.(8); }, true); // Android
}
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
