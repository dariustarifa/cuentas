// Gestos de app: tocar fuera o arrastrar hacia abajo cierra la hoja; deslizar de lado cambia de mes; nada de zoom.
(() => {
  const h = document.querySelector('#hoja');
  // un ticket a medias no se pierde sin preguntar
  const descartar = () => { if (ticket && !confirm('¿Descartar este ticket?')) return false; cerrar(); return true; };
  const fuera = e => { const r = h.getBoundingClientRect(); return e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right; };
  let empezoFuera = false;
  h.addEventListener('pointerdown', e => empezoFuera = e.target === h && fuera(e));
  h.addEventListener('click', e => { if (empezoFuera && e.target === h && fuera(e)) descartar(); });
  h.addEventListener('close', () => { h.style.translate = ''; });

  let y0 = null, baja = 0, t0 = 0;
  h.addEventListener('touchstart', e => {
    const vale = e.touches.length === 1 && h.scrollTop <= 0 && !e.target.matches('input, select');
    y0 = vale ? e.touches[0].clientY : null;
    baja = 0; t0 = e.timeStamp; h.classList.remove('vuelve');
  }, { passive: true });
  h.addEventListener('touchmove', e => {
    if (y0 === null) return;
    baja = e.touches[0].clientY - y0;
    // un toque siempre se mueve un poco: hasta 10 px no es arrastrar (si no, el iPhone anula el toque y no vibra)
    if (baja > 10) e.preventDefault();
    h.style.translate = baja > 10 ? `0 ${baja}px` : '';
  }, { passive: false });
  const soltar = e => {
    if (y0 === null) return;
    y0 = null;
    const cierra = e.type === 'touchend' && (baja > 110 || (baja > 45 && e.timeStamp - t0 < 250));
    if (cierra && descartar()) return;
    h.classList.add('vuelve'); h.style.translate = '';
  };
  h.addEventListener('touchend', soltar);
  h.addEventListener('touchcancel', soltar);

  let inicio = null, angulo = 0, muesca = 0, rumbo = '';
  document.addEventListener('touchstart', e => {
    inicio = e.touches.length === 1 && !h.open && !e.target.closest('nav, input:not(.tic), select') && (tab === 'inicio' || tab === 'gastos') ? e.touches[0] : null;
    angulo = muesca = 0; rumbo = '';
  }, { passive: true });
  // la rueda sigue al dedo
  document.addEventListener('touchmove', e => {
    if (!inicio || e.touches.length > 1) return;
    const dx = e.touches[0].clientX - inicio.clientX, dy = e.touches[0].clientY - inicio.clientY;
    // el primer tramo decide: si no es claramente de lado, es un desplazamiento y la rueda no se mueve en todo el gesto
    if (!rumbo) {
      if (Math.hypot(dx, dy) < 12) return;
      rumbo = Math.abs(dx) > Math.abs(dy) * 2 ? 'lado' : 'otro';
      if (rumbo === 'lado') ponerEje();
    }
    if (rumbo !== 'lado') return;
    angulo = Math.max(-PASO, Math.min(PASO, dx * .07)) || .01;
    girar(angulo);
    // muescas cada 10 grados, cada una un poco más fuerte (solo Android: el iPhone no deja a una web)
    const n = Math.floor(Math.abs(angulo) / 10);
    if (n !== muesca) { muesca = n; navigator.vibrate?.(4 + n * 4); }
  }, { passive: true });
  const fin = e => {
    if (!inicio) return;
    const dx = e.changedTouches[0].clientX - inicio.clientX;
    inicio = null;
    if (e.type === 'touchend' && rumbo === 'lado' && Math.abs(dx) > 60) cambiarMes(dx < 0 ? 1 : -1, angulo);
    else if (angulo) girar(0, true);
  };
  document.addEventListener('touchend', fin, { passive: true });
  document.addEventListener('touchcancel', fin, { passive: true });

  // Deslizar no es pulsar: si el dedo se ha movido, el toque que llega al soltar no hace nada.
  let x0 = 0, yIni = 0, movido = false, hasta = 0;
  window.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; yIni = e.touches[0].clientY; movido = false; hasta = 0; }, { capture: true, passive: true });
  window.addEventListener('touchmove', e => { if (Math.hypot(e.touches[0].clientX - x0, e.touches[0].clientY - yIni) > 10) movido = true; }, { capture: true, passive: true });
  const levanta = () => { if (movido) hasta = Date.now() + 500; };
  window.addEventListener('touchend', levanta, { capture: true, passive: true });
  window.addEventListener('touchcancel', levanta, { capture: true, passive: true });
  window.addEventListener('click', e => { if (Date.now() < hasta) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  // el iPhone no hace caso a «sin zoom» en la página: hay que parar el pellizco a mano
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
})();
