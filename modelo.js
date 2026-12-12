// Las cuentas: categorías, cálculos y fijos. Sin nada de pantalla. Importes siempre en céntimos.
// clave: [nombre, color, icono]
const CATS = {
  compras: ['Compras', 'var(--t1)', '<path class="f" d="M5.5 8.5h13l1 9.2a2.5 2.5 0 01-2.5 2.8H7a2.5 2.5 0 01-2.5-2.8z"/><path d="M8.5 11V7.5a3.5 3.5 0 017 0V11"/>'],
  caprichos: ['Antojos', 'var(--t2)', '<path class="f" d="M12 3.5a8.5 8.5 0 108.5 8.5 3.5 3.5 0 01-4-4 3.5 3.5 0 01-4.500-4.500z"/><path d="M8.5 10h.01M10 15.500h.01M15 14h.01"/>'],
  transporte: ['Transporte', 'var(--t3)', '<rect class="f" x="4.500" y="3.500" width="15" height="14.500" rx="4"/><path d="M4.500 11h15M8 18v2.500M16 18v2.500M8.500 14.500h.01M15.500 14.500h.01"/>'],
  restaurante: ['Restaurante', 'var(--t4)', '<path class="f" d="M17.500 3.500c-2.500 1-4 3.800-4 7.5 0 1.600 1 2.500 2.500 2.500h1.5z"/><path d="M17.500 13.500v7M7 3.500v17M4.500 3.500V8a2.500 2.500 0 005 0V3.500"/>'],
  fijos: ['Fijos', 'var(--t5)', '<rect class="f" x="4" y="5" width="16" height="15.500" rx="4.500"/><path d="M8.500 3v4M15.500 3v4M4.500 10h15M9 15l2 2 4-4"/>'],
  imprevistos: ['Imprevistos', 'var(--t6)', '<path class="f" d="M13.500 3L5.8 12.600c-.5.700 0 1.600.9 1.600H11l-.8 6.8 8-10c.5-.700 0-1.600-.9-1.600H13z"/>'],
  otros: ['Otros', 'var(--t7)', '<rect class="f" x="3.500" y="3.500" width="7" height="7" rx="2.500"/><rect x="13.500" y="3.500" width="7" height="7" rx="3.500"/><rect x="3.500" y="13.500" width="7" height="7" rx="3.500"/><rect class="f" x="13.500" y="13.500" width="7" height="7" rx="2.500"/>'],
  bizum: ['Bizum', 'var(--t3)', '<circle class="f" cx="12" cy="12" r="9"/><path d="M8 10h8l-2.500-2.500M16 14H8l2.500 2.500"/>'],
};
const SUBS = {
  compras: { carne: 'Carne y pescado', verdura: 'Verdura', fruta: 'Fruta', carbo: 'Carbohidratos', lacteos: 'Lácteos', comida: 'Otra comida', casa: 'Casa e higiene' },
  caprichos: { maqcomida: 'Máquina: comida', maqtonteria: 'Máquina: tonterías', maqbebida: 'Máquina: bebida', pasteleria: 'Pastelería', galletas: 'Galletas', super: 'Súper' },
  transporte: { bus: 'Bus', otro: 'Otro' },
  fijos: { cuota: 'Cuota', suscripcion: 'Suscripción', inversion: 'Inversión' },
  otros: { digital: 'Compra digital', salir: 'Salir con amigos', ropa: 'Ropa y deporte', estudios: 'Material de clase', otro: 'Otro' },
};
const MESES = 'Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ');
const DIAS_DE_CLASE = 175; // curso escolar, aproximado

const esBizum = i => i.bizum === true || i.cat === 'bizum';
const valor = i => esBizum(i) ? -i.cents : i.cents;
const sumar = lista => lista.reduce((s, i) => s + valor(i), 0);
const sumaDe = lista => lista.reduce((s, c) => s + c, 0);
// «60 € de Mercadona, de los cuales carne 6,75 + 3,93»: partes = { carne: [675, 393] }.
// Devuelve [[grupo, céntimos]]; lo no repartido queda en el detalle del apunte (o en '').
function reparto(i) {
  if (!i.partes) return [[i.sub ?? '', valor(i)]];
  const lista = Object.entries(i.partes).map(([s, c]) => [s, esBizum(i) ? -sumaDe(c) : sumaDe(c)]);
  const resto = valor(i) - sumaDe(lista.map(p => p[1]));
  return resto ? [...lista, [i.sub ?? '', resto]] : lista;
}

// Valida datos de fuera (copia importada o almacenamiento): devuelve null si no cuadran.
function validar(d) {
  const texto = v => typeof v === 'string';
  if (!d || d.v !== 1 || typeof d.months !== 'object') return null;
  for (const [k, m] of Object.entries(d.months)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(k) || !Number.isInteger(m.budget) || !Array.isArray(m.items)) return null;
    if (!m.items.every(i => Object.hasOwn(CATS, i.cat) && Number.isInteger(i.cents) && texto(i.id) && texto(i.name) && /^(\d{4}-\d\d-\d\d)?$/.test(i.date)
      && (i.sub === undefined || texto(i.sub)) && (i.foto === undefined || texto(i.foto)) && (i.comp === undefined || texto(i.comp))
      && (i.partes === undefined || (!!i.partes && Object.entries(i.partes).every(([s, c]) => Object.hasOwn(SUBS.compras, s) && Array.isArray(c) && c.every(Number.isInteger)))))) return null;
  }
  if (d.fijos !== undefined && !(Array.isArray(d.fijos) && d.fijos.every(f => texto(f.name) && Number.isInteger(f.cents) && (f.cada === 1 || f.cada === 3) && /^\d{4}-\d\d$/.test(f.desde)))) return null;
  if (d.meta !== undefined && !Number.isInteger(d.meta)) return null;
  if (d.plan !== undefined && !(Number.isInteger(d.plan?.mes) && Number.isInteger(d.plan.tres) && /^\d{4}-\d\d$/.test(d.plan.desde))) return null;
  return d;
}

// Completa lo que no tengan los datos antiguos: meta de colchón y lista de fijos.
function completar(d, hoy) {
  d.meta ??= 5000;
  d.inicio ??= hoy;
  const ultimo = Object.keys(d.months).sort().pop();
  if (!ultimo) return d;
  if (!d.fijos) {
    d.fijos = d.months[ultimo].items.filter(i => i.cat === 'fijos' && !esBizum(i)).map(i => {
      const trimestral = /3\s*meses|trimes/i.test(i.name);
      return { name: i.name || 'Fijo', cents: i.cents, cada: trimestral ? 3 : 1, desde: trimestral ? '2027-01' : ultimo, sub: i.sub };
    });
  }
  return d;
}

const distancia = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + +b.slice(5) - +a.slice(5);
const tocaEn = (f, mes) => f.cents > 0 && distancia(f.desde, mes) % f.cada === 0;

// Añade al mes los fijos que tocan y aún no están.
function ponerFijos(d, mes) {
  const items = d.months[mes].items;
  const faltan = (d.fijos ?? []).filter(f => tocaEn(f, mes) && !items.some(i => i.cat === 'fijos' && i.name === f.name));
  faltan.forEach(f => items.push({ id: crypto.randomUUID(), cat: 'fijos', sub: f.sub, cents: f.cents, name: f.name, date: '' }));
  return faltan.length;
}

// con plan: una cifra cada mes y otra mayor uno de cada tres
function presupuestoDe(d, mes) {
  const n = d.plan ? distancia(d.plan.desde, mes) : -1;
  return n < 0 ? undefined : n % 3 ? d.plan.mes : d.plan.tres;
}

function crearMes(d, mes) {
  const previo = d.months[Object.keys(d.months).filter(k => k < mes).sort().pop()];
  d.months[mes] = { budget: presupuestoDe(d, mes) ?? previo?.budget ?? 50000, items: [] };
  ponerFijos(d, mes);
}

// «fuera» no toca el presupuesto. «comp» es el nombre de algo que te devuelven: sale aparte y solo cuenta lo que te acaba costando.
function totales(m) {
  const por = Object.fromEntries(Object.keys(CATS).map(k => [k, 0]));
  const grupos = new Map();
  let guardado = 0, bizums = 0, gastado = 0, fuera = 0, aporte = 0, porPagar = 0;
  for (const i of m.items) {
    if (i.fuera) { if (!esBizum(i)) fuera += i.cents; continue; }
    if (esBizum(i)) bizums += i.cents; else gastado += i.cents;
    // un fijo sin día todavía no se ha pagado: va aparte y no cuenta como gastado
    if (!esBizum(i) && i.cat === 'fijos' && !i.date) { porPagar += i.cents; continue; }
    // el aporte de tu madre suma al dinero del mes; no es compensación de nada
    if (esBizum(i) && i.aporte) { aporte += i.cents; continue; }
    if (i.comp) {
      const g = grupos.get(i.comp) ?? grupos.set(i.comp, { nombre: i.comp, pagado: 0, devuelto: 0, cuesta: 0, items: [] }).get(i.comp);
      if (esBizum(i)) g.devuelto += i.cents; else g.pagado += i.cents;
      g.cuesta += valor(i); g.items.push(i);
    }
    else if (i.sub === 'inversion') { guardado += valor(i); por[i.cat] += valor(i); } // es dinero que sale: cuenta como fijo
    else por[i.cat] += i.cat === 'bizum' ? i.cents : valor(i);
  }
  return { por, guardado, bizums, gastado, fuera, aporte, porPagar, comp: [...grupos.values()], queda: m.budget - gastado + bizums };
}

// Tope de hoy: lo que queda (menos el colchón) entre los días que faltan de mes. Lo que no gastas se reparte solo.
function topeHoy(m, meta, hoy) {
  const dias = new Date(+hoy.slice(0, 4), +hoy.slice(5, 7), 0).getDate() - +hoy.slice(8) + 1;
  // lo que te devuelven hoy no es para gastarlo hoy: se reparte entre los días que faltan
  const deHoy = Math.max(0, sumar(m.items.filter(i => i.date === hoy && i.cat !== 'fijos' && !i.fuera)));
  const alDia = Math.max(0, Math.floor((totales(m).queda + deHoy - meta) / dias));
  return { alDia, dias, hoy: alDia - deHoy };
}

// Días seguidos sin apuntar un antojo.
function racha(d, hoy) {
  const fechas = Object.values(d.months).flatMap(m => m.items.filter(i => i.cat === 'caprichos' && !esBizum(i) && i.date).map(i => i.date));
  const desde = fechas.sort().pop() ?? d.inicio ?? hoy;
  return Math.max(0, Math.round((Date.parse(hoy) - Date.parse(desde)) / 864e5));
}

if (typeof module !== 'undefined') module.exports = { CATS, SUBS, MESES, reparto, validar, completar, ponerFijos, presupuestoDe, crearMes, totales, topeHoy, racha };
