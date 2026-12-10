/* Calendario de Adviento — desarrollado por analize */
(() => {
  'use strict';

  const Decor = window.AdventDecor;
  const $ = (sel, root = document) => root.querySelector(sel);
  const TZ = 'America/Santiago';
  const PARAMS = new URLSearchParams(location.search);
  const PREVIEW = PARAMS.has('preview');
  const SLUG = (document.documentElement.dataset.cal || PARAMS.get('c') || '').toLowerCase();
  const BRAND = { rosa: '#FF2E88', frambuesa: '#8E0F43', palo: '#F7CFD8', blanco: '#FFFFFF', dorado: '#F2C14E' };
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LOCALE = (window.I18N && window.I18N.locale) || 'es-CL';
  const fmtLong = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });

  const TILE_SLICES = 8;
  const CARD_SLICES = 13;

  const S = {
    data: null,
    skew: 0,
    tiles: new Map(),
    opened: new Set(),
    byDay: new Map(),
    current: 0,
    busy: false,
    tick: 0,
    unlockTimer: 0,
    revealed: false,
  };
  const now = () => Date.now() + S.skew;

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const slices = (n) => Array.from({ length: n }, (_, i) => `<i style="--k:${i + 1}"></i>`).join('');

  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
  }

  /* ------------------------------------------------------------------ */
  /* Ventanas abiertas (servidor; en vista previa, solo esta pestaña)    */
  /* ------------------------------------------------------------------ */
  const previewStore = (() => {
    try { sessionStorage.setItem('__t', '1'); sessionStorage.removeItem('__t'); return sessionStorage; } catch { return null; }
  })();
  const localOnly = () => S.data.preview || S.data.demo;
  const previewKey = () => `adviento:${SLUG}:${S.data.settings.year}:${S.data.demo ? 'demo' : 'preview'}`;
  function readPreviewOpened() {
    try { return new Set(JSON.parse(previewStore?.getItem(previewKey()) || '[]').map(Number)); } catch { return new Set(); }
  }
  function writePreviewOpened() {
    try { previewStore?.setItem(previewKey(), JSON.stringify([...S.opened])); } catch { /* nada */ }
  }

  /* ------------------------------------------------------------------ */
  /* Datos                                                               */
  /* ------------------------------------------------------------------ */
  class CalendarError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }

  async function load() {
    if (!SLUG) throw new CalendarError('not_found', 'Falta el enlace del calendario');
    const q = `a=calendar&c=${encodeURIComponent(SLUG)}${PREVIEW ? '&preview=1' : ''}`;
    const res = await fetch(`api.php?${q}`, { cache: 'no-store', credentials: 'same-origin', headers: { 'X-Requested-With': 'adviento' } });
    if (!res.ok) {
      let body = {};
      try { body = await res.json(); } catch { /* nada */ }
      throw new CalendarError(body.code || 'network', body.error || 'No se pudo cargar el calendario');
    }
    const data = await res.json();
    S.data = data;
    S.data.total = data.days.length;
    S.byDay = new Map(data.days.map((d) => [d.day, d]));
    S.skew = data.now - Date.now();
    S.opened = localOnly()
      ? readPreviewOpened()
      : new Set(data.days.filter((d) => d.opened && d.unlocked).map((d) => d.day));

    applySettings();
    if (!S.tiles.size) buildGrid();
    refreshTiles();
    renderStatus();
    scheduleNextUnlock();

    $('#previewPill').hidden = !data.preview;
    $('#demoPill').hidden = !data.demo;
    if (PREVIEW && !data.preview) toast('Para la vista previa ingresa a tu panel');
    $('#grid').hidden = false;
    $('#state').hidden = true;
    return data;
  }

  const STATES = {
    not_found: ['No encontramos este calendario', 'Revisa que el enlace esté completo.'],
    private: ['Este calendario es privado', 'Escribe la clave que te dieron para abrirlo.'],
    inactive: ['Este calendario aún no está listo', 'Quien te lo regala lo está terminando de preparar. Vuelve pronto.'],
    expired: ['Este calendario ya terminó', 'Las sorpresas se podían revivir hasta seis meses después de Navidad.'],
    network: ['No se pudo cargar el calendario', 'Revisa tu conexión y recarga la página.'],
  };
  function showState(err) {
    const [title, text] = STATES[err.code] || STATES.network;
    $('#grid').hidden = true;
    $('#state').hidden = false;
    $('#state .state__lock').innerHTML = Decor.lockIcon;
    $('#stateTitle').textContent = title;
    $('#stateText').textContent = text;
    $('#status').textContent = title;
    $('#help').hidden = true;
    $('#stateForm').hidden = err.code !== 'private';
    $('#stateLink').hidden = err.code === 'private';
    if (err.code === 'private') setTimeout(() => $('#stateKey').focus({ preventScroll: true }), 300);
  }

  // Calendario privado: se abre con la clave que le dieron a quien lo recibe.
  $('#stateForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = $('#stateKey').value.trim();
    const msg = $('#stateMsg');
    msg.textContent = '';
    if (!key) return $('#stateKey').focus();
    const btn = $('#stateForm button');
    btn.disabled = true;
    try {
      const res = await fetch(`api.php?a=cal_unlock&c=${encodeURIComponent(SLUG)}`, {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'adviento' }, body: JSON.stringify({ key }),
      });
      let body = {};
      try { body = await res.json(); } catch { /* nada */ }
      if (!res.ok) throw new Error(body.error || 'No se pudo abrir');
      $('#state').hidden = true;
      $('#grid').hidden = false;
      $('#help').hidden = false;
      await load();
    } catch (err) {
      msg.textContent = err.message;
      $('#stateKey').select();
    } finally {
      btn.disabled = false;
    }
  });

  /** Paleta que eligió quien regala (cambia los colores de todo el calendario). */
  function applyTheme(id) {
    const t = Decor.THEMES[id] || Decor.THEMES.rosa;
    Decor.applyTheme(document.documentElement, id);
    BRAND.rosa = t.rosa;
    BRAND.frambuesa = t.frambuesa;
    BRAND.palo = t.palo;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t.rosa);
  }

  function applySettings() {
    const s = S.data.settings;
    applyTheme(s.theme || 'rosa');
    document.querySelectorAll('[data-kicker]').forEach((n) => { n.textContent = s.kicker || ''; n.hidden = !s.kicker; });
    document.querySelectorAll('[data-subtitle]').forEach((n) => { n.textContent = s.subtitle || ''; });
    document.querySelectorAll('[data-year]').forEach((n) => { n.textContent = s.year; });
    if (S.data.total < 24) {
      $('#help').textContent = `Toca una ventanita para verla de cerca. Desde el ${S.data.firstDay} de diciembre se desbloquea una nueva sorpresa cada día.`;
    }
  }

  function scheduleNextUnlock() {
    clearTimeout(S.unlockTimer);
    if (S.data.demo) return;
    const next = S.data.days.find((d) => !d.unlocked);
    if (!next) return;
    const ms = next.unlockAt - now() + 1500;
    if (ms > 0 && ms < 2 ** 31 - 1) {
      S.unlockTimer = setTimeout(async () => {
        await load().catch(() => {});
        toast(`Se desbloqueó la ventanita ${next.day}`);
        if (S.current === next.day) refreshModal();
      }, ms);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Grilla de ventanas 3D                                               */
  /* ------------------------------------------------------------------ */
  function buildGrid() {
    const grid = $('#grid');
    const plan = S.data.total;
    const cols = Decor.cols(plan);
    grid.textContent = '';
    grid.style.setProperty('--cols-d', cols.desktop);
    grid.style.setProperty('--cols-m', cols.mobile);
    $('#board').classList.add(`board--p${plan}`);
    for (const { day } of S.data.days) {
      const L = Decor.layout(day, plan);
      const btn = el('button', 'door');
      btn.type = 'button';
      btn.dataset.day = day;
      const col = (v) => `${v[0]} / span ${v[2] || 1}`;
      const row = (v) => `${v[1]} / span ${v[3] || 1}`;
      btn.style.cssText = `${Decor.styleVars(Decor.palette(day))};--dc:${col(L.desktop)};--dr:${row(L.desktop)};--mc:${col(L.mobile)};--mr:${row(L.mobile)}`;
      btn.innerHTML = '<span class="door__body">'
        + `<span class="door__slab" aria-hidden="true">${slices(TILE_SLICES)}</span>`
        + '<span class="door__cavity"></span>'
        + `<span class="door__leaf">${Decor.face(day)}</span>`
        + '</span>';
      btn.addEventListener('click', () => openDay(day));
      grid.appendChild(btn);
      S.tiles.set(day, btn);
    }
    if (S.revealed) staggerDoors();
  }

  // Inclinación 3D siguiendo el mouse
  function initTilt() {
    const grid = $('#grid');
    let active = null;
    const reset = (door) => {
      if (!door) return;
      const body = door.querySelector('.door__body');
      body.style.removeProperty('--rx');
      body.style.removeProperty('--ry');
    };
    // El mouse puede mandar más eventos que cuadros por segundo: se aplica solo el último, una vez por cuadro.
    let last = null;
    let raf = 0;
    const apply = () => {
      raf = 0;
      const e = last;
      const door = e.target.closest('.door');
      if (door !== active) { reset(active); active = door; }
      if (!door) return;
      const r = door.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      const body = door.querySelector('.door__body');
      body.style.setProperty('--rx', `${(-y * 22).toFixed(2)}deg`);
      body.style.setProperty('--ry', `${(x * 26).toFixed(2)}deg`);
    };
    grid.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || reduceMotion()) return;
      last = e;
      if (!raf) raf = requestAnimationFrame(apply);
    });
    grid.addEventListener('pointerleave', () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } reset(active); active = null; });
  }

  function currentDecemberDay() {
    const [y, m, d] = S.data.today.split('-').map(Number);
    return y === S.data.settings.year && m === 12 && d >= S.data.firstDay && d <= 24 ? d : 0;
  }

  function refreshTiles() {
    const today = S.data.preview ? 0 : currentDecemberDay();
    for (const d of S.data.days) {
      const tile = S.tiles.get(d.day);
      if (!tile) continue;
      const open = d.unlocked && S.opened.has(d.day);
      tile.classList.toggle('is-locked', !d.unlocked);
      tile.classList.toggle('is-unlocked', d.unlocked);
      tile.classList.toggle('is-open', open);
      tile.classList.toggle('is-ready', d.unlocked && !open);
      tile.classList.toggle('is-today', today === d.day);

      let badge = tile.querySelector('.door__badge');
      if (today === d.day && !badge) {
        badge = el('span', 'door__badge', 'HOY');
        tile.appendChild(badge);
      } else if (today !== d.day && badge) {
        badge.remove();
      }

      // Abierta: la puerta queda como marco y adentro se ve el regalo
      const cavity = tile.querySelector('.door__cavity');
      const key = open ? `${d.photo || ''}|${d.title || ''}` : '';
      if (cavity.dataset.key !== key) {
        cavity.dataset.key = key;
        cavity.innerHTML = open ? Decor.opened(d.day, { title: d.title, photo: d.photo }) : '';
      }

      tile.setAttribute('aria-label', d.unlocked
        ? (open ? `Día ${d.day}: ${d.title || 'abierta'}` : `Día ${d.day}: lista para abrir`)
        : `Día ${d.day}: bloqueada`);
    }
  }

  function renderStatus() {
    const { today, settings, days } = S.data;
    const [ty, tm, td] = today.split('-').map(Number);
    const tDate = Date.UTC(ty, tm - 1, td);
    const first = Date.UTC(settings.year, 11, S.data.firstDay);
    const total = S.data.total;
    const xmas = Date.UTC(settings.year, 11, 25);
    const diff = (a, b) => Math.round((a - b) / 864e5);
    let text;

    if (S.data.preview) {
      text = 'Vista previa: todo está desbloqueado';
    } else if (tDate < first) {
      const n = diff(first, tDate);
      text = n === 1 ? 'Falta 1 día para tu primer regalo' : `Faltan ${n} días para tu primer regalo`;
    } else if (tDate < xmas) {
      text = S.opened.has(td)
        ? `Hoy es ${td} de diciembre · vuelve mañana por otra sorpresa`
        : `Hoy es ${td} de diciembre · la ventanita ${td} te espera`;
    } else if (tDate === xmas) {
      text = '¡Feliz Navidad!';
    } else {
      text = `Gracias por estos ${total} días`;
    }
    $('#status').textContent = text;

    const chip = $('#progressChip');
    const unlocked = days.filter((d) => d.unlocked).length;
    if (unlocked > 0) {
      const openedCount = days.filter((d) => d.unlocked && S.opened.has(d.day)).length;
      chip.textContent = `${openedCount} de ${total} abiertas`;
      chip.hidden = false;
    } else {
      const toXmas = diff(xmas, tDate);
      chip.textContent = toXmas > 0 ? `Faltan ${toXmas} días para Navidad` : '';
      chip.hidden = toXmas <= 0;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Tarjeta ampliada 3D                                                 */
  /* ------------------------------------------------------------------ */
  const modal = $('#modal');
  const box = $('#box');
  const boxTilt = $('#boxTilt');
  const card = $('#card');
  const cardBack = $('#cardBack');
  const boxDoor = $('#boxDoor');
  const boxInside = $('#boxInside');
  const backdrop = $('.modal__backdrop');

  const BACK_BOW = '<svg class="bow back__bow" viewBox="0 0 200 140" aria-hidden="true">'
    + '<path class="bow__tail" d="M92 70 60 132l14-6 8 14 18-62z"/><path class="bow__tail" d="M108 70l32 62-14-6-8 14-18-62z"/>'
    + '<path class="bow__loop" d="M98 62C80 30 40 6 22 22 6 36 18 70 48 76c20 4 38-2 50-14z"/><path class="bow__loop" d="M102 62c18-32 58-56 76-40 16 14 4 48-26 54-20 4-38-2-50-14z"/>'
    + '<path class="bow__shade" d="M98 62C84 40 56 24 40 30c18 2 40 14 58 32zm4 0c14-22 42-38 58-32-18 2-40 14-58 32z"/>'
    + '<rect class="bow__knot" x="83" y="50" width="34" height="30" rx="12"/></svg>';

  function fillModal(d) {
    const open = d.unlocked && S.opened.has(d.day);
    box.className = `box ${d.unlocked ? 'is-unlocked' : 'is-locked'}${open ? ' is-open' : ''}`;
    card.classList.remove('is-flipped');
    card.style.cssText = Decor.styleVars(Decor.palette(d.day));
    $('#cardSlab').innerHTML = slices(CARD_SLICES);
    boxDoor.innerHTML = Decor.face(d.day) + (d.unlocked && !open ? '<span class="door-hint t-label">Toca para abrir</span>' : '');
    boxDoor.setAttribute('aria-label', d.unlocked
      ? (open ? `Día ${d.day} abierto` : `Abrir la ventana del día ${d.day}`)
      : `Día ${d.day} bloqueado. Toca para ver cuándo se abre`);
    boxInside.replaceChildren(buildGift(d));
    renderBack(d);
    modal.setAttribute('aria-label', `Día ${d.day} de diciembre`);
  }

  // Días de calendario entre hoy y una fecha de diciembre
  function daysUntil(dayOfDecember) {
    const [y, m, dd] = S.data.today.split('-').map(Number);
    return Math.round((Date.UTC(S.data.settings.year, 11, dayOfDecember) - Date.UTC(y, m - 1, dd)) / 864e5);
  }

  function countdownTitle(d) {
    const firstGift = !S.data.days.some((x) => x.unlocked);
    const n = daysUntil(firstGift ? S.data.firstDay : d.day);
    const target = firstGift ? 'tu primer regalo' : 'este regalo';
    return n === 1 ? `Falta 1 día para ${target}` : `Faltan ${n} días para ${target}`;
  }

  function renderBack(d) {
    cardBack.innerHTML = BACK_BOW;
    if (d.unlocked) return;
    const msg = el('div', 'back__msg');
    const lock = el('div', 'back__lock');
    lock.innerHTML = Decor.lockIcon;
    const cd = el('div', 'countdown');
    cd.id = 'countdown';
    msg.append(
      lock,
      el('p', 't-title back__title', countdownTitle(d)),
      el('p', 'back__text', 'Esta ventana se desbloquea el'),
      el('p', 'back__date', fmtLong.format(d.unlockAt).replace(',', '')),
      cd,
    );
    if (d.hint) {
      const h = el('p', 'back__hint');
      h.append(el('span', 't-label', 'Pista'), d.hint);
      msg.append(h);
    }
    msg.append(el('p', 't-label back__tap', 'Toca para voltear'));
    cardBack.append(msg);
  }

  /* ---- Transformación de forma: la tarjeta cambia de tamaño real (sin estirarse)
     y su cámara 3D se iguala a la de la grilla, así coincide pixel a pixel con la ventana. ---- */
  const LAND_MS = 760;
  const LAND_EASE = 'cubic-bezier(.45, 0, .15, 1)';

  function gridCamera(rect) {
    const grid = $('#grid');
    const g = grid.getBoundingClientRect();
    const cs = getComputedStyle(grid);
    const [ox, oy] = cs.perspectiveOrigin.split(' ').map(parseFloat);
    return {
      perspective: `${parseFloat(cs.perspective) || 1000}px`,
      origin: `${(g.left + ox - rect.left).toFixed(1)}px ${(g.top + oy - rect.top).toFixed(1)}px`,
    };
  }
  const cardCamera = (rect) => ({ perspective: '1400px', origin: `${(rect.width / 2).toFixed(1)}px ${(rect.height / 2).toFixed(1)}px` });

  function morphBox(from, to, opts) {
    const frame = (r, cam, radius) => ({
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      borderRadius: radius,
      perspective: cam.perspective,
      perspectiveOrigin: cam.origin,
    });
    box.classList.add('is-morphing');
    return box.animate(
      [frame(from, opts.fromCam, opts.fromRadius), frame(to, opts.toCam, opts.toRadius)],
      { duration: opts.duration, easing: opts.easing, fill: 'forwards' },
    );
  }
  function clearMorph() {
    box.getAnimations().forEach((a) => a.cancel());
    box.classList.remove('is-morphing');
  }
  const radiusOf = (node) => getComputedStyle(node).borderTopLeftRadius;
  const CARD_RADIUS = '26px';

  function openDay(day) {
    if (S.current || S.busy || !S.data) return;
    const d = S.byDay.get(day);
    const tile = S.tiles.get(day);
    S.current = day;
    S.busy = true;

    fillModal(d);
    box.classList.add('is-landing'); // arranca con el mismo aspecto que la ventana
    modal.hidden = false;
    document.documentElement.classList.add('modal-open');

    const from = tile.getBoundingClientRect();
    const fromCam = gridCamera(from);
    const fromRadius = radiusOf(tile);
    tile.classList.add('is-zoomed');
    const to = box.getBoundingClientRect();

    const settle = () => { S.busy = false; };
    setTimeout(settle, 1300); // respaldo por si la animación no termina
    if (reduceMotion()) {
      box.classList.remove('is-landing');
      settle();
    } else {
      // Sale de su ventana y crece mientras da una vuelta completa
      morphBox(from, to, {
        duration: 1050,
        easing: 'cubic-bezier(.2,.85,.25,1)',
        fromCam,
        toCam: cardCamera(to),
        fromRadius,
        toRadius: CARD_RADIUS,
      }).onfinish = clearMorph;
      requestAnimationFrame(() => box.classList.remove('is-landing'));
      card.animate(
        [
          { transform: 'rotateY(-360deg) rotateX(18deg)' },
          { transform: 'rotateY(-60deg) rotateX(6deg)', offset: 0.7 },
          { transform: 'rotateY(0deg) rotateX(0deg)' },
        ],
        { duration: 1150, easing: 'cubic-bezier(.3,.6,.25,1)' },
      ).onfinish = settle;
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
    }
    $('#modalClose').focus({ preventScroll: true });
    if (!d.unlocked) startCountdown(d);
  }

  function refreshModal() {
    if (!S.current) return;
    const d = S.byDay.get(S.current);
    clearInterval(S.tick);
    fillModal(d);
    if (!d.unlocked) startCountdown(d);
  }

  function closeModal() {
    if (!S.current || S.busy) return;
    const day = S.current;
    const tile = S.tiles.get(day);
    const floatEl = box.querySelector('.box__float');
    S.busy = true;
    clearInterval(S.tick);

    // La ventana de la grilla se prepara oculta, ya en su estado final (puerta abierta si corresponde)
    tile.classList.add('no-anim');
    const body = tile.querySelector('.door__body');
    body.style.removeProperty('--rx');
    body.style.removeProperty('--ry');
    refreshTiles();
    void tile.offsetWidth;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      // Mismo cuadro: se oculta la tarjeta y aparece la ventana, idénticas
      modal.hidden = true;
      tile.classList.remove('is-zoomed');
      tile.classList.add('is-arriving');
      document.documentElement.classList.remove('modal-open');
      clearMorph();
      box.classList.remove('is-landing');
      floatEl.style.animation = '';
      floatEl.getAnimations().forEach((a) => a.cancel());
      card.getAnimations().forEach((a) => a.cancel());
      card.style.transition = '';
      boxTilt.style.transition = '';
      backdrop.getAnimations().forEach((a) => a.cancel());
      S.current = 0;
      S.busy = false;
      requestAnimationFrame(() => requestAnimationFrame(() => tile.classList.remove('no-anim', 'is-arriving')));
      tile.focus({ preventScroll: true });
    };
    if (reduceMotion()) {
      card.classList.remove('is-flipped');
      return finish();
    }

    // 1. La flotación se detiene suavemente desde donde esté
    const fcs = getComputedStyle(floatEl);
    const rot = fcs.rotate;
    const tr = fcs.translate;
    floatEl.style.animation = 'none';
    floatEl.animate(
      [{ rotate: rot === 'none' ? '0deg' : rot, translate: tr === 'none' ? '0px' : tr }, { rotate: '0deg', translate: '0px' }],
      { duration: LAND_MS * 0.8, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' },
    );

    // 2. La inclinación del mouse vuelve a cero junto con el vuelo
    boxTilt.style.transition = `transform ${LAND_MS * 0.8}ms cubic-bezier(.3,0,.2,1)`;
    boxTilt.style.removeProperty('--tx');
    boxTilt.style.removeProperty('--ty');

    // 3. Si estaba volteada, termina la vuelta hacia el frente al mismo ritmo
    if (card.classList.contains('is-flipped')) {
      card.style.transition = 'none';
      card.classList.remove('is-flipped');
      card.animate([{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(360deg)' }], { duration: LAND_MS, easing: LAND_EASE });
    }

    // 4. Vuelo hacia su lugar: tamaño, esquinas y perspectiva terminan iguales a la ventana
    box.classList.add('is-landing');
    const from = box.getBoundingClientRect();
    const to = tile.getBoundingClientRect();
    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LAND_MS * 0.85, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' });
    morphBox(from, to, {
      duration: LAND_MS,
      easing: LAND_EASE,
      fromCam: cardCamera(from),
      toCam: gridCamera(to),
      fromRadius: CARD_RADIUS,
      toRadius: radiusOf(tile),
    }).onfinish = finish;
    setTimeout(finish, LAND_MS + 250);
  }

  function toggleFlip() {
    card.classList.toggle('is-flipped');
    if (navigator.vibrate) navigator.vibrate(15);
  }

  function openDoor() {
    const day = S.current;
    const d = S.byDay.get(day);
    if (!d.unlocked || box.classList.contains('is-open')) return;
    box.classList.add('is-open');
    const hint = boxDoor.querySelector('.door-hint');
    if (hint) hint.remove();
    S.opened.add(day);
    if (window.AdvStats) window.AdvStats.track('open', day); // solo cuenta en la muestra (para/demo)
    if (localOnly()) writePreviewOpened();
    else fetch(`api.php?a=open&c=${encodeURIComponent(SLUG)}&day=${day}`, { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'adviento' } }).catch(() => {});

    setTimeout(() => {
      const r = box.getBoundingClientRect();
      FX.burst(r.left + r.width / 2, r.top + r.height * 0.42, day === 24 ? 240 : 130, day === 24);
      if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
    }, reduceMotion() ? 0 : 380);
    renderStatus();
  }

  function onCardClick(e) {
    const d = S.byDay.get(S.current);
    if (!d.unlocked) return toggleFlip();
    if (!box.classList.contains('is-open')) return openDoor();
    const img = e.target.closest('.gift__photo img');
    if (img) openLightbox(img.src, img.alt);
  }

  // Inclinación de la tarjeta con el mouse
  let tiltEvt = null;
  let tiltRaf = 0;
  const tiltApply = () => {
    tiltRaf = 0;
    if (!S.current || S.busy) return;
    const e = tiltEvt;
    const r = box.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / r.width));
    const y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / r.height));
    boxTilt.style.setProperty('--tx', `${(-y * 14).toFixed(2)}deg`);
    boxTilt.style.setProperty('--ty', `${(x * 18).toFixed(2)}deg`);
  };
  modal.addEventListener('pointermove', (e) => {
    if (!S.current || S.busy || e.pointerType !== 'mouse' || reduceMotion()) return;
    tiltEvt = e;
    if (!tiltRaf) tiltRaf = requestAnimationFrame(tiltApply);
  });

  // Con la tarjeta girando en 3D el navegador a veces entrega el click a un contenedor:
  // se decide por la posición del click (o por el foco, si es con teclado).
  modal.addEventListener('click', (e) => {
    if (!S.current || S.busy) return;
    if (e.target.closest('.modal__close')) return closeModal();
    const r = box.getBoundingClientRect();
    const byKeyboard = e.detail === 0 && e.target.closest('#box');
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (byKeyboard || (inside && e.detail !== 0)) return onCardClick(e);
    if (e.detail !== 0) closeModal(); // click fuera de la tarjeta
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#lightbox').hidden) $('#lightbox').hidden = true;
      else closeModal();
    }
  });

  function buildGift(d) {
    const wrap = el('div', 'gift');
    if (!d.unlocked) return wrap;

    const photo = el('div', 'gift__photo');
    if (d.photo) {
      const img = new Image();
      img.alt = d.title || `Sorpresa del día ${d.day}`;
      img.decoding = 'async';
      img.src = d.photo;
      photo.append(img);
    } else {
      // Sin foto: el ícono del día en un medallón, con rayos de luz y destellos
      photo.classList.add('gift__photo--none');
      const medal = el('span', 'gift__medal');
      medal.innerHTML = Decor.icon(d.day);
      const glints = el('span', 'gift__glints');
      glints.setAttribute('aria-hidden', 'true');
      [[18, 24, 16, 0], [82, 20, 12, 0.7], [86, 74, 15, 1.3], [14, 78, 11, 1.9], [30, 10, 8, 2.4]].forEach(([x, y, s, delay]) => {
        const g = document.createElement('i');
        g.style.cssText = `left:${x}%;top:${y}%;--s:${s}px;--d:${delay}s`;
        glints.append(g);
      });
      photo.append(el('span', 'gift__rays'), medal, glints);
    }

    // Sello con el número del día, entre la imagen y el texto
    const seal = el('div', 'gift__seal');
    seal.setAttribute('aria-hidden', 'true');
    seal.append(el('small', '', 'Día'), el('b', '', String(d.day)));

    const text = el('div', 'gift__text');
    text.append(el('p', 't-label gift__day', fmtLong.format(d.unlockAt).replace(',', '')));
    text.append(el('h2', 't-title gift__title', d.title || 'Una sorpresa para ti'));
    text.append(el('span', 'gift__rule'));
    if (d.message) text.append(el('p', 'gift__msg', d.message));
    if (S.data.settings.from) {
      const from = el('p', 'gift__from');
      from.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.5C5.5 16.3 3 12.9 3 9.4 3 6.9 5 5 7.4 5c1.8 0 3.4 1 4.6 2.6C13.2 6 14.8 5 16.6 5 19 5 21 6.9 21 9.4c0 3.5-2.5 6.9-9 11.1z"/></svg>';
      from.append(document.createTextNode(S.data.settings.from));
      text.append(from);
    }

    // Capa que aparece al volver a la grilla: idéntica a la ventana abierta
    const cavity = el('div', 'gift__cavity');
    cavity.innerHTML = Decor.opened(d.day, { title: d.title, photo: d.photo });
    wrap.append(photo, seal, text, cavity);
    return wrap;
  }

  function startCountdown(d) {
    clearInterval(S.tick);
    const render = () => {
      const target = $('#countdown');
      if (!target) return;
      const ms = d.unlockAt - now();
      if (ms <= 0) {
        clearInterval(S.tick);
        load().then(refreshModal).catch(() => {});
        return;
      }
      const s = Math.floor(ms / 1000);
      const parts = [
        [Math.floor(s / 86400), 'día', 'días'],
        [Math.floor((s % 86400) / 3600), 'hora', 'horas'],
        [Math.floor((s % 3600) / 60), 'min', 'min'],
        [s % 60, 'seg', 'seg'],
      ];
      target.innerHTML = parts
        .map(([v, one, many]) => `<span><b>${String(v).padStart(2, '0')}</b><i>${v === 1 ? one : many}</i></span>`)
        .join('');
    };
    render();
    S.tick = setInterval(render, 1000);
  }

  function openLightbox(src, alt) {
    const lb = $('#lightbox');
    const img = lb.querySelector('img');
    img.src = src;
    img.alt = alt;
    lb.hidden = false;
  }
  $('#lightbox').addEventListener('click', () => { $('#lightbox').hidden = true; });

  /* ------------------------------------------------------------------ */
  /* Portada: click (escritorio) o deslizar hacia arriba (celular)       */
  /* ------------------------------------------------------------------ */
  function initCover() {
    const cover = $('#cover');
    const app = $('#app');
    if (!cover) return reveal();

    const touch = matchMedia('(pointer: coarse)').matches;
    $('#coverHint').textContent = touch ? 'Desliza hacia arriba' : 'Haz click para abrir';

    const sparkles = $('#coverSparkles');
    for (let i = 0; i < 16; i++) {
      const s = el('i');
      s.style.left = `${Math.random() * 100}%`;
      s.style.top = `${Math.random() * 100}%`;
      s.style.setProperty('--sz', `${8 + Math.random() * 12}px`);
      s.style.setProperty('--d', `${(Math.random() * 3).toFixed(2)}s`);
      sparkles.append(s);
    }

    let drag = null;
    let launched = false;

    // Arrastre de la portada: se dibuja una vez por cuadro aunque el dedo mande más eventos
    let pendingY = null;
    let yRaf = 0;
    const paintY = () => {
      yRaf = 0;
      const y = pendingY;
      cover.style.transform = `translate3d(0, ${y}px, 0)`;
      const p = Math.min(1, Math.max(0, -y / (innerHeight * 0.5)));
      cover.style.setProperty('--p', p.toFixed(3));
      app.style.transform = `scale(${(0.94 + 0.06 * p).toFixed(4)})`;
    };
    const setY = (y, now) => {
      pendingY = y;
      if (now) { if (yRaf) { cancelAnimationFrame(yRaf); yRaf = 0; } paintY(); return; }
      if (!yRaf) yRaf = requestAnimationFrame(paintY);
    };

    cover.addEventListener('pointerdown', (e) => {
      if (launched || (e.pointerType === 'mouse' && e.button !== 0)) return;
      drag = { id: e.pointerId, y0: e.clientY, y: 0, ly: e.clientY, lt: e.timeStamp, v: 0, moved: false, type: e.pointerType };
      try { cover.setPointerCapture(e.pointerId); } catch { /* nada */ }
      cover.classList.add('is-dragging');
    });

    cover.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const raw = e.clientY - drag.y0;
      if (Math.abs(raw) > 6) drag.moved = true;
      if (!drag.moved) return;
      drag.y = raw < 0 ? raw : raw * 0.2;
      const dt = Math.max(1, e.timeStamp - drag.lt);
      drag.v = 0.8 * ((e.clientY - drag.ly) / dt) + 0.2 * drag.v;
      drag.ly = e.clientY;
      drag.lt = e.timeStamp;
      setY(drag.y);
    });

    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (yRaf) setY(pendingY, true); // lo último que se arrastró queda dibujado antes de soltar
      const d = drag;
      drag = null;
      cover.classList.remove('is-dragging');
      if (!d.moved) {
        if (d.type === 'touch') nudge();
        else launch();
        return;
      }
      if (d.y < -innerHeight * 0.16 || d.v < -0.55) launch(d.y, d.v);
      else springBack(d.y);
    };
    cover.addEventListener('pointerup', endDrag);
    cover.addEventListener('pointercancel', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const y = drag.y;
      drag = null;
      cover.classList.remove('is-dragging');
      springBack(y);
    });
    cover.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') {
        e.preventDefault();
        launch();
      }
    });
    addEventListener('wheel', (e) => { if (!launched && e.deltaY > 12) launch(); }, { passive: true });

    function springBack(y) {
      setY(0, true);
      if (reduceMotion()) return;
      cover.animate([{ transform: `translate3d(0, ${y}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
        { duration: 560, easing: 'cubic-bezier(.3,1.5,.5,1)' });
    }

    function nudge() {
      if (reduceMotion()) return;
      cover.animate(
        [
          { transform: 'translate3d(0,0,0)' },
          { transform: 'translate3d(0,-54px,0)', offset: 0.32, easing: 'cubic-bezier(.3,0,.4,1)' },
          { transform: 'translate3d(0,0,0)' },
        ],
        { duration: 760, easing: 'cubic-bezier(.3,1.4,.5,1)' },
      );
    }

    function launch(fromY = 0, v = 0) {
      if (launched) return;
      launched = true;
      cover.classList.add('is-launching');
      const h = innerHeight;
      const done = () => {
        cover.remove();
        app.style.transform = '';
        document.body.classList.remove('cover-on');
      };

      if (reduceMotion()) {
        cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).onfinish = done;
        reveal();
        return;
      }

      Warp.start(fromY ? 950 : 1200);
      const frames = fromY
        ? [
          { transform: `translate3d(0, ${fromY}px, 0)` },
          { transform: `translate3d(0, ${-h * 1.25}px, 0) scale(1.02, 1.1)` },
        ]
        : [
          { transform: 'translate3d(0, 0, 0)', easing: 'cubic-bezier(.3,0,.4,1)' },
          { transform: 'translate3d(0, 28px, 0) scale(.975)', offset: 0.22, easing: 'cubic-bezier(.75,0,.9,.25)' },
          { transform: `translate3d(0, ${-h * 1.25}px, 0) scale(1.03, 1.12)` },
        ];
      const duration = fromY ? Math.max(380, 720 + v * 260) : 1080;
      cover.animate(frames, {
        duration,
        easing: fromY ? 'cubic-bezier(.5,0,.9,.35)' : 'linear',
        fill: 'forwards',
      }).onfinish = done;
      setTimeout(reveal, fromY ? 140 : 470);
    }
  }

  function staggerDoors() {
    const items = [...S.tiles.values()].map((t) => ({ t, r: t.getBoundingClientRect() }));
    items.sort((a, b) => (a.r.top + a.r.left * 0.6) - (b.r.top + b.r.left * 0.6));
    items.forEach((x, i) => x.t.style.setProperty('--delay', `${i * 34}ms`));
  }

  function reveal() {
    if (S.revealed) return;
    S.revealed = true;
    const app = $('#app');
    app.style.transform = '';
    if (S.tiles.size) staggerDoors();
    app.classList.add('revealed');
    if (!reduceMotion()) {
      $('#flash').animate([{ opacity: 0 }, { opacity: 0.8, offset: 0.25 }, { opacity: 0 }], { duration: 900, easing: 'ease-out' });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Guirnalda de luces (blanco y dorado)                                */
  /* ------------------------------------------------------------------ */
  function buildGarland() {
    const g = $('#garland');
    const swags = innerWidth < 600 ? 3 : innerWidth < 1100 ? 4 : 6;
    if (Number(g.dataset.swags) === swags) return;
    g.dataset.swags = swags;
    const w = 1000 / swags;
    const COLORS = [
      [BRAND.blanco, 'rgba(255,255,255,.9)'],
      [BRAND.dorado, 'rgba(242,193,78,.9)'],
    ];
    let d = 'M0 6';
    const bulbs = [];
    for (let i = 0; i < swags; i++) {
      const x0 = i * w;
      d += ` Q${x0 + w / 2} 66 ${x0 + w} 6`;
      for (const t of [0.17, 0.39, 0.61, 0.83]) bulbs.push({ x: x0 + t * w, y: 6 + 120 * t * (1 - t) });
    }
    g.innerHTML = `<svg viewBox="0 0 1000 64" preserveAspectRatio="none"><path d="${d}"/></svg>`
      + bulbs.map((b, i) => {
        const [c, glow] = COLORS[i % COLORS.length];
        return `<span class="bulb" style="left:${(b.x / 10).toFixed(2)}%;top:${(b.y - 1).toFixed(1)}px;--c:${c};--glow:${glow};--r:${i % 2 ? 7 : -7}deg;--d:${((i * 0.37) % 2.4).toFixed(2)}s"></span>`;
      }).join('');
  }

  /* ------------------------------------------------------------------ */
  /* Canvas: nieve, warp (speed-up) y confeti — solo colores de marca    */
  /* ------------------------------------------------------------------ */
  function fitCanvas(c, ctx) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = innerWidth;
    const H = innerHeight;
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { W, H };
  }

  function heartPath(ctx, s) {
    const k = s / 2;
    ctx.beginPath();
    ctx.moveTo(0, k * 0.9);
    ctx.bezierCurveTo(-k * 1.3, k * 0.05, -k * 1.05, -k * 1.15, 0, -k * 0.45);
    ctx.bezierCurveTo(k * 1.05, -k * 1.15, k * 1.3, k * 0.05, 0, k * 0.9);
    ctx.closePath();
  }

  function sparkPath(ctx, s) {
    const k = s / 2;
    const i = k * 0.28;
    ctx.beginPath();
    ctx.moveTo(0, -k);
    ctx.lineTo(i, -i);
    ctx.lineTo(k, 0);
    ctx.lineTo(i, i);
    ctx.lineTo(0, k);
    ctx.lineTo(-i, i);
    ctx.lineTo(-k, 0);
    ctx.lineTo(-i, -i);
    ctx.closePath();
  }

  const Snow = (() => {
    const c = $('#snow');
    const ctx = c.getContext('2d');
    let W = 0;
    let H = 0;
    let flakes = [];
    let raf = 0;
    let last = 0;

    const make = (initial) => {
      const r = Math.random();
      const kind = Math.random();
      return {
        x: Math.random() * W,
        y: initial ? Math.random() * H : -12,
        r: 0.8 + r * 2.6,
        vy: 0.3 + r * 0.7,
        vx: (Math.random() - 0.5) * 0.3,
        ph: Math.random() * Math.PI * 2,
        a: 0.45 + Math.random() * 0.5,
        type: kind < 0.1 ? 'heart' : kind < 0.18 ? 'spark' : 'dot',
        rot: Math.random() * 6.28,
      };
    };

    function resize() {
      ({ W, H } = fitCanvas(c, ctx));
      const target = Math.round(Math.min(110, (W * H) / 11000));
      while (flakes.length < target) flakes.push(make(true));
      flakes.length = target;
    }

    function frame(t) {
      const dt = Math.min(3, (t - last) / 16.67 || 1);
      last = t;
      ctx.clearRect(0, 0, W, H);
      for (const f of flakes) {
        f.ph += 0.012 * dt;
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(f.ph) * 0.3) * dt;
        if (f.y > H + 12 || f.x < -20 || f.x > W + 20) Object.assign(f, make(false));
        ctx.save();
        ctx.globalAlpha = f.a;
        ctx.translate(f.x, f.y);
        if (f.type === 'dot') {
          ctx.fillStyle = BRAND.blanco;
          ctx.beginPath();
          ctx.arc(0, 0, f.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (f.type === 'heart') {
          ctx.rotate(Math.sin(f.ph) * 0.4);
          ctx.fillStyle = BRAND.palo;
          heartPath(ctx, f.r * 4);
          ctx.fill();
        } else {
          ctx.rotate(f.rot + f.ph);
          ctx.fillStyle = BRAND.dorado;
          sparkPath(ctx, f.r * 4.2);
          ctx.fill();
        }
        ctx.restore();
      }
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (reduceMotion()) return;
      resize();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }
    function stop() { cancelAnimationFrame(raf); raf = 0; }

    addEventListener('resize', () => { if (raf) resize(); });
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    return { start };
  })();

  const Warp = (() => {
    const c = $('#warp');
    const ctx = c.getContext('2d');
    let W = 0;
    let H = 0;
    let parts = [];
    let raf = 0;
    let t0 = 0;
    let dur = 1000;

    function frame(t) {
      const p = Math.min(1, Math.max(0, (t - t0) / dur));
      ctx.clearRect(0, 0, W, H);
      const ease = p < 0.62 ? (p / 0.62) ** 2.2 : 1;
      const speed = 5 + ease * 78;
      const alpha = p < 0.1 ? p / 0.1 : p > 0.68 ? Math.max(0, (1 - p) / 0.32) : 1;
      for (const q of parts) {
        const len = 10 + ease * 280 * q.s;
        q.y += speed * q.s;
        if (q.y - len > H) {
          q.y = -Math.random() * H * 0.3;
          q.x = Math.random() * W;
        }
        const g = ctx.createLinearGradient(q.x, q.y - len, q.x, q.y);
        g.addColorStop(0, `rgba(${q.col},0)`);
        g.addColorStop(1, `rgba(${q.col},${(0.9 * alpha).toFixed(3)})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = q.w;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(q.x, q.y - len);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
      if (p < 1) raf = requestAnimationFrame(frame);
      else {
        ctx.clearRect(0, 0, W, H);
        c.hidden = true;
      }
    }

    function start(duration = 1000) {
      dur = duration;
      c.hidden = false;
      ({ W, H } = fitCanvas(c, ctx));
      const cols = ['255,255,255', '255,255,255', '242,193,78', '247,207,216'];
      parts = Array.from({ length: Math.round(W / 8) }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        w: 0.8 + Math.random() * 2.2,
        s: 0.6 + Math.random() * 0.8,
        col: cols[(Math.random() * cols.length) | 0],
      }));
      t0 = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }
    return { start };
  })();

  const FX = (() => {
    const c = $('#fx');
    const ctx = c.getContext('2d');
    let W = 0;
    let H = 0;
    let parts = [];
    let raf = 0;
    // Se leen al momento: si el calendario tiene otra paleta, el confeti usa esos colores.
    const colors = () => [BRAND.rosa, BRAND.palo, BRAND.blanco, BRAND.dorado, BRAND.frambuesa];
    const SHAPES = ['heart', 'rect', 'circle', 'spark'];

    function step() {
      ctx.clearRect(0, 0, W, H);
      parts = parts.filter((p) => p.life < p.max && p.y < H + 40);
      for (const p of parts) {
        p.life += 1;
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + p.g;
        p.x += p.vx + Math.sin(p.life * 0.1 + p.ph) * 0.6;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (p.max - p.life) / 30);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'heart') { heartPath(ctx, p.s * 1.3); ctx.fill(); }
        else if (p.shape === 'rect') ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        else if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, p.s / 2.6, 0, Math.PI * 2); ctx.fill(); }
        else { sparkPath(ctx, p.s * 1.4); ctx.fill(); }
        ctx.restore();
      }
      if (parts.length) raf = requestAnimationFrame(step);
      else {
        ctx.clearRect(0, 0, W, H);
        raf = 0;
      }
    }

    function burst(x, y, n = 120, gold = false) {
      if (reduceMotion()) n = Math.round(n / 4);
      const pal = colors();
      if (!raf) ({ W, H } = fitCanvas(c, ctx));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 3 + Math.random() * 10;
        parts.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 5,
          g: 0.2 + Math.random() * 0.12,
          s: 5 + Math.random() * 8,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 0.3,
          ph: Math.random() * 6.28,
          life: 0,
          max: 90 + Math.random() * 80,
          shape: SHAPES[i % SHAPES.length],
          color: gold && Math.random() < 0.5 ? BRAND.dorado : pal[(Math.random() * pal.length) | 0],
        });
      }
      if (!raf) raf = requestAnimationFrame(step);
    }
    return { burst };
  })();

  /* ------------------------------------------------------------------ */
  /* Inicio                                                              */
  /* ------------------------------------------------------------------ */
  buildGarland();
  addEventListener('resize', buildGarland);
  initCover();
  initTilt();
  Snow.start();
  load().catch((err) => {
    showState(err instanceof CalendarError ? err : new CalendarError('network', ''));
    if (!(err instanceof CalendarError) || err.code === 'network') toast('No se pudo conectar con el servidor');
  });
})();
