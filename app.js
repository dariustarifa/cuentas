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
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const nombreMes = k => MESES[+k.slice(5) - 1].toLowerCase();
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const icono = k => `<span class="ico" style="--c:${CATS[k][1]}">${svg(CATS[k][2])}</span>`;
const X = '<button class="redondo" data-accion="cerrar" aria-label="Cerrar">' + svg('<path d="M6 6l12 12M18 6L6 18"/>') + '</button>';
const cabecera = t => `<div class="cab"><h2 id="hoja-titulo">${t}</h2>${X}</div>`;
const CAMARA = '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.2"/>';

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
let visto = { queda: 0, nivel: 0 }; // lo último que se vio, para animar desde ahí

/* ---------- pantallas ---------- */
const OLA = '<svg class="ola" viewBox="0 0 400 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10Q50-4 100 10T200 10T300 10T400 10V20H0Z"/></svg>';

function frenos(m) {
  const t = totales(m);
  const salvo = Math.max(0, Math.min(t.queda, datos.meta));
  const hucha = `<article class="freno vidrio hucha" style="--lleno:${datos.meta ? salvo / datos.meta * 100 : 0}%"><span class="voz">Colchón</span><strong class="num">${redondo(salvo)}</strong><small>de ${redondo(datos.meta)} a salvo</small></article>`;
  if (mes !== esteMes()) {
    return `<div class="frenos"><article class="freno oscuro"><span class="voz">Antojos</span><strong class="num">${redondo(t.por.caprichos)}</strong><small>en ${nombreMes(mes)}</small></article>${hucha}</div>`;
  }
  const tope = topeHoy(m, datos.meta, hoy());
  const dias = racha(datos, hoy());
  return `<div class="frenos">
    <article class="freno vidrio ancho"><span><span class="voz">${tope.hoy > 0 ? 'Hoy puedes gastar' : 'Hoy, mejor nada'}</span><small>${tope.hoy >= 0 ? `Lo que no gastes se suma a mañana` : `Vas ${eur(-tope.hoy)} por delante`}</small></span><strong class="num${tope.hoy <= 0 ? ' mal' : ''}">${eur(Math.max(0, tope.hoy))}</strong></article>
    <article class="freno oscuro"><span class="voz">Sin antojos</span><strong class="num">${dias}</strong><small>${dias === 1 ? 'día seguido' : 'días seguidos'}</small></article>
    ${hucha}
  </div>`;
}

function vistaInicio(m) {
  const t = totales(m);
  return `<button class="deposito vidrio" data-tab="gastos" aria-label="${t.queda < 0 ? 'Te has pasado' : 'Te quedan'} ${eur(Math.abs(t.queda))}. Ver en qué se ha ido">
      <span class="liquido">${OLA}${OLA.replace('"ola"', '"ola dos"')}</span>
      <span class="texto">
        <span class="voz">${t.queda < 0 ? 'Te has pasado' : 'Te quedan'}</span>
        <strong class="cifra num${t.queda < 0 ? ' mal' : ''}"></strong>
        <span class="pie">de ${eur(m.budget)}</span>
      </span>
    </button>
    ${frenos(m)}
    <div class="acciones">
      <label><span class="negro">${svg(CAMARA)}</span>Ticket<input type="file" accept="image/*" data-ticket class="oculto"></label>
      <button data-accion="bizum"><span class="vidrio">${svg(CATS.bizum[2])}</span>Bizum</button>
      <button data-accion="excel"><span class="vidrio">${svg('<path d="M5 4h14v16H5zM5 10h14M5 15h14M11 4v16"/>')}</span>Excel</button>
      <button data-accion="ajustes"><span class="vidrio">${svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.4"/><circle cx="8" cy="17" r="2.4"/>')}</span>Ajustes</button>
    </div>`;
}

const filaBarra = (attr, ico, nombre, cantidad, mayor) => `<li><button class="fila vidrio" ${attr}>${ico}<span><b>${nombre}</b><span class="barra"><i style="--w:${Math.max(0, cantidad) / mayor * 100}%"></i></span></span><span class="num">${eur(cantidad)}</span></button></li>`;

function vistaGastos(m) {
  const t = totales(m);
  const cats = Object.keys(CATS).filter(k => k !== 'bizum' && t.por[k]).sort((a, b) => t.por[b] - t.por[a]);
  const mayor = Math.max(1, ...cats.map(k => t.por[k]));
  const casa = sumar(m.items.filter(i => i.cat === 'compras' && i.sub === 'casa'));
  const comida = t.por.compras - casa;
  return `<div class="titulo"><h2>En qué se ha ido</h2></div>
    <div class="versus vidrio"><span><small>Compra de comida</small><b class="num">${eur(comida)}</b></span><span><small>Antojos</small><b class="num rosa">${eur(t.por.caprichos)}</b></span></div>
    <ul class="lista">${cats.map(k => filaBarra(`data-cat="${k}"`, icono(k), CATS[k][0], t.por[k], mayor)).join('') || '<li class="voz">Todavía no has gastado nada.</li>'}
    ${t.por.bizum ? filaBarra('data-cat="bizum"', icono('bizum'), 'Bizums sin categoría', t.por.bizum, mayor) : ''}</ul>
    ${t.guardado ? `<p class="nota voz">Además has invertido ${eur(t.guardado)}. Eso no es gasto.</p>` : ''}
    ${t.bizums ? `<p class="nota voz">Te han devuelto ${eur(t.bizums)} en Bizums.</p>` : ''}
    ${m.items.length ? '<button class="enlace centro" data-accion="todos">ver todos los apuntes</button>' : ''}`;
}

function vistaVacia() {
  return `<section class="vacio vidrio">
    <h2>Empezamos ${nombreMes(mes)}</h2>
    <p class="voz">${conDatos().length ? 'Con tus gastos fijos ya puestos.' : 'De cero, o con tu copia.'}</p>
    <button class="principal" data-accion="empezar">Empezar</button>
    <label class="secundario">Traer mi copia<input type="file" accept=".json,application/json" data-importar class="oculto"></label>
  </section>`;
}

function pintar(entrada) {
  const m = datos.months[mes];
  $('#mes').textContent = MESES[+mes.slice(5) - 1];
  $('#anio').textContent = mes.slice(2, 4);
  $('#vista').innerHTML = !m ? vistaVacia() : tab === 'inicio' ? vistaInicio(m) : vistaGastos(m);
  $('nav').dataset.en = tab;
  document.querySelectorAll('nav [data-tab]').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (entrada) entrar();
  if (m && tab === 'inicio') llenar(m);
}

// Las piezas suben una detrás de otra al cambiar de pantalla o de mes.
function entrar() {
  if (quieto()) return;
  const muelle = getComputedStyle(document.documentElement).getPropertyValue('--muelle');
  document.querySelectorAll('.deposito, .freno, .acciones > *, .titulo, .versus, .lista li, .vacio').forEach((el, n) =>
    el.animate([{ opacity: 0, translate: '0 34px' }, { opacity: 1, translate: '0 0' }], { duration: 700, delay: Math.min(n, 10) * 45, easing: muelle, fill: 'backwards' }));
  document.querySelectorAll('.barra i').forEach((el, n) =>
    el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 900, delay: 150 + n * 70, easing: muelle, fill: 'backwards' }));
}

// El gesto de la app: el líquido sube o baja hasta lo que queda y la cifra cuenta a la vez.
let raf;
function llenar(m) {
  cancelAnimationFrame(raf);
  const { queda } = totales(m);
  const parte = m.budget ? Math.max(0, Math.min(1, queda / m.budget)) : 0;
  const nivel = queda > 0 ? 9 + parte * 83 : 0; // % de la tarjeta; siempre se ve algo si queda dinero
  const desde = visto;
  visto = { queda, nivel };
  const liquido = $('.liquido'), cifra = $('.cifra');
  const poner = (c, n) => {
    const [e, d] = fmt(Math.abs(c)).split(',');
    cifra.innerHTML = `${e}<small>,${d} €</small>`;
    liquido.style.setProperty('--nivel', `${n}%`);
  };
  if (quieto()) return poner(queda, nivel);
  poner(desde.queda, desde.nivel);
  const t0 = performance.now();
  const paso = t => {
    const p = Math.min(1, Math.max(0, (t - t0) / 1300));
    const suave = 1 - (1 - p) ** 4;
    const rebote = 1 - Math.exp(-6 * p) * Math.cos(9 * p);
    poner(Math.round(desde.queda + (queda - desde.queda) * suave), desde.nivel + (nivel - desde.nivel) * (p === 1 ? 1 : rebote));
    if (p < 1) raf = requestAnimationFrame(paso);
  };
  raf = requestAnimationFrame(paso);
}

/* ---------- hojas ---------- */
function abrir(html) {
  const h = $('#hoja');
  h.innerHTML = html;
  if (!h.open) h.showModal();
  h.scrollTop = 0;
}
const cerrar = () => $('#hoja').close();

const nombreSub = i => SUBS[i.cat]?.[i.sub] ?? '';
const recientes = lista => lista.slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
const fechaCorta = f => f ? `${+f.slice(8)} de ${MESES[+f.slice(5, 7) - 1].toLowerCase()}` : '';
const fila = i => {
  const titulo = i.name || nombreSub(i) || CATS[i.cat][0];
  const sub = [esBizum(i) ? 'Bizum' : '', titulo !== CATS[i.cat][0] ? CATS[i.cat][0] : '', i.name ? nombreSub(i) : '', fechaCorta(i.date)].filter((v, n, a) => v && v !== titulo && a.indexOf(v) === n).join(' · ');
  return `<li><button class="fila vidrio" data-id="${esc(i.id)}">${icono(esBizum(i) ? 'bizum' : i.cat)}<span><b>${esc(titulo)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="num">${esBizum(i) ? '+' : ''}${eur(i.cents)}</span></button></li>`;
};

function hojaLista(titulo, lista) {
  abrir(`${cabecera(titulo)}<ul class="lista">${recientes(lista).map(fila).join('')}</ul>`);
}

function hojaCategoria(k) {
  const lista = datos.months[mes].items.filter(i => k === 'bizum' ? i.cat === 'bizum' : i.cat === k);
  const grupos = Object.entries(SUBS[k] ?? {}).map(([s, n]) => [n, sumar(lista.filter(i => i.sub === s))]).filter(g => g[1]);
  const sin = sumar(lista.filter(i => !SUBS[k]?.[i.sub]));
  if (grupos.length && sin) grupos.push(['Sin detallar', sin]);
  const mayor = Math.max(1, ...grupos.map(g => g[1]));
  abrir(`${cabecera(CATS[k][0])}
    ${grupos.length ? `<ul class="reparto">${grupos.sort((a, b) => b[1] - a[1]).map(([n, v]) => `<li><span>${n}</span><b class="num">${eur(v)}</b><span class="barra"><i style="--w:${Math.max(0, v) / mayor * 100}%"></i></span></li>`).join('')}</ul>` : ''}
    <ul class="lista">${recientes(lista).map(fila).join('')}</ul>`);
}

/* ---------- apuntar ---------- */
function hojaApunte(item, cat) {
  if (!datos.months[mes]) return avisar('Primero empieza el mes');
  const bizum = item ? esBizum(item) : cat === 'bizum';
  apunte = {
    item,
    cat: bizum ? 'bizum' : item?.cat ?? cat ?? 'caprichos',
    sub: item?.sub ?? '',
    de: item?.bizum ? item.cat : '', // de qué era el Bizum
    texto: item ? enCampo(item.cents) : '',
  };
  const fecha = item ? item.date : (mes === esteMes() ? hoy() : '');
  abrir(`${cabecera(item ? 'Cambiar' : bizum ? 'Te han enviado' : 'Has gastado')}
    <output class="importe num" aria-live="polite"></output>
    <div class="tipos" role="group" aria-label="Tipo">${Object.keys(CATS).map(k => `<button data-tipo="${k}">${icono(k)}${CATS[k][0]}</button>`).join('')}</div>
    <div class="subs"></div>
    <p class="renuncia" hidden></p>
    <div class="teclado">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0'].map(n => `<button data-tecla="${n}">${n}</button>`).join('')}<button data-tecla="borrar" aria-label="Borrar cifra">${svg('<path d="M9 6h11v12H9l-6-6zM12 9.500l5 5M17 9.500l-5 5"/>')}</button></div>
    <details class="extra"><summary>añadir nota o cambiar día</summary>
      <label class="campo">Nota <input id="nota" maxlength="60" autocomplete="off" value="${esc(item?.name ?? '')}"></label>
      <label class="campo">Día <input id="dia" type="date" value="${fecha}"></label>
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
  const o = $('.importe');
  o.innerHTML = `${apunte.texto || '0'}<small>€</small>`;
  o.classList.toggle('cero', !apunte.texto);
  document.querySelectorAll('[data-tipo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tipo === apunte.cat));
  const bizum = apunte.cat === 'bizum';
  const opciones = bizum ? Object.entries(CATS).filter(([k]) => k !== 'bizum').map(([k, v]) => [k, v[0]]) : Object.entries(SUBS[apunte.cat] ?? {});
  const elegida = bizum ? apunte.de : apunte.sub;
  const caja = $('.subs'), corrido = caja.scrollLeft;
  caja.innerHTML = opciones.length ? `${bizum ? '<span class="voz">¿De qué era?</span>' : ''}${opciones.map(([k, n]) => `<button class="chip" data-sub="${k}" aria-pressed="${k === elegida}">${n}</button>`).join('')}` : '';
  caja.scrollLeft = corrido;
  const cents = centimos(apunte.texto);
  const aviso = $('.renuncia');
  aviso.hidden = !(apunte.cat === 'caprichos' && cents);
  if (!aviso.hidden) aviso.innerHTML = renuncia(cents);
  $('[data-accion=guardar]').textContent = bizum ? 'Guardar Bizum' : `Guardar en ${CATS[apunte.cat][0]}`;
}

function teclear(k) {
  let t = apunte.texto;
  if (k === 'borrar') t = t.slice(0, -1);
  else if (k === ',') t = t.includes(',') ? t : (t || '0') + ',';
  else if (/^\d{0,6}(,\d{0,1})?$/.test(t)) t = t === '0' ? k : t + k;
  apunte.texto = t;
  refrescarApunte();
}

function guardarApunte() {
  const cents = centimos(apunte.texto);
  if (!cents) return avisar('Escribe cuánto');
  const bizum = apunte.cat === 'bizum';
  const { item } = apunte;
  if (bizum && !apunte.de && !(item && item.cat === 'bizum')) return avisar('Elige de qué era el Bizum');
  const nuevo = { id: item?.id ?? crypto.randomUUID(), cat: bizum ? apunte.de || 'bizum' : apunte.cat, cents, name: $('#nota').value.trim(), date: $('#dia').value };
  if (bizum) nuevo.bizum = true;
  else if (SUBS[nuevo.cat]?.[apunte.sub]) nuevo.sub = apunte.sub;
  if (item?.foto) nuevo.foto = item.foto;
  const destino = nuevo.date ? nuevo.date.slice(0, 7) : mes; // si el día es de otro mes, va a ese mes
  if (!datos.months[destino]) datos.months[destino] = { budget: datos.months[mes].budget, items: [] };
  const lista = datos.months[destino].items;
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
    ticket.lineas.push(...leido.lineas.map(l => ({ nombre: l.nombre, importe: enCampo(l.cents), grupo: l.grupo === 'antojo' ? 'comida' : l.grupo, antojo: l.grupo === 'antojo' })));
    ticket.estado = leido.lineas.length ? 'Repasa y toca «Antojo» donde toque' : 'No he podido leer las líneas. Escribe el total y añade los antojos';
  } catch {
    if (ticket !== este) return;
    ticket.estado = 'Sin conexión para leerlo. Escribe el total y añade los antojos';
  }
  if ($('.estado') && $('#hoja').open) pintarTicket();
}

function pintarTicket() {
  abrir(`${cabecera('Tu ticket')}
    <div class="cabticket"><img src="${ticket.url}" alt="Foto del ticket"><p class="estado voz" role="status">${ticket.estado}</p></div>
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
  if (!datos.months[destino]) datos.months[destino] = { budget: datos.months[mes].budget, items: [] };
  datos.months[destino].items.push(...nuevos);
  guardar();
  ticket = null; cerrar(); URL.revokeObjectURL(url);
  mes = destino; tab = 'inicio'; scrollTo(0, 0); pintar();
  avisar(c.antojos ? `Guardado. ${eur(c.antojos)} eran antojos` : 'Guardado. Ni un antojo');
  try { await guardarFoto(foto, blob); } catch { avisar('Apuntado, pero la foto no se pudo guardar'); }
}

async function verFoto(id) {
  let blob;
  try { blob = await sacarFoto(id); } catch {}
  if (!blob) return avisar('La foto no está en este dispositivo');
  const url = URL.createObjectURL(blob);
  abrir(`${cabecera('Tu ticket')}<img class="foto" src="${url}" alt="Foto del ticket">`);
  $('.foto').onload = () => URL.revokeObjectURL(url);
}

/* ---------- ajustes ---------- */
function hojaAjustes() {
  const m = datos.months[mes];
  const cantidad = (id, titulo, v) => `<section><label for="${id}"><h2>${titulo}</h2></label><div class="presu"><input id="${id}" inputmode="decimal" value="${fmt(v)}"><b>€</b></div></section>`;
  abrir(`${cabecera('Ajustes')}
    ${m ? cantidad('presu', `Presupuesto de ${nombreMes(mes)}`, m.budget) : ''}
    ${cantidad('meta', 'Colchón de cada mes', datos.meta)}
    <section><h2>Tus fijos</h2><p>Se apuntan solos al empezar cada mes. Los trimestrales, cada tres.</p>
      <ul class="fijos">${(datos.fijos ?? []).map((f, n) => `<li data-f="${n}">
        <input data-campo="name" aria-label="Nombre" value="${esc(f.name)}" maxlength="40">
        <input data-campo="cents" aria-label="Importe" inputmode="decimal" placeholder="cuánto" value="${f.cents ? enCampo(f.cents) : ''}">
        <button class="chip" data-trimestre="${n}" aria-pressed="${f.cada === 3}">Cada 3 meses</button>
        <button class="quitar" data-sinfijo="${n}" aria-label="Quitar ${esc(f.name)}">${svg('<path d="M6 6l12 12M18 6L6 18"/>')}</button>
        ${f.cada === 3 ? `<label class="campo">Toca en <input data-campo="desde" type="month" value="${f.desde}"></label>` : ''}
      </li>`).join('')}</ul>
      <div class="botones"><button class="secundario" data-accion="nuevofijo">Añadir fijo</button>${m ? `<button class="secundario" data-accion="fijosya">Apuntar los que faltan en ${nombreMes(mes)}</button>` : ''}</div>
    </section>
    <section><h2>Copia de seguridad</h2><p>Tus cuentas se guardan solo en este dispositivo. La copia no lleva las fotos.</p><div class="botones">
      <button class="principal" data-accion="copia">Guardar copia</button>
      <label class="secundario">Traer copia<input type="file" accept=".json,application/json" data-importar class="oculto"></label>
    </div></section>`);
}
// repinta ajustes sin perder el sitio
function reajustes() { const y = $('#hoja').scrollTop; hojaAjustes(); $('#hoja').scrollTop = y; }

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

/* ---------- eventos ---------- */
const ACCIONES = {
  cerrar,
  guardar: guardarApunte,
  bizum: () => hojaApunte(null, 'bizum'),
  ajustes: hojaAjustes,
  todos: () => hojaLista('Todo el mes', datos.months[mes].items),
  excel: () => {
    entregar(crearExcel(datos), `cuentas-${hoy()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    avisar('Creando tu Excel');
  },
  copia: () => entregar(JSON.stringify(datos), `cuentas-${hoy()}.json`, 'application/json'),
  empezar: () => { crearMes(datos, mes); guardar(); tab = 'inicio'; pintar(true); },
  verfoto: () => verFoto(apunte.item.foto),
  linea: () => { ticket.lineas.push({ nombre: '', importe: '', grupo: 'comida', antojo: false }); repintarTicket(); },
  antojo: () => { ticket.lineas.push({ nombre: '', importe: '', grupo: 'comida', antojo: true }); repintarTicket(); },
  guardarticket: guardarTicket,
  nuevofijo: () => { (datos.fijos ??= []).push({ name: 'Nuevo fijo', cents: 0, cada: 1, desde: esteMes(), sub: 'cuota' }); guardar(); reajustes(); },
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
  if (e.target === $('#hoja')) return ticket ? null : cerrar(); // un ticket a medias no se cierra sin querer
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (b.id === 'mas') hojaApunte(null);
  else if (d.tab) { if (d.tab !== tab) { tab = d.tab; visto = { queda: 0, nivel: 0 }; scrollTo(0, 0); pintar(true); } }
  else if (d.mes) {
    mes = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5) - 1 + +d.mes, 1)).toISOString().slice(0, 7);
    pintar(true);
  }
  else if (d.tecla) teclear(d.tecla);
  else if (d.tipo) { if (d.tipo !== apunte.cat) apunte.sub = ''; apunte.cat = d.tipo; refrescarApunte(); }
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
  else if (e.key === 'Backspace') teclear('borrar');
  else if (e.key === 'Enter' && !e.target.matches('button, summary')) guardarApunte();
});

document.addEventListener('input', e => {
  const el = e.target;
  if (!ticket) return;
  if (el.dataset.t) ticket[el.dataset.t] = el.value;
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
  if (el.matches('[data-ticket]') && el.files[0]) { const a = el.files[0]; el.value = ''; nuevoTicket(a); }
  if (el.matches('[data-importar]') && el.files[0]) {
    let d = null;
    try { d = validar(JSON.parse(await el.files[0].text())); } catch {}
    el.value = '';
    if (!d) return avisar('Ese archivo no es una copia de Cuentas');
    const pisa = Object.keys(d.months).filter(k => datos.months[k]?.items.some(i => i.cat !== 'fijos')).length;
    if (pisa && !confirm(`La copia sustituye ${pisa === 1 ? 'un mes que ya tienes' : `${pisa} meses que ya tienes`}. ¿Seguir?`)) return;
    Object.assign(datos.months, d.months);
    if (d.fijos) datos.fijos = d.fijos;
    if (d.meta !== undefined) datos.meta = d.meta;
    preparar(); cerrar(); mes = datos.months[esteMes()] ? esteMes() : conDatos().pop(); tab = 'inicio'; pintar(true); avisar('Cuentas traídas');
  }
});

pintar(true);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
