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

// Del texto leído saca las líneas «nombre ... precio» y el total.
function leerLineas(texto) {
  let total = null;
  const lineas = [];
  for (const cruda of texto.split('\n')) {
    const m = cruda.trim().match(/^(.*?)[\s.:]+(\d{1,4}\s?[.,]\s?\d{2})\s*(?:€|eur|[a-d])?$/i);
    if (!m) continue;
    const cents = Math.round(Number(m[2].replace(/\s/g, '').replace(',', '.')) * 100);
    const plano = sinTildes(m[1]);
    if (/\btotal\b/.test(plano) && !/sub|iva|ahorr|descuento/.test(plano)) { total = cents; continue; }
    if (/total|\biva\b|tarjeta|efectivo|cambio|entreg|\bbase\b|cuota|importe|ahorr|descuento|visa|mastercard/.test(plano)) continue;
    const nombre = m[1].replace(/^\d+\s*(x|ud\.?|u\.)?\s+/i, '').replace(/\s+\d+[.,]\d{2}$/, '').trim();
    if (cents > 0 && /[a-záéíóúñ]{2}/i.test(nombre)) lineas.push({ nombre: nombre.slice(0, 60), cents, grupo: clasificar(nombre) });
  }
  return { total, lineas };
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
  try { return (await lector.recognize(imagen)).data.text; }
  finally { await lector.terminate(); }
}

async function reducir(archivo, max = 1600) {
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

if (typeof module !== 'undefined') module.exports = { clasificar, leerLineas };
