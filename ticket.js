// Lectura de tickets: la foto se lee en el propio móvil (Tesseract, gratis) y no se sube a ningún sitio.
// El orden importa: «patatas fritas» es antojo antes que «patata» carbohidrato.
const PALABRAS = [
  ['antojo', /chocolat|galleta|cookie|gominola|chuche|caramelo|regaliz|patatas? fritas?|chips|doritos|cheetos|ruffles|pringles|\bpipas|snack|refresco|coca.?cola|fanta|sprite|aquarius|monster|red ?bull|energet|helado|donut|bollo|berlina|croissant|napolitana|palmera|muffin|magdalena|tarta|pastel|kinder|oreo|nutella/],
  ['casa', /papel h|higien|\bgel\b|champu|deterg|lejia|jabon|dentif|pasta dent|cepillo|desodor|bolsa|estropajo|suaviz|limpia|fregasuelo|servilleta|panuelo|compresa|maquinilla|rollo cocina/],
  ['lacteos', /\bleche\b|yogu|queso|mantequilla|\bnata\b|kefir|skyr|cuajada|mozzarella|batido prot/],
  ['carne', /pollo|ternera|cerdo|pavo|jamon|\blomo|carne|hamburg|salchich|chorizo|fuet|bacon|atun|salmon|merluza|pescado|gamba|\bhuevo/],
  ['fruta', /platano|banana|manzana|naranja|\bpera|fresa|\buva|kiwi|melon|sandia|limon|mandarina|aguacate|melocoton|pina|arandano|fruta/],
  ['verdura', /lechuga|tomate|cebolla|zanahoria|pimiento|calabac|brocoli|espinaca|ensalada|pepino|\bajo|champi|judia|verdura|canonigo|coliflor|berenjena/],
  ['carbo', /\bpan\b|barra|baguet|\bmolde|arroz|pasta|macarron|espagueti|fideo|patata|avena|cereal|harina|lenteja|garbanzo|alubia|tortita|\bwrap/],
];

const sinTildes = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const clasificar = nombre => PALABRAS.find(([, r]) => r.test(sinTildes(nombre)))?.[0] ?? 'comida';

// Memoria propia: lo que corriges una vez se aplica la siguiente, aunque el lector se equivoque en alguna letra.
const clave = s => sinTildes(s).replace(/[^a-z0-9]/g, '');
const parejas = s => Array.from({ length: Math.max(0, s.length - 1) }, (_, n) => s.slice(n, n + 2));
function parecido(a, b) {
  const x = parejas(a), y = parejas(b);
  if (!x.length || !y.length) return +(a === b);
  const quedan = [...y];
  const iguales = x.filter(p => { const n = quedan.indexOf(p); return n >= 0 && quedan.splice(n, 1); }).length;
  return 2 * iguales / (x.length + y.length);
}
function recordar(memoria, nombre) {
  const k = clave(nombre);
  let mejor = null, nota = .8; // por debajo de esto ya es otro producto
  for (const [otra, dato] of Object.entries(memoria ?? {})) {
    const p = otra === k ? 1 : parecido(k, otra);
    if (p >= nota) { mejor = dato; nota = p; }
  }
  return mejor;
}

// El iPhone, al copiar el texto de un ticket, suele dar primero todos los nombres y luego todos los precios.
const SOLO_PRECIO = /^(\d{1,4}[.,]\d{2})\s*€?\s*[a-e*]?$/i;
function porColumnas(texto) {
  const filas = texto.split('\n').map(f => f.trim()).filter(Boolean);
  const primero = filas.findIndex((f, n) => SOLO_PRECIO.test(f) && SOLO_PRECIO.test(filas[n + 1] ?? ''));
  if (primero < 0) return null;
  const precios = [];
  for (let n = primero; n < filas.length && SOLO_PRECIO.test(filas[n]); n++) precios.push(aCentimos(filas[n].match(SOLO_PRECIO)[1]));
  const nombres = filas.slice(0, primero).filter(f => /[a-záéíóúñ]{3}/i.test(f) && !/total|\biva\b|importe|descripci/i.test(f));
  let total = null;
  const suma = precios.slice(0, -1).reduce((s, c) => s + c, 0);
  if (precios.length > 2 && precios.at(-1) === suma) total = precios.pop();
  const n = Math.min(precios.length, nombres.length);
  return { total, lineas: nombres.slice(-n).map((x, i) => { const nombre = x.replace(/^\d{1,2}\s+/, '').slice(0, 60); return { nombre, cents: precios[i], grupo: clasificar(nombre) }; }) };
}

// Del texto leído saca las líneas «nombre ... precio» y el total.
const aCentimos = p => Math.round(Number(p.replace(/\s/g, '').replace(',', '.')) * 100);
function leerLineas(texto) {
  let total = null, suelto = ''; // suelto: un nombre sin precio (la fruta al peso lo trae en la línea siguiente)
  const lineas = [];
  for (const cruda of texto.split('\n')) {
    if (!cruda.trim()) continue; // el lector mete líneas en blanco entre el nombre y el peso
    // el lector confunde O con 0 y l con 1 dentro de los precios
    const t = cruda.trim().replace(/(?<=\d[.,]\s?\d?)[oO]/g, '0').replace(/(?<=\d[.,]\s?\d?)[lI|]/g, '1').replace(/[oO](?=[.,]\d\d)/g, '0');
    const m = t.match(/^(.*?)[\s.:]+(-?\d{1,4}\s?[.,]\s?\d{2})\s*(?:€|eur)?\s*[a-e*]?$/i);
    if (!m) { suelto = /[a-záéíóúñ]{3}/i.test(t) ? t : ''; continue; }
    const cents = aCentimos(m[2]);
    const plano = sinTildes(m[1]);
    if (/\bt[o0]ta[l1]\b/.test(plano) && !/sub|iva|ahorr|descuento/.test(plano)) { total = cents; break; } // debajo del total ya solo hay pagos e IVA
    if (/total|\biva\b|tarjeta|efectivo|cambio|entreg|\bbase\b|cuota|importe|ahorr|descuento|visa|mastercard/.test(plano)) continue;
    const alPeso = /\bkg\b/.test(plano);
    const nombre = (alPeso && suelto ? suelto : m[1])
      .replace(/^[^a-záéíóúñ0-9]+/i, '')
      .replace(/^\d{1,2}\s*(x|ud\.?|u\.)?\s+/i, '') // cantidad delante
      .replace(/(\s+\d+\s?[.,]\s?\d{2}\s*€?)+$/, '') // precio por unidad delante del importe
      .trim();
    suelto = '';
    if (cents > 0 && /[a-záéíóúñ]{2}/i.test(nombre)) lineas.push({ nombre: nombre.slice(0, 60), cents, grupo: clasificar(nombre) });
  }
  if (lineas.length < 2) { const c = porColumnas(texto); if (c && c.lineas.length > lineas.length) return { total: c.total ?? total, lineas: c.lineas }; }
  return { total, lineas };
}

// Blanco y negro según lo que rodea cada punto: así las sombras y el papel arrugado no estropean la lectura.
function aBlancoYNegro(gris, w, h) {
  const suma = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, fila = 0; x < w; x++) { fila += gris[y * w + x]; suma[(y + 1) * (w + 1) + x + 1] = suma[y * (w + 1) + x + 1] + fila; }
  const r = Math.max(12, w >> 5), sale = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = Math.max(0, x - r), b = Math.min(w, x + r + 1), c = Math.max(0, y - r), d = Math.min(h, y + r + 1);
    const media = (suma[d * (w + 1) + b] - suma[c * (w + 1) + b] - suma[d * (w + 1) + a] + suma[c * (w + 1) + a]) / ((b - a) * (d - c));
    sale[y * w + x] = gris[y * w + x] < media * .85 ? 0 : 255;
  }
  return sale;
}

async function limpiarFoto(blob) {
  const img = await createImageBitmap(blob);
  const k = Math.min(2, 1600 / img.width, 3200 / img.height); // letra grande, sin pasarse de memoria
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, c.width, c.height);
  const p = g.getImageData(0, 0, c.width, c.height), px = p.data;
  const gris = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < gris.length; i++) gris[i] = px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11;
  aBlancoYNegro(gris, c.width, c.height).forEach((v, i) => px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v);
  g.putImageData(p, 0, 0);
  return c;
}

function cargarScript(src) {
  return new Promise((ok, mal) => {
    const s = Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => { s.remove(); mal(new Error('sin conexión')); } });
    document.head.append(s);
  });
}

// La primera vez baja el lector (unos megas); después queda en la caché del navegador.
async function leerFoto(imagen, progreso) {
  if (!window.Tesseract) await cargarScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
  const lector = await Tesseract.createWorker('spa', 1, { logger: m => m.status === 'recognizing text' && progreso(m.progress) });
  try {
    // 4 = una sola columna con letras de distinto tamaño, como un ticket
    await lector.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1' });
    return (await lector.recognize(await limpiarFoto(imagen))).data.text;
  }
  finally { await lector.terminate(); }
}

async function reducir(archivo, max = 2600) {
  const img = await createImageBitmap(archivo);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error('foto')), 'image/jpeg', .85));
}

// Las fotos van a IndexedDB (en localStorage no caben).
function almacenFotos(modo, hacer) {
  return new Promise((ok, mal) => {
    const abrir = indexedDB.open('cuentas-fotos', 1);
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('fotos');
    abrir.onerror = () => mal(abrir.error);
    abrir.onsuccess = () => {
      const tx = abrir.result.transaction('fotos', modo);
      const pedido = hacer(tx.objectStore('fotos'));
      tx.oncomplete = () => { abrir.result.close(); ok(pedido.result); };
      tx.onerror = () => mal(tx.error);
    };
  });
}
const guardarFoto = (id, blob) => almacenFotos('readwrite', s => s.put(blob, id));
const sacarFoto = id => almacenFotos('readonly', s => s.get(id));
const quitarFoto = id => almacenFotos('readwrite', s => s.delete(id));

if (typeof module !== 'undefined') module.exports = { clasificar, leerLineas, clave, recordar };
