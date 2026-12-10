/* Cookies y estadísticas propias — Calendario de Adviento · desarrollado por analize
 *
 * Muestra el aviso de cookies (Aceptar / Rechazar) y, solo si la persona acepta, anota cómo usa el sitio:
 * qué página y secciones ve, hasta dónde baja, qué plan mira, en qué paso de la compra queda y cuánto se queda.
 * Si rechaza no se anota nada. La elección se puede cambiar con cualquier botón [data-consent-open] ("Cookies").
 * Los datos van solo a este mismo sitio (api.php?a=t); no hay servicios de terceros.
 *
 * Páginas: <body data-page="home|cuenta|privacidad">; el calendario de muestra (para/demo) cuenta como "demo".
 * Los calendarios de los clientes no muestran el aviso ni anotan nada.
 * Otras partes del sitio anotan pasos con window.AdvStats.track(tipo, nombre, datos).
 */
(() => {
  'use strict';

  const doc = document;
  const cal = doc.documentElement.dataset.cal;
  const PAGE = doc.body.dataset.page || (cal === 'demo' ? 'demo' : '');
  if (!PAGE) return;

  const read = () => (doc.cookie.match(/(?:^|;\s*)adv_consent=(yes|no)/) || [])[1] || '';
  let consent = read();
  const lang = window.I18N && window.I18N.lang === 'en' ? 'en' : 'es';

  /* ---------------- Envío ---------------- */
  const sid = (() => {
    try {
      let s = sessionStorage.getItem('adv:sid');
      if (!s) {
        s = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
        sessionStorage.setItem('adv:sid', s);
      }
      return s;
    } catch { return ''; }
  })();
  const queue = [];
  let timer = 0;
  const flush = () => {
    clearTimeout(timer);
    timer = 0;
    if (!queue.length || consent !== 'yes') return;
    const now = Date.now();
    const ev = queue.splice(0, 30).map(({ ts, ...e }) => ({ ...e, a: now - ts })); // a: hace cuánto pasó (ms)
    try {
      fetch('api.php?a=t', {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'adviento' },
        body: JSON.stringify({ sid, ev }),
      }).catch(() => {});
    } catch { /* nada */ }
    if (queue.length) flush();
  };
  const track = (t, n = '', d = null) => {
    if (consent !== 'yes') return;
    queue.push({ t, p: PAGE, n: String(n).slice(0, 40), d, ts: Date.now() });
    if (!timer) timer = setTimeout(flush, 4000);
  };

  /* ---------------- Lo que se anota en cada página ---------------- */
  const device = () => {
    const w = innerWidth;
    if (w < 640 || (matchMedia('(pointer: coarse)').matches && w < 760)) return 'mobile';
    return w < 1024 ? 'tablet' : 'desktop';
  };
  let started = false;
  function start() {
    if (started || consent !== 'yes') return;
    started = true;
    const q = new URLSearchParams(location.search);
    let ref = '';
    try {
      const r = doc.referrer ? new URL(doc.referrer) : null;
      if (r && r.host !== location.host) ref = r.hostname.toLowerCase();
    } catch { /* nada */ }
    const utm = (q.get('utm_source') || '').replace(/[^\w.-]/g, '').slice(0, 30);
    track('view', '', { ref, utm, dev: device(), w: innerWidth, lang });

    // Secciones que alcanza a ver (cada una una vez)
    if ('IntersectionObserver' in window) {
      const seen = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          track('reach', e.target.dataset.stat);
          seen.unobserve(e.target);
        });
      }, { threshold: 0.3 });
      doc.querySelectorAll('[data-stat]').forEach((n) => seen.observe(n));

      // Planes: cuenta como "visto" si queda en pantalla más de un segundo
      const timers = new Map();
      const plans = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          const card = e.target;
          if (e.isIntersecting) {
            timers.set(card, setTimeout(() => { track('plan_view', card.dataset.plan); plans.unobserve(card); }, 1100));
          } else {
            clearTimeout(timers.get(card));
          }
        });
      }, { threshold: 0.6 });
      doc.querySelectorAll('.plan[data-plan]').forEach((n) => plans.observe(n));
    }

    // Hasta dónde baja: 25, 50, 75 y 100 %
    let maxDepth = 0;
    let raf = 0;
    const depth = () => {
      raf = 0;
      const max = doc.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? Math.min(100, Math.round((scrollY / max) * 100)) : 100;
      for (const mark of [25, 50, 75, 100]) {
        if (p >= mark && maxDepth < mark) track('depth', mark);
      }
      maxDepth = Math.max(maxDepth, p);
    };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(depth); }, { passive: true });

    // Tiempo con la página a la vista
    let shownAt = doc.hidden ? 0 : Date.now();
    let total = 0;
    const leave = () => {
      if (shownAt) total += Date.now() - shownAt;
      shownAt = 0;
      if (total >= 1000) track('leave', '', { s: Math.round(total / 1000) });
      total = 0;
      flush();
    };
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) leave();
      else shownAt = Date.now();
    });
    addEventListener('pagehide', leave);
  }

  // Clics en botones marcados con data-track, en los planes y en las preguntas frecuentes
  doc.addEventListener('click', (e) => {
    const el = e.target.closest('[data-track], [data-buy], .faq summary');
    if (!el) return;
    if (el.matches('[data-buy]')) {
      const card = el.closest('[data-plan]');
      if (card) track('plan_click', card.dataset.plan);
    } else if (el.matches('.faq summary')) {
      const d = el.closest('details');
      if (d && !d.open && d.dataset.q) track('faq', d.dataset.q);
    } else {
      track('click', el.dataset.track);
    }
  }, { capture: true, passive: true });

  /* ---------------- Aviso de cookies ---------------- */
  const T = (s) => (window.I18N && window.I18N.t ? window.I18N.t(s) : s);
  let box = null;
  function hide() {
    if (!box) return;
    const b = box;
    box = null;
    b.classList.add('is-out');
    setTimeout(() => b.remove(), 320);
  }
  async function choose(yes) {
    consent = yes ? 'yes' : 'no';
    hide();
    try {
      const res = await fetch('api.php?a=consent', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'adviento' },
        body: JSON.stringify({ choice: consent }),
      });
      if (!res.ok) throw new Error();
    } catch {
      // Sin conexión: se guarda la elección en el navegador igual (el servidor la confirma la próxima vez)
      doc.cookie = `adv_consent=${consent}; Path=${new URL('./', location.href).pathname}; Max-Age=31536000; SameSite=Lax`;
    }
    if (yes) start();
    else queue.length = 0;
  }
  function show() {
    if (box) return;
    const privacy = new URL('privacidad.html', location.href).href;
    box = doc.createElement('div');
    box.className = 'consent';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-live', 'polite');
    box.setAttribute('aria-label', T('Cookies'));
    box.innerHTML = '<div class="consent__body">'
      + '<p class="consent__title"></p><p class="consent__text"></p><a class="consent__link"></a></div>'
      + '<div class="consent__actions"><button type="button" class="consent__btn consent__btn--line" data-c="no"></button>'
      + '<button type="button" class="consent__btn" data-c="yes"></button></div>';
    box.querySelector('.consent__title').textContent = 'Usamos cookies';
    box.querySelector('.consent__text').textContent = 'Son propias, no de terceros: nos dicen qué partes del sitio se visitan para mejorarlo y ofrecerte promociones. Si rechazas, no anotamos nada de tu visita.';
    const link = box.querySelector('.consent__link');
    link.href = privacy;
    link.textContent = 'Política de privacidad';
    box.querySelector('[data-c="no"]').textContent = 'Rechazar';
    box.querySelector('[data-c="yes"]').textContent = 'Aceptar';
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (b) choose(b.dataset.c === 'yes');
    });
    doc.body.append(box);
  }
  doc.addEventListener('click', (e) => {
    const open = e.target.closest('[data-consent-open]');
    if (!open) return;
    e.preventDefault();
    show();
  });

  window.AdvStats = { track, flush, consent: () => consent, open: show };
  // Pasos que otras partes del sitio anotaron antes de que cargara este archivo
  (window.__advq || []).forEach((e) => track(...e));
  window.__advq = null;

  if (consent === 'yes') start();
  else if (!consent) setTimeout(show, 700);
})();
