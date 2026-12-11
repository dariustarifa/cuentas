// Claro u oscuro y el color de la app. Se carga antes de pintar nada para que no parpadee.
const COLORES = { coral: '#fa6542', ambar: '#f2a41c', verde: '#3dba7a', azul: '#5b9bf5', lila: '#a78bfa', rosa: '#f56fa8' };
const movilOscuro = matchMedia('(prefers-color-scheme: dark)');

function leerAspecto() {
  let a = {};
  try { a = JSON.parse(localStorage.getItem('cuentas-aspecto')) || {}; } catch {}
  return { tema: ['claro', 'oscuro'].includes(a.tema) ? a.tema : 'auto', color: Object.hasOwn(COLORES, a.color) ? a.color : 'coral' };
}

function aplicarAspecto() {
  const a = leerAspecto();
  const oscuro = a.tema === 'oscuro' || (a.tema === 'auto' && movilOscuro.matches);
  const raiz = document.documentElement;
  raiz.toggleAttribute('data-oscuro', oscuro);
  raiz.style.setProperty('--acento', COLORES[a.color]);
  document.querySelector('meta[name=theme-color]').content = oscuro ? '#131211' : '#e5e6e1';
}

function ponerAspecto(cambio) {
  localStorage.setItem('cuentas-aspecto', JSON.stringify({ ...leerAspecto(), ...cambio }));
  aplicarAspecto();
}

movilOscuro.addEventListener('change', aplicarAspecto);
aplicarAspecto();
