/* Panel de administración — Calendario de Adviento · desarrollado por analize */
(() => {
  'use strict';

  const P = window.Panel;
  const { $, $$, h, fmt, api, toast, icon } = P;
  const main = $('#main');
  const S = { view: '', overview: null, cals: null, orders: null, users: null, settings: null, filter: {}, search: {} };
  const MIN_PASS = 12;

  /* ------------------------------------------------------------------ */
  /* Acceso: RUT o correo + clave                                        */
  /* ------------------------------------------------------------------ */
  const userInput = $('#user');
  // Si escribe un RUT, se le da formato (12.345.678-9); si escribe un correo, se deja tal cual.
  userInput.addEventListener('input', () => {
    const v = userInput.value;
    if (/@|[a-jl-z]/i.test(v) || !/\d/.test(v)) return;
    const pos = v.length;
    userInput.value = P.formatRut(v);
    if (pos === userInput.value.length) userInput.setSelectionRange(pos, pos);
  });

  function showOnly(id) {
    ['login', 'change', 'tfa', 'app'].forEach((k) => { $(`#${k}`).hidden = k !== id; });
  }

  function showLogin(message) {
    showOnly('login');
    $('#pass').value = '';
    $('#loginMsg').textContent = message || '';
    setTimeout(() => (userInput.value ? $('#pass') : userInput).focus(), 30);
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#loginMsg');
    msg.textContent = '';
    const who = userInput.value.trim();
    const isEmail = who.includes('@');
    if (!who) { msg.textContent = 'Escribe tu RUT o tu correo'; return userInput.focus(); }
    if (isEmail && !/^\S+@\S+\.\S+$/.test(who)) { msg.textContent = 'Revisa tu correo'; return userInput.focus(); }
    if (!isEmail && !P.validRut(who)) { msg.textContent = 'RUT inválido. Revisa el dígito verificador.'; return userInput.focus(); }
    const pass = $('#pass').value;
    if (!pass) { msg.textContent = 'Escribe tu clave'; return $('#pass').focus(); }
    try {
      const res = await P.busy($('#loginBtn'), 'Ingresando…', () => api('a_login', { body: { user: who, password: pass } }));
      $('#pass').value = '';
      if (res.twoFactor) showTfa(res.email, pass, who);
      else if (res.mustChange) showChange(pass, who);
      else startApp();
    } catch (err) {
      msg.textContent = err.message;
      $('#pass').select();
    }
  });

  /* ---------- Verificación en dos pasos: código que llega al correo ---------- */
  let tfaPass = '';
  let tfaWho = '';
  function showTfa(email, pass = '', who = '') {
    tfaPass = pass;
    tfaWho = who;
    showOnly('tfa');
    $('#tfaText').textContent = `Te enviamos un código de 6 números a ${email || 'tu correo'}. Vale por 10 minutos.`;
    $('#tfaMsg').textContent = '';
    $('#tfaCode').value = '';
    setTimeout(() => $('#tfaCode').focus(), 30);
  }
  $('#tfaForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#tfaMsg');
    msg.textContent = '';
    const code = $('#tfaCode').value.trim();
    if (code.replace(/[^0-9A-Za-z]/g, '').length < 6) { msg.textContent = 'Escribe el código'; return $('#tfaCode').focus(); }
    try {
      const res = await P.busy($('#tfaBtn'), 'Revisando…', () => api('a_login_code', { body: { code } }));
      const pass = tfaPass;
      tfaPass = '';
      if (res.mustChange) showChange(pass, tfaWho);
      else startApp();
    } catch (err) {
      if (err.code === 'tfa_expired') return showLogin(err.message);
      msg.textContent = err.message;
      $('#tfaCode').select();
    }
  });
  $('#tfaResend').addEventListener('click', async () => {
    try {
      await api('a_login_resend', { body: {} });
      toast('Te enviamos un código nuevo', 'ok');
    } catch (err) {
      if (err.code === 'tfa_expired') return showLogin(err.message);
      toast(err.message, 'error');
    }
  });
  $('#tfaBack').addEventListener('click', () => { tfaPass = ''; showLogin(''); });

  /* ---------- Clave temporal: hay que cambiarla antes de usar el panel ---------- */
  let tempPass = '';
  const changeNew = $('#changeNew');
  $('#changeRules').replaceWith(P.passRules(changeNew, MIN_PASS));

  function showChange(current = '', who = '') {
    tempPass = current;
    showOnly('change');
    $('#changeUser').value = who;
    $('#changeCurField').hidden = !!current;
    $('#changeMsg').textContent = '';
    setTimeout(() => (current ? changeNew : $('#changeCur')).focus(), 30);
  }

  $('#changeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#changeMsg');
    msg.textContent = '';
    const current = tempPass || $('#changeCur').value;
    if (!current) { msg.textContent = 'Escribe la clave temporal'; return $('#changeCur').focus(); }
    const problem = P.passProblem(changeNew.value, MIN_PASS);
    if (problem) { msg.textContent = problem; return changeNew.focus(); }
    if (changeNew.value !== $('#changeNew2').value) { msg.textContent = 'Las claves no coinciden'; return $('#changeNew2').focus(); }
    try {
      await P.busy($('#changeBtn'), 'Guardando…', () => api('a_password', { body: { current, password: changeNew.value } }));
      tempPass = '';
      ['#changeCur', '#changeNew', '#changeNew2'].forEach((s) => { $(s).value = ''; });
      changeNew.dispatchEvent(new Event('input'));
      toast('Listo, tu clave nueva quedó guardada', 'ok');
      startApp();
    } catch (err) {
      if (err.status === 403 && tempPass) { tempPass = ''; $('#changeCurField').hidden = false; }
      msg.textContent = err.message;
    }
  });

  async function logout(message) {
    try { await api('a_logout', { body: {} }); } catch { /* nada */ }
    tempPass = '';
    showLogin(message);
  }
  $('#logout').addEventListener('click', () => logout('Sesión cerrada.'));
  $('#changeOut').addEventListener('click', () => logout('Sesión cerrada. Tu clave temporal sigue activa hasta que la cambies.'));

  P.setUnauthorized(() => showLogin('Tu sesión expiró. Ingresa nuevamente.'));

  /* ------------------------------------------------------------------ */
  /* Navegación                                                          */
  /* ------------------------------------------------------------------ */
  $$('[data-icon]').forEach((n) => { n.innerHTML = P.ICON[n.dataset.icon] || ''; });

  function startApp() {
    showOnly('app');
    if (!location.hash) history.replaceState(null, '', '#/resumen');
    render();
  }

  const VIEWS = { resumen: viewResumen, calendarios: viewCalendarios, pagos: viewPagos, clientes: viewClientes, visitas: viewVisitas, recuperar: viewRecuperar, precios: viewPrecios, codigos: viewCodigos, referidos: viewReferidos, ajustes: viewAjustes };
  async function render() {
    if ($('#app').hidden) return;
    const [name] = location.hash.replace(/^#\/?/, '').split('/');
    const key = VIEWS[name] ? name : 'resumen';
    S.view = key;
    $$('.navi').forEach((a) => a.classList.toggle('is-on', a.dataset.view === key));
    $$('.navi').forEach((a) => (a.dataset.view === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    try {
      await VIEWS[key]();
    } catch (err) {
      if (err.status === 401) return;
      main.replaceChildren(h('div.card', null, h('div.empty', null,
        h('p.empty__title', { text: 'No se pudo cargar' }), h('p.empty__text', { text: err.message }),
        h('button.btn.btn--primary', { type: 'button', onclick: render }, 'Reintentar'))));
    }
  }
  addEventListener('hashchange', render);

  function head(eyebrow, title, sub, ...actions) {
    return h('div.page__head', null,
      h('div', null, h('p.t-label.eyebrow', { text: eyebrow }), h('h1.page__title', { text: title }), sub ? h('p.page__sub', { text: sub }) : null),
      actions.length ? h('div.form__actions', null, ...actions) : null);
  }

  function setBadge(n) {
    const b = $('#badgePay');
    b.hidden = !n;
    b.textContent = n;
  }

  /* ------------------------------------------------------------------ */
  /* Tooltip compartido                                                  */
  /* ------------------------------------------------------------------ */
  const tip = $('#tip');
  function showTip(target, value, label) {
    tip.replaceChildren(h('span.tip__v', { text: value }), h('span.tip__k', { text: label }));
    const r = target.getBoundingClientRect();
    tip.style.left = `${Math.min(innerWidth - 80, Math.max(80, r.left + r.width / 2))}px`;
    tip.style.top = `${r.top}px`;
    tip.hidden = false;
  }
  const hideTip = () => { tip.hidden = true; };
  addEventListener('scroll', hideTip, { passive: true });

  /* ------------------------------------------------------------------ */
  /* Resumen                                                             */
  /* ------------------------------------------------------------------ */
  async function viewResumen() {
    const o = await api('a_overview');
    S.overview = o;
    setBadge(o.review.count);

    const notices = [];
    if (o.simulatedToday) {
      notices.push(notice('flask', `Fecha simulada: ${o.simulatedToday}`, 'DEV_TODAY está activo en lib/config.php. Déjalo vacío en producción.', null, 'dark'));
    }
    if (!o.methods.mp && !o.methods.transfer) {
      notices.push(notice('card', 'Configura cómo te pagan', 'Aún no hay formas de pago activas, así que nadie puede comprar. Activa Mercado Pago o la transferencia.',
        h('a.btn.btn--light', { href: '#/ajustes' }, 'Ir a ajustes'), 'strong'));
    } else if (o.methods.test) {
      notices.push(notice('flask', 'El modo prueba está activo', 'Cualquier cliente puede activar su calendario sin pagar. Desactívalo antes de vender.',
        h('a.btn.btn--light', { href: '#/ajustes' }, 'Desactivar'), 'strong'));
    }
    setFreeBadge(o.free);
    if (o.free && o.free.on) {
      notices.push(notice('gift', `Modo gratis activo hasta el ${P.dayMonth(o.free.until, o.season)}`,
        `Todos los planes cuestan $0. ${o.free.perUser ? `${fmt.plural(o.free.perUser, 'calendario gratis', 'calendarios gratis')} por cuenta.` : 'Sin límite por cuenta.'} Se pide verificar el correo y dejar el celular.`,
        h('a.btn.btn--light', { href: '#/precios' }, 'Ver precios')));
    }
    if (o.review.count) {
      notices.push(notice('bank', `${fmt.plural(o.review.count, 'transferencia', 'transferencias')} por confirmar`,
        `${fmt.money(o.review.amount)} esperando tu revisión. Al aprobar, el calendario se activa al instante.`,
        h('a.btn.btn--primary', { href: '#/pagos' }, 'Revisar')));
    }

    const kpis = h('div.kpis', null,
      kpi('chart', 'Ingresos', fmt.money(o.revenue), `${fmt.money(o.monthRevenue)} este mes`, true),
      kpi('calendar', 'Calendarios activos', String(o.states.active), `${fmt.plural(o.states.pending, 'en proceso de pago', 'en proceso de pago')}`),
      kpi('card', 'Pagos pendientes', fmt.money(o.pending.amount + o.review.amount), `${o.pending.count + o.review.count} pedidos · ${o.pending.stale} con más de 3 días`),
      kpi('gift', 'Ticket promedio', fmt.money(o.avgTicket), `${Math.round(o.conversion * 100)}% de los pedidos se pagan`));

    const seriesTotal = o.series.reduce((a, d) => a + d.amount, 0);
    const chartBox = h('div');
    const tableBox = h('div', { hidden: true });
    const toggle = h('button.btn.btn--ghost.btn--sm', { type: 'button' }, 'Ver tabla');
    toggle.addEventListener('click', () => {
      tableBox.hidden = !tableBox.hidden;
      chartBox.hidden = !tableBox.hidden;
      toggle.textContent = tableBox.hidden ? 'Ver tabla' : 'Ver gráfico';
    });
    chartBox.append(barChart(o.series));
    tableBox.append(seriesTable(o.series));

    const revenueCard = h('div.card', null,
      h('div.card__head', null,
        h('div', null, h('h2.card__title', { text: 'Ingresos de los últimos 30 días' }),
          h('p.card__sub', { text: `${fmt.money(seriesTotal)} en ${fmt.plural(o.series.reduce((a, d) => a + d.count, 0), 'venta', 'ventas')} · sin cortesías ni pruebas` })),
        toggle),
      chartBox, tableBox);

    const planMax = Math.max(1, ...o.byPlan.map((p) => p.count));
    const plans = h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Ventas por plan' }), h('p.card__sub', { text: 'Calendarios pagados de cada plan' }))),
      h('div.hbars', null, ...o.byPlan.map((p) => hbar(`${p.plan} días · ${p.name}`, p.count, planMax, `${p.count}`, fmt.money(p.amount), `${fmt.plural(p.count, 'venta', 'ventas')} · ${fmt.money(p.amount)}`))));

    const m = o.byMethod;
    const zero = { count: 0, amount: 0 };
    const methodRows = [['Mercado Pago', m.mp], ['Webpay', m.tbk || zero], ['Transferencia', m.transfer], ['Códigos de cortesía', m.codigo || zero], ['Gratis (modo gratis)', m.gratis || zero], ['Cortesía', m.cortesia], ['Prueba', m.prueba]];
    const methodMax = Math.max(1, ...methodRows.map(([, v]) => v.count));
    const methods = h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Formas de pago' }), h('p.card__sub', { text: 'Pedidos pagados según cómo se pagaron' }))),
      h('div.hbars', null, ...methodRows.map(([name, v]) => hbar(name, v.count, methodMax, String(v.count), v.amount ? fmt.money(v.amount) : '', `${fmt.plural(v.count, 'pedido', 'pedidos')}${v.amount ? ` · ${fmt.money(v.amount)}` : ''}`))),
      o.refunded.count ? h('p.field__hint', { style: 'margin-top:14px', text: `Reembolsados: ${o.refunded.count} (${fmt.money(o.refunded.amount)})` }) : null);

    const states = h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Calendarios' }), h('p.card__sub', { text: `${o.customers} clientes · ${o.newCustomers} nuevos este mes` })),
        h('a.btn.btn--ghost.btn--sm', { href: '#/calendarios' }, 'Ver todos')),
      h('div.stats', { style: 'grid-template-columns:repeat(auto-fit,minmax(130px,1fr))' },
        statTile(o.states.active, 'Activos'),
        statTile(o.states.pending, 'En proceso de pago'),
        statTile(o.states.expired, 'Vencidos'),
        statTile(`${Math.round(o.fillRate * 100)}%`, 'Ventanas llenas (activos)')));

    const recent = h('div.card', null,
      h('div.card__head', null, h('h2.card__title', { text: 'Movimientos recientes' }), h('a.btn.btn--ghost.btn--sm', { href: '#/pagos' }, 'Ver pagos')),
      o.recent.length ? ordersTable(o.recent, true) : h('p.muted', { text: 'Todavía no hay pedidos.' }));

    main.replaceChildren(...[
      head(`Temporada ${o.season}`, 'Resumen', `Hoy es ${fmt.dayLong(o.now)}.`),
      ...notices, notices.length ? h('div', { style: 'height:16px' }) : null,
      kpis, revenueCard, h('div.grid2', { style: 'margin-top:16px' }, plans, methods), states, recent].filter(Boolean));
  }

  function notice(iconName, title, text, action, tone = '') {
    return h(`div.notice${tone ? `.notice--${tone}` : ''}`, null,
      h('span.notice__icon', null, icon(iconName)),
      h('div.notice__body', null, h('span.notice__title', { text: title }), h('span.notice__text', { text })),
      action);
  }

  function kpi(iconName, label, value, sub, hero = false) {
    return h(`div.kpi${hero ? '.kpi--hero' : ''}`, null,
      h('span.kpi__k', null, icon(iconName), label),
      h('span.kpi__v', { text: value }),
      h('span.kpi__sub', { text: sub }));
  }

  function statTile(v, k) {
    return h('div.stat', null, h('div.stat__v', { text: v }), h('div.stat__k', { text: k }));
  }

  function hbar(name, value, max, valText, extra, tipText) {
    const bar = h('div.hbar', { tabindex: 0 },
      h('div.hbar__top', null, h('span.hbar__name', { text: name }), h('span.hbar__val', null, valText, extra ? h('span', { text: ` · ${extra}` }) : null)),
      h('div.hbar__track', null, h('div.hbar__fill', { style: `width:${value ? Math.max(2, (value / max) * 100) : 0}%` })));
    const show = () => showTip(bar.querySelector('.hbar__track'), valText, tipText);
    bar.addEventListener('pointerenter', show);
    bar.addEventListener('focus', show);
    bar.addEventListener('pointerleave', hideTip);
    bar.addEventListener('blur', hideTip);
    return bar;
  }

  /** Barras verticales de una sola serie: ingresos por día (por defecto) o cualquier otro valor diario. */
  function barChart(series, o = {}) {
    const get = o.get || ((d) => d.amount);
    const show = o.format || fmt.money;
    const axisText = o.axis || shortMoney;
    const what = o.label || ((d) => fmt.plural(d.count, 'venta', 'ventas'));
    const W = 720;
    const H = 230;
    const pad = { l: 58, r: 6, t: 12, b: 26 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const max = Math.max(...series.map(get));
    const nice = niceMax(max || (o.get ? 10 : 10000));
    const step = iw / series.length;
    const bw = Math.max(3, step - 2); // 2 px de separación entre barras
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', o.aria || 'Ingresos por día de los últimos 30 días');
    const add = (tag, attrs, text) => {
      const n = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      if (text != null) n.textContent = text;
      svg.append(n);
      return n;
    };
    for (let i = 0; i <= 3; i++) {
      const v = (nice / 3) * i;
      const y = pad.t + ih - (v / nice) * ih;
      if (i > 0) add('line', { class: 'grid-line', x1: pad.l, x2: W - pad.r, y1: y, y2: y });
      add('text', { class: 'axis', x: pad.l - 8, y: y + 4, 'text-anchor': 'end' }, axisText(v));
    }
    series.forEach((d, i) => {
      const x = pad.l + i * step + (step - bw) / 2;
      const val = get(d);
      const hgt = val ? Math.max(4, (val / nice) * ih) : 2;
      const y = pad.t + ih - hgt;
      const r = Math.min(4, bw / 2);
      const hit = add('rect', { class: 'hit', x: pad.l + i * step, y: pad.t, width: step, height: ih, tabindex: 0 });
      // Barra con extremo superior redondeado, apoyada en la línea base
      add('path', {
        class: `bar${val ? '' : ' is-zero'}`,
        d: `M${x} ${pad.t + ih}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${pad.t + ih}Z`,
      });
      const [, mm, dd] = d.date.split('-').map(Number);
      const label = `${dd} ${MONTHS[mm - 1]} · ${what(d)}`;
      const tipOn = () => {
        const bar = hit.nextSibling;
        showTip(bar, show(val), label);
      };
      hit.addEventListener('pointerenter', tipOn);
      hit.addEventListener('focus', tipOn);
      hit.addEventListener('pointerleave', hideTip);
      hit.addEventListener('blur', hideTip);
      if ((series.length - 1 - i) % (o.every || 7) === 0) { // cada 7 días contando desde hoy
        add('text', { class: 'axis', x: pad.l + i * step + step / 2, y: H - 6, 'text-anchor': 'middle' }, `${dd} ${MONTHS[mm - 1]}`);
      }
    });
    add('line', { class: 'base-line', x1: pad.l, x2: W - pad.r, y1: pad.t + ih, y2: pad.t + ih });
    const box = h('div.chart', null, svg);
    if (!max) box.append(h('div.chart__empty', { text: o.empty || 'Aún no hay ventas en estos días' }));
    return box;
  }
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  function niceMax(v) {
    const exp = 10 ** Math.floor(Math.log10(v));
    const f = v / exp;
    const n = f <= 1.5 ? 1.5 : f <= 3 ? 3 : f <= 6 ? 6 : 12;
    return n * exp;
  }
  function shortMoney(v) {
    if (v >= 1e6) return `$${(v / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 })}M`;
    if (v >= 1e3) return `$${Math.round(v / 1e3).toLocaleString('es-CL')}k`;
    return `$${Math.round(v)}`;
  }
  function seriesTable(series) {
    const rows = series.filter((d) => d.count).reverse();
    if (!rows.length) return h('p.muted', { text: 'Aún no hay ventas en estos días.' });
    return h('div.table-wrap', null, h('table.table', null,
      h('thead', null, h('tr', null, h('th', { text: 'Día' }), h('th.num', { text: 'Ventas' }), h('th.num', { text: 'Ingresos' }))),
      h('tbody', null, ...rows.map((d) => {
        const [y, m, dd] = d.date.split('-').map(Number);
        return h('tr', null,
          h('td', { 'data-label': 'Día', text: `${dd} ${MONTHS[m - 1]} ${y}` }),
          h('td.num', { 'data-label': 'Ventas', text: d.count }),
          h('td.num', { 'data-label': 'Ingresos', text: fmt.money(d.amount) }));
      }))));
  }

  /* ------------------------------------------------------------------ */
  /* Calendarios                                                         */
  /* ------------------------------------------------------------------ */
  const CAL_FILTERS = [
    ['active', 'Activos'], ['pending', 'En proceso de pago'], ['expired', 'Vencidos'], ['cancelled', 'Desactivados'], ['all', 'Todos'],
  ];

  async function viewCalendarios() {
    const data = await api('a_cals');
    S.cals = data.cals;
    const filter = S.filter.cals || 'active';
    const counts = Object.fromEntries(CAL_FILTERS.map(([k]) => [k, k === 'all' ? S.cals.length : S.cals.filter((c) => c.state === k).length]));
    const segs = h('div.segs', { role: 'tablist' }, ...CAL_FILTERS.map(([k, label]) =>
      h(`button.seg${filter === k ? '.is-on' : ''}`, { type: 'button', onclick: () => { S.filter.cals = k; viewCalendarios(); } }, label, h('span.seg__n', { text: counts[k] }))));
    const search = searchBox('cals', 'Buscar por nombre, enlace o cliente', () => drawTable());
    const tableBox = h('div');

    function drawTable() {
      const q = norm(S.search.cals || '');
      const rows = S.cals.filter((c) => (filter === 'all' || c.state === filter)
        && (!q || norm(`${c.recipient} ${c.slug} ${c.ownerInfo.name} ${c.ownerInfo.email} ${c.orderId}`).includes(q)));
      if (!rows.length) {
        tableBox.replaceChildren(h('div.empty', null, h('p.empty__title', { text: 'Nada por aquí' }),
          h('p.empty__text', { text: q ? 'Ningún calendario coincide con la búsqueda.' : 'No hay calendarios en este estado.' })));
        return;
      }
      tableBox.replaceChildren(h('div.table-wrap', null, h('table.table', null,
        h('thead', null, h('tr', null, ...['Calendario', 'Cliente', 'Estado', 'Progreso', 'Creado', ''].map((t) => h('th', { text: t })))),
        h('tbody', null, ...rows.map(calRow)))));
    }

    main.replaceChildren(
      head('Calendarios', 'Calendarios', 'Todos los calendarios creados, de clientes y de cortesía.',
        h('button.btn.btn--primary', { type: 'button', onclick: compDialog }, icon('gift'), 'Regalar uno de cortesía')),
      h('div.card', null, h('div.toolbar', null, segs, search), tableBox));
    drawTable();
  }

  function calRow(c) {
    const review = c.order && c.order.status === 'review';
    const actions = h('div.row-actions', null,
      c.state === 'active' ? h('a.btn.btn--ghost.btn--sm.btn--icon', { href: c.link, target: '_blank', rel: 'noopener', title: 'Abrir', 'aria-label': `Abrir ${c.slug}` }, icon('external')) : null,
      h('a.btn.btn--ghost.btn--sm.btn--icon', { href: `${c.link}?preview=1`, target: '_blank', rel: 'noopener', title: 'Vista previa', 'aria-label': 'Vista previa' }, icon('eye')),
      h('a.btn.btn--soft.btn--sm', { href: `cuenta.html#/cal/${c.id}`, title: 'Editar contenido' }, icon('edit'), 'Editar'),
      h('button.btn.btn--line.btn--sm.btn--icon', { type: 'button', title: 'Más acciones', 'aria-label': 'Más acciones', onclick: () => calMenu(c) }, '···'));
    return h('tr', null,
      h('td.td-main', null,
        h('div.cell-main', { text: c.recipient ? `Para ${c.recipient}` : 'Sin destinatario' }),
        h('div.cell-sub', { text: `/${c.link} · ${c.total} días` })),
      h('td', { 'data-label': 'Cliente' }, h('div', null, h('div.cell-main', { text: c.ownerInfo.name }), c.ownerInfo.email ? h('div.cell-sub', { text: c.ownerInfo.email }) : null)),
      h('td', { 'data-label': 'Estado' }, review ? P.chip(P.ORDER_STATUS, 'review') : P.chip(P.CAL_STATE, c.state)),
      h('td', { 'data-label': 'Progreso' }, h('div', null,
        h('div.cell-main', { text: `${c.filled}/${c.total} listas` }),
        h('div.cell-sub', { text: `${fmt.plural(c.opened, 'abierta', 'abiertas')} · ${fmt.plural(c.views, 'visita', 'visitas')}` }))),
      h('td.nowrap', { 'data-label': 'Creado', text: fmt.date(c.createdAt) }),
      h('td', { 'data-label': '' }, actions));
  }

  async function calMenu(c) {
    const paid = c.order && c.order.status === 'paid';
    const options = [];
    if (c.state !== 'active') options.push(['activate', paid ? 'Activar' : 'Activar como cortesía (sin pago)']);
    if (c.state === 'active' || c.state === 'pending') options.push(['deactivate', 'Desactivar (el enlace deja de funcionar)']);
    options.push(['delete', 'Eliminar para siempre']);
    const choice = await pickDialog(`Para ${c.recipient || 'sin nombre'} · /${c.link}`, options);
    if (!choice) return;
    if (choice === 'delete') {
      const ok = await P.confirmDialog({ title: '¿Eliminar este calendario?', text: 'Se borran sus mensajes, fotos y pedidos. Esta acción no se puede deshacer.', ok: 'Eliminar', danger: true });
      if (!ok) return;
    }
    try {
      await api('a_cal', { body: { id: c.id, action: choice } });
      toast(choice === 'delete' ? 'Calendario eliminado' : choice === 'activate' ? 'Calendario activado' : 'Calendario desactivado', 'ok');
      viewCalendarios();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /** Lista de opciones en un diálogo. Devuelve la clave elegida o null. */
  function pickDialog(title, options) {
    return new Promise((resolve) => {
      const close = (v) => { dlg.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') close(null); };
      const dlg = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('div.dialog__card', null,
          h('h2.t-title.dialog__title', { text: 'Acciones' }),
          h('p.dialog__text', { text: title }),
          h('div', { style: 'display:grid;gap:8px' }, ...options.map(([k, label]) =>
            h(`button.btn.${k === 'delete' ? 'btn--line' : 'btn--soft'}.btn--block`, { type: 'button', onclick: () => close(k) }, label))),
          h('div.dialog__actions', null, h('button.btn.btn--ghost', { type: 'button', onclick: () => close(null) }, 'Cancelar'))));
      dlg.addEventListener('click', (e) => { if (e.target === dlg) close(null); });
      document.addEventListener('keydown', onKey);
      document.body.append(dlg);
      dlg.querySelector('button').focus();
    });
  }

  function compDialog() {
    const email = h('input.input', { type: 'email', placeholder: 'Vacío = queda en tus calendarios' });
    const who = h('input.input', { type: 'text', maxlength: 40, placeholder: 'Ej: Camila' });
    const plan = h('select.input', null, h('option', { value: 24, text: '24 días · Adviento completo' }), h('option', { value: 14, text: '14 días · Cuenta regresiva' }), h('option', { value: 7, text: '7 días · Semana de Navidad' }));
    const msg = h('p.msg', { role: 'alert' });
    const ok = h('button.btn.btn--primary', { type: 'submit' }, 'Crear de cortesía');
    const close = () => { dlg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const form = h('form.dialog__card', { novalidate: true },
      h('h2.t-title.dialog__title', { text: 'Regalar un calendario' }),
      h('p.dialog__text', { text: 'Queda activo sin pago. Si escribes el correo de un cliente, aparecerá en su cuenta para que él lo arme.' }),
      h('label.field', null, h('span.field__label', { text: 'Correo del cliente (opcional)' }), email),
      h('label.field', null, h('span.field__label', { text: 'Para' }), who),
      h('label.field', null, h('span.field__label', { text: 'Plan' }), plan),
      msg,
      h('div.dialog__actions', null, h('button.btn.btn--soft', { type: 'button', onclick: close }, 'Cancelar'), ok));
    const dlg = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Regalar un calendario' }, form);
    document.addEventListener('keydown', onKey);
    document.body.append(dlg);
    email.focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await P.busy(ok, 'Creando…', () => api('a_comp', { body: { email: email.value.trim(), recipient: who.value.trim(), plan: Number(plan.value) } }));
        close();
        toast('Calendario de cortesía creado', 'ok');
        if (email.value.trim()) viewCalendarios();
        else location.href = `cuenta.html#/cal/${res.cal.id}`;
      } catch (err) {
        msg.textContent = err.message;
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Pagos                                                               */
  /* ------------------------------------------------------------------ */
  const PAY_FILTERS = [
    ['review', 'Por confirmar', (o) => o.status === 'review'],
    ['pending', 'Pendientes', (o) => o.status === 'pending'],
    ['paid', 'Pagados', (o) => o.status === 'paid'],
    ['other', 'Rechazados y reembolsos', (o) => ['rejected', 'cancelled', 'refunded'].includes(o.status)],
    ['all', 'Todos', () => true],
  ];

  async function viewPagos() {
    const data = await api('a_orders');
    S.orders = data.orders;
    const reviewCount = S.orders.filter((o) => o.status === 'review').length;
    setBadge(reviewCount);
    const filter = S.filter.pay || (reviewCount ? 'review' : 'paid');
    const [, , test] = PAY_FILTERS.find(([k]) => k === filter);
    const segs = h('div.segs', null, ...PAY_FILTERS.map(([k, label, fn]) =>
      h(`button.seg${filter === k ? '.is-on' : ''}`, { type: 'button', onclick: () => { S.filter.pay = k; viewPagos(); } }, label, h('span.seg__n', { text: S.orders.filter(fn).length }))));
    const search = searchBox('pay', 'Buscar por pedido, RUT, correo o nombre', () => draw());
    const box = h('div');
    const real = S.orders.filter((o) => o.status === 'paid' && !['prueba', 'cortesia', 'gratis'].includes(o.method));

    function draw() {
      const q = norm(S.search.pay || '');
      const rows = S.orders.filter((o) => test(o) && (!q || norm(`${o.id} ${o.owner.name} ${o.owner.email} ${o.payerEmail} ${o.rut} ${(o.rut || '').replace(/[^0-9kK]/g, '')} ${o.recipient} ${o.slug} ${o.code}`).includes(q)));
      box.replaceChildren(rows.length ? ordersTable(rows, false) : h('div.empty', null,
        h('p.empty__title', { text: filter === 'review' ? 'Nada por confirmar' : 'Nada por aquí' }),
        h('p.empty__text', { text: filter === 'review' ? 'Cuando un cliente pida pagar por transferencia (te escribe por WhatsApp), aparecerá aquí para que lo apruebes.' : 'No hay pedidos en este estado.' })));
    }

    main.replaceChildren(
      head('Pagos', 'Pagos', `${fmt.money(real.reduce((a, o) => a + o.amount, 0))} cobrados en ${fmt.plural(real.length, 'pedido', 'pedidos')}.`),
      h('div.card', null, h('div.toolbar', null, segs, search), box));
    draw();
  }

  function ordersTable(rows, compact) {
    return h('div.table-wrap', null, h('table.table', null,
      h('thead', null, h('tr', null, ...['Pedido', 'Cliente', 'Monto', 'Forma', 'Estado', 'Fecha', compact ? null : ''].filter((t) => t !== null).map((t) => h(t === 'Monto' ? 'th.num' : 'th', { text: t })))),
      h('tbody', null, ...rows.map((o) => {
        const actions = h('div.row-actions');
        if (!compact) {
          const open = o.status === 'review' || o.status === 'pending' || o.status === 'rejected';
          if (open && o.mpTried) {
            actions.append(h('button.btn.btn--soft.btn--sm', { type: 'button', onclick: (e) => orderAction(o, 'mp_check', e.currentTarget) }, icon('search'), 'Buscar en Mercado Pago'));
          }
          if (open) {
            actions.append(h('button.btn.btn--primary.btn--sm', { type: 'button', onclick: () => orderAction(o, 'approve') }, icon('check'), 'Aprobar'));
          }
          if (o.status === 'review' || o.status === 'pending') {
            actions.append(h('button.btn.btn--line.btn--sm', { type: 'button', onclick: () => orderAction(o, 'reject') }, 'Rechazar'));
          }
          if (o.status === 'paid' && ['transfer', 'mp', 'tbk'].includes(o.method)) {
            actions.append(h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: () => orderAction(o, 'method') }, 'Forma de pago'));
          }
          if (o.status === 'paid' && o.method !== 'cortesia' && o.method !== 'gratis') {
            actions.append(h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: () => orderAction(o, 'refund') }, 'Reembolsar'));
          }
        }
        return h('tr', null,
          h('td.td-main', null, h('div.cell-main', { text: o.id }), h('div.cell-sub', { text: `${o.plan} días${o.recipient ? ` · Para ${o.recipient}` : ''}` })),
          h('td', { 'data-label': 'Cliente' }, h('div', null, h('div.cell-main', { text: o.owner.name }),
            o.owner.email ? h('div.cell-sub', { text: o.owner.email }) : null,
            o.rut ? h('div.cell-sub', { text: `RUT ${o.rut}` }) : null)),
          h('td.num', { 'data-label': 'Monto' }, h('div', null, h('div', { text: fmt.money(o.amount) }),
            o.code ? h('div.cell-sub', { text: `${o.code} · −${fmt.money(o.discount)}` })
              : o.repeat ? h('div.cell-sub', { text: `Compra adicional · −${fmt.money(o.discount)}` }) : null)),
          h('td', { 'data-label': 'Forma' }, h('div', null, h('div.nowrap', { text: P.METHOD[o.method] || (o.mpTried ? 'Mercado Pago' : '—') }),
            o.mpPaymentId ? h('div.cell-sub', { text: `N° ${o.mpPaymentId}` }) : o.status !== 'paid' && o.mpTried ? h('div.cell-sub', { text: 'Pasó por Mercado Pago' }) : null)),
          h('td', { 'data-label': 'Estado' }, P.chip(P.ORDER_STATUS, o.status)),
          h('td.nowrap', { 'data-label': 'Fecha', text: fmt.dateTime(o.paidAt || o.reviewAt || o.updatedAt) }),
          compact ? null : h('td', { 'data-label': '' }, actions));
      }))));
  }

  const PAY_CHOICES = [['transfer', 'Transferencia'], ['mp', 'Mercado Pago'], ['tbk', 'Webpay']];

  async function orderAction(o, action, btn = null) {
    let note = '';
    let method = '';
    if (action === 'mp_check') {
      try {
        const res = await P.busy(btn, 'Buscando…', () => api('a_order', { body: { id: o.id, action } }));
        if (res.found === 'mp') toast(`Pago encontrado en Mercado Pago: ${o.id} quedó pagado`, 'ok');
        else toast('Mercado Pago todavía no tiene un pago aprobado para este pedido', 'error');
        render();
      } catch (err) {
        toast(err.message, 'error');
      }
      return;
    }
    if (action === 'approve') {
      const v = await P.confirmDialog({ title: `¿Aprobar ${o.id}?`,
        text: `Confirma que recibiste ${fmt.money(o.amount)} de ${o.owner.name}. El calendario se activará al instante.`
          + (o.mpTried ? ' Antes de aprobar revisamos si el pago está en Mercado Pago.' : ''),
        ok: 'Aprobar pago',
        input: { label: '¿Cómo pagó?', options: PAY_CHOICES, value: o.method || (o.mpTried ? 'mp' : 'transfer') } });
      if (v === false) return;
      method = v;
    } else if (action === 'method') {
      const v = await P.confirmDialog({ title: `Forma de pago de ${o.id}`, text: 'Corrige cómo se pagó este pedido. Solo cambia el registro (y los totales del resumen).', ok: 'Guardar',
        input: { label: 'Forma de pago', options: PAY_CHOICES, value: o.method } });
      if (v === false || v === o.method) return;
      method = v;
    } else if (action === 'reject') {
      const v = await P.confirmDialog({ title: `¿Rechazar ${o.id}?`, text: 'El cliente verá este motivo y podrá intentarlo de nuevo.', ok: 'Rechazar', danger: true,
        input: { label: 'Motivo', value: 'No encontramos la transferencia' } });
      if (v === false) return;
      note = v;
    } else if (action === 'refund') {
      const v = await P.confirmDialog({ title: `¿Marcar ${o.id} como reembolsado?`, text: 'El calendario se desactiva. La devolución del dinero la haces tú desde tu banco o Mercado Pago.', ok: 'Marcar reembolsado', danger: true,
        input: { label: 'Nota', value: 'Reembolsado a pedido del cliente' } });
      if (v === false) return;
      note = v;
    }
    try {
      const res = await api('a_order', { body: { id: o.id, action, note, method } });
      toast(action === 'approve' ? (res.found === 'mp' ? 'El pago estaba en Mercado Pago: calendario activo' : 'Pago aprobado: calendario activo')
        : action === 'method' ? 'Forma de pago corregida' : action === 'reject' ? 'Pago rechazado' : 'Pedido reembolsado', 'ok');
      render();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Clientes                                                            */
  /* ------------------------------------------------------------------ */
  async function viewClientes() {
    const data = await api('a_users');
    S.users = data.users;
    const box = h('div');
    const search = searchBox('users', 'Buscar por nombre, correo o celular', () => draw());
    function draw() {
      const q = norm(S.search.users || '');
      const rows = S.users.filter((u) => !q || norm(`${u.name} ${u.email} ${u.phone || ''}`).includes(q));
      box.replaceChildren(rows.length ? h('div.table-wrap', null, h('table.table', null,
        h('thead', null, h('tr', null, ...['Cliente', 'Calendarios', 'Pagado', 'Registro', 'Último ingreso', ''].map((t) => h(t === 'Pagado' || t === 'Calendarios' ? 'th.num' : 'th', { text: t })))),
        h('tbody', null, ...rows.map((u) => h('tr', null,
          h('td.td-main', null, h('div.cell-main', { text: u.name }), h('div.cell-sub', { text: u.email }), u.phone ? h('div.cell-sub', { text: u.phone }) : null),
          h('td.num', { 'data-label': 'Calendarios', text: `${u.active} activos de ${u.cals}` }),
          h('td.num', { 'data-label': 'Pagado', text: fmt.money(u.spent) }),
          h('td.nowrap', { 'data-label': 'Registro', text: fmt.date(u.createdAt) }),
          h('td.nowrap', { 'data-label': 'Último ingreso', text: fmt.ago(u.lastLoginAt, S.overview ? S.overview.now : Date.now()) }),
          h('td', { 'data-label': '' }, h('div.row-actions', null,
            h('a.btn.btn--ghost.btn--sm', { href: `mailto:${u.email}` }, 'Escribir'),
            h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: () => journeyDialog(u) }, 'Recorrido'),
            h('button.btn.btn--line.btn--sm', { type: 'button', onclick: () => resetLink(u) }, 'Enlace de clave'))))))))
        : h('div.empty', null, h('p.empty__title', { text: q ? 'Sin resultados' : 'Aún no hay clientes' }),
          h('p.empty__text', { text: q ? 'Ningún cliente coincide con la búsqueda.' : 'Cuando alguien cree su cuenta aparecerá aquí.' })));
    }
    main.replaceChildren(
      head('Clientes', 'Clientes', `${fmt.plural(S.users.length, 'cuenta creada', 'cuentas creadas')}.`),
      h('div.card', null, h('div.toolbar', null, h('span'), search), box));
    draw();
  }

  /* ------------------------------------------------------------------ */
  /* Visitas: estadísticas propias del sitio                             */
  /* ------------------------------------------------------------------ */
  const STEP_NAMES = ['Tu cuenta', 'Para quién', 'Su enlace', 'Plan y pago'];
  const PAY_NAMES = { mp: 'Mercado Pago', tbk: 'Webpay', transfer: 'transferencia', test: 'modo prueba' };
  const PAGE_NAMES = { home: 'la página principal', cuenta: 'su cuenta', privacidad: 'la política de privacidad', demo: 'la muestra' };
  const CLICK_NAMES = {
    'menu-cuenta': 'Mi cuenta (menú)', 'menu-regalar': 'Regalar un calendario (menú)', 'portada-crear': 'Crear mi calendario (portada)',
    'portada-muestra': 'Ver una muestra (portada)', 'recibe-muestra': 'Abrir la muestra', 'final-regalar': 'Regalar un calendario (final)',
    'final-muestra': 'Ver una muestra (final)',
  };
  const DEVICE_NAMES = { mobile: 'Celular', tablet: 'Tablet', desktop: 'Computador' };
  const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
  function duration(sec) {
    if (!sec) return '0 s';
    if (sec < 60) return `${sec} s`;
    const m = Math.floor(sec / 60);
    const r = sec % 60;
    return r ? `${m} min ${r} s` : `${m} min`;
  }

  async function viewVisitas() {
    const days = S.filter.statsDays || 30;
    const d = await api('a_stats', { query: { days } });
    const segs = h('div.segs', { role: 'tablist' }, ...[7, 30, 90].map((n) =>
      h(`button.seg${days === n ? '.is-on' : ''}`, { type: 'button', onclick: () => { S.filter.statsDays = n; viewVisitas(); } }, `${n} días`)));

    const notices = [];
    const decided = d.consents.yes + d.consents.no;
    if (!d.visitors) {
      notices.push(notice('eye', 'Todavía no hay visitas anotadas', 'Se cuentan desde que las personas aceptan las cookies en el aviso de la página. Las ventas y los registros sí aparecen siempre.'));
    }
    if (d.dbOn && d.storage === 'files') {
      notices.push(notice('settings', 'Las visitas se están guardando en archivos', 'Tu usuario de MySQL no pudo crear la tabla de visitas. Importa base-de-datos/estadisticas.sql en phpMyAdmin para guardarlas en la base de datos (es más rápido).'));
    }

    const funnel = d.funnel;
    const visit = funnel[0].count;
    const paid = funnel[funnel.length - 1].count;
    const kpis = h('div.kpis', null,
      kpi('eye', 'Visitantes', String(d.visitors), `${fmt.plural(d.sessions, 'visita', 'visitas')} · ${fmt.plural(d.views, 'página vista', 'páginas vistas')}`, true),
      kpi('user', 'Cuentas nuevas', String(d.signups), `${fmt.plural(d.purchases, 'compra', 'compras')} · ${fmt.money(d.revenue)}`),
      kpi('chart', 'Compran', `${pct(paid, visit)}%`, `de quienes aceptaron cookies (${paid} de ${visit})`),
      kpi('calendar', 'Tiempo por visita', duration(d.avgSeconds), `la mitad se queda menos de ${duration(d.medianSeconds)}`));

    const totalVisitors = d.series.reduce((a, x) => a + x.visitors, 0);
    const daily = h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Visitantes por día' }),
        h('p.card__sub', { text: `${fmt.plural(totalVisitors, 'visitante', 'visitantes')} sumando cada día · ${decided ? `${pct(d.consents.yes, decided)}% acepta las cookies (${d.consents.yes} de ${decided})` : 'aún nadie elige en el aviso de cookies'}` }))),
      barChart(d.series, { get: (x) => x.visitors, format: (v) => String(v), axis: (v) => String(Math.round(v)), label: () => 'visitantes',
        aria: `Visitantes por día de los últimos ${days} días`, empty: 'Aún no hay visitas en estos días', every: days > 30 ? 14 : 7 }));

    const home = d.home;
    const reach = h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Hasta dónde llegan' }),
        h('p.card__sub', { text: `De ${fmt.plural(home, 'persona', 'personas')} que entraron a la página principal` }))),
      h('div.hbars', null, ...d.reach.map((r) => hbar(r.label, r.count, Math.max(1, home), `${pct(r.count, home)}%`, fmt.plural(r.count, 'persona', 'personas'),
        `${fmt.plural(r.count, 'persona vio', 'personas vieron')} ${r.label}`))),
      h('p.field__hint', { style: 'margin-top:14px', text: `Bajaron hasta la mitad: ${pct(d.depth[50], home)}% · hasta el final: ${pct(d.depth[100], home)}%` }));

    const topPlan = [...d.plans].sort((a, b) => b.views - a.views)[0];
    const plans = h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Planes que más gustan' }),
        h('p.card__sub', { text: topPlan && topPlan.views ? `El más mirado: ${topPlan.plan} días (${topPlan.name})` : 'Personas que miraron, eligieron y compraron cada plan' }))),
      h('div.table-wrap', null, h('table.table', null,
        h('thead', null, h('tr', null, ...['Plan', 'Lo miraron', 'Lo eligieron', 'Fueron a pagar', 'Vendidos', 'Ingresos'].map((t, i) => h(i ? 'th.num' : 'th', { text: t })))),
        h('tbody', null, ...d.plans.map((p) => h('tr', null,
          h('td.td-main', null, h('div.cell-main', { text: `${p.plan} días` }), h('div.cell-sub', { text: p.name })),
          h('td.num', { 'data-label': 'Lo miraron', text: p.views }),
          h('td.num', { 'data-label': 'Lo eligieron', text: p.clicks }),
          h('td.num', { 'data-label': 'Fueron a pagar', text: p.picks }),
          h('td.num', { 'data-label': 'Vendidos', text: p.sold }),
          h('td.num', { 'data-label': 'Ingresos', text: fmt.money(p.revenue) })))))));

    const funnelCard = h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Recorrido de compra' }),
        h('p.card__sub', { text: 'Cuántas personas llegan a cada paso (cada barra incluye a quienes siguieron más allá)' }))),
      h('div.hbars', null, ...funnel.map((f, i) => {
        const prev = i ? funnel[i - 1].count : f.count;
        const lost = prev - f.count;
        return hbar(f.label, f.count, Math.max(1, visit), String(f.count), `${pct(f.count, visit)}%`,
          i && lost > 0 ? `${fmt.plural(lost, 'persona no siguió', 'personas no siguieron')} desde el paso anterior` : `${fmt.plural(f.count, 'persona', 'personas')}`);
      })));

    const list = (title, sub, rows, label = (r) => r.name) => {
      const max = Math.max(1, ...rows.map((r) => r.count));
      return h('div.card', null,
        h('div.card__head', null, h('div', null, h('h2.card__title', { text: title }), h('p.card__sub', { text: sub }))),
        rows.length ? h('div.hbars', null, ...rows.map((r) => hbar(label(r), r.count, max, String(r.count), '', `${label(r)} · ${r.count}`)))
          : h('p.muted', { text: 'Sin datos en estos días.' }));
    };
    const sources = list('De dónde llegan', 'Visitas según el sitio o la campaña de origen', d.sources);
    const devices = list('Desde qué equipo', 'Personas según su equipo', d.devices, (r) => DEVICE_NAMES[r.name] || r.name);
    const faq = list('Preguntas que más abren', 'Preguntas frecuentes de la página principal', d.faq);
    const clicks = list('Botones que más tocan', `Muestra: ${fmt.plural(d.demo.visitors, 'persona la abrió', 'personas la abrieron')} · ${fmt.plural(d.demo.opens, 'ventana abierta', 'ventanas abiertas')}`,
      d.clicks, (r) => CLICK_NAMES[r.name] || r.name);

    main.replaceChildren(...[
      head('Estadísticas', 'Visitas', 'Lo que hacen las personas en el sitio. Las visitas solo cuentan a quienes aceptaron las cookies.', segs),
      ...notices, notices.length ? h('div', { style: 'height:16px' }) : null,
      kpis, daily, h('div.grid2', { style: 'margin-top:16px' }, reach, funnelCard), plans,
      h('div.grid2', { style: 'margin-top:16px' }, sources, devices),
      h('div.grid2', { style: 'margin-top:16px' }, faq, clicks)].filter(Boolean));
  }

  /** Recorrido de un cliente por el sitio (también lo que hizo antes de crear su cuenta). */
  async function journeyDialog(u) {
    let data;
    try {
      data = await api('a_journey', { query: { u: u.id } });
    } catch (err) {
      return toast(err.message, 'error');
    }
    const close = () => { dlg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const sectionName = { portada: 'Portada', 'como-funciona': 'Cómo funciona', 'lo-que-recibe': 'Lo que recibe', planes: 'Planes', preguntas: 'Preguntas', final: 'Llamado final', pie: 'Pie de página' };
    const say = (e) => {
      switch (e.type) {
        case 'view': return `Entró a ${PAGE_NAMES[e.page] || e.page}`;
        case 'plan_view': return `Miró el plan de ${e.name} días`;
        case 'plan_click': return `Eligió el plan de ${e.name} días`;
        case 'click': return `Tocó «${CLICK_NAMES[e.name] || e.name}»`;
        case 'faq': return `Abrió la pregunta «${e.name}»`;
        case 'auth': return e.name === 'register' ? 'Vio el formulario para crear su cuenta' : 'Vio el formulario para ingresar';
        case 'signup': return 'Creó su cuenta';
        case 'login': return 'Ingresó a su cuenta';
        case 'step': return `Paso ${e.name} · ${STEP_NAMES[Number(e.name) - 1] || ''}`;
        case 'pay': return `Fue a pagar con ${PAY_NAMES[e.method] || e.method}${e.plan ? ` · plan de ${e.plan} días` : ''}`;
        case 'open': return `Abrió la ventana ${e.name} de la muestra`;
        default: return '';
      }
    };
    const time = (iso) => new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
    const visits = data.visits.map((v) => {
      const seen = v.events.filter((e) => e.type === 'reach').map((e) => sectionName[e.name] || e.name);
      const deep = Math.max(0, ...v.events.filter((e) => e.type === 'depth').map((e) => Number(e.name)));
      const secs = v.events.filter((e) => e.type === 'leave').reduce((a, e) => a + e.seconds, 0);
      const lines = v.events.filter((e) => say(e)).map((e) => h('li', null, h('span.journey__t', { text: time(e.at) }), h('span', { text: say(e) })));
      const meta = [v.source, DEVICE_NAMES[v.device] || '', secs ? duration(secs) : ''].filter(Boolean).join(' · ');
      return h('div.journey__visit', null,
        h('div.journey__head', null, h('b', { text: fmt.date(v.start) }), h('span.muted', { text: meta })),
        seen.length ? h('p.journey__seen', { text: `Vio: ${seen.join(', ')}${deep ? ` · bajó hasta el ${deep}%` : ''}` }) : null,
        lines.length ? h('ul.journey__list', null, ...lines) : null);
    });
    const dlg = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': `Recorrido de ${u.name}` },
      h('div.dialog__card.dialog__card--wide', null,
        h('h2.t-title.dialog__title', { text: `Recorrido de ${u.name}` }),
        h('p.dialog__text', { text: [u.email, u.phone].filter(Boolean).join(' · ') }),
        data.user.tracked ? null : h('p.field__hint', { text: 'Este cliente no ha aceptado las cookies en ningún navegador, así que no hay visitas anotadas.' }),
        visits.length ? h('div.journey', null, ...visits) : h('p.muted', { style: 'margin-top:12px', text: 'Sin visitas anotadas.' }),
        h('div.dialog__actions', null, h('button.btn.btn--soft', { type: 'button', onclick: close }, 'Cerrar'))));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    document.addEventListener('keydown', onKey);
    document.body.append(dlg);
  }

  /* ------------------------------------------------------------------ */
  /* Por recuperar: crearon su cuenta y no compraron                     */
  /* ------------------------------------------------------------------ */
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
  const RECOVER_WITH_CODE = 'Hola {nombre}, te escribimos de Calendario de Adviento. Vimos que empezaste a armar tu calendario y no alcanzaste a terminarlo. Te dejamos el código {codigo} ({descuento}) para que lo completes: {enlace}';
  const RECOVER_NO_CODE = 'Hola {nombre}, te escribimos de Calendario de Adviento. Vimos que empezaste a armar tu calendario y no alcanzaste a terminarlo. ¿Te ayudamos con algo? Lo retomas aquí: {enlace}';

  async function viewRecuperar() {
    const d = await api('a_recover');
    const rec = { code: d.recover.code || '', text: d.recover.text || '' };
    const codeOf = () => d.codes.find((c) => c.code === rec.code) || null;
    const template = () => rec.text || (codeOf() ? RECOVER_WITH_CODE : RECOVER_NO_CODE);
    const message = (u) => {
      const c = codeOf();
      return template().replace(/\{nombre\}/g, firstName(u.name)).replace(/\{codigo\}/g, c ? c.code : '')
        .replace(/\{descuento\}/g, c ? c.label.toLowerCase() : '').replace(/\{enlace\}/g, `${d.site}cuenta.html`);
    };
    const waLink = (u) => `https://wa.me/${u.phone.replace(/\D/g, '')}?text=${encodeURIComponent(message(u))}`;
    const mailLink = (u) => `mailto:${u.email}?subject=${encodeURIComponent('Tu calendario de adviento')}&body=${encodeURIComponent(message(u))}`;

    // Mensaje y código
    const codeSel = h('select.input', null, h('option', { value: '', text: 'Sin código' }),
      ...d.codes.map((c) => h('option', { value: c.code, text: `${c.code} · ${c.label}`, selected: c.code === rec.code })));
    const text = h('textarea.input', { rows: 4, maxlength: 600, placeholder: template() });
    text.value = rec.text;
    const save = h('button.btn.btn--primary', { type: 'submit' }, 'Guardar mensaje');
    const form = h('form.form', { novalidate: true },
      h('div.grid2', null,
        field2('Código de descuento', codeSel),
        h('div.field', null, h('span.field__label', { text: 'Se reemplaza solo' }),
          h('p.field__hint', { text: '{nombre} · {codigo} · {descuento} · {enlace} (para seguir su compra). Déjalo vacío para usar el mensaje de siempre.' }))),
      field2('Mensaje', text),
      d.codes.length ? null : h('p.field__hint', null, 'Para ofrecer un descuento, primero crea un código en ', h('a', { href: '#/codigos' }, 'Códigos'), '.'),
      h('div.form__actions', null, save));
    codeSel.addEventListener('change', () => { rec.code = codeSel.value; text.placeholder = template(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await P.busy(save, 'Guardando…', () => api('a_recover_save', { body: { code: codeSel.value, text: text.value } }));
        rec.code = res.recover.code;
        rec.text = res.recover.text;
        toast('Mensaje guardado', 'ok');
        draw();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Lista
    const filter = S.filter.recover || 'open';
    const box = h('div');
    const search = searchBox('recover', 'Buscar por nombre, correo o celular', () => draw());
    const counts = { open: d.users.filter((u) => !u.contactedAt).length, all: d.users.length };
    const badge = $('#badgeRecover');
    badge.hidden = !counts.open;
    badge.textContent = counts.open;
    const segs = h('div.segs', null, ...[['open', 'Sin contactar'], ['all', 'Todos']].map(([k, label]) =>
      h(`button.seg${filter === k ? '.is-on' : ''}`, { type: 'button', onclick: () => { S.filter.recover = k; viewRecuperar(); } }, label, h('span.seg__n', { text: counts[k] }))));
    async function mark(u, done, btn) {
      try {
        const res = await P.busy(btn, 'Guardando…', () => api('a_recover_mark', { body: { userId: u.id, done } }));
        u.contactedAt = res.contactedAt;
        toast(done ? `${firstName(u.name)} quedó como contactado` : 'Marcado como sin contactar', 'ok');
        draw();
      } catch (err) {
        toast(err.message, 'error');
      }
    }
    function draw() {
      const q = norm(S.search.recover || '');
      const rows = d.users.filter((u) => (filter === 'all' || !u.contactedAt) && (!q || norm(`${u.name} ${u.email} ${u.phone}`).includes(q)));
      box.replaceChildren(rows.length ? h('div.table-wrap', null, h('table.table', null,
        h('thead', null, h('tr', null, ...['Cliente', 'Llegó hasta', 'Registro', 'Última visita', ''].map((t) => h('th', { text: t })))),
        h('tbody', null, ...rows.map((u) => {
          const done = h('button.btn.btn--line.btn--sm', { type: 'button' }, u.contactedAt ? `Contactado el ${fmt.date(u.contactedAt)}` : 'Marcar contactado');
          done.addEventListener('click', () => mark(u, !u.contactedAt, done));
          return h('tr', null,
            h('td.td-main', null, h('div.cell-main', { text: u.name }), h('div.cell-sub', { text: u.email }), h('div.cell-sub', { text: u.phone || 'Sin celular' })),
            h('td', { 'data-label': 'Llegó hasta' }, h('div.cell-main', { text: u.stage || 'Creó su cuenta' }),
              u.plan ? h('div.cell-sub', { text: `Plan de ${u.plan} días${u.amount ? ` · ${fmt.money(u.amount)}` : ''}` }) : null,
              u.tracked ? null : h('div.cell-sub', { text: 'No aceptó cookies' })),
            h('td.nowrap', { 'data-label': 'Registro', text: fmt.date(u.createdAt) }),
            h('td.nowrap', { 'data-label': 'Última visita', text: u.lastSeen ? fmt.ago(u.lastSeen, d.now) : (u.lastLoginAt ? fmt.ago(u.lastLoginAt, d.now) : '—') }),
            h('td', { 'data-label': '' }, h('div.row-actions.row-actions--wrap', null,
              u.phone ? h('a.btn.btn--primary.btn--sm', { href: waLink(u), target: '_blank', rel: 'noopener' }, icon('whatsapp'), 'WhatsApp') : null,
              h('a.btn.btn--ghost.btn--sm', { href: mailLink(u) }, icon('mail'), 'Correo'),
              h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: () => journeyDialog(u) }, 'Recorrido'),
              done)));
        }))))
        : h('div.empty', null, h('p.empty__title', { text: q ? 'Sin resultados' : (filter === 'open' ? 'No hay nadie por contactar' : 'Todos compraron') }),
          h('p.empty__text', { text: q ? 'Nadie coincide con la búsqueda.' : 'Aquí aparecen quienes crean su cuenta y todavía no pagan un calendario.' })));
    }
    main.replaceChildren(
      head('Ventas', 'Por recuperar', 'Personas que crearon su cuenta y todavía no compran. Escríbeles con un descuento para que terminen su calendario.'),
      h('div.card', null, h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Mensaje para escribirles' }),
        h('p.card__sub', { text: 'Se arma con el nombre de cada persona y el código que elijas. Lo envías tú desde WhatsApp o tu correo.' }))), form),
      h('div.card', null, h('div.toolbar', null, segs, search), box));
    draw();
  }

  async function resetLink(u) {
    try {
      const res = await api('a_user_link', { body: { userId: u.id } });
      const copy = h('button.btn.btn--primary.btn--sm', { type: 'button' }, icon('copy'), 'Copiar');
      const close = () => dlg.remove();
      const dlg = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Enlace para crear clave' },
        h('div.dialog__card', null,
          h('h2.t-title.dialog__title', { text: 'Enlace para crear una clave nueva' }),
          h('p.dialog__text', { text: `Envíaselo a ${u.name}. Sirve una sola vez durante 24 horas.` }),
          h('div.codebox', null, h('span', { text: res.link }), copy),
          h('div.dialog__actions', null, h('button.btn.btn--soft', { type: 'button', onclick: close }, 'Listo'))));
      copy.addEventListener('click', async () => { const ok = await P.copyText(res.link); toast(ok ? 'Enlace copiado' : 'No se pudo copiar', ok ? 'ok' : 'error'); });
      dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
      document.body.append(dlg);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Códigos de descuento y cortesía                                     */
  /* ------------------------------------------------------------------ */
  async function viewCodigos() {
    const data = await api('a_codes');
    const rows = data.codes.filter((c) => !c.ref);
    const refCount = data.codes.length - rows.length;
    const box = h('div');
    if (!rows.length) {
      box.append(h('div.empty', null, h('p.empty__title', { text: 'Aún no hay códigos' }),
        h('p.empty__text', { text: 'Crea un código de descuento (por porcentaje o monto) o de cortesía (gratis). El cliente lo escribe en el último paso de la compra.' })));
    } else {
      box.append(h('div.table-wrap', null, h('table.table', null,
        h('thead', null, h('tr', null, ...['Código', 'Descuento', 'Planes', 'Usos', 'Vence', 'Estado', ''].map((t) => h('th', { text: t })))),
        h('tbody', null, ...rows.map((c) => h('tr', null,
          h('td.td-main', null, h('div.cell-main.code-name', { text: c.code }), c.note ? h('div.cell-sub', { text: c.note }) : null),
          h('td', { 'data-label': 'Descuento', text: c.label }),
          h('td', { 'data-label': 'Planes', text: c.plans && c.plans.length ? c.plans.map((n) => `${n} días`).join(', ') : 'Todos' }),
          h('td', { 'data-label': 'Usos', text: c.maxUses ? `${c.uses} de ${c.maxUses}` : `${c.uses} (sin límite)` }),
          h('td.nowrap', { 'data-label': 'Vence', text: c.expires ? fmt.date(`${c.expires}T12:00:00`) : 'No vence' }),
          h('td', { 'data-label': 'Estado' }, P.chip({ on: ['Activo', 'active'], off: ['Pausado', 'muted'] }, c.active ? 'on' : 'off')),
          h('td', { 'data-label': '' }, h('div.row-actions', null,
            h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: async () => { const ok = await P.copyText(c.code); toast(ok ? 'Código copiado' : 'No se pudo copiar', ok ? 'ok' : 'error'); } }, icon('copy'), 'Copiar'),
            h('button.btn.btn--soft.btn--sm', { type: 'button', onclick: () => codeDialog(c) }, icon('edit'), 'Editar'),
            h('button.btn.btn--line.btn--sm.btn--icon', { type: 'button', title: 'Eliminar', 'aria-label': `Eliminar ${c.code}`, onclick: () => deleteCode(c) }, icon('trash'))))))))));
    }
    main.replaceChildren(
      head('Códigos', 'Códigos de descuento y cortesía', 'Todo lo que regalas o descuentas se maneja desde aquí.',
        h('button.btn.btn--primary', { type: 'button', onclick: () => codeDialog(null) }, icon('plus'), 'Nuevo código')),
      h('div.card', null, box),
      h('div.notice', { style: 'margin-top:16px' },
        h('span.notice__icon', null, icon('gift')),
        h('div.notice__body', null,
          h('span.notice__title', { text: 'Cómo se usan' }),
          h('span.notice__text', { text: `El cliente escribe el código en el paso 4 (plan y pago). Si es de cortesía, su calendario queda habilitado sin pagar. Los usos se cuentan cuando el pedido queda pagado.${refCount ? ` Los ${refCount} códigos de promotores están en Referidos.` : ''}` }))));
  }

  /* ------------------------------------------------------------------ */
  /* Referidos: un código por promotor (10% de descuento para quien lo usa) */
  /* ------------------------------------------------------------------ */
  const refLink = (site, code) => `${site}?ref=${encodeURIComponent(code)}`;

  async function viewReferidos() {
    const data = await api('a_codes');
    const rows = data.codes.filter((c) => c.ref);
    const site = data.site || '';
    const sum = (fn) => rows.reduce((a, c) => a + fn(c), 0);
    const box = h('div');
    if (!rows.length) {
      box.append(h('div.empty', null, h('p.empty__title', { text: 'Aún no hay promotores' }),
        h('p.empty__text', { text: 'Crea un código para cada promotor. Quien compre con ese código recibe un 10% de descuento, y aquí ves cuántas personas compraron con cada uno para darle su incentivo.' }),
        h('button.btn.btn--primary', { type: 'button', onclick: () => refDialog(null) }, icon('plus'), 'Nuevo promotor')));
    } else {
      box.append(h('div.table-wrap', null, h('table.table', null,
        h('thead', null, h('tr', null, ...['Promotor', 'Código', 'Ventas', 'Vendido', 'Por premiar', 'Estado', ''].map((t) => h(['Ventas', 'Vendido', 'Por premiar'].includes(t) ? 'th.num' : 'th', { text: t })))),
        h('tbody', null, ...rows.map((c) => {
          const st = c.stats;
          return h('tr', null,
            h('td.td-main', null, h('div.cell-main', { text: c.ref.name }), c.ref.contact ? h('div.cell-sub', { text: c.ref.contact }) : null),
            h('td', { 'data-label': 'Código' }, h('div', null, h('div.cell-main.code-name', { text: c.code }), h('div.cell-sub', { text: c.label }))),
            h('td.num', { 'data-label': 'Ventas' }, h('div', null, h('div.cell-main', { text: String(st.paid) }),
              h('div.cell-sub', { text: `${fmt.plural(st.buyers, 'persona', 'personas')}${st.pending ? ` · ${st.pending} por pagar` : ''}` }))),
            h('td.num', { 'data-label': 'Vendido' }, h('div', null, h('div', { text: fmt.money(st.revenue) }),
              st.lastAt ? h('div.cell-sub', { text: `Última: ${fmt.date(st.lastAt)}` }) : null)),
            h('td.num', { 'data-label': 'Por premiar' }, h('div', null, h('div.cell-main', { text: String(c.ref.pendingReward) }),
              c.ref.rewardedAt ? h('div.cell-sub', { text: `Premiado el ${fmt.date(c.ref.rewardedAt)}` }) : null)),
            h('td', { 'data-label': 'Estado' }, P.chip({ on: ['Activo', 'active'], off: ['Pausado', 'muted'] }, c.active ? 'on' : 'off')),
            h('td', { 'data-label': '' }, h('div.row-actions', null,
              h('button.btn.btn--soft.btn--sm', { type: 'button', onclick: () => refSales(c, site) }, icon('eye'), 'Ventas'),
              h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: async () => { const ok = await P.copyText(refLink(site, c.code)); toast(ok ? 'Enlace copiado: compártelo con el promotor' : 'No se pudo copiar', ok ? 'ok' : 'error'); } }, icon('link'), 'Enlace'),
              h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: () => refDialog(c) }, icon('edit'), 'Editar'),
              h('button.btn.btn--line.btn--sm.btn--icon', { type: 'button', title: 'Eliminar', 'aria-label': `Eliminar ${c.code}`, onclick: () => deleteCode(c, viewReferidos) }, icon('trash')))));
        })))));
    }
    const kpis = h('div.kpis', null,
      kpi('share', 'Promotores', String(rows.filter((c) => c.active).length), `${rows.length} en total`, true),
      kpi('users', 'Compras con código', String(sum((c) => c.stats.paid)), `${fmt.plural(sum((c) => c.stats.pending), 'pedido', 'pedidos')} por pagar`),
      kpi('chart', 'Vendido con referidos', fmt.money(sum((c) => c.stats.revenue)), `${fmt.money(sum((c) => c.stats.discount))} en descuentos`),
      kpi('gift', 'Ventas por premiar', String(sum((c) => c.ref.pendingReward)), 'Desde el último incentivo de cada uno'));
    main.replaceChildren(
      head('Referidos', 'Códigos de referidos', 'Cada promotor tiene su código: quien lo usa recibe un descuento y tú ves cuántas personas compraron con él.',
        h('button.btn.btn--primary', { type: 'button', onclick: () => refDialog(null) }, icon('plus'), 'Nuevo promotor')),
      kpis,
      h('div.card', null, box),
      h('div.notice', { style: 'margin-top:16px' },
        h('span.notice__icon', null, icon('share')),
        h('div.notice__body', null,
          h('span.notice__title', { text: 'Cómo funciona' }),
          h('span.notice__text', { text: 'El promotor comparte su código o su enlace (botón Enlace). Quien entra por el enlace ya lleva el código puesto en el paso 4; también puede escribirlo a mano. Solo cuentan las compras pagadas. Cuando le des su incentivo, entra a Ventas y márcalo como entregado: el contador "Por premiar" vuelve a cero.' }))));
  }

  /** Crear o editar un promotor y su código. */
  function refDialog(c) {
    const edit = !!c;
    const name = h('input.input', { type: 'text', maxlength: 60, value: c ? c.ref.name : '', placeholder: 'Ej: Camila Rojas' });
    const contact = h('input.input', { type: 'text', maxlength: 80, value: c ? c.ref.contact : '', placeholder: 'WhatsApp, correo o Instagram' });
    const code = h('input.input.code-input', { type: 'text', maxlength: 24, value: c ? c.code : '', placeholder: 'Ej: CAMILA10', disabled: edit, autocapitalize: 'characters', spellcheck: 'false' });
    const pct = h('input.input', { type: 'number', min: 1, max: 100, step: 1, inputmode: 'numeric', value: c ? c.value : 10 });
    const expires = h('input.input', { type: 'date', value: c ? c.expires : '' });
    const active = h('input', { type: 'checkbox', checked: !c || c.active });
    const msg = h('p.msg', { role: 'alert' });
    const ok = h('button.btn.btn--primary', { type: 'submit' }, edit ? 'Guardar cambios' : 'Crear código');
    let touched = edit;
    const suggest = () => {
      if (touched) return;
      const first = name.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().split(/\s+/)[0] || '';
      const base = first.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
      code.value = base ? `${base}${Number(pct.value) || 10}` : '';
    };
    name.addEventListener('input', suggest);
    pct.addEventListener('input', suggest);
    code.addEventListener('input', () => { touched = true; code.value = code.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''); });

    const close = () => { dlg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const form = h('form.dialog__card.dialog__card--wide', { novalidate: true },
      h('h2.t-title.dialog__title', { text: edit ? `Editar ${c.code}` : 'Nuevo promotor' }),
      h('div.grid2', null,
        h('label.field', null, h('span.field__label', { text: 'Nombre del promotor' }), name),
        h('label.field', null, h('span.field__label', { text: 'Contacto (opcional)' }), contact)),
      h('div.grid2', null,
        h('label.field', null, h('span.field__label', { text: 'Código' }), code, h('span.field__hint', { text: 'Letras y números, sin espacios.' })),
        h('label.field', null, h('span.field__label', { text: 'Descuento para quien lo usa (%)' }), pct)),
      h('label.field', null, h('span.field__label', { text: 'Vence el (opcional)' }), expires),
      h('label.check', null, active, h('span', { text: 'Activo' })),
      msg,
      h('div.dialog__actions', null, h('button.btn.btn--soft', { type: 'button', onclick: close }, 'Cancelar'), ok));
    const dlg = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Promotor' }, form);
    document.addEventListener('keydown', onKey);
    document.body.append(dlg);
    name.focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      if (!name.value.trim()) { msg.textContent = 'Escribe el nombre del promotor'; return; }
      try {
        await P.busy(ok, 'Guardando…', () => api('a_code_save', { body: {
          code: code.value, type: 'percent', value: Number(pct.value) || 0, plans: c ? c.plans : [],
          maxUses: c ? c.maxUses : 0, expires: expires.value, note: c ? c.note : '', active: active.checked, update: edit,
          ref: { name: name.value.trim(), contact: contact.value.trim() },
        } }));
        close();
        toast(edit ? 'Promotor guardado' : 'Código de referido creado', 'ok');
        viewReferidos();
      } catch (err) {
        msg.textContent = err.message;
      }
    });
  }

  /** Quiénes compraron con el código de un promotor, y marcar su incentivo como entregado. */
  async function refSales(c, site) {
    let data;
    try {
      data = await api('a_code_orders', { query: { code: c.code } });
    } catch (err) {
      return toast(err.message, 'error');
    }
    const close = () => { dlg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const list = data.orders.length
      ? h('div.table-wrap', null, h('table.table', null,
        h('thead', null, h('tr', null, ...['Cliente', 'Plan', 'Pagó', 'Estado', 'Fecha'].map((t) => h(t === 'Pagó' ? 'th.num' : 'th', { text: t })))),
        h('tbody', null, ...data.orders.map((o) => h('tr', null,
          h('td.td-main', null, h('div.cell-main', { text: o.owner.name }), o.owner.email ? h('div.cell-sub', { text: o.owner.email }) : null),
          h('td', { 'data-label': 'Plan', text: `${o.plan} días` }),
          h('td.num', { 'data-label': 'Pagó', text: fmt.money(o.amount) }),
          h('td', { 'data-label': 'Estado' }, P.chip(P.ORDER_STATUS, o.status)),
          h('td.nowrap', { 'data-label': 'Fecha', text: fmt.date(o.paidAt || o.createdAt) }))))))
      : h('p.muted', { text: 'Todavía nadie compró con este código.' });
    const reward = h('button.btn.btn--primary', { type: 'button', disabled: !c.ref.pendingReward },
      icon('gift'), c.ref.pendingReward ? `Marcar incentivo entregado (${fmt.plural(c.ref.pendingReward, 'venta', 'ventas')})` : 'Sin ventas por premiar');
    reward.addEventListener('click', async () => {
      try {
        await P.busy(reward, 'Guardando…', () => api('a_ref_reward', { body: { code: c.code } }));
        close();
        toast(`Incentivo de ${c.ref.name} marcado como entregado`, 'ok');
        viewReferidos();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    const copy = h('button.btn.btn--soft.btn--sm', { type: 'button' }, icon('copy'), 'Copiar');
    copy.addEventListener('click', async () => { const ok = await P.copyText(refLink(site, c.code)); toast(ok ? 'Enlace copiado' : 'No se pudo copiar', ok ? 'ok' : 'error'); });
    const dlg = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': `Ventas de ${c.code}` },
      h('div.dialog__card.dialog__card--wide', null,
        h('h2.t-title.dialog__title', { text: `${c.ref.name} · ${c.code}` }),
        h('p.dialog__text', { text: `${fmt.plural(c.stats.paid, 'compra pagada', 'compras pagadas')} de ${fmt.plural(c.stats.buyers, 'persona', 'personas')} · ${fmt.money(c.stats.revenue)} vendidos${c.ref.rewardedAt ? ` · último incentivo el ${fmt.date(c.ref.rewardedAt)}` : ''}.` }),
        h('p.field__hint', { text: 'Enlace para que el promotor lo comparta (ya lleva su código):' }),
        h('div.codebox', null, h('span', { text: refLink(site, c.code) }), copy),
        h('div', { style: 'margin-top:14px' }, list),
        h('div.dialog__actions', null, h('button.btn.btn--soft', { type: 'button', onclick: close }, 'Cerrar'), reward)));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    document.addEventListener('keydown', onKey);
    document.body.append(dlg);
  }

  function codeDialog(c) {
    const edit = !!c;
    const code = h('input.input.code-input', { type: 'text', maxlength: 24, value: c ? c.code : '', placeholder: 'Ej: NAVIDAD20', disabled: edit, autocapitalize: 'characters', spellcheck: 'false' });
    const type = h('select.input', null,
      h('option', { value: 'percent', text: 'Porcentaje de descuento', selected: c && c.type === 'percent' }),
      h('option', { value: 'amount', text: 'Monto fijo de descuento', selected: c && c.type === 'amount' }),
      h('option', { value: 'free', text: 'Cortesía (gratis)', selected: c && c.type === 'free' }));
    const value = h('input.input', { type: 'number', min: 1, step: 1, inputmode: 'numeric', value: c && c.type !== 'free' ? c.value : '' });
    const valueLabel = h('span.field__label');
    const valueField = h('label.field', null, valueLabel, value);
    const plans = [7, 14, 24].map((n) => {
      const input = h('input', { type: 'checkbox', value: n, checked: !c || !c.plans.length || c.plans.includes(n) });
      return { n, input, el: h('label.check', null, input, h('span', { text: `${n} días` })) };
    });
    const maxUses = h('input.input', { type: 'number', min: 0, step: 1, inputmode: 'numeric', value: c ? c.maxUses || '' : '', placeholder: 'Sin límite' });
    const expires = h('input.input', { type: 'date', value: c ? c.expires : '' });
    const note = h('input.input', { type: 'text', maxlength: 80, value: c ? c.note : '', placeholder: 'Ej: Para clientes de Instagram' });
    const active = h('input', { type: 'checkbox', checked: !c || c.active });
    const msg = h('p.msg', { role: 'alert' });
    const ok = h('button.btn.btn--primary', { type: 'submit' }, edit ? 'Guardar cambios' : 'Crear código');
    const syncType = () => {
      const t = type.value;
      valueField.hidden = t === 'free';
      valueLabel.textContent = t === 'percent' ? 'Porcentaje (1 a 100)' : 'Monto en pesos';
      value.placeholder = t === 'percent' ? 'Ej: 20' : 'Ej: 5000';
    };
    type.addEventListener('change', syncType);
    syncType();
    code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''); });

    const close = () => { dlg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const form = h('form.dialog__card.dialog__card--wide', { novalidate: true },
      h('h2.t-title.dialog__title', { text: edit ? `Editar ${c.code}` : 'Nuevo código' }),
      h('label.field', null, h('span.field__label', { text: 'Código' }), code, h('span.field__hint', { text: 'Letras y números, sin espacios. El cliente lo escribe tal cual.' })),
      h('div.grid2', null, h('label.field', null, h('span.field__label', { text: 'Tipo' }), type), valueField),
      h('div.field', null, h('span.field__label', { text: 'Sirve para' }), h('div.checks', null, ...plans.map((x) => x.el))),
      h('div.grid2', null,
        h('label.field', null, h('span.field__label', { text: 'Máximo de usos' }), maxUses),
        h('label.field', null, h('span.field__label', { text: 'Vence el' }), expires)),
      h('label.field', null, h('span.field__label', { text: 'Nota (solo la ves tú)' }), note),
      h('label.check', null, active, h('span', { text: 'Activo' })),
      msg,
      h('div.dialog__actions', null, h('button.btn.btn--soft', { type: 'button', onclick: close }, 'Cancelar'), ok));
    const dlg = h('div.dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Código' }, form);
    document.addEventListener('keydown', onKey);
    document.body.append(dlg);
    (edit ? type : code).focus();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      const chosen = plans.filter((x) => x.input.checked).map((x) => x.n);
      if (!chosen.length) { msg.textContent = 'Elige al menos un plan'; return; }
      try {
        await P.busy(ok, 'Guardando…', () => api('a_code_save', { body: {
          code: code.value, type: type.value, value: Number(value.value) || 0, plans: chosen.length === 3 ? [] : chosen,
          maxUses: Number(maxUses.value) || 0, expires: expires.value, note: note.value, active: active.checked, update: edit,
        } }));
        close();
        toast(edit ? 'Código guardado' : 'Código creado', 'ok');
        viewCodigos();
      } catch (err) {
        msg.textContent = err.message;
      }
    });
  }

  async function deleteCode(c, after = viewCodigos) {
    const ok = await P.confirmDialog({ title: `¿Eliminar ${c.code}?`,
      text: c.ref ? `Se borra el promotor ${c.ref.name} y su código ya no se podrá usar. Los pedidos que lo usaron no cambian.` : 'Ya no se podrá usar. Los pedidos que lo usaron no cambian.',
      ok: 'Eliminar', danger: true });
    if (!ok) return;
    try {
      await api('a_code_delete', { body: { code: c.code } });
      toast('Código eliminado');
      after();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Ajustes                                                             */
  /* ------------------------------------------------------------------ */
  /** Etiqueta "Gratis" en el menú mientras corre el modo gratis. */
  function setFreeBadge(free) {
    const b = $('#badgeFree');
    if (b) b.hidden = !(free && free.on);
  }

  /* ------------------------------------------------------------------ */
  /* Precios y modo gratis                                               */
  /* ------------------------------------------------------------------ */
  async function viewPrecios() {
    const data = await api('a_settings');
    const s = data.settings;
    S.settings = s;
    const f = s.free;
    setFreeBadge({ on: s.freeActive });

    const field = (label, input, hint) => h('label.field', null, h('span.field__label', { text: label }), input, hint ? (typeof hint === 'string' ? h('span.field__hint', { text: hint }) : hint) : null);
    const card = (title, sub, chip, ...body) => h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: title }), sub ? h('p.card__sub', { text: sub }) : null), chip || null),
      h('div.form', null, ...body));

    // Precios de cada plan, con cuánto sale por día
    const PLAN_NAMES = { 7: 'Semana de Navidad', 14: 'Cuenta regresiva', 24: 'Adviento completo' };
    const prices = {};
    const priceFields = [7, 14, 24].map((n) => {
      const input = h('input.input', { type: 'number', min: 0, step: 10, value: s.prices[n], inputmode: 'numeric' });
      const per = h('span.price-per');
      const upd = () => { per.textContent = `${fmt.money(Math.round((Number(input.value) || 0) / n))} por día`; };
      input.addEventListener('input', upd);
      upd();
      prices[n] = input;
      return field(`${n} días · ${PLAN_NAMES[n]}`, input, per);
    });
    const repeatPct = h('input.input', { type: 'number', min: 0, max: 90, step: 1, value: s.repeatDiscount, inputmode: 'numeric' });

    // Modo gratis
    const today = s.today;
    const ended = f.on && !s.freeActive && f.until && f.until < today;
    const freeInput = h('input', { type: 'checkbox', checked: s.freeActive });
    const freeSwitch = h('label.switch', null,
      h('span.switch__text', null, h('span.field__label', { text: 'Calendarios gratis por tiempo limitado' }),
        h('span.field__hint', { text: 'Todos los planes bajan a $0: es un regalo. Al terminar vuelven solos los precios normales.' })),
      freeInput, h('span.switch__ui'));
    const until = h('input.input', { type: 'date', value: f.until && f.until >= today ? f.until : `${s.seasonAuto}-12-24`, min: today });
    const perUser = h('input.input', { type: 'number', min: 0, max: 50, step: 1, value: f.perUser, inputmode: 'numeric' });
    const state = h('div.free-state');
    const drawState = () => {
      const on = freeInput.checked;
      const d = P.dayMonth(until.value, s.seasonAuto);
      state.replaceChildren(
        h('span.free-state__title', { text: on ? (d ? `Gratis hasta el ${d}` : 'Elige hasta qué día') : ended ? `Terminó el ${P.dayMonth(f.until, s.seasonAuto)}` : 'Se cobra el precio normal' }),
        h('span.free-state__text', { text: on
          ? `La página principal lo muestra como un regalo, con los precios tachados. ${s.freeUsed ? `${fmt.plural(s.freeUsed, 'calendario activado', 'calendarios activados')} gratis hasta ahora.` : ''}`.trim()
          : `${s.freeUsed ? `${fmt.plural(s.freeUsed, 'calendario se activó', 'calendarios se activaron')} gratis. ` : ''}Actívalo cuando quieras regalar el servicio por unos días.` }));
    };
    [freeInput, until].forEach((n) => n.addEventListener('input', drawState));
    freeInput.addEventListener('change', drawState);
    drawState();
    const mailOff = !s.mail.enabled;
    const freeChip = s.freeActive ? P.chip({ on: ['Activo', 'active'] }, 'on') : P.chip({ off: [ended ? 'Terminó' : 'Inactivo', 'muted'] }, 'off');

    const saveBtn = h('button.btn.btn--primary', { type: 'submit' }, icon('check'), 'Guardar precios');
    const form = h('form', { novalidate: true },
      card('Modo gratis', 'Un regalo por tiempo limitado: no se cobra hasta la fecha que elijas', freeChip,
        state,
        freeSwitch,
        h('div.grid2', null,
          field('Gratis hasta el (incluido)', until, 'Ese día cuenta completo, hasta las 23:59 hora de Chile.'),
          field('Calendarios gratis por cuenta', perUser, 'Los siguientes de esa misma cuenta tienen el precio normal. 0 = sin límite.')),
        h('ul.steps-list', null,
          h('li', { text: 'Para activarlo gratis, el cliente verifica su correo con un código de 6 números y deja su número de celular (el celular no se verifica).' }),
          h('li', { text: 'La página principal, los planes y el último paso de la compra dicen que es gratis hasta esa fecha.' }),
          h('li', { text: 'Al terminar, los calendarios que se activaron gratis siguen activos; los que quedaron sin activar pasan al precio normal.' })),
        mailOff ? h('p.msg', null, 'Los correos están desactivados: actívalos en ', h('a', { href: '#/ajustes' }, 'Ajustes'), ' para poder encender el modo gratis (con ellos se verifica cada correo).') : null),
      card('Precios', 'En pesos chilenos, IVA incluido. Es lo que se cobra cuando el modo gratis está apagado.', null,
        h('div.grid2', null, ...priceFields),
        field('Descuento desde el segundo calendario (%)', repeatPct, 'Para clientes que ya pagaron un calendario. No se suma con códigos de descuento. 0 = sin descuento.')),
      h('div.savebar', null, h('span', { text: 'Los cambios se ven al instante en la página principal.' }), saveBtn));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {
        prices: { 7: Number(prices[7].value), 14: Number(prices[14].value), 24: Number(prices[24].value) },
        repeatDiscount: Number(repeatPct.value) || 0,
        free: { on: freeInput.checked, until: until.value, perUser: Number(perUser.value) || 0 },
      };
      if ([7, 14, 24].some((n) => !(body.prices[n] >= 0))) return toast('Revisa los precios', 'error');
      if (body.free.on) {
        if (!body.free.until) return toast('Elige hasta qué día es gratis', 'error');
        if (body.free.until < today) return toast('Esa fecha ya pasó: elige hoy o un día después', 'error');
        if (!s.freeActive) {
          const ok = await P.confirmDialog({
            title: '¿Activar el modo gratis?',
            text: `Desde ahora y hasta el ${P.dayMonth(body.free.until, s.seasonAuto)}, todos los planes cuestan $0 y la página principal lo muestra como un regalo.`,
            ok: 'Activar modo gratis',
          });
          if (!ok) return;
        }
      }
      try {
        await P.busy(saveBtn, 'Guardando…', () => api('a_settings_save', { body }));
        toast(body.free.on ? 'Listo: el modo gratis está activo' : 'Precios guardados', 'ok');
        viewPrecios();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    main.replaceChildren(
      head('Tienda', 'Precios', 'Lo que cuesta cada plan y el modo gratis por tiempo limitado.'),
      form);
  }

  async function viewAjustes() {
    const data = await api('a_settings');
    const s = data.settings;
    S.settings = s;

    const sw = (checked, title, sub) => {
      const input = h('input', { type: 'checkbox', checked });
      return { input, el: h('label.switch', null, h('span.switch__text', null, h('span.field__label', { text: title }), sub ? h('span.field__hint', { text: sub }) : null), input, h('span.switch__ui')) };
    };
    const text = (value, placeholder, attrs = {}) => h('input.input', { type: 'text', value: value == null ? '' : value, placeholder: placeholder || '', ...attrs });
    const field = (label, input, hint) => h('label.field', null, h('span.field__label', { text: label }), input, hint ? h('span.field__hint', { text: hint }) : null);
    const card = (title, sub, chip, ...body) => h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: title }), sub ? h('p.card__sub', { text: sub }) : null), chip || null),
      h('div.form', null, ...body));
    const onOff = (on, yes = 'Activo', no = 'Inactivo') => (on ? P.chip({ on: [yes, 'active'] }, 'on') : P.chip({ off: [no, 'muted'] }, 'off'));
    const copyBox = (value) => h('div.codebox', null, h('span', { text: value }),
      h('button.btn.btn--line.btn--sm', { type: 'button', onclick: async () => { const ok = await P.copyText(value); toast(ok ? 'Copiado' : 'No se pudo copiar', ok ? 'ok' : 'error'); } }, icon('copy'), 'Copiar'));

    // Ventas y precios
    const sales = sw(s.salesOpen, 'Ventas abiertas', 'Si las cierras, la página principal muestra "Ventas cerradas".');
    const season = h('select.input', null,
      h('option', { value: 0, text: `Automática (${s.seasonAuto})` }),
      ...[s.seasonAuto - 1, s.seasonAuto, s.seasonAuto + 1].map((y) => h('option', { value: y, text: String(y), selected: s.season === y })));
    // Mercado Pago
    const mpOn = sw(s.mp.enabled, 'Cobrar con Mercado Pago', 'Tarjetas de débito y crédito. El calendario se habilita solo al aprobarse el pago.');
    const mpToken = h('input.input', { type: 'password', autocomplete: 'off', placeholder: s.mp.tokenSet ? `Guardado: ${s.mp.tokenHint}` : 'APP_USR-…' });
    const mpSecret = h('input.input', { type: 'password', autocomplete: 'off', placeholder: s.mp.secretSet ? 'Guardada · escribe otra para cambiarla' : 'Clave secreta de Webhooks' });

    // Transbank
    const tb = s.tbk;
    const tbOn = sw(tb.enabled, 'Cobrar con Webpay (Transbank)', 'Débito, crédito y prepago chilenos. Se habilita al instante al aprobarse.');
    const tbEnv = h('select.input', null,
      h('option', { value: 'integracion', text: 'Integración (pruebas)', selected: tb.env !== 'produccion' }),
      h('option', { value: 'produccion', text: 'Producción (cobros reales)', selected: tb.env === 'produccion' }));
    const tbCommerce = text(tb.commerce, 'Ej: 597055555532', { inputmode: 'numeric' });
    const tbKey = h('input.input', { type: 'password', autocomplete: 'off', placeholder: tb.keySet ? `Guardada: ${tb.keyHint}` : 'Llave secreta (API Key Secret)' });

    // Transferencia por WhatsApp
    const tr = s.transfer;
    const trOn = sw(tr.enabled, 'Aceptar transferencias por WhatsApp', 'El cliente te escribe con su pedido, RUT y correo. Tú le mandas los datos, validas el depósito y lo apruebas en Pagos.');
    const trWa = text(tr.whatsapp, '+56 9 1234 5678', { inputmode: 'tel' });
    const trFields = {
      bank: text(tr.bank, 'Ej: Banco Estado'), type: text(tr.type, 'Ej: Cuenta RUT'), number: text(tr.number, 'Número de cuenta'),
      holder: text(tr.holder, 'Nombre del titular'), rut: text(tr.rut, '12.345.678-9'), email: text(tr.email, 'Correo para comprobantes', { type: 'email' }),
    };
    const bankText = () => [['Banco', trFields.bank.value], ['Tipo de cuenta', trFields.type.value], ['Número', trFields.number.value],
      ['Titular', trFields.holder.value], ['RUT', trFields.rut.value], ['Correo', trFields.email.value]].filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v.trim()}`).join('\n');
    const copyBank = h('button.btn.btn--line.btn--sm', { type: 'button', onclick: async () => {
      const t = bankText();
      if (!t) return toast('Escribe tus datos bancarios primero', 'error');
      const ok = await P.copyText(t);
      toast(ok ? 'Datos copiados para pegarlos en WhatsApp' : 'No se pudo copiar', ok ? 'ok' : 'error');
    } }, icon('copy'), 'Copiar mis datos para WhatsApp');

    // Correos
    const m = s.mail;
    const mailOn = sw(m.enabled, 'Enviar correos', 'Código para verificar cuentas, aviso de pago pendiente, pago confirmado, recuperación de clave y verificación en dos pasos.');
    const mailFrom = text(m.from, 'calendarioadviento@analize.cl', { type: 'email' });
    const mailName = text(m.fromName, 'Calendario de Adviento');
    const mailHost = text(m.host, 'mail.analize.cl');
    const mailPort = h('input.input', { type: 'number', min: 1, max: 65535, value: m.port, inputmode: 'numeric' });
    const mailSecure = h('select.input', null,
      h('option', { value: 'ssl', text: 'SSL (puerto 465)', selected: m.secure === 'ssl' }),
      h('option', { value: 'tls', text: 'TLS (puerto 587)', selected: m.secure === 'tls' }),
      h('option', { value: 'none', text: 'Sin cifrado (no recomendado)', selected: m.secure === 'none' }));
    const mailUser = text(m.user, 'calendarioadviento@analize.cl', { type: 'email', autocomplete: 'off' });
    const mailPass = h('input.input', { type: 'password', autocomplete: 'new-password', placeholder: m.passSet ? 'Guardada · escribe otra para cambiarla' : 'Clave de la cuenta de correo' });
    const mailNotify = text(m.notify, s.account.email, { type: 'email' });
    const testBtn = h('button.btn.btn--soft', { type: 'button' }, icon('mail'), 'Enviar correo de prueba');
    testBtn.addEventListener('click', async () => {
      try {
        const r = await P.busy(testBtn, 'Enviando…', () => api('a_mail_test', { body: {} }));
        toast(`Correo de prueba enviado a ${r.to}. Revisa también spam.`, 'ok');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Contacto
    const cEmail = text(s.contact.email, 'Correo de contacto', { type: 'email' });
    const cWa = text(s.contact.whatsapp, '+56 9 1234 5678', { inputmode: 'tel' });
    const testOn = sw(s.payTest, 'Modo prueba', 'Agrega un botón "Pago de prueba" que habilita calendarios sin cobrar. Úsalo solo para probar.');

    const saveBtn = h('button.btn.btn--primary', { type: 'submit' }, icon('check'), 'Guardar ajustes');
    const form = h('form', { novalidate: true },
      h('div.grid2', null,
        card('Ventas', 'Temporada y disponibilidad', null, sales.el, field('Temporada (diciembre de…)', season, 'Automática: cambia sola al año siguiente después de Navidad.')),
        card('Precios', s.freeActive ? `Modo gratis activo hasta el ${P.dayMonth(s.free.until, s.seasonAuto)}` : `${fmt.money(s.prices[7])} · ${fmt.money(s.prices[14])} · ${fmt.money(s.prices[24])}`, null,
          h('p.muted', { text: 'Los precios, el descuento desde el segundo calendario y el modo gratis están en su propia sección.' }),
          h('div.form__actions', null, h('a.btn.btn--soft', { href: '#/precios' }, icon('gift'), 'Ir a Precios')))),
      card('Correos', `Salen desde ${m.from || 'calendarioadviento@analize.cl'}`, onOff(m.enabled && m.passSet, 'Activos', m.passSet ? 'Desactivados' : 'Falta la clave'),
        h('ol.steps-list', null,
          h('li', { text: 'Escribe la clave de la cuenta de correo y guarda.' }),
          h('li', { text: 'Toca "Enviar correo de prueba" y revisa que te llegue (mira también spam).' }),
          h('li', { text: 'Activa "Enviar correos". Desde ahí, las cuentas nuevas se verifican con un código de 6 números.' })),
        h('div.grid2', null, field('Correo remitente', mailFrom), field('Nombre del remitente', mailName)),
        h('div.grid2', null, field('Usuario SMTP', mailUser), field('Clave del correo', mailPass, 'Queda guardada en el servidor y nunca se muestra.')),
        h('div.grid2', null, field('Servidor SMTP', mailHost), h('div.grid2.grid2--tight', null, field('Puerto', mailPort), field('Seguridad', mailSecure))),
        field('Avisos para ti (transferencias)', mailNotify, 'Vacío = tu correo de administrador.'),
        h('div.form__actions', null, testBtn),
        mailOn.el),
      card('Transferencia por WhatsApp', 'Los clientes te escriben y tú activas el pedido', onOff(s.methods.transfer, 'Activa', 'Inactiva'),
        trOn.el,
        field('Tu WhatsApp', trWa, 'Con código de país. A este número llega el mensaje con el pedido, el RUT y el correo del cliente.'),
        h('details.more', null, h('summary', { text: 'Tus datos bancarios (para copiarlos rápido en WhatsApp)' }),
          h('div.form', { style: 'margin-top:12px' },
            h('div.grid2', null, field('Banco', trFields.bank), field('Tipo de cuenta', trFields.type), field('Número de cuenta', trFields.number),
              field('Titular', trFields.holder), field('RUT del titular', trFields.rut), field('Correo', trFields.email)),
            h('div.form__actions', null, copyBank)))),
      card('Webpay (Transbank)', tb.enabled && tb.commerce && tb.keySet ? `Ambiente: ${tb.env === 'produccion' ? 'producción' : 'integración'}` : 'Listo para activar cuando tengas tus credenciales', onOff(s.methods.tbk),
        tbOn.el,
        h('div.grid2', null, field('Ambiente', tbEnv), field('Código de comercio', tbCommerce)),
        field('Llave secreta (API Key Secret)', tbKey, tb.keySet ? 'Déjala vacía para mantener la que ya está guardada.' : 'Para probar: ambiente integración, código 597055555532 y la llave de prueba publicada por Transbank.'),
        h('p.field__hint', { text: 'Dirección de retorno (Transbank la usa sola):' }), copyBox(s.tbkReturn)),
      card('Mercado Pago', s.mp.tokenSet ? 'Credencial guardada' : 'Listo para activar cuando tengas tu credencial', onOff(s.methods.mp),
        mpOn.el,
        field('Access token de producción', mpToken, s.mp.tokenSet ? 'Déjalo vacío para mantener el que ya está guardado.' : ''),
        h('ol.steps-list', null,
          h('li', { text: 'Entra a mercadopago.cl/developers → Tus integraciones → Crear aplicación (Checkout Pro).' }),
          h('li', { text: 'En "Credenciales de producción" copia el Access token y pégalo arriba.' }),
          h('li', { text: 'En "Webhooks" → Modo productivo, agrega esta URL y marca el evento Pagos (y Order, si aparece):' })),
        copyBox(`${s.webhook}&source_news=webhooks`),
        h('p.field__hint', { text: `Los pagos se confirman solos: por este aviso, cuando el cliente vuelve de Mercado Pago, y además cada vez que se abre este panel o la cuenta del cliente se revisan los pedidos que siguen pendientes. Dirección del sitio que usan los pagos y correos: ${s.siteUrlNow}` }),
        field('Clave secreta de Webhooks (recomendada)', mpSecret, 'Aparece en Webhooks después de guardar la URL. Con ella el sitio verifica que cada aviso venga de Mercado Pago.'),
        s.curlAvailable ? null : h('p.msg', { text: 'Tu hosting no permite conexiones salientes (curl). Pide a tu proveedor que lo habilite.' })),
      h('div.grid2', null,
        card('Contacto', 'Se muestra cuando alguien necesita ayuda', null, field('Correo', cEmail), field('WhatsApp', cWa, 'Con código de país, ej: +56912345678.')),
        card('Pruebas', 'Para revisar el flujo completo sin cobrar', null, testOn.el)),
      h('div.savebar', null, h('span', { text: 'Los cambios se aplican al instante en el sitio.' }), saveBtn));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = {
        salesOpen: sales.input.checked,
        season: Number(season.value),
        payTest: testOn.input.checked,
        mp: { enabled: mpOn.input.checked, token: mpToken.value.trim(), secret: mpSecret.value.trim() },
        tbk: { enabled: tbOn.input.checked, env: tbEnv.value, commerce: tbCommerce.value.trim(), key: tbKey.value.trim() },
        transfer: { enabled: trOn.input.checked, whatsapp: trWa.value.trim(), ...Object.fromEntries(Object.entries(trFields).map(([k, n]) => [k, n.value.trim()])) },
        mail: { enabled: mailOn.input.checked, from: mailFrom.value.trim(), fromName: mailName.value.trim(), notify: mailNotify.value.trim(),
          host: mailHost.value.trim(), port: Number(mailPort.value) || 465, secure: mailSecure.value, user: mailUser.value.trim(), pass: mailPass.value },
        contact: { email: cEmail.value.trim(), whatsapp: cWa.value.trim() },
      };
      if (body.mp.enabled && !s.mp.tokenSet && !body.mp.token) return toast('Pega el Access token para activar Mercado Pago', 'error');
      if (body.tbk.enabled && (!body.tbk.commerce || (!tb.keySet && !body.tbk.key))) return toast('Escribe el código de comercio y la llave para activar Webpay', 'error');
      if (body.transfer.enabled && !body.transfer.whatsapp) return toast('Escribe tu WhatsApp para activar la transferencia', 'error');
      if (body.mail.enabled && !m.passSet && !body.mail.pass) return toast('Escribe la clave del correo para activar los correos', 'error');
      try {
        await P.busy(saveBtn, 'Guardando…', () => api('a_settings_save', { body }));
        toast('Ajustes guardados', 'ok');
        viewAjustes();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Seguridad: datos del acceso, cambio de clave y verificación en dos pasos
    const acc = s.account || {};
    const minPass = acc.minPass || MIN_PASS;
    const cur = h('input.input', { type: 'password', autocomplete: 'current-password', placeholder: 'Clave actual', maxlength: 200 });
    const nw = h('input.input', { type: 'password', autocomplete: 'new-password', placeholder: `Al menos ${minPass} caracteres`, maxlength: 72 });
    const nw2 = h('input.input', { type: 'password', autocomplete: 'new-password', placeholder: 'Repítela', maxlength: 72 });
    const pwMsg = h('p.msg', { role: 'alert' });
    const pwBtn = h('button.btn.btn--soft', { type: 'submit' }, 'Cambiar clave');
    const pwForm = h('form.form', { novalidate: true },
      h('input', { type: 'text', autocomplete: 'username', value: acc.email || acc.rut || '', hidden: true }),
      field('Clave actual', cur),
      h('div.field', null, h('span.field__label', { text: 'Clave nueva' }), nw, P.passRules(nw, minPass)),
      field('Repite la clave nueva', nw2),
      pwMsg,
      h('div.form__actions', null, pwBtn));
    pwForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      pwMsg.textContent = '';
      if (!cur.value) { pwMsg.textContent = 'Escribe tu clave actual'; return cur.focus(); }
      const problem = P.passProblem(nw.value, minPass);
      if (problem) { pwMsg.textContent = problem; return nw.focus(); }
      if (nw.value !== nw2.value) { pwMsg.textContent = 'Las claves no coinciden'; return nw2.focus(); }
      try {
        await P.busy(pwBtn, 'Guardando…', () => api('a_password', { body: { current: cur.value, password: nw.value } }));
        [cur, nw, nw2].forEach((n) => { n.value = ''; });
        nw.dispatchEvent(new Event('input'));
        toast('Clave actualizada. Se cerraron las otras sesiones del panel.', 'ok');
      } catch (err) {
        pwMsg.textContent = err.message;
      }
    });

    const accRows = [['RUT', acc.rut], ['Correo', acc.email],
      ['Ingreso anterior', acc.lastLoginAt ? fmt.dateTime(acc.lastLoginAt) : 'Este es el primero'],
      ['Última vez que cambiaste la clave', acc.passChangedAt ? fmt.dateTime(acc.passChangedAt) : '—']].filter(([, v]) => v);

    main.replaceChildren(
      head('Ajustes', 'Ajustes', 'Formas de pago, correos y seguridad.'),
      form,
      h('div.grid2', { style: 'margin-top:16px' },
        h('div.card', null,
          h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Tu acceso' }), h('p.card__sub', { text: 'Entras con tu RUT o tu correo. La sesión se cierra sola después de 8 horas.' }))),
          h('div.bank', null, ...accRows.map(([k, v]) => h('div.bank__row', null, h('span.bank__k', { text: k }), h('span.bank__v', { text: v }))))),
        h('div.card', null,
          h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Cambiar clave' }), h('p.card__sub', { text: 'Al cambiarla se cierran las sesiones abiertas en otros equipos.' }))),
          pwForm)),
      tfaCard(acc, s.mail.enabled && s.mail.passSet));
  }

  /** Verificación en dos pasos: además de la clave, un código que llega al correo. */
  function tfaCard(acc, mailOk) {
    const body = h('div.form');
    const cardEl = h('div.card', { style: 'margin-top:16px' },
      h('div.card__head', null,
        h('div', null, h('h2.card__title', { text: 'Verificación en dos pasos' }),
          h('p.card__sub', { text: `Además de tu clave, al entrar te pediremos un código de 6 números que llega a ${acc.email}.` })),
        acc.tfa ? P.chip({ on: ['Activa', 'active'] }, 'on') : P.chip({ off: ['Desactivada', 'muted'] }, 'off')),
      body);

    if (acc.tfa) {
      const pass = h('input.input', { type: 'password', autocomplete: 'current-password', placeholder: 'Tu clave del panel', maxlength: 200 });
      const off = h('button.btn.btn--line', { type: 'button' }, 'Desactivar');
      body.append(
        h('div.notice', null, h('span.notice__icon', null, icon('shield')), h('div.notice__body', null,
          h('span.notice__title', { text: 'Tu panel está protegido' }),
          h('span.notice__text', { text: `Te quedan ${fmt.plural(acc.backupLeft, 'código de respaldo', 'códigos de respaldo')} por si algún día no llega el correo.` }))),
        h('details.more', null, h('summary', { text: 'Desactivar la verificación en dos pasos' }),
          h('div.form', { style: 'margin-top:12px' }, field2('Confirma con tu clave', pass), h('div.form__actions', null, off))));
      off.addEventListener('click', async () => {
        try {
          await P.busy(off, 'Desactivando…', () => api('a_tfa_disable', { body: { password: pass.value } }));
          toast('Verificación en dos pasos desactivada');
          viewAjustes();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
      return cardEl;
    }

    if (!mailOk) {
      body.append(h('p.muted', { text: 'Primero configura y activa los correos (arriba): el código llega por correo.' }));
      return cardEl;
    }
    const start = h('button.btn.btn--primary', { type: 'button' }, icon('shield'), 'Activar');
    body.append(h('div.form__actions', null, start));
    start.addEventListener('click', async () => {
      try {
        const r = await P.busy(start, 'Enviando código…', () => api('a_tfa_start', { body: {} }));
        const code = h('input.input.input--code', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, placeholder: '000000' });
        const ok = h('button.btn.btn--primary', { type: 'button' }, 'Confirmar y activar');
        body.replaceChildren(
          h('p', { text: `Te enviamos un código a ${r.email}. Escríbelo para confirmar que te llegan.` }),
          field2('Código', code), h('div.form__actions', null, ok));
        code.focus();
        ok.addEventListener('click', async () => {
          try {
            const res = await P.busy(ok, 'Activando…', () => api('a_tfa_enable', { body: { code: code.value } }));
            const list = res.backup.join('\n');
            body.replaceChildren(
              h('div.notice', null, h('span.notice__icon', null, icon('shield')), h('div.notice__body', null,
                h('span.notice__title', { text: '¡Listo! La verificación en dos pasos está activa' }),
                h('span.notice__text', { text: 'Guarda estos códigos de respaldo en un lugar seguro. Cada uno sirve una vez si algún día no te llega el correo. No los volveremos a mostrar.' }))),
              h('pre.backup', { text: list }),
              h('div.form__actions', null,
                h('button.btn.btn--soft', { type: 'button', onclick: async () => { const k = await P.copyText(list); toast(k ? 'Códigos copiados' : 'No se pudo copiar', k ? 'ok' : 'error'); } }, icon('copy'), 'Copiar códigos'),
                h('button.btn.btn--line', { type: 'button', onclick: () => viewAjustes() }, 'Ya los guardé')));
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    return cardEl;
  }

  function field2(label, input) {
    return h('label.field', null, h('span.field__label', { text: label }), input);
  }

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function searchBox(key, placeholder, onChange) {
    const input = h('input.input', { type: 'search', placeholder, value: S.search[key] || '', 'aria-label': placeholder });
    input.addEventListener('input', () => { S.search[key] = input.value; onChange(); });
    return h('div.search', null, icon('search'), input);
  }

  /* ------------------------------------------------------------------ */
  /* Inicio                                                              */
  /* ------------------------------------------------------------------ */
  (async () => {
    try {
      const me = await api('a_me');
      if (me.twoFactor) showTfa(me.email);
      else if (me.authenticated && me.mustChange) showChange();
      else if (me.authenticated) startApp();
      else showLogin(me.configured ? '' : 'El panel aún no tiene administrador. Revisa ADMIN_RUT en lib/config.php.');
    } catch (err) {
      showLogin(err.message);
    }
  })();
})();
