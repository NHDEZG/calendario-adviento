/* Calendario de Adviento — sistema de las 24 ventanas · desarrollado por analize
 *
 * Reglas de marca (ver /marca):
 *  - 4 combinaciones de color, todas de la paleta: rosa, palo, blanco, frambuesa.
 *  - 4 patrones: lunares, rayas, cuadrillé, liso.
 *  - Número siempre arriba a la izquierda (Fraunces), candado arriba a la derecha, ícono al centro.
 *  - Dorado solo para luz (estrellas, llamas, luces, destellos).
 */
(function (root) {
  'use strict';

  /* Teléfonos antiguos (iPhone con iOS 15 o anterior y navegadores viejos) no conocen las unidades "cq"
     que dan tamaño a cada ventana: sin esto el calendario quedaría sin alto y las ventanas no se verían.
     Aquí se calculan en píxeles con el tamaño real de cada ventana (ver --cqmin en brand.css). */
  (function cqFallback() {
    const doc = root.document;
    const CSSx = root.CSS;
    if (!doc || !CSSx || !CSSx.supports || CSSx.supports('width', '1cqmin') || !('ResizeObserver' in root)) return;
    const SEL = '.face, .opened, .board';
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const el = e.target;
        const w = e.contentRect.width / 100;
        // .board solo mide su ancho: su alto se toma de la pantalla, como hace el navegador.
        const hgt = el.classList.contains('board') ? root.innerHeight / 100 : e.contentRect.height / 100;
        el.style.setProperty('--cqw', `${w}px`);
        el.style.setProperty('--cqh', `${hgt}px`);
        el.style.setProperty('--cqmin', `${Math.min(w, hgt)}px`);
        el.style.setProperty('--cqmax', `${Math.max(w, hgt)}px`);
      }
    });
    const seen = new WeakSet();
    const watch = (n) => {
      if (seen.has(n)) return;
      seen.add(n);
      ro.observe(n);
    };
    const scan = (n) => {
      if (n.nodeType !== 1) return;
      if (n.matches(SEL)) watch(n);
      n.querySelectorAll(SEL).forEach(watch);
    };
    const start = () => {
      scan(doc.documentElement);
      new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach(scan); })
        .observe(doc.documentElement, { childList: true, subtree: true });
    };
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
    else start();
  })();

  // Los colores se leen de las variables de brand.css: así la paleta que elige cada cliente recolorea todas las ventanas.
  const C = { rosa: 'var(--rosa)', frambuesa: 'var(--frambuesa)', palo: 'var(--palo)', blanco: 'var(--blanco)' };

  /* bg = fondo · fg = dibujo · ac = acento · num = número · pa = patrón */
  const PALETTES = {
    rosa:      { bg: C.rosa,      fg: C.blanco, ac: C.palo,      num: C.blanco,    pa: 'rgba(255,255,255,.18)' },
    palo:      { bg: C.palo,      fg: C.rosa,   ac: C.frambuesa, num: C.frambuesa, pa: 'rgba(255,255,255,.55)' },
    blanco:    { bg: C.blanco,    fg: C.rosa,   ac: C.palo,      num: C.frambuesa, pa: 'rgba(var(--palo-rgb),.55)' },
    frambuesa: { bg: C.frambuesa, fg: C.palo,   ac: C.rosa,      num: C.blanco,    pa: 'rgba(255,255,255,.08)' },
  };

  /* Paletas que el cliente puede elegir para su calendario (después de pagar).
     Todas siguen la misma estructura de la marca: principal, oscuro, suave, blanco y dorado solo para luz. */
  const THEMES = {
    rosa:    { name: 'Rosa Navidad',     rosa: '#FF2E88', frambuesa: '#8E0F43', palo: '#F7CFD8' },
    rojo:    { name: 'Rojo clásico',     rosa: '#E0283C', frambuesa: '#7A1020', palo: '#F7D4D2' },
    bosque:  { name: 'Bosque nevado',    rosa: '#1E8A5A', frambuesa: '#0F4A33', palo: '#D3EEDF' },
    noche:   { name: 'Noche estrellada', rosa: '#3D63DD', frambuesa: '#1A2B6B', palo: '#D8E1FA' },
    lavanda: { name: 'Lavanda',          rosa: '#9A5CE0', frambuesa: '#4A2878', palo: '#E8DCF8' },
  };
  const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');
  /** Variables CSS de una paleta (para el calendario o para una vista previa). */
  function themeVars(id) {
    const t = THEMES[id] || THEMES.rosa;
    return {
      '--rosa': t.rosa, '--frambuesa': t.frambuesa, '--palo': t.palo,
      '--rosa-rgb': rgbOf(t.rosa), '--frambuesa-rgb': rgbOf(t.frambuesa), '--palo-rgb': rgbOf(t.palo),
    };
  }
  function applyTheme(el, id) {
    const vars = themeVars(id);
    Object.keys(vars).forEach((k) => el.style.setProperty(k, vars[k]));
  }

  const DESIGNS = {
    1:  { pal: 'rosa',      pat: 'cuadrille', icon: 'bow',         name: 'Moño' },
    2:  { pal: 'blanco',    pat: 'lunares',   icon: 'ornament',    name: 'Esfera' },
    3:  { pal: 'palo',      pat: 'rayas',     icon: 'candycane',   name: 'Bastón' },
    4:  { pal: 'frambuesa', pat: 'lunares',   icon: 'mitten',      name: 'Guante' },
    5:  { pal: 'palo',      pat: 'cuadrille', icon: 'gingerbread', name: 'Galletita' },
    6:  { pal: 'frambuesa', pat: 'liso',      icon: 'snowflake',   name: 'Copo' },
    7:  { pal: 'rosa',      pat: 'rayas',     icon: 'bell',        name: 'Campana' },
    8:  { pal: 'blanco',    pat: 'cuadrille', icon: 'mug',         name: 'Chocolate' },
    9:  { pal: 'blanco',    pat: 'liso',      icon: 'holly',       name: 'Acebo' },
    10: { pal: 'rosa',      pat: 'lunares',   icon: 'stocking',    name: 'Calcetín' },
    11: { pal: 'frambuesa', pat: 'rayas',     icon: 'candle',      name: 'Vela' },
    12: { pal: 'palo',      pat: 'lunares',   icon: 'snowman',     name: 'Mono de nieve' },
    13: { pal: 'blanco',    pat: 'rayas',     icon: 'letter',      name: 'Carta' },
    14: { pal: 'rosa',      pat: 'liso',      icon: 'heart',       name: 'Corazón' },
    15: { pal: 'palo',      pat: 'liso',      icon: 'reindeer',    name: 'Reno' },
    16: { pal: 'blanco',    pat: 'lunares',   icon: 'wreath',      name: 'Corona' },
    17: { pal: 'frambuesa', pat: 'cuadrille', icon: 'lights',      name: 'Luces' },
    18: { pal: 'palo',      pat: 'rayas',     icon: 'star',        name: 'Estrella' },
    19: { pal: 'palo',      pat: 'lunares',   icon: 'cookie',      name: 'Galleta' },
    20: { pal: 'blanco',    pat: 'cuadrille', icon: 'gift',        name: 'Regalo' },
    21: { pal: 'frambuesa', pat: 'lunares',   icon: 'moon',        name: 'Luna' },
    22: { pal: 'rosa',      pat: 'cuadrille', icon: 'mistletoe',   name: 'Muérdago' },
    23: { pal: 'frambuesa', pat: 'liso',      icon: 'globe',       name: 'Bola de nieve' },
    24: { pal: 'rosa',      pat: 'rayas',     icon: 'tree',        name: 'Nochebuena', special: true, caption: 'Nochebuena' },
  };

  /* Posición en la grilla: [columna, fila, ancho, alto] — escritorio 6×5, celular 3×10 */
  const LAYOUT = {
    desktop: {
      7: [1, 1], 15: [2, 1], 1: [3, 1, 2, 1], 19: [5, 1], 3: [6, 1],
      12: [1, 2, 1, 2], 22: [2, 2], 24: [3, 2, 2, 2], 9: [5, 2], 5: [6, 2],
      14: [2, 3], 2: [5, 3], 20: [6, 3],
      11: [1, 4], 18: [2, 4, 2, 1], 17: [4, 4], 6: [5, 4], 23: [6, 4],
      10: [1, 5], 4: [2, 5], 16: [3, 5], 13: [4, 5], 8: [5, 5], 21: [6, 5],
    },
    mobile: {
      1: [1, 1, 2, 1], 7: [3, 1],
      15: [1, 2], 19: [2, 2], 3: [3, 2],
      12: [1, 3, 1, 2], 22: [2, 3], 9: [3, 3],
      5: [2, 4], 14: [3, 4],
      2: [1, 5], 20: [2, 5], 11: [3, 5],
      18: [1, 6, 2, 1], 17: [3, 6],
      6: [1, 7], 23: [2, 7], 10: [3, 7],
      24: [1, 8, 2, 2], 4: [3, 8],
      16: [3, 9],
      13: [1, 10], 8: [2, 10], 21: [3, 10],
    },
  };

  /* Planes más cortos: siempre terminan el 24. 14 días (11–24): escritorio 5×4 · 7 días (18–24): escritorio 4×3 */
  const LAYOUTS = {
    24: { cols: { desktop: 6, mobile: 3 }, ...LAYOUT },
    14: {
      cols: { desktop: 5, mobile: 3 },
      desktop: {
        11: [1, 1, 2, 1], 15: [3, 1], 19: [4, 1], 13: [5, 1, 1, 2],
        22: [1, 2], 24: [2, 2, 2, 2], 14: [4, 2],
        20: [1, 3], 17: [4, 3], 12: [5, 3],
        16: [1, 4], 21: [2, 4], 18: [3, 4, 2, 1], 23: [5, 4],
      },
      mobile: {
        11: [1, 1, 2, 1], 15: [3, 1],
        13: [1, 2, 1, 2], 19: [2, 2], 22: [3, 2],
        14: [2, 3], 12: [3, 3],
        24: [1, 4, 2, 2], 17: [3, 4],
        20: [3, 5],
        18: [1, 6, 2, 1], 16: [3, 6],
        21: [1, 7], 23: [2, 7, 2, 1],
      },
    },
    7: {
      cols: { desktop: 4, mobile: 3 },
      desktop: {
        18: [1, 1, 2, 1], 19: [3, 1], 20: [4, 1],
        24: [1, 2, 2, 2], 21: [3, 2, 2, 1],
        22: [3, 3], 23: [4, 3],
      },
      mobile: {
        18: [1, 1, 2, 1], 19: [3, 1],
        24: [1, 2, 2, 2], 20: [3, 2],
        21: [3, 3],
        22: [1, 4], 23: [2, 4, 2, 1],
      },
    },
  };

  /* ---------------- helpers SVG ---------------- */
  const HEART = 'M0 .9C-.6.5-1 .1-1-.35-1-.7-.73-.95-.42-.95-.22-.95-.07-.85 0-.7.07-.85.22-.95.42-.95.73-.95 1-.7 1-.35 1 .1.6.5 0 .9z';
  const SPARK = 'M0-1 .22-.22 1 0 .22.22 0 1-.22.22-1 0-.22-.22z';
  const heart = (x, y, s, cls = '') => `<path class="${cls}" transform="translate(${x} ${y}) scale(${s})" d="${HEART}"/>`;
  const spark = (x, y, s) => `<path class="g tw" transform="translate(${x} ${y}) scale(${s})" d="${SPARK}"/>`;
  const svg = (inner) => `<svg class="ic" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${inner}</svg>`;

  const snowArms = Array.from({ length: 6 }, (_, i) =>
    `<g transform="rotate(${i * 60} 32 32)"><path d="M32 32V6M25.5 11l6.5 6.5 6.5-6.5M27.5 20.5l4.5 4.5 4.5-4.5"/></g>`).join('');

  const wreathBerries = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2 - Math.PI / 2 + 0.3;
    const r = i % 2 ? 23 : 16;
    return `<circle class="k" cx="${(32 + Math.cos(a) * r).toFixed(1)}" cy="${(32 + Math.sin(a) * r).toFixed(1)}" r="2.3"/>`;
  }).join('');

  const bulb = (x, y, r, c, i) =>
    `<g transform="translate(${x} ${y}) rotate(${r})"><rect class="g" x="-2.2" y="-1" width="4.4" height="4" rx="1"/><path class="bulb ${c}" style="animation-delay:${(i * 0.27).toFixed(2)}s" d="M0 3c3.2 0 5 4.4 5 7.6a5 5 0 0 1-10 0C-5 7.4-3.2 3 0 3z"/></g>`;

  const ICONS = {
    bow: svg(`
      <path d="M30 30C24 18 10 12 6 19c-4 7 2 16 12 16 5 0 9-2 12-5z"/>
      <path d="M34 30c6-12 20-18 24-11 4 7-2 16-12 16-5 0-9-2-12-5z"/>
      <path class="d" d="M29 30c-5-7-12-11-17-10 6 1 11 5 17 10zM35 30c5-7 12-11 17-10-6 1-11 5-17 10z"/>
      <path d="M29 33 21 56l6-2.5 3.5 5.5L33 34zM35 33l8 23-6-2.5-3.5 5.5L31 34z"/>
      <rect class="s" x="26.5" y="25" width="11" height="12" rx="4.5"/>
      ${spark(56, 8, 3.2)}${spark(9, 50, 2.4)}`),

    ornament: svg(`
      <path class="sk" stroke-width="2.4" d="M28.5 9.5c0-4.5 7-4.5 7 0"/>
      <rect class="k" x="26" y="9" width="12" height="7" rx="2"/>
      <circle cx="32" cy="38" r="22"/>
      <rect class="s" x="10.6" y="33" width="42.8" height="9" rx="1"/>
      <path class="sk" stroke-width="1.6" d="M14 39.5l3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3"/>
      <circle class="w" cx="32" cy="24" r="2"/><circle class="w" cx="24" cy="51" r="1.6"/><circle class="w" cx="40" cy="51" r="1.6"/>
      <ellipse class="w" opacity=".45" cx="22" cy="27" rx="5" ry="3" transform="rotate(-35 22 27)"/>`),

    candycane: svg(`
      <path class="cc" d="M24 58V25a12 12 0 0 1 24 0v5"/>
      <path class="cc2" d="M24 58V25a12 12 0 0 1 24 0v5"/>
      <path class="s" d="M23 40c-4-4-10-3-9 1s6 3 9 0zm2 0c4-4 10-3 9 1s-6 3-9 0z"/>
      <path class="s" d="M23 41l-4 9 3-1 2 3 1-10zm2 0l4 9-3-1-2 3-1-10z"/>
      <circle class="s" cx="24" cy="40.5" r="2.6"/>
      ${spark(54, 50, 3)}`),

    mitten: svg(`
      <path d="M18 44V22a14 14 0 0 1 28 0v7l4.2-4.2c2.6-2.6 7.3-1.1 7.3 2.9 0 1.3-.5 2.5-1.4 3.4L46 41.4V44z"/>
      <rect class="s" x="15" y="43" width="34" height="14" rx="5"/>
      <path class="sw" stroke-width="2.6" stroke-dasharray=".1 5" d="M20 50h24"/>
      ${heart(32, 29, 6.5, 's')}`),

    gingerbread: svg(`
      <circle cx="32" cy="14" r="9"/>
      <path d="M25 22h14c2 0 3.4.6 4.8 1.4l7.4 4.4c2.8 1.7 1.6 6-1.7 5.6L42 32.5v8.5l6.6 11.8c1.7 3-1.7 6.1-4.4 4L32 47.5l-12.2 9.3c-2.7 2.1-6.1-1-4.4-4L22 41v-8.5l-7.5.9c-3.3.4-4.5-3.9-1.7-5.6l7.4-4.4C21.6 22.6 23 22 25 22z"/>
      <circle class="k" cx="28.6" cy="12.6" r="1.5"/><circle class="k" cx="35.4" cy="12.6" r="1.5"/>
      <path class="sw" stroke-width="1.8" d="M28.4 16.8c2.4 1.9 4.8 1.9 7.2 0M14.6 29.6l2 1.5 2-1.5M45.4 29.6l2 1.5 2-1.5M19.6 51.8l2 1 1.5-2M44.4 51.8l-2 1-1.5-2"/>
      <circle class="w" cx="32" cy="29" r="2.2"/><circle class="w" cx="32" cy="36" r="2.2"/>
      <path class="k" d="M27.5 23.2h9L32 26z"/>`),

    snowflake: svg(`
      <g class="st spin" stroke-width="3.4">${snowArms}</g>
      <circle class="s" cx="32" cy="32" r="4.5"/>`),

    bell: svg(`
      <g class="swing">
        <path d="M32 12c-10 0-16 8-16 18v9l-4.5 6.5c-.9 1.4.1 3.5 1.8 3.5h37.4c1.7 0 2.7-2.1 1.8-3.5L48 39v-9c0-10-6-18-16-18z"/>
        <rect class="s" x="17" y="38" width="30" height="4" rx="2"/>
        <circle class="w" cx="32" cy="53.5" r="5"/>
      </g>
      <path class="s" d="M30 10c-3-5-10-4-9.5.5S27 13 30 11.5zm4 0c3-5 10-4 9.5.5S37 13 34 11.5z"/>
      <circle class="s" cx="32" cy="10.8" r="2.8"/>`),

    mug: svg(`
      <path class="steam" d="M21 15c-2.5-3.5 2.5-5 0-9M29 15c-2.5-3.5 2.5-5 0-9M37 15c-2.5-3.5 2.5-5 0-9"/>
      <path class="st" stroke-width="4.5" d="M46 30h3.5a7.5 7.5 0 0 1 0 15H46"/>
      <path d="M11 21h36v24c0 7-5.4 12-12 12H23c-6.6 0-12-5-12-12z"/>
      <rect class="k" x="13" y="21" width="32" height="4.5" rx="1"/>
      <rect class="w" x="16" y="17" width="6.5" height="6.5" rx="1.8"/>
      <rect class="w" x="25" y="16" width="6.5" height="6.5" rx="1.8" transform="rotate(14 28 19)"/>
      <rect class="w" x="34" y="17.5" width="6.5" height="6.5" rx="1.8"/>
      ${heart(29, 39, 7, 'w')}`),

    holly: svg(`
      <path d="M31 31c-4-9-13-14-24-13 2.6 2.4 2.4 5.4.4 7.6 4 .4 6 2.6 6 6.4 3-1.6 6.4-.6 8 2.4 2-3 5.6-3.4 9.6-3.4z"/>
      <path d="M33 31c4-9 13-14 24-13-2.6 2.4-2.4 5.4-.4 7.6-4 .4-6 2.6-6 6.4-3-1.6-6.4-.6-8 2.4-2-3-5.6-3.4-9.6-3.4z"/>
      <path class="lv" d="M30 30c-6-6-12-8-19-8M34 30c6-6 12-8 19-8"/>
      <circle class="k" cx="32" cy="36" r="6.2"/><circle class="k" cx="24.2" cy="41.5" r="5.6"/><circle class="k" cx="39.8" cy="41.5" r="5.6"/>
      <circle class="w" opacity=".55" cx="30" cy="33.8" r="1.7"/><circle class="w" opacity=".55" cx="22.6" cy="39.5" r="1.5"/><circle class="w" opacity=".55" cx="38.2" cy="39.5" r="1.5"/>
      ${spark(53, 50, 3)}`),

    stocking: svg(`
      <path d="M21 14h22v22c0 3-1 5.6-3.2 7.8l-9.4 9.4c-4.6 4.6-12.4 4-16-1.6-3-4.6-1.6-10.6 3-13.6l3.6-2.4z"/>
      <path class="s" d="M12.8 46.5c2.6-.2 6 1.6 7.4 5.4.5 1.4.3 2.8-.4 3.7-3.7-.4-7-3.2-7.6-6.6-.2-1 0-1.9.6-2.5z"/>
      <rect class="s" x="18" y="7" width="28" height="11" rx="4"/>
      <path class="sw" stroke-width="2.4" stroke-dasharray=".1 4.6" d="M22 12.5h20"/>
      <path class="g" d="M31 26l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5-3.7-3.4 5-.6z"/>`),

    candle: svg(`
      <ellipse class="glow" cx="32" cy="15" rx="13" ry="14"/>
      <g class="flicker">
        <path class="g" d="M32 3c5 6.5 7.5 10.5 7.5 14a7.5 7.5 0 0 1-15 0C24.5 13.5 27 9.5 32 3z"/>
        <path class="w" d="M32 10c2.3 3.2 3.3 5.2 3.3 7a3.3 3.3 0 0 1-6.6 0c0-1.8 1-3.8 3.3-7z"/>
      </g>
      <rect x="31" y="21.5" width="2" height="5" rx="1"/>
      <rect x="23" y="26" width="18" height="30" rx="3"/>
      <path class="s" d="M23 30v-1c0-1.7 1.3-3 3-3h12c1.7 0 3 1.3 3 3v3c0 1.4-1.6 1.8-2.4.7-.7-1-2.2-1-2.6.3l-.6 2c-.5 1.6-2.8 1.5-3.1-.2l-.3-1.4c-.3-1.4-2.4-1.4-2.7 0-.4 1.6-2.6 1.8-3.1.2z"/>
      <rect class="s" x="16" y="54" width="32" height="6" rx="3"/>`),

    snowman: svg(`
      <path class="st" stroke-width="2.2" d="M18 40l-9-6M46 40l9-6M11.5 35.6l-1.4-4M52.5 35.6l1.4-4"/>
      <circle class="w" cx="32" cy="45" r="15"/>
      <circle class="w" cx="32" cy="23" r="10.5"/>
      <rect x="21" y="12" width="22" height="3.4" rx="1.7"/>
      <rect x="24.5" y="1.5" width="15" height="11.5" rx="2"/>
      <rect class="s" x="24.5" y="8.6" width="15" height="3"/>
      <circle class="k" cx="28.2" cy="21" r="1.6"/><circle class="k" cx="35.8" cy="21" r="1.6"/>
      <path class="r" d="M32 24l8 2.2-8 1.6z"/>
      <path class="s" d="M21.5 31.5c6.5 3 14.5 3 21 0v4.5c-6.5 3-14.5 3-21 0z"/>
      <path class="s" d="M36 34h5l1 11h-5z"/>
      <circle class="k" cx="32" cy="42" r="1.7"/><circle class="k" cx="32" cy="49" r="1.7"/>`),

    letter: svg(`
      <rect x="7" y="18" width="50" height="34" rx="4"/>
      <path class="sw" stroke-width="2.4" d="M9.5 21l22.5 17 22.5-17"/>
      <path class="sw" stroke-width="1.8" opacity=".6" d="M9.5 49.5l16-13M54.5 49.5l-16-13"/>
      ${heart(32, 39, 7.5, 'w')}
      ${heart(48, 9, 3.6, 'float')}${heart(55, 15, 2.4, 'k float2')}`),

    heart: svg(`
      <path class="beat" d="M32 57S5 41 5 21.5C5 13 11.5 7 19.5 7c5.4 0 10 3 12.5 7.4C34.5 10 39.1 7 44.5 7 52.5 7 59 13 59 21.5 59 41 32 57 32 57z"/>
      <path class="s" opacity=".6" d="M13 18c1.5-4.5 5.5-6.5 9.5-6-3.8 1.4-6.6 4-8 8z"/>
      ${spark(57, 8, 3.4)}${spark(6, 48, 2.6)}`),

    reindeer: svg(`
      <path class="sa" stroke-width="3" d="M22 24c-6-4-8-11-6-18M16.5 14.5 10 11.5M19 20.5l-7 1.5M42 24c6-4 8-11 6-18M47.5 14.5l6.5-3M45 20.5l7 1.5"/>
      <ellipse cx="16.5" cy="29" rx="6.5" ry="3.6" transform="rotate(-28 16.5 29)"/>
      <ellipse cx="47.5" cy="29" rx="6.5" ry="3.6" transform="rotate(28 47.5 29)"/>
      <path d="M32 19c-8.5 0-14 6.5-14 15 0 10 5.5 22 14 22s14-12 14-22c0-8.5-5.5-15-14-15z"/>
      <ellipse class="mz" cx="32" cy="47" rx="9.5" ry="7.5"/>
      <circle class="k" cx="32" cy="44" r="5"/><circle class="w" opacity=".6" cx="30.4" cy="42.5" r="1.4"/>
      <circle class="w" cx="26" cy="33" r="3.2"/><circle class="k" cx="26.6" cy="33.6" r="1.6"/>
      <circle class="w" cx="38" cy="33" r="3.2"/><circle class="k" cx="38.6" cy="33.6" r="1.6"/>`),

    wreath: svg(`
      <circle class="ring" cx="32" cy="31" r="19"/>
      <circle class="ring2" cx="32" cy="31" r="19"/>
      <circle class="ring3" cx="32" cy="31" r="23.5"/>
      <g transform="translate(0 -1)">${wreathBerries}</g>
      <path class="k" d="M31 50c-4-6-12-8-13-3s8 6 13 3zm2 0c4-6 12-8 13-3s-8 6-13 3z"/>
      <path class="k" d="M30.5 51 25 61l4-1 2 3 1.5-11zm3 0L39 61l-4-1-2 3-1.5-11z"/>
      <circle class="w" cx="32" cy="50.5" r="2.8"/>`),

    lights: svg(`
      <path class="wire" d="M2 10c10 10 20 12 30 6s20-4 30 6"/>
      <path class="wire" d="M2 34c10 10 20 12 30 6s20-4 30 6"/>
      ${bulb(9, 15.5, 14, 'b1', 0)}${bulb(20, 19.5, 4, 'b2', 1)}${bulb(32, 16, -8, 'b3', 2)}${bulb(44, 15.6, 6, 'b4', 3)}${bulb(56, 20, -12, 'b1', 4)}
      ${bulb(9, 39.5, -10, 'b3', 5)}${bulb(20, 43.5, 6, 'b4', 6)}${bulb(32, 40, -4, 'b1', 7)}${bulb(44, 39.6, 10, 'b2', 8)}${bulb(56, 44, -8, 'b3', 9)}`),

    star: svg(`
      <circle class="glow" cx="32" cy="31" r="26"/>
      <path class="g pulse" d="M32 4l7.9 16.8 18.4 2.3-13.5 12.7 3.5 18.2L32 45l-16.3 9 3.5-18.2L5.7 23.1l18.4-2.3z"/>
      <path class="w" opacity=".55" d="M32 14l4.6 9.8 10.7 1.3-7.9 7.4 2 10.6L32 37.9l-9.4 5.2 2-10.6-7.9-7.4 10.7-1.3z"/>
      ${spark(56, 52, 3.4)}${spark(9, 54, 2.4)}`),

    cookie: svg(`
      <circle cx="32" cy="32" r="25"/>
      <circle class="bite" cx="55" cy="15" r="7"/><circle class="bite" cx="49.5" cy="9" r="4.5"/>
      <circle class="sw" stroke-width="2.2" stroke-dasharray="2.5 3.5" cx="32" cy="32" r="19.5"/>
      ${heart(32, 33, 10, 'k')}
      <rect class="w" x="17" y="22" width="5" height="1.8" rx=".9" transform="rotate(30 19.5 23)"/>
      <rect class="k" x="42" y="40" width="5" height="1.8" rx=".9" transform="rotate(-25 44.5 41)"/>
      <rect class="w" x="20" y="44" width="5" height="1.8" rx=".9" transform="rotate(-40 22.5 45)"/>
      <rect class="k" x="23" y="17" width="5" height="1.8" rx=".9" transform="rotate(70 25.5 18)"/>
      <rect class="w" x="42" y="27" width="5" height="1.8" rx=".9" transform="rotate(10 44.5 28)"/>`),

    gift: svg(`
      <rect x="10" y="27" width="44" height="31" rx="3"/>
      <rect x="7" y="19" width="50" height="11" rx="3"/>
      <rect class="d" x="10" y="30" width="44" height="3"/>
      <rect class="w" x="28" y="19" width="8" height="39"/>
      <path class="w" d="M31 19c-4-8-14-11-15-5-1 5 9 6 15 5zm2 0c4-8 14-11 15-5 1 5-9 6-15 5z"/>
      <circle class="k" cx="32" cy="19" r="3"/>
      ${spark(56, 10, 3)}`),

    moon: svg(`
      <circle class="glow" cx="30" cy="32" r="26"/>
      <path class="g" d="M40 7a25 25 0 1 0 17 36A21 21 0 1 1 40 7z"/>
      <path class="sk" stroke-width="2" d="M19.5 33.5c2 2 5 2 7 0"/>
      <circle class="s" opacity=".55" cx="25" cy="40" r="2.6"/>
      ${spark(47, 21, 4)}${spark(54, 33, 2.6)}${spark(44, 46, 2.2)}${spark(10, 12, 2)}`),

    mistletoe: svg(`
      <path class="st" stroke-width="1.6" d="M32 0v13"/>
      <path class="k" d="M31 13c-3-5-9-5-9-1.5S28 15 31 14zm2 0c3-5 9-5 9-1.5S36 15 33 14z"/>
      <path class="s" d="M31 18c-7 1-15 7-18 17 9 0 15-7 18-17z"/>
      <path class="s" d="M33 18c7 1 15 7 18 17-9 0-15-7-18-17z"/>
      <path d="M31.5 20c-4 4-6 13-3 21 4-5 5-14 3-21z"/>
      <path d="M32.5 20c4 4 6 13 3 21-4-5-5-14-3-21z"/>
      <circle class="wb" cx="32" cy="20" r="3.4"/><circle class="wb" cx="27.6" cy="23" r="3"/><circle class="wb" cx="36.4" cy="23" r="3"/>
      ${heart(14, 50, 4.4, 'float')}${heart(50, 54, 3.4, 'float2')}${heart(33, 56, 2.4, 's float')}`),

    globe: svg(`
      <circle class="gl" cx="32" cy="28" r="22"/>
      <path d="M32 13l-7.5 10.5h4.5L22.5 32h19L35 23.5h4.5z"/>
      <rect class="s" x="30.5" y="32" width="3" height="3.5"/>
      <path class="w" d="M11.6 36a22 22 0 0 0 40.8 0c-7-3-13-3-20.4 0s-13.4 3-20.4 0z"/>
      <circle class="w" cx="20" cy="18" r="1.3"/><circle class="w" cx="44" cy="15" r="1.1"/><circle class="w" cx="42" cy="27" r="1.4"/><circle class="w" cx="18" cy="28" r="1"/><circle class="w" cx="27" cy="9" r="1"/>
      <path class="sw" stroke-width="2" d="M17.5 19.5a16 16 0 0 1 8.5-8"/>
      <path d="M17 47h30l4.5 11h-39z"/>
      <rect class="s" x="14.5" y="51" width="35" height="2.6" rx="1.3"/>`),

    tree: svg(`
      <circle class="glow" cx="32" cy="9" r="11"/>
      <path d="M32 12 19 29h6L13 43h7L8 57h48L44 43h7L39 29h6z"/>
      <rect class="s" x="28.5" y="56" width="7" height="6" rx="1"/>
      <path class="sa" d="M22.5 26.5c6 3 13 3 19-1M17 40.5c9 4 20 4 29-1M12 54c12 4 28 4 40-1"/>
      <circle class="r" cx="27" cy="33" r="2.3"/><circle class="k" cx="38" cy="34" r="2.3"/>
      <circle class="k" cx="22" cy="47" r="2.3"/><circle class="r" cx="33" cy="48" r="2.3"/><circle class="k" cx="44" cy="47" r="2.3"/>
      <circle class="r" cx="33" cy="22" r="2"/>
      <path class="g pulse" d="M32 .5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L32 15.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z"/>
      ${spark(56, 20, 3)}${spark(8, 26, 2.4)}`),
  };

  const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 10V8a5 5 0 0 1 10 0v2h.5A1.5 1.5 0 0 1 19 11.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-8A1.5 1.5 0 0 1 6.5 10zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>';

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const styleVars = (p) => `--bg:${p.bg};--fg:${p.fg};--ac:${p.ac};--num:${p.num};--pa:${p.pa}`;

  /** HTML de la cara decorada de una ventana. */
  function face(day) {
    const d = DESIGNS[day];
    const p = PALETTES[d.pal];
    const rnd = mulberry32(day * 7919);
    const sparks = Array.from({ length: 3 }, () =>
      `<i style="left:${(30 + rnd() * 62).toFixed(1)}%;top:${(10 + rnd() * 80).toFixed(1)}%;--s:${(0.6 + rnd() * 0.7).toFixed(2)};--d:${(rnd() * 3).toFixed(2)}s"></i>`).join('');
    return `<span class="face pal-${d.pal} pat-${d.pat} icon-${d.icon}${d.special ? ' face--special' : ''}" style="${styleVars(p)}">`
      + '<span class="face__pattern" aria-hidden="true"></span>'
      + `<span class="face__sparks" aria-hidden="true">${sparks}</span>`
      + `<span class="face__icon" aria-hidden="true">${ICONS[d.icon]}</span>`
      + `<span class="face__num">${day}</span>`
      + (d.caption ? `<span class="face__cap" aria-hidden="true">${d.caption}</span>` : '')
      + `<span class="face__lock" aria-hidden="true">${LOCK}</span>`
      + '<span class="face__shine" aria-hidden="true"></span>'
      + '</span>';
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Ventana ya abierta: la puerta queda como marco y adentro se ve el regalo (foto o ícono + título)
  function opened(day, info = {}) {
    const photo = info.photo
      ? `<img class="opened__img" src="${esc(info.photo)}" alt="" loading="lazy" decoding="async">`
      : `<span class="opened__icon" aria-hidden="true">${ICONS[DESIGNS[day].icon]}</span>`;
    return `<span class="opened${info.photo ? ' opened--photo' : ''}" aria-hidden="true">`
      + face(day)
      + '<span class="opened__win">'
      + photo
      + `<span class="opened__day">${day}</span>`
      + (info.title ? `<span class="opened__title">${esc(info.title)}</span>` : '')
      + '</span></span>';
  }

  root.AdventDecor = {
    face,
    opened,
    icon: (day) => ICONS[DESIGNS[day].icon],
    design: (day) => DESIGNS[day],
    palette: (day) => PALETTES[DESIGNS[day].pal],
    styleVars,
    layout: (day, plan = 24) => {
      const L = LAYOUTS[plan] || LAYOUTS[24];
      return { desktop: L.desktop[day], mobile: L.mobile[day] };
    },
    cols: (plan = 24) => (LAYOUTS[plan] || LAYOUTS[24]).cols,
    firstDay: (plan = 24) => 25 - plan,
    lockIcon: LOCK,
    PALETTES,
    DESIGNS,
    THEMES,
    themeVars,
    applyTheme,
  };
})(window);
