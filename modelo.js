// Las cuentas: categorías, cálculos y fijos. Sin nada de pantalla. Importes siempre en céntimos.
// clave: [nombre, color, icono]
const CATS = {
  compras: ['Compras', '#ffcf4a', '<path d="M5 8h14l-1 12H6zM9 8a3 3 0 016 0"/>'],
  caprichos: ['Antojos', '#ffb3d1', '<path d="M12 4l2.4 5 5.6.7-4 3.9 1 5.4-5-2.7-5 2.7 1-5.4-4-3.9 5.6-.7z"/>'],
  transporte: ['Transporte', '#9fd2ff', '<path d="M6 16V6a2 2 0 012-2h8a2 2 0 012 2v10zM6 11h12M8 19v-3M16 19v-3"/>'],
  restaurante: ['Restaurante', '#bfe58a', '<path d="M7 3v8M4.500 3v5a2.5 2.5 0 005 0V3M7 11v10M17 3c-3 2-3 9 0 10v8"/>'],
  fijos: ['Fijos', '#cfc7ff', '<path d="M4 11l8-7 8 7M6 10v10h12V10"/>'],
  imprevistos: ['Imprevistos', '#ff9a85', '<path d="M13 3L5 14h6l-1 7 9-12h-6z"/>'],
  otros: ['Otros', '#ffffff', '<path d="M6 12h.01M12 12h.01M18 12h.01"/>'],
  bizum: ['Bizum', '#8fe3b0', '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>'],
};
const SUBS = {
  compras: { carne: 'Carne y pescado', verdura: 'Verdura', fruta: 'Fruta', carbo: 'Carbohidratos', lacteos: 'Lácteos', comida: 'Otra comida', casa: 'Casa e higiene' },
  caprichos: { maqcomida: 'Máquina: comida', maqtonteria: 'Máquina: tonterías', maqbebida: 'Máquina: bebida', pasteleria: 'Pastelería', galletas: 'Galletas', super: 'Súper' },
  transporte: { bus: 'Bus', otro: 'Otro' },
  fijos: { cuota: 'Cuota', suscripcion: 'Suscripción', inversion: 'Inversión' },
  otros: { digital: 'Compra digital', salir: 'Salir con amigos', otro: 'Otro' },
};
const MESES = 'Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ');
const DIAS_DE_CLASE = 175; // curso escolar, aproximado

const esBizum = i => i.bizum === true || i.cat === 'bizum';
const valor = i => esBizum(i) ? -i.cents : i.cents;
const sumar = lista => lista.reduce((s, i) => s + valor(i), 0);

// Valida datos de fuera (copia importada o almacenamiento): devuelve null si no cuadran.
function validar(d) {
  const texto = v => typeof v === 'string';
  if (!d || d.v !== 1 || typeof d.months !== 'object') return null;
  for (const [k, m] of Object.entries(d.months)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(k) || !Number.isInteger(m.budget) || !Array.isArray(m.items)) return null;
    if (!m.items.every(i => Object.hasOwn(CATS, i.cat) && Number.isInteger(i.cents) && texto(i.id) && texto(i.name) && /^(\d{4}-\d\d-\d\d)?$/.test(i.date)
      && (i.sub === undefined || texto(i.sub)) && (i.foto === undefined || texto(i.foto)))) return null;
  }
  if (d.fijos !== undefined && !(Array.isArray(d.fijos) && d.fijos.every(f => texto(f.name) && Number.isInteger(f.cents) && (f.cada === 1 || f.cada === 3) && /^\d{4}-\d\d$/.test(f.desde)))) return null;
  if (d.meta !== undefined && !Number.isInteger(d.meta)) return null;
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

function crearMes(d, mes) {
  const previo = d.months[Object.keys(d.months).filter(k => k < mes).sort().pop()];
  d.months[mes] = { budget: previo?.budget ?? 50000, items: [] };
  ponerFijos(d, mes);
}

function totales(m) {
  const por = Object.fromEntries(Object.keys(CATS).map(k => [k, 0]));
  let guardado = 0, bizums = 0, gastado = 0;
  for (const i of m.items) {
    if (esBizum(i)) bizums += i.cents; else gastado += i.cents;
    if (i.sub === 'inversion') guardado += valor(i);
    else por[i.cat] += i.cat === 'bizum' ? i.cents : valor(i);
  }
  return { por, guardado, bizums, gastado, queda: m.budget - gastado + bizums };
}

// Tope de hoy: lo que queda (menos el colchón) entre los días que faltan de mes. Lo que no gastas se reparte solo.
function topeHoy(m, meta, hoy) {
  const dias = new Date(+hoy.slice(0, 4), +hoy.slice(5, 7), 0).getDate() - +hoy.slice(8) + 1;
  // lo que te devuelven hoy no es para gastarlo hoy: se reparte entre los días que faltan
  const deHoy = Math.max(0, sumar(m.items.filter(i => i.date === hoy && i.cat !== 'fijos')));
  const alDia = Math.max(0, Math.floor((totales(m).queda + deHoy - meta) / dias));
  return { alDia, dias, hoy: alDia - deHoy };
}

// Días seguidos sin apuntar un antojo.
function racha(d, hoy) {
  const fechas = Object.values(d.months).flatMap(m => m.items.filter(i => i.cat === 'caprichos' && !esBizum(i) && i.date).map(i => i.date));
  const desde = fechas.sort().pop() ?? d.inicio ?? hoy;
  return Math.max(0, Math.round((Date.parse(hoy) - Date.parse(desde)) / 864e5));
}

if (typeof module !== 'undefined') module.exports = { CATS, SUBS, validar, completar, ponerFijos, crearMes, totales, topeHoy, racha };
