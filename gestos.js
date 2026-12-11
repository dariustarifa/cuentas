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
    const vale = e.touches.length === 1 && h.scrollTop <= 0 && !e.target.matches('input:not(.toque), select');
    y0 = vale ? e.touches[0].clientY : null;
    baja = 0; t0 = e.timeStamp; h.classList.remove('vuelve');
  }, { passive: true });
  h.addEventListener('touchmove', e => {
    if (y0 === null) return;
    baja = e.touches[0].clientY - y0;
    if (baja > 0) e.preventDefault();
    h.style.translate = baja > 0 ? `0 ${baja}px` : '';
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

  let inicio = null;
  document.addEventListener('touchstart', e => {
    inicio = e.touches.length === 1 && !h.open && !e.target.closest('nav, input:not(.toque), select') ? e.touches[0] : null;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!inicio) return;
    const dx = e.changedTouches[0].clientX - inicio.clientX, dy = e.changedTouches[0].clientY - inicio.clientY;
    inicio = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.7 && (tab === 'inicio' || tab === 'gastos')) cambiarMes(dx < 0 ? 1 : -1);
  }, { passive: true });

  // el iPhone no hace caso a «sin zoom» en la página: hay que parar el pellizco a mano
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
})();
