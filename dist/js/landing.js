/* Página principal — Calendario de Adviento · desarrollado por analize */
(() => {
  'use strict';

  const Decor = window.AdventDecor;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const money = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  /* ---------------- Fluidez en todos los equipos ---------------- */
  // Modo liviano: equipos con poca memoria, pocos núcleos o con "ahorro de datos" activo. También se activa solo
  // si al cargar la página no alcanza a dibujar fluido. Quita los efectos más caros; el diseño no cambia.
  const conn = navigator.connection || {};
  const PERF = {
    lite: !!(conn.saveData || (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 3)),
  };
  const goLite = () => {
    if (PERF.lite) return;
    PERF.lite = true;
    root.classList.add('is-lite');
    dispatchEvent(new Event('adv:lite'));
  };
  if (PERF.lite) root.classList.add('is-lite');

  // Mide 1,5 s de cuadros con la portada en pantalla: si la mitad tarda más de 1/30 s, pasa a modo liviano.
  function probeFps() {
    if (PERF.lite || reduceMotion) return;
    const gaps = [];
    let last = 0;
    let until = 0;
    const tick = (t) => {
      if (document.hidden) { last = 0; requestAnimationFrame(tick); return; }
      if (!until) until = t + 1500;
      if (last) gaps.push(t - last);
      last = t;
      if (t < until) { requestAnimationFrame(tick); return; }
      gaps.sort((a, b) => a - b);
      if (gaps.length > 10 && gaps[Math.floor(gaps.length / 2)] > 33) goLite();
    };
    setTimeout(() => requestAnimationFrame(tick), 900);
  }

  // Las animaciones que se repiten (destellos, luces, ventanitas que flotan) se pausan cuando su sección no se ve.
  function initIdle() {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => e.target.classList.toggle('is-idle', !e.isIntersecting));
    }, { rootMargin: '120px 0px' });
    $$('.hero, main > section, .foot').forEach((n) => io.observe(n));
  }

  const ICONS = {
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
    photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m4.5 17 4.5-4.5 3.5 3.5 2.5-2.5 4.5 4.5"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5C5.5 16.3 3 12.9 3 9.4 3 6.9 5 5 7.4 5c1.8 0 3.4 1 4.6 2.6C13.2 6 14.8 5 16.6 5 19 5 21 6.9 21 9.4c0 3.5-2.5 6.9-9 11.1z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5 14.2 9.8 21.5 12l-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2z"/></svg>',
  };

  /* ---------------- Portada: calendario en miniatura ---------------- */
  // Lo que trae cada ventana de la muestra: una sorpresa por día, del 18 a Nochebuena
  const GIFTS = {
    18: 'Desayuno en la cama',
    19: 'Una carta escrita a mano',
    20: 'Noche de películas',
    21: 'Una nota para G.', // un guiño
    22: 'Paseo sorpresa',
    23: 'Cena para dos',
    24: 'El gran regalo de Navidad',
  };

  function buildMini() {
    const mini = $('#mini');
    for (let day = 18; day <= 24; day++) {
      const [c, r, w = 1, h = 1] = Decor.layout(day, 7).mobile;
      const t = document.createElement('div');
      t.className = 'mt is-locked';
      t.dataset.day = day;
      t.style.cssText = `--c:${c} / span ${w};--r:${r} / span ${h}`;
      // Las ventanas grandes muestran el nombre del regalo; las chicas, solo su ícono
      t.innerHTML = `<div class="mt__cavity">${Decor.opened(day, w > 1 || h > 1 ? { title: GIFTS[day] } : {})}</div>`
        + `<div class="mt__leaf">${Decor.face(day)}</div>`;
      mini.append(t);
    }
    const glare = document.createElement('span');
    glare.className = 'mini__glare';
    glare.setAttribute('aria-hidden', 'true');
    glare.innerHTML = '<i></i>';
    mini.append(glare);
  }

  // Título que aparece palabra por palabra (la palabra subrayada entra como una sola pieza)
  function splitTitle() {
    const h = $('.hero__title');
    let i = 0;
    const word = () => {
      const s = document.createElement('span');
      s.className = 'w';
      s.style.setProperty('--i', i++);
      return s;
    };
    [...h.childNodes].forEach((n) => {
      if (n.nodeType === 1) {
        const s = word();
        n.replaceWith(s);
        s.append(n);
      } else if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(part); return; }
          const s = word();
          s.textContent = part;
          frag.append(s);
        });
        n.replaceWith(frag);
      }
    });
  }

  // Cada pocos segundos pasa un día: salta el candado, la puerta duda, se abre con un estallido
  // de luz y la nota cuenta qué había adentro. Después de Nochebuena se cierran todas y vuelve a empezar.
  function initHero() {
    const stage = $('#stage');
    const mini = $('#mini');
    const rays = $('.hero__rays');
    const note = $('#miniNote');
    const tiles = new Map($$('.mt', mini).map((t) => [Number(t.dataset.day), t]));
    const badge = document.createElement('span');
    badge.className = 'mt__badge';
    badge.textContent = 'HOY';
    const showNote = (day) => {
      $('[data-note-day]', note).textContent = day;
      $('[data-note-gift]', note).textContent = GIFTS[day];
    };

    if (reduceMotion) {
      const t = tiles.get(18);
      t.classList.replace('is-locked', 'is-open');
      t.append(badge);
      showNote(18);
      stage.classList.remove('is-waiting');
      return;
    }

    // Solo avanza mientras se ve: si la portada sale de pantalla, el siguiente paso espera
    let visible = true;
    let pending = null;
    const ready = () => visible && !document.hidden;
    const later = (fn, ms) => setTimeout(() => { if (ready()) fn(); else pending = fn; }, ms);
    const resume = () => {
      if (!ready() || !pending) return;
      const fn = pending;
      pending = null;
      fn();
    };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; resume(); }, { threshold: .15 }).observe(stage);
    }
    document.addEventListener('visibilitychange', resume);

    let noteOn = false;
    const noteTo = (day) => {
      if (!noteOn) {
        showNote(day);
        stage.classList.remove('is-waiting');
        noteOn = true;
        return;
      }
      const out = note.animate([{ opacity: 1 }, { opacity: 0, scale: .94 }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
      out.finished.then(() => {
        showNote(day);
        note.animate([{ opacity: 0, scale: .94 }, { opacity: 1, scale: 1 }], { duration: 480, easing: 'cubic-bezier(.2, 1.3, .4, 1)' });
        out.cancel();
      });
    };

    const BITS = ['var(--rosa)', 'var(--blanco)', 'var(--palo)', 'var(--blanco)', 'var(--frambuesa)'];
    const burst = (t, big) => {
      const s = stage.getBoundingClientRect();
      const r = t.getBoundingClientRect();
      const b = document.createElement('span');
      b.className = 'burst';
      b.style.left = `${(r.left + r.width / 2 - s.left).toFixed(1)}px`;
      b.style.top = `${(r.top + r.height / 2 - s.top).toFixed(1)}px`;
      b.innerHTML = '<i class="burst__glow"></i><i class="burst__rays"></i>';
      stage.append(b);
      const k = big ? 1.6 : 1;
      const ease = 'cubic-bezier(.2, .8, .3, 1)';
      b.children[0].animate([{ scale: .2, opacity: 0 }, { scale: k, opacity: 1, offset: .2 }, { scale: 2.4 * k, opacity: 0 }], { duration: 1100 * k, easing: ease });
      b.children[1].animate([{ scale: .3, rotate: '0deg', opacity: 0 }, { opacity: 1, offset: .25 }, { scale: 1.7 * k, rotate: '45deg', opacity: 0 }], { duration: 1500 * k, easing: ease });
      let longest = 1500 * k;
      for (let i = 0, n = (big ? 44 : 22) / (PERF.lite ? 2 : 1); i < n; i++) {
        const p = document.createElement('i');
        const spark = i % 2 === 0;
        const size = spark ? 8 + Math.random() * 10 : 5 + Math.random() * 4;
        p.className = spark ? 'burst__spark' : 'burst__bit';
        p.style.width = `${size.toFixed(1)}px`;
        p.style.height = `${(spark ? size : size * 1.7).toFixed(1)}px`;
        if (!spark) p.style.background = BITS[i % BITS.length];
        b.append(p);
        const a = Math.random() * Math.PI * 2;
        const dist = (60 + Math.random() * 120) * k;
        const dx = Math.cos(a) * dist;
        const dy = Math.sin(a) * dist * .8 - 40 * k;
        const dur = 1100 + Math.random() * 700;
        longest = Math.max(longest, dur);
        // Sale disparada (frena rápido) y después cae con gravedad mientras se apaga
        p.animate([
          { translate: '0 0', scale: .2, rotate: '0deg', opacity: 1, easing: 'cubic-bezier(.15, .8, .3, 1)' },
          { translate: `${dx.toFixed(1)}px ${dy.toFixed(1)}px`, scale: 1, opacity: 1, offset: .36, easing: 'cubic-bezier(.45, 0, .85, .6)' },
          { translate: `${(dx * 1.12).toFixed(1)}px ${(dy + 110).toFixed(1)}px`, scale: .45, rotate: `${Math.round(Math.random() * 540 - 270)}deg`, opacity: 0 },
        ], { duration: dur });
      }
      rays.animate([{ opacity: .85, scale: 1 }, { opacity: 1, scale: big ? 1.14 : 1.06, offset: .3 }, { opacity: .85, scale: 1 }], { duration: big ? 2400 : 1600, easing: 'ease-out' });
      if (big) mini.animate([{ scale: 1 }, { scale: 1.04, offset: .3 }, { scale: 1 }], { duration: 1000, easing: 'cubic-bezier(.3, 1.4, .5, 1)' });
      setTimeout(() => b.remove(), longest + 60);
    };

    const openDay = async (day) => {
      const t = tiles.get(day);
      const leaf = $('.mt__leaf', t);
      t.classList.add('is-opening');
      t.append(badge);
      badge.animate([{ scale: 0, opacity: 0 }, { scale: 1.2, opacity: 1, offset: .6 }, { scale: 1 }], { duration: 520, easing: 'ease-out' });
      await $('.face__lock', leaf).animate([{ scale: 1 }, { scale: 1.3, offset: .35 }, { scale: 0, opacity: 0 }], { duration: 380, easing: 'ease-in' }).finished;
      t.classList.remove('is-locked');
      await leaf.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-11deg)', offset: .5 }, { transform: 'rotateY(-3deg)' }], { duration: 440, easing: 'ease-in-out' }).finished;
      setTimeout(() => { burst(t, day === 24); noteTo(day); }, 240);
      await leaf.animate([
        { transform: 'rotateY(-3deg)', opacity: 1 },
        { transform: 'rotateY(-88deg)', opacity: 1, offset: .62 },
        { transform: 'rotateY(-112deg)', opacity: 0 },
      ], { duration: 1000, easing: 'cubic-bezier(.35, .1, .25, 1)' }).finished;
      t.classList.replace('is-opening', 'is-open');
    };

    const closeAll = async () => {
      stage.classList.add('is-waiting');
      noteOn = false;
      badge.animate([{ scale: 1 }, { scale: 0, opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then((a) => { badge.remove(); a.cancel(); });
      const open = [...tiles.values()].filter((t) => t.classList.contains('is-open')).reverse();
      await Promise.all(open.map((t, k) => new Promise((done) => {
        setTimeout(() => {
          const leaf = $('.mt__leaf', t);
          t.classList.replace('is-open', 'is-opening');
          leaf.animate([
            { transform: 'rotateY(-112deg)', opacity: 0 },
            { transform: 'rotateY(-80deg)', opacity: 1, offset: .3 },
            { transform: 'rotateY(0deg)', opacity: 1 },
          ], { duration: 760, easing: 'cubic-bezier(.3, 1.25, .5, 1)' }).finished.then(() => {
            t.classList.replace('is-opening', 'is-locked');
            done();
          });
        }, 200 + k * 110);
      })));
    };

    let day = 18;
    const step = async () => {
      if (day > 24) {
        await closeAll();
        day = 18;
        later(step, 1300);
        return;
      }
      const d = day++;
      await openDay(d);
      later(step, d === 24 ? 5200 : 2300);
    };
    later(step, 2000);
  }

  // El calendario se inclina hacia el mouse, con un brillo que lo recorre
  function initTilt() {
    if (reduceMotion || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const hero = $('.hero');
    const tilt = $('#tilt');
    const light = $('.mini__glare i');
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let raf = 0;
    const frame = () => {
      x += (tx - x) * .07;
      y += (ty - y) * .07;
      tilt.style.transform = `rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 11).toFixed(2)}deg)`;
      // El centro del brillo va de 8% a 92% (horizontal) y de 0% a 80% (vertical); parte en 28% / 18%
      if (light) light.style.transform = `translate3d(${((22 + x * 42) / 2).toFixed(2)}%, ${((22 + y * 40) / 2).toFixed(2)}%, 0)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > .002 ? requestAnimationFrame(frame) : 0;
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    // El tamaño de la portada se mide una vez (y al cambiar la ventana), no en cada movimiento del mouse
    let box = null;
    const measure = () => { box = hero.getBoundingClientRect(); box = { left: box.left + scrollX, top: box.top + scrollY, width: box.width, height: box.height }; };
    addEventListener('resize', () => { box = null; });
    hero.addEventListener('pointermove', (e) => {
      if (!box) measure();
      tx = ((e.pageX - box.left) / box.width) * 2 - 1;
      ty = ((e.pageY - box.top) / box.height) * 2 - 1;
      go();
    });
    hero.addEventListener('pointerleave', () => { tx = 0; ty = 0; go(); });
  }

  // Al bajar, el texto se queda atrás y se desvanece; el calendario baja un poco más lento
  function initHeroScroll() {
    if (reduceMotion) return;
    const hero = $('.hero');
    const copy = $('.hero__copy', hero);
    const art = $('.hero__art', hero);
    let h = hero.offsetHeight;
    let out = false;
    let raf = 0;
    const frame = () => {
      raf = 0;
      if (scrollY > h * 1.2 && out) return;
      out = scrollY > h * 1.2;
      const p = Math.min(1, Math.max(0, scrollY / h));
      copy.style.setProperty('--copy-y', `${(p * 90).toFixed(1)}px`);
      copy.style.setProperty('--copy-o', Math.max(0, 1 - Math.max(0, p - .15) * 1.6).toFixed(3));
      art.style.setProperty('--art-y', `${(p * 40).toFixed(1)}px`);
    };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(frame); }, { passive: true });
    addEventListener('resize', () => { h = hero.offsetHeight; });
    frame();
  }

  // Nieve: copos blancos de distintos tamaños (los grandes, más cerca, caen más rápido)
  function initSnow() {
    if (reduceMotion) return;
    const hero = $('.hero');
    const cv = document.createElement('canvas');
    cv.className = 'hero__snow';
    cv.setAttribute('aria-hidden', 'true');
    hero.insertBefore(cv, $('.hero__inner', hero));
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let w = 0;
    let h = 0;
    let flakes = [];
    let raf = 0;
    let last = 0;
    let on = true;
    const make = (top) => ({
      x: Math.random() * w,
      y: top ? -6 : Math.random() * h,
      r: .7 + Math.random() ** 2 * 2.4,
      vy: 14 + Math.random() * 22,
      ph: Math.random() * Math.PI * 2,
      sp: .5 + Math.random(),
      a: .3 + Math.random() * .55,
    });
    const size = () => {
      const dpr = PERF.lite ? 1 : Math.min(2, devicePixelRatio || 1);
      w = hero.clientWidth;
      h = hero.clientHeight;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(90, (w * h) / 12000) * (PERF.lite ? .5 : 1));
      flakes = Array.from({ length: n }, () => make(false));
    };
    const tick = (now) => {
      raf = 0;
      const dt = Math.min(.05, (now - (last || now)) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#FFFFFF';
      for (const f of flakes) {
        f.y += f.vy * dt * (.6 + f.r * .4);
        f.ph += dt * f.sp;
        if (f.y > h + 6) Object.assign(f, make(true));
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(f.ph) * 6 * f.r, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (on) raf = requestAnimationFrame(tick);
    };
    const set = (v) => {
      on = v && !document.hidden;
      last = 0;
      if (on && !raf) raf = requestAnimationFrame(tick);
    };
    size();
    addEventListener('adv:lite', size);
    if ('ResizeObserver' in window) new ResizeObserver(() => size()).observe(hero);
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => set(e.isIntersecting)).observe(hero);
    document.addEventListener('visibilitychange', () => set(!document.hidden));
    set(true);
  }

  // Mini calendario de cada plan: una ventanita por día, con los colores de su puerta
  function buildPlanArt() {
    $$('.plan').forEach((card) => {
      const plan = Number(card.dataset.plan);
      const cal = card.querySelector('.plan__cal');
      cal.style.setProperty('--cols', plan === 24 ? 8 : 7);
      let html = '';
      for (let d = Decor.firstDay(plan), k = 0; d <= 24; d++, k++) html += `<i style="--k:${k}"><b>${d}</b></i>`;
      cal.innerHTML = html;
    });
  }

  function buildSky() {
    const sky = $('.hero__sky');
    for (let i = 0; i < 18; i++) {
      const s = document.createElement('i');
      s.style.left = `${(Math.random() * 100).toFixed(1)}%`;
      s.style.top = `${(Math.random() * 90).toFixed(1)}%`;
      s.style.setProperty('--s', `${(6 + Math.random() * 12).toFixed(1)}px`);
      s.style.setProperty('--d', `${(Math.random() * 3).toFixed(2)}s`);
      sky.append(s);
    }
  }

  /* ---------------- Precios y temporada (desde el servidor) ---------------- */
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  /** "2026-12-24" → "24 de diciembre" (con el año solo si no es el de la temporada). */
  function dayMonth(iso, refYear) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return '';
    return `${Number(m[3])} de ${MONTHS[Number(m[2]) - 1]}${Number(m[1]) !== Number(refYear) ? ` de ${m[1]}` : ''}`;
  }

  /** Modo gratis: la página lo cuenta como un regalo, con los precios tachados y hasta cuándo dura. */
  function showFree(data) {
    const f = data.free;
    const until = dayMonth(f.until, data.season);
    const set = (sel, text) => { const n = $(sel); if (n) n.textContent = text; };
    document.documentElement.classList.add('is-free');
    $$('[data-free]').forEach((n) => { n.hidden = false; });
    $$('[data-repeat-faq]').forEach((n) => { n.hidden = true; });
    set('#heroFree', `Gratis hasta el ${until}`);
    set('#heroGo', 'Crear mi calendario gratis');
    set('#closingGo', 'Crear mi calendario gratis');
    set('#plansLead', `Este año te lo regalamos: todos los planes son gratis hasta el ${until}. Solo verificas tu correo y dejas tu celular.`);
    set('#closingText', `Hasta el ${until} tu calendario es gratis: es nuestro regalo de Navidad.`);
    set('#faqPay', `Hasta el ${until} no pagas nada: todos los planes son gratis. Solo verificas tu correo con un código y dejas tu celular.`);
    set('#faqBuy', `Son 4 pasos: creas tu cuenta, nos dices para quién es, eliges su enlace y el plan. Hasta el ${until} es gratis: verificas tu correo y se habilita al instante para que cargues los regalos, mensajes y fotos.`);
    const n = Number(f.perUser) || 0;
    set('#faqMore', `Sí. Desde tu panel puedes crear todos los calendarios que quieras, cada uno con su propio enlace. Hasta el ${until}, ${
      n === 0 ? 'todos son gratis.' : n === 1 ? 'el primero de cada cuenta es gratis; los siguientes tienen el precio normal.'
        : `los primeros ${n} de cada cuenta son gratis; los siguientes tienen el precio normal.`}`);
    for (const p of data.plans) {
      const card = $(`.plan[data-plan="${p.plan}"]`);
      if (!card) continue;
      const was = card.querySelector('[data-was]');
      if (was && p.price > 0) {
        was.textContent = money.format(p.price);
        was.hidden = false;
      }
      card.querySelector('[data-price]').textContent = 'Gratis';
      card.querySelector('[data-per]').textContent = `Hasta el ${until}`;
      if (data.salesOpen) card.querySelector('[data-buy-label]').textContent = `Elegir ${p.days} días gratis`;
    }
  }

  async function loadPlans() {
    const res = await fetch('api.php?a=plans', { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) return;
    const data = await res.json();
    // Descuento desde el segundo calendario (si está en 0, no se menciona)
    const pct = Number(data.repeatDiscount) || 0;
    $$('[data-repeat-pct]').forEach((n) => { n.textContent = pct; });
    $$('[data-repeat-faq]').forEach((n) => { n.hidden = !pct; });
    $$('[data-season]').forEach((n) => { n.textContent = data.season; });
    $$('[data-season-next]').forEach((n) => { n.textContent = data.season + 1; });
    setClosingKicker(data);

    for (const p of data.plans) {
      const card = $(`.plan[data-plan="${p.plan}"]`);
      if (!card) continue;
      card.querySelector('[data-price]').textContent = money.format(p.price);
      card.querySelector('[data-per]').textContent = `${money.format(Math.round(p.price / p.days))} por día`;
      const btn = card.querySelector('[data-buy]');
      if (!data.salesOpen) {
        btn.classList.add('is-disabled');
        btn.setAttribute('aria-disabled', 'true');
        btn.querySelector('[data-buy-label]').textContent = 'Ventas cerradas';
      }
    }
    if (!data.salesOpen) {
      const note = $('#plansNote');
      note.textContent = 'Por ahora no estamos recibiendo pedidos nuevos. ¡Vuelve pronto!';
      note.hidden = false;
    }

    const m = data.methods || {};
    const ways = [];
    if (m.tbk) ways.push('Webpay (débito, crédito o prepago)');
    if (m.mp) ways.push('Mercado Pago');
    if (m.transfer) ways.push('transferencia (nos escribes por WhatsApp y te mandamos los datos)');
    if (ways.length) $('#faqPay').textContent = `Con ${ways.join(', ').replace(/, ([^,]*)$/, ' o $1')}. Tu calendario se habilita apenas se confirma el pago.`;

    const [y, mo, d] = data.today.split('-').map(Number);
    if (y === data.season && mo === 12 && d <= 24) {
      $('#closingText').textContent = '¿Ya es diciembre? Aún estás a tiempo: las ventanas de los días que ya pasaron se abren al instante.';
    }

    if (data.free && data.free.on && data.salesOpen) showFree(data);

    const c = data.contact || {};
    if (c.email) {
      const a = $('#footMail');
      a.href = `mailto:${c.email}`;
      a.hidden = false;
    }
    if (c.whatsapp) {
      const a = $('#footWa');
      a.href = `https://wa.me/${c.whatsapp.replace(/\D/g, '')}`;
      a.hidden = false;
    }
  }

  async function checkSession() {
    try {
      const res = await fetch('api.php?a=u_me', { cache: 'no-store', credentials: 'same-origin' });
      const me = await res.json();
      if (me.user) {
        $('#navAccount span').textContent = 'Mi cuenta';
        $('#sheetAccount').textContent = 'Mi cuenta';
      }
    } catch { /* nada */ }
  }

  /* ---------------- Llamado final: cuenta regresiva ---------------- */
  // Días para el 1 de diciembre (o para Navidad, durante diciembre)
  function setClosingKicker(data) {
    const [y, m, d] = String(data.today || '').split('-').map(Number);
    if (!y) return;
    let n;
    let what;
    if (y === data.season && m === 12 && d <= 24) {
      n = 25 - d;
      what = 'Navidad';
    } else {
      n = Math.round((Date.UTC(data.season, 11, 1) - Date.UTC(y, m - 1, d)) / 864e5);
      what = 'diciembre';
    }
    if (!(n > 0 && n <= 60)) return;
    $('#closingKicker').textContent = `${n === 1 ? 'Falta 1 día' : `Faltan ${n} días`} para ${what}`;
  }

  /* ---------------- Llamado final: abanico de ventanitas ---------------- */
  function buildFan() {
    const fan = $('#closingFan');
    fan.innerHTML = [21, 19, 24, 22, 20].map((day) => `<span class="ct">${Decor.face(day)}</span>`).join('');
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    fan.classList.add('is-waiting');
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      fan.classList.remove('is-waiting');
      io.disconnect();
    }, { rootMargin: '0px 0px -12% 0px' });
    io.observe(fan);
  }

  function initNav() {
    const nav = $('#nav');
    const links = $('#navLinks');
    const ink = $('.nav__ink', links);
    const items = $$('a', links);
    const lights = $('#navLights');
    const N = 24;

    // Guirnalda: 24 luces (una por día) que se encienden a medida que bajas
    let wire = 'M0 1';
    for (let i = 0; i < N - 1; i++) wire += ` Q${i * 10 + 5} 7 ${(i + 1) * 10} 1`;
    lights.innerHTML = `<svg viewBox="0 0 ${(N - 1) * 10} 8" preserveAspectRatio="none" aria-hidden="true"><path d="${wire}"/></svg>`
      + Array.from({ length: N }, (_, i) => `<i style="--i:${i}"></i>`).join('');
    const bulbs = $$('i', lights);

    let solid = null;
    let lit = -1;
    let ticking = false;
    let max = -1;
    const remax = () => { max = -1; request(); };
    if ('ResizeObserver' in window) new ResizeObserver(remax).observe(document.body);
    const onScroll = () => {
      ticking = false;
      const y = scrollY;
      const isSolid = y > 24;
      if (isSolid !== solid) {
        solid = isSolid;
        nav.classList.toggle('is-solid', solid);
      }
      if (max < 0) max = document.documentElement.scrollHeight - innerHeight;
      const n = max > 0 ? Math.round(Math.min(1, Math.max(0, y / max)) * N) : 0;
      if (n !== lit) {
        bulbs.forEach((b, i) => b.classList.toggle('is-on', i < n));
        lights.classList.toggle('is-full', n === N);
        lit = n;
      }
    };
    const request = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(onScroll);
    };
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', remax);
    onScroll();

    // Cinta que se desliza entre las secciones
    let active = null;
    let hovering = false;
    const moveInk = (a) => {
      if (!a || !a.offsetWidth) {
        ink.classList.remove('is-on');
        return;
      }
      const jump = !ink.classList.contains('is-on');
      if (jump) ink.style.transition = 'none';
      ink.style.setProperty('--x', `${a.offsetLeft}px`);
      ink.style.setProperty('--w', `${a.offsetWidth}px`);
      if (jump) {
        void ink.offsetWidth;
        ink.style.transition = '';
      }
      ink.classList.add('is-on');
    };
    items.forEach((a) => {
      a.addEventListener('pointerenter', () => { hovering = true; moveInk(a); });
      a.addEventListener('focus', () => moveInk(a));
    });
    links.addEventListener('pointerleave', () => { hovering = false; moveInk(active); });
    links.addEventListener('focusout', (e) => { if (!links.contains(e.relatedTarget)) moveInk(active); });

    // Sección visible (incluye las secciones marcadas con data-nav)
    const watched = [];
    items.forEach((a) => {
      const href = a.getAttribute('href');
      if (!href.startsWith('#')) return;
      const id = href.slice(1);
      [document.getElementById(id), ...$$(`[data-nav="${id}"]`)].forEach((s) => { if (s) watched.push([s, a]); });
    });
    const setActive = (a) => {
      if (a === active) return;
      if (active) {
        active.classList.remove('is-active');
        active.removeAttribute('aria-current');
      }
      active = a;
      if (a) {
        a.classList.add('is-active');
        a.setAttribute('aria-current', 'location');
      }
      if (!hovering) moveInk(active);
    };
    if ('IntersectionObserver' in window && watched.length) {
      const seen = new Map();
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => seen.set(e.target, e.isIntersecting));
        const hit = watched.find(([s]) => seen.get(s));
        setActive(hit ? hit[1] : null);
      }, { rootMargin: '-42% 0px -52% 0px' });
      watched.forEach(([s]) => io.observe(s));
    }
    const remeasure = () => {
      if (hovering || !active) return;
      ink.classList.remove('is-on');
      moveInk(active);
    };
    addEventListener('resize', remeasure);
    if (document.fonts) document.fonts.ready.then(remeasure);

    // Botón magnético (solo con mouse)
    const cta = $('.nav__cta');
    if (!reduceMotion && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      cta.addEventListener('pointermove', (e) => {
        const r = cta.getBoundingClientRect();
        cta.style.setProperty('--mx', `${(((e.clientX - r.left) / r.width) - 0.5) * 10}px`);
        cta.style.setProperty('--my', `${(((e.clientY - r.top) / r.height) - 0.5) * 8}px`);
      });
      cta.addEventListener('pointerleave', () => {
        cta.style.removeProperty('--mx');
        cta.style.removeProperty('--my');
      });
    }

    // Menú de pantalla completa (celular): se abre en círculo desde el botón
    const toggle = $('#navToggle');
    const sheet = $('#navSheet');
    const outside = [$('.hero'), $('main'), $('.foot')].filter(Boolean);
    const isOpen = () => nav.classList.contains('is-open');
    const setOpen = (open, restoreFocus) => {
      if (open === isOpen()) return;
      if (open) {
        const r = toggle.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        sheet.style.setProperty('--cx', `${cx}px`);
        sheet.style.setProperty('--cy', `${cy}px`);
        sheet.style.setProperty('--cr', `${Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 24}px`);
      }
      nav.classList.toggle('is-open', open);
      document.documentElement.classList.toggle('nav-locked', open);
      sheet.inert = !open;
      outside.forEach((n) => { n.inert = open; });
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
      if (open) setTimeout(() => { if (isOpen()) $('.sheet__link', sheet).focus({ preventScroll: true }); }, 320);
      else if (restoreFocus) toggle.focus({ preventScroll: true });
    };
    toggle.addEventListener('click', () => setOpen(!isOpen()));
    $$('a', sheet).forEach((a) => a.addEventListener('click', () => setOpen(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) setOpen(false, true); });
    matchMedia('(min-width: 961px)').addEventListener('change', (m) => { if (m.matches) setOpen(false); });
  }

  /* ---------------- Subrayados hechos a mano ---------------- */
  // Cada palabra destacada (.hand) recibe un trazo de pincel de ida y vuelta, con puntas afinadas
  // y forma propia, que se va dibujando mientras su título sube por la pantalla.
  // Cada trazo es una forma rellena (grosor variable) que se descubre con una máscara a lo largo de su recorrido.
  function initHands() {
    const items = $$('.hand').map((el, n) => {
      const id = `hand-${n}`;
      el.insertAdjacentHTML('beforeend', '<svg class="hand__line" aria-hidden="true" focusable="false"><defs>'
        + `<mask id="${id}a" maskUnits="userSpaceOnUse"><path class="hand__pen"/></mask>`
        + `<mask id="${id}b" maskUnits="userSpaceOnUse"><path class="hand__pen"/></mask></defs>`
        + `<path class="hand__ink" mask="url(#${id}a)"/><path class="hand__ink" mask="url(#${id}b)"/></svg>`);
      const svg = el.lastElementChild;
      return {
        el, svg, masks: [...svg.querySelectorAll('mask')], pens: [...svg.querySelectorAll('.hand__pen')], inks: [...svg.querySelectorAll('.hand__ink')],
        seed: 4271 * (n + 3), lens: [0, 0], cur: reduceMotion ? 1 : 0, target: reduceMotion ? 1 : 0,
        hold: !reduceMotion && el.closest('.hero') ? performance.now() + 1250 : 0,
      };
    });
    if (!items.length) return;

    const paint = (it) => {
      const drawn = it.cur * (it.lens[0] + it.lens[1]);
      it.pens.forEach((p, i) => {
        const d = Math.min(Math.max(drawn - (i ? it.lens[0] : 0), 0), it.lens[i]);
        p.style.strokeDashoffset = (it.lens[i] - d).toFixed(1);
        it.inks[i].style.opacity = d > .5 ? 1 : 0;
      });
    };

    // Curva cúbica: punto y tangente
    const bez = (P, t, k) => { const u = 1 - t; return u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k]; };
    const tan = (P, t, k) => { const u = 1 - t; return 3 * u * u * (P[1][k] - P[0][k]) + 6 * u * t * (P[2][k] - P[1][k]) + 3 * t * t * (P[3][k] - P[2][k]); };
    // Cinta de grosor variable alrededor de la curva: fina al apoyar y al levantar el pincel
    const ribbon = (P, wide) => {
      const a = [];
      const b = [];
      for (let i = 0; i <= 36; i++) {
        const t = i / 36;
        const px = bez(P, t, 0);
        const py = bez(P, t, 1);
        const tx = tan(P, t, 0);
        const ty = tan(P, t, 1);
        const m = Math.hypot(tx, ty) || 1;
        const hw = (wide / 2) * (.14 + .86 * Math.sin(Math.PI * t) ** .45);
        a.push(`${(px - (ty / m) * hw).toFixed(1)} ${(py + (tx / m) * hw).toFixed(1)}`);
        b.push(`${(px + (ty / m) * hw).toFixed(1)} ${(py - (tx / m) * hw).toFixed(1)}`);
      }
      return `M${a.join('L')}L${b.reverse().join('L')}Z`;
    };
    const curve = (P) => `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}C${P.slice(1).map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')}`;

    const shape = (it) => {
      const box = it.svg.getBoundingClientRect();
      const w = box.width;
      const h = box.height;
      if (!w || !h) return;
      let s = it.seed;
      const r = () => (s = (s * 16807) % 2147483647) / 2147483647 - .5;
      const fs = parseFloat(getComputedStyle(it.el).fontSize) || 40;
      const sw = Math.min(6.5, Math.max(2.8, fs * .088));
      const pad = sw / 2 + 1;
      const pt = (u, v) => [u * w, pad + v * (h - 2 * pad)];
      // Ida: de izquierda a derecha, subiendo con una leve ondulación.
      // Vuelta: un giro rápido en la punta y un segundo trazo más bajo que se escapa hacia la izquierda.
      const go = [pt(.005, .5 + r() * .16), pt(.3, .02 + r() * .12), pt(.66, .14 + r() * .14), pt(.99 + r() * .015, .06 + r() * .08)];
      const back = [go[3], pt(.8, .7 + r() * .12), pt(.46, .8 + r() * .14), pt(.1 + r() * .08, .9 + r() * .1)];
      const wides = [sw, sw * .78];
      it.svg.setAttribute('viewBox', `0 0 ${w.toFixed(1)} ${h.toFixed(1)}`);
      [go, back].forEach((P, i) => {
        const m = it.masks[i];
        m.setAttribute('x', -20);
        m.setAttribute('y', -20);
        m.setAttribute('width', (w + 40).toFixed(1));
        m.setAttribute('height', (h + 40).toFixed(1));
        it.inks[i].setAttribute('d', ribbon(P, wides[i]));
        it.pens[i].setAttribute('d', curve(P));
        it.pens[i].style.strokeWidth = (wides[i] + 3).toFixed(1);
        it.lens[i] = it.pens[i].getTotalLength();
        it.pens[i].style.strokeDasharray = `${it.lens[i].toFixed(1)} ${(it.lens[i] + 20).toFixed(1)}`;
      });
      paint(it);
    };
    // Posición de cada título en la página (se vuelve a medir solo si algo cambia de tamaño)
    let tops = null;
    const place = () => {
      tops = items.map((it) => it.el.getBoundingClientRect().top + scrollY);
      tops.maxY = document.documentElement.scrollHeight - innerHeight;
    };
    const reshape = () => { items.forEach(shape); tops = null; };
    reshape();
    if (document.fonts) document.fonts.ready.then(reshape);
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => { reshape(); kick(); });
      items.forEach((it) => ro.observe(it.el));
    } else {
      addEventListener('resize', () => { reshape(); kick(); });
    }
    if (reduceMotion) return;

    // Progreso según la posición: empieza al asomar y termina a media pantalla
    // (o donde quede el título al llegar al final de la página)
    const measure = () => {
      const vh = innerHeight;
      if (!tops) place();
      const maxY = tops.maxY;
      for (const [k, it] of items.entries()) {
        if (it.hold > performance.now()) { it.target = 0; continue; }
        const top = tops[k] - scrollY;
        const end = Math.max(vh * .5, top + scrollY - maxY);
        const start = end + vh * .38;
        it.target = Math.min(1, Math.max(0, (start - top) / (start - end)));
      }
    };
    // El trazo sigue al scroll con un poco de inercia, como un plumón
    let raf = 0;
    const frame = () => {
      raf = 0;
      measure();
      let moving = false;
      for (const it of items) {
        const d = it.target - it.cur;
        if (!d) continue;
        it.cur = Math.abs(d) < .002 ? it.target : it.cur + Math.sign(d) * Math.min(Math.abs(d) * .16, .034);
        paint(it);
        moving = true;
      }
      if (moving) raf = requestAnimationFrame(frame);
    };
    function kick() { if (!reduceMotion && !raf) raf = requestAnimationFrame(frame); }
    addEventListener('scroll', kick, { passive: true });
    addEventListener('resize', () => { tops = null; });
    if ('ResizeObserver' in window) new ResizeObserver(() => { tops = null; }).observe(document.body);
    setTimeout(kick, 250);
    setTimeout(kick, 1300);
  }

  /* ---------------- Lo que recibe: ventanita que se abre ---------------- */
  function buildPeek() {
    const peek = $('#featPeek');
    if (!peek) return;
    peek.innerHTML = `<span class="peek__in">${Decor.opened(12)}</span><span class="peek__door">${Decor.face(12)}</span>`
      + '<span class="peek__glints"><i></i><i></i><i></i></span>';
    if (reduceMotion || !('IntersectionObserver' in window)) { peek.classList.add('is-open'); return; }
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      peek.classList.add('is-open');
      io.disconnect();
    }, { rootMargin: '0px 0px -18% 0px' });
    io.observe(peek);
  }

  /* ---------------- Preguntas: acordeón animado, una abierta a la vez ---------------- */
  function initFaq() {
    const items = $$('.faq details');
    const running = new Map();
    const stop = (d) => { (running.get(d) || []).forEach((a) => a.cancel()); running.delete(d); };
    const set = (d, open) => {
      const box = $('.faq__a', d);
      const from = d.open ? box.getBoundingClientRect().height : 0;
      stop(d);
      d.classList.toggle('is-closing', !open);
      d.open = true;
      if (reduceMotion) {
        if (!open) { d.open = false; d.classList.remove('is-closing'); }
        return;
      }
      const to = open ? box.scrollHeight : 0;
      const height = box.animate([{ height: `${from}px` }, { height: `${to}px` }], {
        duration: open ? 480 : 360,
        easing: open ? 'cubic-bezier(.2, .9, .25, 1)' : 'cubic-bezier(.45, 0, .2, 1)',
        fill: 'forwards',
      });
      const text = box.firstElementChild.animate(open
        ? [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }]
        : [{ opacity: 1 }, { opacity: 0 }], {
        duration: open ? 420 : 220,
        delay: open ? 90 : 0,
        easing: 'ease-out',
        fill: 'both',
      });
      running.set(d, [height, text]);
      height.onfinish = () => {
        if (!open) { d.open = false; d.classList.remove('is-closing'); }
        stop(d);
      };
    };
    items.forEach((d) => {
      $('summary', d).addEventListener('click', (e) => {
        e.preventDefault();
        const open = !d.open || d.classList.contains('is-closing');
        if (open) items.forEach((o) => { if (o !== d && o.open && !o.classList.contains('is-closing')) set(o, false); });
        set(d, open);
      });
    });
  }

  /* ---------------- Apariciones ---------------- */
  function initReveal() {
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    const groups = ['.step', '.feature', '.plan', '.faq details'];
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    for (const sel of groups) {
      $$(sel).forEach((n, i) => {
        n.classList.add('reveal');
        n.style.setProperty('--rd', `${(i % 3) * 90}ms`);
        io.observe(n);
      });
    }
  }

  /* Cada parte arranca por separado: si una falla en algún teléfono, el resto de la página igual funciona.
     Primero lo esencial (precios, menú, preguntas); después los adornos. */
  const safe = (fn) => {
    try {
      const r = fn();
      if (r && typeof r.catch === 'function') r.catch(() => {});
    } catch (err) {
      if (window.console) console.warn('[adviento]', fn.name, err);
    }
  };
  /* Enlace de un promotor (?ref=CODIGO): el código queda guardado y se aplica solo al pagar. */
  safe(function catchRef() {
    const code = String(new URLSearchParams(location.search).get('ref') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    if (!code) return;
    try { localStorage.setItem('adv:ref', JSON.stringify({ code, at: Date.now() })); } catch { /* nada */ }
    history.replaceState(null, '', location.pathname + location.hash);
  });
  safe(function icons() { $$('[data-icon]').forEach((n) => { n.innerHTML = ICONS[n.dataset.icon] || ''; }); });
  [loadPlans, checkSession, initNav, initFaq, buildPlanArt,
    buildMini, splitTitle, initHero, initTilt, initHeroScroll, initSnow,
    buildSky, buildFan, buildPeek, initHands, initReveal, initIdle, probeFps].forEach(safe);
})();
