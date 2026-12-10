/* Utilidades compartidas de los paneles (cliente y administrador) · desarrollado por analize */
(function (root) {
  'use strict';

  const TZ = 'America/Santiago';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /** h('div.card', { onclick, text, html, ...attrs }, ...hijos) */
  function h(tag, attrs, ...children) {
    const [name, ...classes] = tag.split('.');
    const n = document.createElement(name || 'div');
    if (classes.length) n.className = classes.join(' ');
    if (attrs instanceof Node || typeof attrs === 'string') {
      children.unshift(attrs);
      attrs = null;
    }
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'text') n.textContent = v;
        else if (k === 'html') n.innerHTML = v;
        else if (k === 'class') n.className += ` ${v}`;
        else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.assign(n.dataset, v);
        else if (k === 'style') n.style.cssText = v;
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return n;
  }

  /* ---------------- Formatos ---------------- */
  const moneyFmt = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
  const LOCALE = (root.I18N && root.I18N.locale) || 'es-CL';
  const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
  const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ });
  const dayLongFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
  const dayShortFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', timeZone: TZ });
  const toDate = (v) => (v instanceof Date ? v : new Date(typeof v === 'number' ? v : String(v)));
  const fmt = {
    money: (n) => moneyFmt.format(Number(n) || 0),
    date: (v) => (v ? dateFmt.format(toDate(v)) : '—'),
    dateTime: (v) => (v ? dateTimeFmt.format(toDate(v)).replace(',', ' ·') : '—'),
    dayLong: (v) => dayLongFmt.format(toDate(v)).replace(',', ''),
    dayShort: (v) => dayShortFmt.format(toDate(v)).replace(',', ''),
    ago(v, now = Date.now()) {
      if (!v) return 'nunca';
      const s = Math.max(0, (now - toDate(v).getTime()) / 1000);
      if (s < 60) return 'recién';
      if (s < 3600) return `hace ${Math.round(s / 60)} min`;
      if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
      const d = Math.round(s / 86400);
      return d === 1 ? 'ayer' : `hace ${d} días`;
    },
    plural: (n, one, many) => `${n} ${n === 1 ? one : many}`,
  };

  const CAL_STATE = {
    active: ['Activo', 'active'],
    pending: ['Pago pendiente', 'pending'],
    expired: ['Vencido', 'muted'],
    cancelled: ['Desactivado', 'muted'],
  };
  const ORDER_STATUS = {
    pending: ['Pendiente', 'pending'],
    review: ['Por confirmar', 'review'],
    paid: ['Pagado', 'active'],
    rejected: ['Rechazado', 'muted'],
    cancelled: ['Anulado', 'muted'],
    refunded: ['Reembolsado', 'muted'],
  };
  const METHOD = { mp: 'Mercado Pago', tbk: 'Webpay', transfer: 'Transferencia', prueba: 'Prueba', cortesia: 'Cortesía', codigo: 'Código', gratis: 'Gratis', '': '—' };

  /** "2026-12-24" → "24 de diciembre" (con el año solo si no es el de referencia). Sin zonas horarias de por medio. */
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function dayMonth(iso, refYear) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return '';
    const y = Number(m[1]);
    return `${Number(m[3])} de ${MONTHS[Number(m[2]) - 1]}${refYear && y !== Number(refYear) ? ` de ${y}` : ''}`;
  }

  function chip(map, key) {
    const [label, tone] = map[key] || [key, 'muted'];
    return h(`span.chip.chip--${tone}`, { text: label });
  }

  /* ---------------- API ---------------- */
  let onUnauthorized = null;
  async function api(action, { body, query, method } = {}) {
    const qs = query ? `&${new URLSearchParams(query)}` : '';
    // La cabecera X-Requested-With la exige el servidor en cada POST (protección contra pedidos de otros sitios).
    const opt = { method: method || (body !== undefined ? 'POST' : 'GET'), credentials: 'same-origin', cache: 'no-store', headers: { 'X-Requested-With': 'adviento' } };
    if (body !== undefined) {
      opt.headers['Content-Type'] = 'application/json';
      opt.body = JSON.stringify(body);
    }
    let res;
    try {
      res = await fetch(`api.php?a=${action}${qs}`, opt);
    } catch {
      throw new Error('No hay conexión con el servidor');
    }
    let json = {};
    try { json = await res.json(); } catch { /* nada */ }
    if (res.status === 401 && onUnauthorized) onUnauthorized(json.error);
    if (!res.ok) {
      const err = new Error(json.error || `Error ${res.status}`);
      err.status = res.status;
      err.code = json.code;
      throw err;
    }
    return json;
  }

  /* ---------------- Avisos ---------------- */
  function toast(msg, tone = '') {
    let box = $('#toasts');
    if (!box) {
      box = h('div.toasts', { id: 'toasts', role: 'status', 'aria-live': 'polite' });
      document.body.append(box);
    }
    const t = h(`div.toast${tone ? `.toast--${tone}` : ''}`, { text: msg });
    box.append(t);
    setTimeout(() => {
      t.classList.add('is-out');
      setTimeout(() => t.remove(), 320);
    }, tone === 'error' ? 4200 : 2800);
  }

  /** Diálogo de confirmación con la marca. Devuelve true/false. */
  function confirmDialog({ title, text, ok = 'Confirmar', cancel = 'Cancelar', danger = false, input = null }) {
    return new Promise((resolve) => {
      const field = !input ? null : input.options
        ? h('select.input', { 'aria-label': input.label || title }, ...input.options.map(([v, t]) => h('option', { value: v, text: t, selected: v === input.value })))
        : h('input.input', { type: 'text', value: input.value || '', placeholder: input.placeholder || '', 'aria-label': input.label || title });
      const okBtn = h(`button.btn.${danger ? 'btn--danger' : 'btn--primary'}`, { type: 'button', text: ok });
      const noBtn = h('button.btn.btn--soft', { type: 'button', text: cancel });
      const dlg = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('div.dialog__card', null,
          h('h2.t-title.dialog__title', { text: title }),
          text ? h('p.dialog__text', { text }) : null,
          field ? h('label.field', null, h('span.field__label', { text: input.label || '' }), field, input.hint ? h('span.field__hint', { text: input.hint }) : null) : null,
          h('div.dialog__actions', null, noBtn, okBtn)));
      const close = (v) => {
        dlg.classList.add('is-out');
        document.removeEventListener('keydown', onKey);
        setTimeout(() => dlg.remove(), 200);
        resolve(v);
      };
      const onKey = (e) => { if (e.key === 'Escape') close(false); };
      okBtn.addEventListener('click', () => close(field ? field.value : true));
      if (field) field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); close(field.value); } });
      noBtn.addEventListener('click', () => close(false));
      dlg.addEventListener('click', (e) => { if (e.target === dlg) close(false); });
      document.addEventListener('keydown', onKey);
      document.body.append(dlg);
      (field || okBtn).focus();
    });
  }

  /** Muestra "Guardando…" en un botón mientras corre la promesa. */
  async function busy(btn, label, fn) {
    const old = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = label;
    try { return await fn(); } finally {
      btn.disabled = false;
      btn.innerHTML = old;
    }
  }

  /* ---------------- Imágenes: se reducen antes de subir ---------------- */
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('No se pudo leer la imagen'));
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
  async function compressImage(file, max = 1600, quality = 0.86) {
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
      throw new Error('Usa una foto JPG, PNG o WebP');
    }
    const img = await loadImage(file);
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  }

  /* ---------------- Otros ---------------- */
  function slugify(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/g, '');
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const t = h('textarea', { style: 'position:fixed;opacity:0' });
      t.value = text;
      document.body.append(t);
      t.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { /* nada */ }
      t.remove();
      return ok;
    }
  }

  /** Dirección absoluta de un calendario (para copiar y compartir). */
  const siteBase = () => new URL('./', location.href).href;
  const absLink = (link) => new URL(link, siteBase()).href;
  const prettyLink = (link) => absLink(link).replace(/^https?:\/\//, '').replace(/^www\./, '');

  const cleanRut = (v) => String(v || '').replace(/[^0-9kK]/g, '').toUpperCase();
  function formatRut(v) {
    const c = cleanRut(v).slice(0, 9);
    if (c.length < 2) return c;
    return `${c.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${c.slice(-1)}`;
  }
  function validRut(v) {
    const c = cleanRut(v);
    if (c.length < 7 || c.length > 9) return false;
    const body = c.slice(0, -1);
    if (!/^\d+$/.test(body)) return false;
    let sum = 0;
    let mul = 2;
    for (let i = body.length - 1; i >= 0; i--) {
      sum += Number(body[i]) * mul;
      mul = mul === 7 ? 2 : mul + 1;
    }
    const r = 11 - (sum % 11);
    return (r === 11 ? '0' : r === 10 ? 'K' : String(r)) === c.slice(-1);
  }

  /* ---------------- Claves: mismas reglas que el servidor ---------------- */
  const WEAK = ['password', 'contrasena', 'contraseña', 'clave', 'qwerty', 'asdf', 'abc', 'abcd', 'admin', 'administrador',
    'adviento', 'navidad', 'calendario', 'amor', 'teamo', 'hola', 'chile', 'analize', 'usuario', 'user'];
  /** '' si la clave sirve; si no, el motivo. */
  function passProblem(pass, min) {
    const p = String(pass || '');
    if (p.length < min) return `La clave debe tener al menos ${min} caracteres`;
    if (new TextEncoder().encode(p).length > 72) return 'La clave puede tener hasta 72 caracteres';
    if (!/\p{L}/u.test(p) || !/\d/.test(p)) return 'Usa letras y números en tu clave';
    const letters = p.toLowerCase().replace(/[^\p{L}]+/gu, '');
    if (WEAK.includes(letters) || /^(.)\1+$/u.test(letters)) return 'Esa clave es muy fácil de adivinar. Elige otra.';
    return '';
  }
  /** Reglas visibles que se marcan mientras se escribe la clave. */
  function passRules(input, min) {
    const rules = [
      [`Al menos ${min} caracteres`, (v) => v.length >= min],
      ['Letras y números', (v) => /\p{L}/u.test(v) && /\d/.test(v)],
    ];
    const items = rules.map(([label]) => h('li.rules__item', null, h('span.rules__dot', { html: stroke('<path d="m5 12 4.5 4.5L19 7"/>') }), h('span', { text: label })));
    const update = () => rules.forEach(([, ok], i) => items[i].classList.toggle('is-ok', ok(input.value)));
    input.addEventListener('input', update);
    update();
    return h('ul.rules', { 'aria-label': 'Requisitos de la clave' }, ...items);
  }

  /* ---------------- Íconos (trazo, 24×24) ---------------- */
  const stroke = (d, extra = '') => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
  const ICON = {
    back: stroke('<path d="M15 18l-6-6 6-6"/>'),
    next: stroke('<path d="M9 6l6 6-6 6"/>'),
    plus: stroke('<path d="M12 5v14M5 12h14"/>'),
    close: stroke('<path d="M6 6l12 12M18 6 6 18"/>'),
    check: stroke('<path d="m5 12 4.5 4.5L19 7"/>'),
    copy: stroke('<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>'),
    link: stroke('<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>'),
    eye: stroke('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
    edit: stroke('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
    trash: stroke('<path d="M4.5 7h15M9.5 7V5h5v2M6.5 7l1 12.5h9l1-12.5"/>'),
    photo: stroke('<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m4.5 17 4.5-4.5 3.5 3.5 2.5-2.5 4.5 4.5"/>'),
    message: stroke('<path d="M5 18.5 3.5 21V6.5a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3z"/><path d="M8 9h8M8 13h5"/>'),
    lock: stroke('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
    gift: stroke('<rect x="3.5" y="8.5" width="17" height="5" rx="1.5"/><path d="M5.5 13.5v7h13v-7M12 8.5v12M12 8.5C10 4 6 4.5 6.5 7c.4 1.6 3.5 1.5 5.5 1.5zm0 0c2-4.5 6-4 5.5-1.5-.4 1.6-3.5 1.5-5.5 1.5z"/>'),
    card: stroke('<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>'),
    bank: stroke('<path d="M3.5 9.5 12 4.5l8.5 5M5.5 10v7M10 10v7M14 10v7M18.5 10v7M3.5 19.5h17"/>'),
    flask: stroke('<path d="M9.5 3.5h5M10.5 3.5v5.5L5 18.5a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L13.5 9V3.5M7.5 14.5h9"/>'),
    chart: stroke('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    calendar: stroke('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    user: stroke('<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c.9-4 3.8-6 7.5-6s6.6 2 7.5 6"/>'),
    users: stroke('<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14.8c1.8.7 3 2.4 3.5 5.2"/>'),
    settings: stroke('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    logout: stroke('<path d="M14.5 4.5h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3M10 16.5 5.5 12 10 7.5M5.5 12H15"/>'),
    home: stroke('<path d="M3.5 11 12 4l8.5 7M5.5 9.5v10h13v-10"/>'),
    search: stroke('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
    whatsapp: '<svg class="i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5zm0 17.3a7.8 7.8 0 0 1-4-1.1l-.3-.2-2.8.8.8-2.7-.2-.3A7.8 7.8 0 1 1 12 19.8zm4.3-5.8c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1l-.7.9c-.1.2-.3.2-.5.1a6.4 6.4 0 0 1-3.2-2.8c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.7-1.7c-.2-.4-.4-.4-.5-.4h-.5a.9.9 0 0 0-.6.3 2.7 2.7 0 0 0-.8 2c0 1.2.9 2.3 1 2.5.1.2 1.7 2.6 4.1 3.6 1.5.7 2.1.7 2.9.6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1l-.3-.3z"/></svg>',
    external: stroke('<path d="M14 4.5h5.5V10M19.5 4.5 11 13M17 13.5v4a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h4"/>'),
    share: stroke('<circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.8" r="2.6"/><circle cx="17.5" cy="18.2" r="2.6"/><path d="m8.4 10.7 6.8-3.6M8.4 13.3l6.8 3.6"/>'),
    tag: stroke('<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7a1 1 0 0 1 .7.3l7.6 7.6a1 1 0 0 1 0 1.4l-7.7 7.7a1 1 0 0 1-1.4 0l-7.6-7.6a1 1 0 0 1-.3-.7z"/><circle cx="8" cy="8" r="1.6"/>'),
    shield: stroke('<path d="M12 3.5 5 6v5.5c0 4.5 3 7.6 7 9 4-1.4 7-4.5 7-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>'),
    mail: stroke('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>'),
    spark: '<svg class="i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5 14.2 9.8 21.5 12l-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2z"/></svg>',
  };
  const icon = (name) => h('span.ico', { html: ICON[name] || '' });

  const BOW = '<svg class="mark" viewBox="0 0 200 140" aria-hidden="true">'
    + '<path class="mark__loop" d="M98 62C80 30 40 6 22 22 6 36 18 70 48 76c20 4 38-2 50-14z"/>'
    + '<path class="mark__loop" d="M102 62c18-32 58-56 76-40 16 14 4 48-26 54-20 4-38-2-50-14z"/>'
    + '<path class="mark__loop" d="M92 70 60 132l14-6 8 14 18-62zM108 70l32 62-14-6-8 14-18-62z"/>'
    + '<rect class="mark__knot" x="83" y="50" width="34" height="30" rx="12"/></svg>';

  root.Panel = {
    $, $$, h, fmt, chip, CAL_STATE, ORDER_STATUS, METHOD, dayMonth, api,
    setUnauthorized: (fn) => { onUnauthorized = fn; },
    toast, confirmDialog, busy, compressImage, slugify, copyText, absLink, prettyLink,
    cleanRut, formatRut, validRut, passProblem, passRules, ICON, icon, BOW,
  };
})(window);
