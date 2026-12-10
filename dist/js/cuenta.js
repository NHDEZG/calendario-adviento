/* Panel del cliente — Calendario de Adviento · desarrollado por analize */
(() => {
  'use strict';

  const P = window.Panel;
  const Decor = window.AdventDecor;
  const { $, $$, h, fmt, api, toast, icon } = P;

  const S = {
    me: null,
    admin: false,
    plans: [],
    season: 0,
    salesOpen: true,
    methods: {},
    contact: {},
    cal: null, // datos del editor
    tab: 'ventanas',
    drawer: null,
    wiz: null, // compra paso a paso (se guarda en la pestaña por si recarga)
    showTransfer: false,
    repeat: 0, // % de descuento de su próximo calendario (ya compró antes)
  };
  const view = $('#view');
  const MIN_PASS = 8;
  const PLAN_NS = [7, 14, 24];
  const STEPS = ['Tu cuenta', 'Para quién', 'Su enlace', 'Plan y pago'];

  const go = (hash) => {
    if (location.hash === hash) render();
    else location.hash = hash;
  };
  /** Cambia de ruta sin dejar un paso intermedio en el historial. */
  const redirect = (hash) => {
    history.replaceState(null, '', hash);
    render();
  };
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
  const planInfo = (n) => S.plans.find((p) => p.plan === Number(n));
  const faceTile = (day, cls) => h(`span.${cls}`, { style: Decor.styleVars(Decor.palette(day)), html: Decor.face(day) });
  const store = (() => { try { return sessionStorage; } catch { return null; } })();
  const remember = (k, v) => { try { if (v == null) store?.removeItem(k); else store?.setItem(k, String(v)); } catch { /* nada */ } };
  const recall = (k) => { try { return store?.getItem(k); } catch { return null; } };

  /* Datos de la compra en curso: { started, plan, recipient, from, slug, slugTouched } */
  const WIZ_KEY = 'adv:wiz';
  const wiz = () => {
    if (!S.wiz) {
      try { S.wiz = JSON.parse(recall(WIZ_KEY) || '{}') || {}; } catch { S.wiz = {}; }
    }
    return S.wiz;
  };
  const wizSave = (patch) => {
    S.wiz = { ...wiz(), ...patch };
    remember(WIZ_KEY, JSON.stringify(S.wiz));
  };
  const wizClear = () => {
    S.wiz = {};
    remember(WIZ_KEY, null);
  };
  /** En computador el cursor queda listo en el primer campo; en el celular no, para no tapar la pantalla con el teclado. */
  const autofocus = (el) => {
    if (!matchMedia('(pointer: fine)').matches) return false;
    el.focus({ preventScroll: true });
    return true;
  };
  const isLocked = () => !!S.cal && !(S.cal.order && S.cal.order.status === 'paid') && !S.admin;

  /* Estadísticas (solo si la persona aceptó las cookies; consent.js decide). Lo que pasa antes de que cargue queda en fila. */
  const advStat = (t, n = '', d = null) => {
    if (window.AdvStats) window.AdvStats.track(t, n, d);
    else (window.__advq = window.__advq || []).push([t, n, d]);
  };

  /* Celular: con o sin +56. Para el chileno basta 9 1234 5678. */
  const phoneOk = (v) => {
    const raw = String(v || '').trim();
    const d = raw.replace(/\D/g, '');
    if (raw.startsWith('+')) return d.length >= 8 && d.length <= 15 && (!d.startsWith('56') || /^56[2-9]\d{8}$/.test(d));
    return (d.length === 9 && d[0] === '9') || (d.length === 11 && d.startsWith('569'));
  };
  const phoneInput = (value = '') => h('input.input', { type: 'tel', autocomplete: 'tel', inputmode: 'tel', maxlength: 20, placeholder: '+56 9 1234 5678', value });

  /* Código de un promotor que llegó por su enlace (?ref=CODIGO): se aplica solo en el paso 4 (vale 30 días). */
  const REF_KEY = 'adv:ref';
  const refCode = () => {
    try {
      const r = JSON.parse(localStorage.getItem(REF_KEY) || 'null');
      if (r && r.code && Date.now() - Number(r.at) < 30 * 86400000) return String(r.code);
    } catch { /* nada */ }
    return '';
  };
  const refForget = () => { try { localStorage.removeItem(REF_KEY); } catch { /* nada */ } };
  const refCatch = (q) => {
    const code = String(q.get('ref') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24);
    if (!code) return;
    try { localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() })); } catch { /* nada */ }
  };

  /* Modo gratis (por tiempo limitado): todos los planes cuestan $0. Para activarlo se verifica el correo. */
  const freeOn = () => !!(S.free && S.free.on);
  const freeMine = () => freeOn() && S.freeOk !== false; // a esta cuenta le queda un calendario gratis
  const freeUntil = () => P.dayMonth(S.free && S.free.until, S.season);

  /** Vuelve a pedir los datos de la cuenta (descuento por compra adicional y si le queda un calendario gratis). */
  async function refreshMe() {
    try {
      const me = await api('u_me');
      if (me.user) S.me = me.user;
      S.repeat = me.repeat || 0;
      S.freeOk = me.freeOk;
    } catch { /* nada */ }
  }

  /** Verificar el correo con un código de 6 números (lo pide el modo gratis). onDone() cuando quedó verificado. */
  function emailConfirmBox(onDone) {
    const code = h('input.input.input--code', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, placeholder: '000000', 'aria-label': 'Código de 6 números' });
    const msg = h('p.msg', { role: 'alert' });
    const send = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'button' }, icon('mail'), 'Enviarme el código');
    const check = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'button' }, 'Verificar y activar');
    const resend = h('button.linkbtn', { type: 'button' }, 'Reenviar código');
    const step2 = h('div.form', { hidden: true },
      h('label.field', null, h('span.field__label', { text: 'Código' }), code),
      msg, check,
      h('div.form__actions', { style: 'justify-content:center' }, resend));
    const box = h('div.confirm-mail', null,
      h('div.notice', null,
        h('span.notice__icon', null, icon('mail')),
        h('div.notice__body', null,
          h('span.notice__title', { text: 'Verifica tu correo para activarlo gratis' }),
          h('span.notice__text', null, 'Toca el botón y te enviamos un código de 6 números a ', h('b', { text: S.me ? S.me.email : '' }), '.'))),
      send, step2);
    const ask = async (btn) => {
      try {
        await P.busy(btn, 'Enviando…', () => api('u_verify_resend', { body: {} }));
        send.hidden = true;
        step2.hidden = false;
        code.focus();
        toast('Te enviamos el código. Si no lo ves, revisa spam.', 'ok');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    send.addEventListener('click', () => ask(send));
    resend.addEventListener('click', () => ask(resend));
    code.addEventListener('input', () => {
      code.value = code.value.replace(/\D/g, '').slice(0, 6);
      if (code.value.length === 6) check.click();
    });
    check.addEventListener('click', async () => {
      msg.textContent = '';
      if (code.value.length !== 6) return fieldError(code, msg, 'Escribe los 6 números');
      try {
        const res = await P.busy(check, 'Verificando…', () => api('u_verify', { body: { code: code.value } }));
        S.me = res.user;
        toast('Correo verificado', 'ok');
        onDone(check);
      } catch (err) {
        msg.textContent = err.message;
        code.select();
      }
    });
    return box;
  }

  /** Activa gratis el calendario abierto (pedido creado antes, sin pagar). */
  async function claimFree(btn) {
    const id = S.cal.cal.id;
    try {
      S.cal = await P.busy(btn, 'Activando…', () => api('u_free', { query: { id }, body: {} }));
      S.freeOk = undefined;
      refreshMe();
      toast('¡Listo! Tu calendario gratis está habilitado.', 'ok');
      go(`#/cal/${id}/listo`);
    } catch (err) {
      toast(err.message, 'error');
      if (err.code === 'confirm' && S.me) S.me.emailOk = false;
      try { S.cal = await api('u_cal', { query: { id } }); } catch { /* nada */ }
      drawCal();
    }
  }

  /** Pasos de la compra: 1 Tu cuenta · 2 Para quién · 3 Su enlace · 4 Plan y pago */
  function stepper(current) {
    return h('ol.steps', { 'aria-label': `Paso ${current + 1} de ${STEPS.length}` },
      ...STEPS.map((label, i) => h(`li.steps__item${i < current ? '.is-done' : ''}${i === current ? '.is-on' : ''}`,
        { 'aria-current': i === current ? 'step' : null },
        h('span.steps__num', null, i < current ? icon('check') : String(i + 1)),
        h('span.steps__label', { text: label }))));
  }

  function page(...children) {
    view.replaceChildren(h('div.page', null, ...children));
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------------ */
  /* Barra superior                                                      */
  /* ------------------------------------------------------------------ */
  function renderTop() {
    $('#brand').insertAdjacentHTML('afterbegin', $('#brand .mark') ? '' : P.BOW);
    $('#adminTag').hidden = !(S.admin && !S.me);
    const box = $('#topActions');
    box.replaceChildren();
    if (S.me || S.admin) {
      box.append(
        h('a.btn.btn--ghost.btn--sm', { href: '#/', 'aria-label': 'Mis calendarios' }, icon('home'), h('span.btn__label', { text: 'Mis calendarios' })),
      );
      if (S.admin) box.append(h('a.btn.btn--ghost.btn--sm', { href: 'admin.html', 'aria-label': 'Panel' }, icon('chart'), h('span.btn__label', { text: 'Panel' })));
      if (S.me) {
        box.append(h('a.btn.btn--line.btn--sm', { href: '#/cuenta', title: 'Mi cuenta', 'aria-label': 'Mi cuenta' }, icon('user'), h('span.topbar__user.btn__label', { text: firstName(S.me.name) || 'Mi cuenta' })));
      }
    } else {
      box.append(h('a.btn.btn--ghost.btn--sm', { href: './' }, icon('back'), h('span', { text: 'Inicio' })));
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rutas                                                               */
  /* ------------------------------------------------------------------ */
  function parts() {
    return location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  }

  async function render() {
    closeDrawer(false);
    const [p0, p1, p2] = parts();
    try {
      if (p0 === 'restablecer') return viewReset(p1 || '');
      if (p0 === 'nuevo' && !S.cal) {
        wizSave({ started: true });
        if (PLAN_NS.includes(Number(p1))) wizSave({ plan: Number(p1) });
      }
      if (!S.me && !S.admin) {
        return viewAuth(p0 === 'nuevo' || p0 === 'crear' ? 'register' : 'login');
      }
      // Cuenta nueva sin verificar: primero el código de 6 números que llegó al correo.
      if (S.me && !S.me.verified && !S.admin) return viewVerify();
      if (p0 === 'nuevo') return viewWizard(p1 || '');
      if (p0 === 'cal' && p1) return await viewCal(p1, p2 || '');
      if (p0 === 'cuenta') return viewAccount();
      return await viewHome();
    } catch (err) {
      if (err.status === 401) return;
      page(h('div.card', null, h('div.empty', null,
        h('p.empty__title', { text: 'No se pudo cargar' }),
        h('p.empty__text', { text: err.message }),
        h('a.btn.btn--primary', { href: '#/' }, 'Volver a mis calendarios'))));
    }
  }

  /* ------------------------------------------------------------------ */
  /* Ingreso y registro                                                  */
  /* ------------------------------------------------------------------ */
  function viewAuth(mode) {
    const flow = !!wiz().started;
    const plan = PLAN_NS.includes(Number(wiz().plan)) ? planInfo(wiz().plan) : null;
    const free = freeMine();
    const art = h('div.auth__art', null,
      h('p.t-label', { text: `Calendario de Adviento · ${S.season}` }),
      h('h1.t-display.auth__title', { text: mode === 'register' ? 'Regala diciembre, un día a la vez' : 'Hola de nuevo' }),
      h('p.auth__text', { text: mode === 'register'
        ? (free
          ? `Son 4 pasos: creas tu cuenta, nos dices para quién es, eliges su enlace y el plan. Hasta el ${freeUntil()} es gratis: solo verificas tu correo.`
          : 'Son 4 pasos: creas tu cuenta, nos dices para quién es, eliges su enlace y pagas el plan. Ahí se habilita tu calendario para cargar las sorpresas.')
        : 'Ingresa para seguir armando tus calendarios, ver quién los abrió y compartir el enlace.' }),
      plan ? h('div.auth__plan', null,
        h('span.t-label', { text: 'Estás eligiendo' }),
        h('strong', { text: `${plan.name} · ${plan.days} días` }),
        h('span.muted', { text: free
          ? `${cap(plan.range)} · Gratis hasta el ${freeUntil()}.`
          : `${cap(plan.range)} · ${fmt.money(plan.price)}. Lo confirmas en el último paso.` })) : null,
      h('div.auth__tiles', null, faceTile(24, 'tile'), faceTile(plan ? plan.first : 7, 'tile'), faceTile(14, 'tile')));

    const card = h('div.card.auth__card');
    const side = h('div.auth__side', null, h('div.auth__stack', null, flow ? stepper(0) : null, card));
    view.replaceChildren(h('section.auth', null, art, side));

    const tabs = h('div.tabs', { role: 'tablist' },
      h(`button.tab${mode === 'register' ? '.is-on' : ''}`, { type: 'button', onclick: () => viewAuth('register') }, 'Crear cuenta'),
      h(`button.tab${mode === 'login' ? '.is-on' : ''}`, { type: 'button', onclick: () => viewAuth('login') }, 'Ingresar'));
    card.append(tabs);
    if (mode === 'forgot') return forgotForm(card);

    const msg = h('p.msg', { role: 'alert' });
    const name = h('input.input', { type: 'text', autocomplete: 'name', maxlength: 60, required: true, placeholder: 'Tu nombre' });
    const email = h('input.input', { type: 'email', autocomplete: 'email', maxlength: 120, required: true, placeholder: 'tucorreo@ejemplo.cl' });
    const phone = phoneInput();
    const pass = h('input.input', { type: 'password', autocomplete: mode === 'register' ? 'new-password' : 'current-password', maxlength: mode === 'register' ? 72 : 200, required: true, placeholder: mode === 'register' ? `Al menos ${MIN_PASS} caracteres` : 'Tu clave' });
    const submit = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'submit', text: mode === 'register' ? 'Crear cuenta y continuar' : (flow ? 'Ingresar y continuar' : 'Ingresar') });
    const form = h('form.form', { novalidate: true },
      mode === 'register' ? h('label.field', null, h('span.field__label', { text: 'Tu nombre' }), name) : null,
      h('label.field', null, h('span.field__label', { text: 'Correo' }), email),
      mode === 'register' ? h('div.field', null, h('label.field', null, h('span.field__label', { text: 'Celular' }), phone),
        h('span.field__hint', { text: 'Solo para ayudarte con tu compra. No lo compartimos.' })) : null,
      h('div.field', null, h('label.field', null, h('span.field__label', { text: 'Clave' }), pass), mode === 'register' ? P.passRules(pass, MIN_PASS) : null),
      msg, submit);
    card.append(form);
    if (mode === 'login') {
      card.append(h('p.auth__foot', null, h('button.linkbtn', { type: 'button', onclick: () => { card.replaceChildren(tabs); forgotForm(card); } }, '¿Olvidaste tu clave?')));
    } else {
      card.append(h('p.auth__foot.muted', null, 'Al crear tu cuenta aceptas la ',
        h('a', { href: 'privacidad.html', target: '_blank', rel: 'noopener' }, 'política de privacidad'), '.'));
    }
    autofocus(mode === 'register' ? name : email);
    advStat('auth', mode);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      if (mode === 'register' && !name.value.trim()) return fieldError(name, msg, 'Escribe tu nombre');
      if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) return fieldError(email, msg, 'Revisa tu correo');
      if (mode === 'register' && !phoneOk(phone.value)) return fieldError(phone, msg, 'Revisa tu número de celular (por ejemplo +56 9 1234 5678)');
      if (mode === 'register') {
        const problem = P.passProblem(pass.value, MIN_PASS);
        if (problem) return fieldError(pass, msg, problem);
      } else if (!pass.value) return fieldError(pass, msg, 'Escribe tu clave');
      try {
        const res = await P.busy(submit, mode === 'register' ? 'Creando cuenta…' : 'Ingresando…', () => api(mode === 'register' ? 'u_register' : 'u_login', {
          body: { name: name.value.trim(), email: email.value.trim(), phone: phone.value.trim(), password: pass.value },
        }));
        S.me = res.user;
        await refreshMe();
        renderTop();
        toast(mode === 'register' ? `¡Bienvenido, ${firstName(S.me.name)}!` : `Hola, ${firstName(S.me.name)}`, 'ok');
        go(wiz().started ? '#/nuevo/para' : '#/');
      } catch (err) {
        msg.textContent = err.message;
        if (err.code === 'phone') phone.classList.add('is-bad');
        if (mode === 'login') pass.select();
      }
    });
  }

  /** Cuentas sin celular (anteriores a este paso): lo piden antes de seguir con la compra. */
  function viewPhone() {
    const flow = !!wiz().started;
    const phone = phoneInput();
    const msg = h('p.msg', { role: 'alert' });
    const submit = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'submit', text: 'Guardar y continuar' });
    const form = h('form.form', { novalidate: true },
      h('label.field', null, h('span.field__label', { text: 'Celular' }), phone),
      h('span.field__hint', { text: 'Solo para ayudarte con tu compra: por ejemplo, avisarte si queda pendiente. No lo compartimos.' }),
      msg, submit);
    const card = h('div.card.auth__card', null,
      h('div', { style: 'margin-bottom:18px' },
        h('p.t-label.eyebrow', { text: 'Un dato más de tu cuenta' }),
        h('h1.t-title', { text: '¿A qué número te escribimos?' }),
        h('p.muted', { text: 'Lo pedimos una sola vez.' })),
      form);
    view.replaceChildren(h('div.page.page--narrow', null, h('div.auth__stack.verify', null, flow ? stepper(0) : null, card)));
    autofocus(phone);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      if (!phoneOk(phone.value)) return fieldError(phone, msg, 'Revisa tu número de celular (por ejemplo +56 9 1234 5678)');
      try {
        const res = await P.busy(submit, 'Guardando…', () => api('u_account', { body: { phone: phone.value.trim() } }));
        S.me = res.user;
        render();
      } catch (err) {
        msg.textContent = err.message;
      }
    });
  }

  /** Verificar la cuenta con el código de 6 números enviado al correo. */
  function viewVerify() {
    const flow = !!wiz().started;
    const code = h('input.input.input--code', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, placeholder: '000000', 'aria-label': 'Código de 6 números' });
    const msg = h('p.msg', { role: 'alert' });
    const submit = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'submit', text: 'Verificar y continuar' });
    const resend = h('button.linkbtn', { type: 'button' }, 'Reenviar código');
    const other = h('button.linkbtn', { type: 'button' }, 'Usar otro correo');
    const form = h('form.form', { novalidate: true },
      h('label.field', null, h('span.field__label', { text: 'Código' }), code),
      msg, submit,
      h('div.form__actions', { style: 'justify-content:center' }, resend, other));
    const card = h('div.card.auth__card', null,
      h('div', { style: 'margin-bottom:18px' },
        h('p.t-label.eyebrow', { text: 'Último detalle de tu cuenta' }),
        h('h1.t-title', { text: 'Revisa tu correo' }),
        h('p.muted', null, 'Te enviamos un código de 6 números a ', h('b', { text: S.me.email }), '. Vale por 15 minutos; si no lo ves, revisa spam.')),
      form);
    view.replaceChildren(h('div.page.page--narrow', null, h('div.auth__stack.verify', null, flow ? stepper(0) : null, card)));
    autofocus(code);
    code.addEventListener('input', () => {
      code.value = code.value.replace(/\D/g, '').slice(0, 6);
      if (code.value.length === 6) form.requestSubmit();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      if (code.value.length !== 6) return fieldError(code, msg, 'Escribe los 6 números');
      try {
        const res = await P.busy(submit, 'Verificando…', () => api('u_verify', { body: { code: code.value } }));
        S.me = res.user;
        renderTop();
        toast('¡Listo, tu cuenta está verificada!', 'ok');
        go(wiz().started ? '#/nuevo/para' : '#/');
      } catch (err) {
        msg.textContent = err.message;
        code.select();
      }
    });
    resend.addEventListener('click', async () => {
      try {
        await P.busy(resend, 'Enviando…', () => api('u_verify_resend', { body: {} }));
        toast('Te enviamos un código nuevo', 'ok');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    other.addEventListener('click', async () => {
      try { await api('u_logout', { body: {} }); } catch { /* nada */ }
      S.me = null;
      renderTop();
      viewAuth('register');
    });
  }

  function forgotForm(card) {
    const msg = h('p.msg', { role: 'alert' });
    const email = h('input.input', { type: 'email', autocomplete: 'email', placeholder: 'tucorreo@ejemplo.cl' });
    const submit = h('button.btn.btn--primary.btn--block', { type: 'submit', text: 'Enviarme un código' });
    const form = h('form.form', { novalidate: true },
      h('div', null, h('h2.t-title', { text: 'Recupera tu clave' }), h('p.muted', { text: 'Te enviaremos un código de 6 números para crear una clave nueva.' })),
      h('label.field', null, h('span.field__label', { text: 'Correo de tu cuenta' }), email),
      msg, submit,
      h('p.auth__foot', null, h('button.linkbtn', { type: 'button', onclick: () => viewAuth('login') }, 'Volver a ingresar')));
    card.append(form);
    autofocus(email);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const mail = email.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(mail)) return fieldError(email, msg, 'Revisa tu correo');
      try {
        const res = await P.busy(submit, 'Enviando…', () => api('u_forgot', { body: { email: mail } }));
        if (res.sent === false) {
          const c = res.contact || {};
          const how = c.whatsapp ? `por WhatsApp al ${c.whatsapp}` : c.email ? `a ${c.email}` : 'a quien te vendió el calendario';
          msg.classList.remove('is-ok');
          msg.textContent = `No pudimos enviarte el correo en este momento. Intenta de nuevo en unos minutos o escríbenos ${how}.`;
          return;
        }
        form.remove();
        resetCodeForm(card, mail);
      } catch (err) {
        msg.classList.remove('is-ok');
        msg.textContent = err.message;
      }
    });
  }

  /** Paso 2 de recuperar la clave: el código que llegó al correo y la clave nueva. */
  function resetCodeForm(card, mail) {
    const msg = h('p.msg', { role: 'alert' });
    const code = h('input.input.input--code', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, placeholder: '000000', 'aria-label': 'Código de 6 números' });
    const pass = h('input.input', { type: 'password', autocomplete: 'new-password', placeholder: `Al menos ${MIN_PASS} caracteres`, maxlength: 72 });
    const pass2 = h('input.input', { type: 'password', autocomplete: 'new-password', placeholder: 'Repítela', maxlength: 72 });
    const submit = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'submit', text: 'Guardar clave nueva' });
    const resend = h('button.linkbtn', { type: 'button' }, 'Reenviar código');
    const other = h('button.linkbtn', { type: 'button' }, 'Usar otro correo');
    const form = h('form.form', { novalidate: true },
      h('div', null, h('h2.t-title', { text: 'Revisa tu correo' }),
        h('p.muted', null, 'Si ', h('b', { text: mail }), ' tiene una cuenta, te llegó un código de 6 números. Vale por 2 horas; si no lo ves, revisa spam.')),
      h('label.field', null, h('span.field__label', { text: 'Código' }), code),
      h('div.field', null, h('label.field', null, h('span.field__label', { text: 'Clave nueva' }), pass), P.passRules(pass, MIN_PASS)),
      h('label.field', null, h('span.field__label', { text: 'Repite la clave' }), pass2),
      msg, submit,
      h('div.form__actions', { style: 'justify-content:center' }, resend, other));
    card.append(form);
    autofocus(code);
    code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, '').slice(0, 6); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      if (code.value.length !== 6) return fieldError(code, msg, 'Escribe los 6 números del correo');
      const problem = P.passProblem(pass.value, MIN_PASS);
      if (problem) return fieldError(pass, msg, problem);
      if (pass.value !== pass2.value) return fieldError(pass2, msg, 'Las claves no coinciden');
      try {
        const res = await P.busy(submit, 'Guardando…', () => api('u_reset', { body: { email: mail, code: code.value, password: pass.value } }));
        S.me = res.user;
        renderTop();
        toast('Listo, tu clave quedó guardada', 'ok');
        go(wiz().started ? '#/nuevo/para' : '#/');
      } catch (err) {
        if (err.code === 'code') {
          fieldError(code, msg, err.message);
          code.select();
        } else {
          msg.textContent = err.message;
        }
      }
    });
    resend.addEventListener('click', async () => {
      try {
        const res = await P.busy(resend, 'Enviando…', () => api('u_forgot', { body: { email: mail } }));
        if (res.sent === false) toast('No pudimos enviar el correo. Intenta de nuevo en unos minutos.', 'error');
        else toast('Te enviamos un código nuevo', 'ok');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    other.addEventListener('click', () => { form.remove(); forgotForm(card); });
  }

  function fieldError(input, msg, text) {
    msg.textContent = text;
    input.classList.add('is-bad');
    input.focus();
    input.addEventListener('input', () => input.classList.remove('is-bad'), { once: true });
  }
  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

  function viewReset(token) {
    const msg = h('p.msg', { role: 'alert' });
    const pass = h('input.input', { type: 'password', autocomplete: 'new-password', placeholder: `Al menos ${MIN_PASS} caracteres`, maxlength: 72 });
    const pass2 = h('input.input', { type: 'password', autocomplete: 'new-password', placeholder: 'Repítela', maxlength: 72 });
    const submit = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'submit', text: 'Guardar clave nueva' });
    const form = h('form.form', { novalidate: true },
      h('div.field', null, h('label.field', null, h('span.field__label', { text: 'Clave nueva' }), pass), P.passRules(pass, MIN_PASS)),
      h('label.field', null, h('span.field__label', { text: 'Repite la clave' }), pass2),
      msg, submit);
    view.replaceChildren(h('div.page.page--narrow', null, h('div.card', null,
      h('div.card__head', null, h('div', null, h('h1.card__title', { text: 'Crea tu clave nueva' }), h('p.card__sub', { text: 'Después quedarás con tu sesión iniciada.' }))),
      form)));
    autofocus(pass);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const problem = P.passProblem(pass.value, MIN_PASS);
      if (problem) return fieldError(pass, msg, problem);
      if (pass.value !== pass2.value) return fieldError(pass2, msg, 'Las claves no coinciden');
      try {
        const res = await P.busy(submit, 'Guardando…', () => api('u_reset', { body: { token, password: pass.value } }));
        S.me = res.user;
        renderTop();
        toast('Listo, tu clave quedó guardada', 'ok');
        go(wiz().started ? '#/nuevo/para' : '#/');
      } catch (err) {
        msg.textContent = err.message;
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Mis calendarios                                                     */
  /* ------------------------------------------------------------------ */
  async function viewHome() {
    S.cal = null;
    const data = await api('u_cals');
    S.repeat = data.repeat || 0;
    if (data.free) S.free = data.free;
    S.freeOk = data.freeOk;
    S.salesOpen = data.salesOpen;
    S.season = data.season;
    const adminMode = data.adminMode;
    const hello = adminMode ? 'Calendarios del administrador' : `Hola, ${firstName(S.me.name)}`;

    const head = h('div.page__head', null,
      h('div', null,
        h('p.t-label.eyebrow', { text: adminMode ? 'Modo administrador' : 'Mis calendarios' }),
        h('h1.page__title', { text: hello }),
        h('p.page__sub', { text: data.cals.length
          ? 'Toca un calendario para cargar sus regalos, ver su enlace o revisar quién lo abrió.'
          : 'Todavía no tienes calendarios. Crea el primero en un par de minutos.' })),
      (S.salesOpen || adminMode) && data.cals.length ? h('a.btn.btn--primary', { href: '#/nuevo' }, icon('plus'), 'Nuevo calendario') : null);

    const children = [head];
    if (adminMode) {
      children.push(h('div.notice', null,
        h('span.notice__icon', null, icon('gift')),
        h('div.notice__body', null,
          h('span.notice__title', { text: 'Los calendarios que crees aquí son de cortesía' }),
          h('span.notice__text', { text: 'Quedan activos sin pago. Para editar el de un cliente, ábrelo desde el panel de administración.' }))));
    }

    if (!data.cals.length) {
      children.push(h('div.card', null, h('div.empty', null,
        h('div.auth__tiles', null, faceTile(24, 'tile'), faceTile(1, 'tile'), faceTile(18, 'tile')),
        h('p.empty__title', { text: 'Tu primer calendario' }),
        h('p.empty__text', { text: 'Elige 7, 14 o 24 días, carga un regalo para cada ventana y comparte el enlace.' }),
        S.salesOpen || adminMode
          ? h('a.btn.btn--primary.btn--lg', { href: '#/nuevo' }, icon('plus'), 'Crear mi calendario')
          : h('p.muted', { text: 'Por ahora no estamos recibiendo pedidos nuevos.' }))));
      return page(...children);
    }

    const list = h('div.cals', { style: adminMode ? 'margin-top:16px' : '' });
    for (const c of data.cals) list.append(calCard(c));
    if (S.salesOpen || adminMode) {
      list.append(h('a.calc--new', { href: '#/nuevo' }, h('div', null,
        h('span.plus', null, icon('plus')),
        h('p.t-title', { text: 'Regalar otro calendario' }),
        h('p.muted', { text: 'Cada uno con su enlace y sus sorpresas.' }),
        freeMine() && !adminMode ? h('p.calc__deal', null, icon('gift'), `Gratis hasta el ${freeUntil()}`)
          : S.repeat && !adminMode ? h('p.calc__deal', null, icon('tag'), `Tu próximo calendario tiene ${S.repeat}% de descuento`) : null)));
    }
    children.push(list);
    page(...children);
  }

  function calCard(c) {
    const o = c.order || {};
    const muted = c.state === 'expired' || c.state === 'cancelled';
    const art = h(`div.calc__art${muted ? '.is-muted' : ''}`, null,
      faceTile(24, 'calc__tile'), faceTile(c.firstDay, 'calc__tile'), faceTile(Math.min(23, c.firstDay + 1), 'calc__tile'),
      h('span.calc__chip', null, o.status === 'review' ? P.chip(P.ORDER_STATUS, 'review') : P.chip(P.CAL_STATE, c.state)));
    const pct = Math.round((c.filled / c.total) * 100);
    const actions = h('div.calc__actions');
    const unpaid = o.status !== 'paid';
    if (c.state === 'pending' && o.status === 'review') {
      actions.append(h('a.btn.btn--soft.btn--sm', { href: `#/cal/${c.id}/pago` }, icon('bank'), 'Ver mi pedido'));
    } else if (c.state === 'pending' && unpaid && o.free) {
      actions.append(h('a.btn.btn--primary.btn--sm', { href: `#/cal/${c.id}/pago` }, icon('gift'), 'Activar gratis'));
    } else if (c.state === 'pending' && unpaid) {
      actions.append(h('a.btn.btn--primary.btn--sm', { href: `#/cal/${c.id}/pago` }, icon('card'), `Completar pago · ${fmt.money(o.amount)}`));
    } else if (c.state === 'active') {
      actions.append(h('a.btn.btn--primary.btn--sm', { href: `#/cal/${c.id}` }, icon('edit'), 'Editar'),
        h('button.btn.btn--line.btn--sm', { type: 'button', onclick: () => copyLink(c.link) }, icon('copy'), 'Copiar enlace'));
    } else {
      actions.append(h('a.btn.btn--soft.btn--sm', { href: `#/cal/${c.id}` }, icon('edit'), 'Editar'));
    }
    const stats = c.state === 'pending' && unpaid
      ? h('div.calc__stats', null, h('p.calc__lock', null, icon('lock'), h('span', { text: o.status === 'review'
        ? 'Estamos confirmando tu transferencia. Al aprobarla se habilita.'
        : o.free ? 'Es gratis por tiempo limitado: actívalo en el último paso.'
          : 'Falta el último paso: elige el plan y paga para habilitarlo.' })))
      : h('div.calc__stats', null,
        h('div.calc__line', null, h('span', { text: 'Ventanas listas' }), h('span', { text: `${c.filled} de ${c.total}` })),
        h('div.progress', null, h('div.progress__bar', { style: `width:${pct}%` })),
        c.state === 'active' ? h('div.calc__line.muted', null,
          h('span', { text: `${fmt.plural(c.opened, 'abierta', 'abiertas')}` }),
          h('span', { text: fmt.plural(c.views, 'visita', 'visitas') })) : null);
    return h('article.calc', null, art, h('div.calc__body', null,
      h('div', null,
        h('h2.calc__who', { text: c.recipient ? `Para ${c.recipient}` : 'Sin destinatario aún' }),
        h('p.calc__meta', { text: `${c.planName} · ${c.total} días · diciembre ${c.season}` })),
      stats,
      actions));
  }

  async function copyLink(link) {
    const ok = await P.copyText(P.absLink(link));
    toast(ok ? 'Enlace copiado' : 'No se pudo copiar', ok ? 'ok' : 'error');
  }

  /* ------------------------------------------------------------------ */
  /* Compra paso a paso                                                  */
  /*   1 Tu cuenta · 2 Para quién · 3 Su enlace · 4 Plan y pago          */
  /* El calendario se crea recién en el paso 4 y se habilita al pagar.   */
  /* ------------------------------------------------------------------ */
  function viewWizard(step) {
    const adminMode = !S.me && S.admin;
    if (PLAN_NS.includes(Number(step))) {
      wizSave({ started: true, plan: Number(step) });
      return redirect('#/nuevo/para');
    }
    if (!S.salesOpen && !adminMode) {
      return page(h('div.card', null, h('div.empty', null,
        h('p.empty__title', { text: 'Las ventas están cerradas' }),
        h('p.empty__text', { text: 'Por ahora no estamos recibiendo pedidos nuevos. ¡Vuelve pronto!' }),
        h('a.btn.btn--soft', { href: '#/' }, 'Volver'))));
    }
    wizSave({ started: true });
    if (S.me && !S.me.phone && !adminMode) return viewPhone();
    const w = wiz();
    if (step === 'enlace' && w.recipient) return stepEnlace();
    if (step === 'plan' && w.recipient && w.slug) return stepPlan();
    if (step === 'para') return stepPara();
    return redirect(w.recipient && step === 'plan' ? '#/nuevo/enlace' : '#/nuevo/para');
  }

  /** Página de un paso: título a la izquierda, vista previa a la derecha. */
  function wizPage(index, eyebrow, title, sub, main, aside) {
    page(
      h('a.back', { href: '#/' }, icon('back'), 'Mis calendarios'),
      stepper(index),
      h('div.wiz', null,
        h('div.wiz__main', null,
          h('div.wiz__head', null,
            h('p.t-label.eyebrow', { text: eyebrow }),
            h('h1.page__title', { text: title }),
            sub ? h('p.page__sub', { text: sub }) : null),
          main),
        aside ? h('aside.wiz__aside', null, aside) : null));
  }

  /** Portada en miniatura + enlace: se actualiza mientras escribe. */
  function previewCard() {
    const kicker = h('span.t-label.coverprev__kicker');
    const sub = h('span.t-label.coverprev__sub');
    const from = h('span.coverprev__from');
    const linkSlug = h('b');
    const el = h('div.card.wizprev', null,
      h('p.t-label.eyebrow', { text: 'Así lo verá' }),
      h('div.coverprev', null, kicker, h('span.t-display.coverprev__title', { text: 'Calendario de Adviento' }), h('span.coverprev__rule'), sub, from),
      h('p.wizprev__link', null, icon('link'), h('span', null, P.prettyLink('para/'), linkSlug)));
    const update = ({ recipient, fromName, slug, plan }) => {
      kicker.textContent = recipient ? `Para ${recipient}` : 'Para ti';
      const n = PLAN_NS.includes(Number(plan)) ? Number(plan) : 24;
      sub.textContent = `${n} días · ${n} sorpresas · ${S.season}`;
      from.textContent = fromName ? `De parte de ${fromName}` : '';
      from.hidden = !fromName;
      linkSlug.textContent = slug || 'su-nombre';
    };
    return { el, update };
  }

  /* ---------- Paso 2: para quién ---------- */
  function stepPara() {
    advStat('step', 2);
    const w = wiz();
    const who = h('input.input', { type: 'text', maxlength: 40, value: w.recipient || '', placeholder: 'Ej: Camila', autocomplete: 'off' });
    const from = h('input.input', { type: 'text', maxlength: 60, value: w.from || '', placeholder: 'Ej: Nico', autocomplete: 'off' });
    const msg = h('p.msg', { role: 'alert' });
    const next = h('button.btn.btn--primary.btn--lg', { type: 'submit' }, 'Continuar', icon('next'));
    const prev = previewCard();
    const refresh = () => prev.update({
      recipient: who.value.trim(),
      fromName: from.value.trim(),
      slug: w.slugTouched && w.slug ? w.slug : P.slugify(who.value),
      plan: w.plan,
    });
    [who, from].forEach((n) => n.addEventListener('input', refresh));
    refresh();

    const form = h('form.card.form', { novalidate: true },
      h('label.field', null, h('span.field__label', { text: 'Su nombre o apodo' }), who,
        h('span.field__hint', { text: 'Aparece en la portada y en su enlace.' })),
      h('label.field', null, h('span.field__label', { text: 'De parte de (opcional)' }), from,
        h('span.field__hint', { text: 'Tu nombre o como te dice. Firma cada mensaje.' })),
      msg,
      h('div.form__actions', null, next));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const recipient = who.value.trim().replace(/\s+/g, ' ');
      if (!recipient) return fieldError(who, msg, 'Escribe para quién es');
      const patch = { recipient, from: from.value.trim().replace(/\s+/g, ' ') };
      // Si cambió el nombre y no había elegido un enlace a mano, se propone uno nuevo.
      if (recipient !== w.recipient && !w.slugTouched) patch.slug = '';
      wizSave(patch);
      go('#/nuevo/enlace');
    });

    wizPage(1, 'Paso 2 de 4', '¿Para quién es?', 'Con su nombre armamos la portada y el enlace que le vas a enviar.', form, prev.el);
    autofocus(who);
  }

  /* ---------- Paso 3: su enlace ---------- */
  function stepEnlace() {
    advStat('step', 3);
    const w = wiz();
    const suggested = P.slugify(w.recipient) || 'regalo';
    const slug = h('input.input', { type: 'text', maxlength: 40, value: w.slug || suggested, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'none', 'aria-label': 'Final del enlace' });
    const status = h('p.msg', { 'aria-live': 'polite' });
    const msg = h('p.msg', { role: 'alert' });
    const next = h('button.btn.btn--primary.btn--lg', { type: 'submit' }, 'Continuar', icon('next'));
    const prev = previewCard();
    const refresh = () => prev.update({ recipient: w.recipient, fromName: w.from, slug: P.slugify(slug.value) || suggested, plan: w.plan });
    refresh();

    let checked = { value: '', ok: false, problem: '' };
    let timer = 0;
    async function check() {
      const value = P.slugify(slug.value);
      if (value.length < 3) {
        checked = { value, ok: false, problem: 'Usa al menos 3 letras o números' };
      } else if (checked.value !== value) {
        try {
          const r = await api('u_slug', { query: { slug: value } });
          checked = { value, ok: r.ok, problem: r.problem };
        } catch {
          checked = { value, ok: false, problem: 'No pudimos revisarlo. Intenta de nuevo.' };
        }
      }
      if (P.slugify(slug.value) !== value) return checked; // ya escribió otra cosa
      status.className = `msg${checked.ok ? ' is-ok' : ''}`;
      status.textContent = checked.ok ? '¡Está disponible!' : checked.problem;
      return checked;
    }
    slug.addEventListener('input', () => {
      const clean = P.slugify(slug.value.replace(/\s+/g, '-'));
      if (slug.value !== clean && !/-$/.test(slug.value)) slug.value = clean;
      refresh();
      clearTimeout(timer);
      status.className = 'msg';
      status.textContent = 'Revisando…';
      timer = setTimeout(check, 350);
    });
    check();

    const form = h('form.card.form', { novalidate: true },
      h('div.field', null,
        h('span.field__label', { text: 'Su enlace' }),
        h('div.affix-box', null, h('div.affix', null, h('span.affix__pre', { text: P.prettyLink('para/') }), slug)),
        status,
        h('span.field__hint', { text: 'Solo letras sin tilde, números y guiones. Lo puedes cambiar después.' })),
      msg,
      h('div.form__actions', null,
        h('a.btn.btn--line.btn--lg', { href: '#/nuevo/para' }, icon('back'), 'Atrás'),
        next));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      clearTimeout(timer);
      const r = await P.busy(next, 'Revisando…', check);
      if (!r.ok) return fieldError(slug, msg, r.problem || 'Elige otro enlace');
      wizSave({ slug: r.value, slugTouched: r.value !== suggested });
      go('#/nuevo/plan');
    });

    wizPage(2, 'Paso 3 de 4', 'Elige su enlace', 'Es la dirección que le vas a enviar. Cada calendario tiene la suya.', form, prev.el);
    if (autofocus(slug)) slug.setSelectionRange(slug.value.length, slug.value.length);
  }

  /* ---------- Paso 4: plan y pago ---------- */
  function stepPlan() {
    advStat('step', 4);
    const w = wiz();
    const adminMode = !S.me && S.admin;
    let plan = PLAN_NS.includes(Number(w.plan)) ? Number(w.plan) : 24;
    let applied = null; // código de descuento revisado por el servidor
    const free = !adminMode && freeMine(); // modo gratis: todos los planes a $0
    const repeat = adminMode || free ? 0 : S.repeat; // compra adicional: % de descuento automático
    const prev = previewCard();
    const total = h('span.total__v');
    const before = h('s.total__before');
    const methodsBox = h('div.paybox');
    const refresh = () => {
      const p = planInfo(plan);
      const price = p ? p.price : 0;
      const pay = free ? 0 : applied ? applied.total : repeat ? price - Math.round(price * repeat / 100) : price;
      const discounted = pay !== price;
      total.textContent = adminMode ? 'Cortesía' : free ? 'Gratis' : fmt.money(pay);
      before.textContent = discounted && !adminMode ? fmt.money(price) : '';
      before.hidden = !discounted || adminMode;
      repeatRow.hidden = !repeat || !!applied;
      prev.update({ recipient: w.recipient, fromName: w.from, slug: w.slug, plan });
      drawMethods();
    };
    const opts = planOptions(plan, false, adminMode, async (n) => {
      plan = n;
      wizSave({ plan: n });
      if (applied) {
        try {
          applied = await api('u_code_check', { body: { code: applied.code, plan } });
          codeBox.show(applied);
        } catch (err) {
          applied = null;
          codeBox.show(null, err.message);
        }
      }
      refresh();
    }, free);

    const summary = h('div.bank', null,
      summaryRow('Para', w.recipient, '#/nuevo/para'),
      w.from ? summaryRow('De parte de', w.from, '#/nuevo/para') : null,
      summaryRow('Enlace', P.prettyLink(`para/${w.slug}`), '#/nuevo/enlace'));

    const repeatRow = repeatNote(repeat);
    const codeBox = codeField(async (code) => {
      applied = await api('u_code_check', { body: { code, plan } });
      refresh();
      return applied;
    }, () => { applied = null; refForget(); refresh(); }, null, repeat ? '¿Tienes un código de cortesía?' : '');
    // Llegó con el enlace de un promotor: su código se aplica solo (no en una compra adicional, que ya tiene descuento).
    const ref = adminMode || repeat || free ? '' : refCode();
    if (ref) {
      api('u_code_check', { body: { code: ref, plan } }).then((res) => {
        if (applied) return;
        applied = res;
        codeBox.show(applied);
        refresh();
      }).catch(() => refForget());
    }

    const planCard = h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Elige el plan' }), h('p.card__sub', { text: 'Todos terminan el 24 de diciembre, en Nochebuena.' }))),
      opts,
      adminMode || free ? null : repeatRow,
      adminMode || free ? null : codeBox.el,
      !adminMode && freeOn() && !free ? h('p.muted', { style: 'margin-top:12px', text: 'Ya usaste tu calendario gratis. Este tiene el precio normal.' }) : null,
      h('div.total', { style: 'margin-top:18px' }, h('span', null, h('span.t-label', { text: 'Total' }), h('br'), h('span.muted', { text: free ? 'Es un regalo, sin pagos' : 'Un solo pago, sin suscripciones' })),
        h('span.total__right', null, before, total)));

    function drawMethods() {
      methodsBox.replaceChildren();
      if (adminMode) {
        const btn = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'button' }, icon('gift'), 'Crear calendario de cortesía');
        btn.addEventListener('click', () => createAndPay(null, btn, plan));
        methodsBox.append(btn);
        return;
      }
      if (free) {
        // Modo gratis: primero el correo verificado; después se crea y queda activo al instante.
        if (S.me && !S.me.emailOk) {
          methodsBox.append(emailConfirmBox(() => drawMethods()));
          return;
        }
        const btn = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'button' }, icon('gift'), 'Crear mi calendario gratis');
        btn.addEventListener('click', () => createAndPay('free', btn, plan));
        methodsBox.append(btn);
        return;
      }
      if (applied && applied.total === 0) {
        const btn = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'button' }, icon('gift'), 'Habilitar con mi código');
        btn.addEventListener('click', () => createAndPay(null, btn, plan, applied.code));
        methodsBox.append(h('p.muted', { text: 'Tu código cubre el total: no tienes que pagar nada.' }), btn);
        return;
      }
      const code = applied ? applied.code : '';
      const m = S.methods || {};
      if (m.tbk) methodsBox.append(payOption('card', 'Pagar con Webpay', 'Débito, crédito o prepago. Se habilita al instante.', (btn) => createAndPay('tbk', btn, plan, code)));
      if (m.mp) methodsBox.append(payOption('card', 'Pagar con Mercado Pago', 'Tarjeta de débito, crédito o saldo. Se habilita al instante.', (btn) => createAndPay('mp', btn, plan, code)));
      if (m.transfer) methodsBox.append(payOption('whatsapp', 'Pagar con transferencia', 'Nos escribes por WhatsApp, te mandamos los datos y lo habilitamos al confirmar el depósito.', (btn) => createAndPay('transfer', btn, plan, code)));
      if (m.test) methodsBox.append(payOption('flask', 'Pago de prueba', 'Modo prueba activado por el administrador: se habilita sin cobrar.', (btn) => createAndPay('test', btn, plan, code)));
      if (!m.mp && !m.tbk && !m.transfer && !m.test) {
        const c = S.contact || {};
        const save = h('button.btn.btn--line', { type: 'button' }, 'Guardar y pagar después');
        save.addEventListener('click', () => createAndPay(null, save, plan, code));
        methodsBox.append(h('div.notice', null,
          h('span.notice__icon', null, icon('card')),
          h('div.notice__body', null,
            h('span.notice__title', { text: 'Estamos habilitando los pagos' }),
            h('span.notice__text', { text: c.email || c.whatsapp
              ? `Escríbenos ${c.whatsapp ? `por WhatsApp al ${c.whatsapp}` : `a ${c.email}`} y te ayudamos a completar tu pedido.`
              : 'Guarda tu calendario y vuelve en unas horas para pagarlo.' }))), save);
      }
    }

    const payCard = h('div.card', null,
      h('div.card__head', null, h('div', null,
        h('h2.card__title', { text: adminMode ? 'Cortesía' : free ? 'Es un regalo' : 'Paga y se habilita' }),
        h('p.card__sub', { text: adminMode ? 'Como administrador, el calendario queda activo sin pago.' : free ? `Hasta el ${freeUntil()} no se cobra.` : 'Elige cómo quieres pagar.' }))),
      methodsBox);
    refresh();

    const main = h('div.wiz__stack', null,
      h('div.card', null,
        h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Tu calendario' }))),
        summary),
      planCard, payCard, unlockCard(free));
    wizPage(3, 'Paso 4 de 4', free ? 'Elige el plan' : 'Elige el plan y paga',
      free ? `Es nuestro regalo: hasta el ${freeUntil()} no se cobra. Se habilita al instante para que cargues las sorpresas.`
        : 'Apenas se confirme el pago se habilita tu calendario: cargas las sorpresas y compartes el enlace.', main, prev.el);
  }

  /**
   * Campo "¿Tienes un código?". onApply(code) devuelve { code, label, total } o lanza el error.
   * Devuelve { el, show(applied, error) }.
   */
  /** Aviso del descuento de compra adicional (desde el segundo calendario). */
  function repeatNote(pct) {
    return h('div.codefield__ok', { hidden: !pct }, icon('tag'), h('span', null, h('b', { text: 'Compra adicional' }), ` · ${pct}% de descuento`));
  }

  function codeField(onApply, onRemove, current = null, prompt = '') {
    const input = h('input.input.code-input', { type: 'text', maxlength: 24, placeholder: 'Ej: NAVIDAD20', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Código de descuento' });
    const apply = h('button.btn.btn--soft', { type: 'button' }, 'Aplicar');
    const msg = h('p.msg', { 'aria-live': 'polite' });
    const form = h('div.codefield__row', null, input, apply);
    const box = h('div.codefield');
    const open = h('button.linkbtn', { type: 'button' }, prompt || '¿Tienes un código de descuento?');
    const show = (applied, error = '') => {
      box.replaceChildren();
      if (applied) {
        const remove = h('button.linkbtn', { type: 'button' }, 'Quitar');
        remove.addEventListener('click', async () => {
          try { await onRemove(); show(null); } catch (err) { toast(err.message, 'error'); }
        });
        box.append(h('div.codefield__ok', null, icon('tag'), h('span', null, h('b', { text: applied.code }), ` · ${applied.label}`), remove));
        return;
      }
      if (!error && !box.dataset.open) { box.append(open); return; }
      box.append(form, msg);
      msg.textContent = error;
      msg.className = 'msg';
    };
    open.addEventListener('click', () => { box.dataset.open = '1'; show(null); input.focus(); });
    input.addEventListener('input', () => { input.value = input.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''); });
    const run = async () => {
      if (!input.value.trim()) return input.focus();
      try {
        const res = await P.busy(apply, 'Revisando…', () => onApply(input.value.trim()));
        toast('Código aplicado', 'ok');
        show(res);
      } catch (err) {
        show(null, err.message);
      }
    };
    apply.addEventListener('click', run);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
    show(current);
    return { el: box, show };
  }

  function summaryRow(label, value, href) {
    return h('div.bank__row', null,
      h('span.bank__k', { text: label }),
      h('span.bank__v', null, h('span', { text: value }), href ? h('a.sumedit', { href, 'aria-label': `Cambiar ${label.toLowerCase()}` }, 'Cambiar') : null));
  }

  /** Lo que se habilita al pagar. */
  function unlockCard(free = false) {
    const item = (iconName, text) => h('li', null, h('span.unlock__ic', null, icon(iconName)), h('span', { text }));
    return h('div.card.unlock', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: free ? 'Al crearlo se habilita' : 'Al pagar se habilita' }))),
      h('ul.unlock__list', null,
        item('gift', 'Cargar un regalo, un mensaje, una pista y una foto en cada ventana'),
        item('spark', 'Elegir la paleta de colores y dejarlo público o privado con clave'),
        item('link', 'Su enlace, listo para compartir por WhatsApp'),
        item('eye', 'La vista previa y el aviso de qué ventanas ya abrió')));
  }

  /** Opciones de plan (7, 14 o 24 días). */
  function planOptions(selected, disabled, adminMode, onChange, free = false) {
    const opts = h('div.options.options--3', { role: 'radiogroup', 'aria-label': 'Plan' });
    for (const p of S.plans) {
      const input = h('input', { type: 'radio', name: 'plan', value: p.plan, checked: p.plan === selected, disabled });
      input.addEventListener('change', () => onChange(p.plan));
      opts.append(h('label.option', null, input,
        h('span.option__box', null,
          h('span.option__top', null, h('span.option__title', { text: `${p.days} días` }), h('span.option__price', { text: adminMode ? 'Cortesía' : free ? 'Gratis' : fmt.money(p.price) })),
          h('span.option__text', null, h('b', { text: p.name }), h('br'), cap(p.range)))));
    }
    return opts;
  }

  /** Crea el calendario con los datos de los pasos 2 y 3, y sigue con el pago elegido. */
  async function createAndPay(method, btn, plan, code = '') {
    const w = wiz();
    // La transferencia necesita el RUT de quien paga: se pide antes de crear nada.
    let rut = '';
    if (method === 'transfer') {
      rut = await askRut();
      if (!rut) return;
    }
    let data;
    try {
      data = await P.busy(btn, 'Preparando tu calendario…', () => api('u_create', {
        body: { plan, recipient: w.recipient, from: w.from || '', slug: w.slug, code },
      }));
    } catch (err) {
      if (err.code === 'slug') {
        toast(`${err.message}. Elige otro enlace.`, 'error');
        return go('#/nuevo/enlace');
      }
      if (err.code === 'recipient') return go('#/nuevo/para');
      return toast(err.message, 'error');
    }
    wizClear();
    S.cal = data;
    const id = data.cal.id;
    if (data.order && data.order.status === 'paid') {
      if (method === 'free') {
        toast('¡Listo! Tu calendario gratis está habilitado.', 'ok');
        refreshMe();
      }
      return go(`#/cal/${id}/listo`);
    }
    if (!method || method === 'free') return go(`#/cal/${id}/pago`);
    return startPayment(method, btn, rut);
  }

  /** Pide el RUT de quien transfiere (va en el mensaje de WhatsApp para validar el depósito). */
  async function askRut() {
    let value = '';
    for (;;) {
      const v = await P.confirmDialog({
        title: 'Pagar con transferencia',
        text: 'Escribe el RUT de quien va a transferir. Lo usamos para encontrar tu depósito. Después te llevamos a WhatsApp con el mensaje listo.',
        ok: 'Continuar',
        input: { label: 'RUT de quien transfiere', placeholder: '12.345.678-9', value },
      });
      if (v === false) return '';
      if (P.validRut(v)) return P.formatRut(v);
      value = v;
      toast('Revisa el RUT: el dígito verificador no coincide.', 'error');
    }
  }

  /** Envía el navegador a Webpay con el token (Transbank lo pide por POST). */
  function postTo(url, fields) {
    const form = h('form', { method: 'post', action: url, hidden: true });
    Object.entries(fields).forEach(([k, v]) => { const i = h('input', { type: 'hidden', name: k }); i.value = v; form.append(i); });
    document.body.append(form);
    form.submit();
  }

  /** Inicia el pago del calendario abierto (S.cal). */
  async function startPayment(method, btn, rut = '') {
    const id = S.cal.cal.id;
    advStat('pay', method, { plan: S.cal.cal.plan, m: method });
    if (window.AdvStats) window.AdvStats.flush(); // se envía antes de salir hacia el medio de pago
    try {
      if (method === 'mp') {
        const res = await P.busy(btn, 'Conectando con Mercado Pago…', () => api('u_pay', { query: { id }, body: { method: 'mp' } }));
        location.href = res.redirect;
        return;
      }
      if (method === 'tbk') {
        const res = await P.busy(btn, 'Conectando con Webpay…', () => api('u_pay', { query: { id }, body: { method: 'tbk' } }));
        postTo(res.post.url, { token_ws: res.post.token_ws });
        return;
      }
      if (method === 'transfer') {
        if (!rut) rut = await askRut();
        if (!rut) return go(`#/cal/${id}/pago`);
        S.cal = await P.busy(btn, 'Preparando el mensaje…', () => api('u_pay', { query: { id }, body: { method: 'transfer', rut } }));
        S.showWhatsapp = true;
        toast('Listo. Ahora envíanos el mensaje por WhatsApp.', 'ok');
        return go(`#/cal/${id}/pago`);
      }
      if (method === 'test') {
        S.cal = await P.busy(btn, 'Habilitando…', () => api('u_pay', { query: { id }, body: { method: 'test' } }));
        toast('¡Pago de prueba aprobado!', 'ok');
        return go(`#/cal/${id}/listo`);
      }
    } catch (err) {
      toast(err.message, 'error');
      if (location.hash !== `#/cal/${id}/pago`) go(`#/cal/${id}/pago`);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Editor de un calendario                                             */
  /* ------------------------------------------------------------------ */
  async function viewCal(id, tab) {
    if (!S.cal || S.cal.cal.id !== id || !tab || S.reload) {
      S.cal = await api('u_cal', { query: { id } });
      S.reload = false;
    }
    const paid = S.cal.order && S.cal.order.status === 'paid';
    S.tab = ['ventanas', 'portada', 'estilo', 'pago', 'actividad', 'listo', 'datos'].includes(tab) ? tab : 'ventanas';
    if (S.tab === 'listo' && !paid) S.tab = 'pago';
    if (S.tab === 'pago' && !S.cal.pay && !paid) S.tab = 'ventanas';
    if (S.tab === 'pago' && paid) S.tab = 'ventanas';
    drawCal();
  }

  function drawCal() {
    // Sin pago confirmado, el calendario queda en el paso 4: solo se puede pagar o cambiar sus datos.
    if (isLocked()) return S.tab === 'datos' ? drawDatos() : drawCheckout();
    if (S.tab === 'listo') return drawDone();
    if (S.tab === 'datos') S.tab = 'portada';
    const { cal, order } = S.cal;
    const paid = order && order.status === 'paid';
    const link = P.absLink(cal.link);

    const title = cal.recipient ? `Para ${cal.recipient}` : 'Tu calendario';
    const head = h('div.page__head', null,
      h('div', null,
        h('p.t-label.eyebrow', { text: `${cal.planName} · ${cal.total} días` }),
        h('h1.page__title', { text: title }),
        h('p.page__sub', null, `${cap(cal.range)} de ${cal.season} · `,
          order && order.status === 'review' ? P.chip(P.ORDER_STATUS, 'review') : P.chip(P.CAL_STATE, cal.state))),
      h('div.form__actions', null,
        h('a.btn.btn--line', { href: `${cal.link}?preview=1`, target: '_blank', rel: 'noopener' }, icon('eye'), 'Vista previa')));

    const notices = [];
    if (cal.state === 'pending' && order && order.status !== 'review') {
      const rejected = order.status === 'rejected' || order.mpStatus === 'rejected';
      notices.push(h('div.notice.notice--strong', null,
        h('span.notice__icon', null, icon('lock')),
        h('div.notice__body', null,
          h('span.notice__title', { text: rejected ? 'No pudimos confirmar tu pago' : 'Tu calendario aún no está publicado' }),
          h('span.notice__text', { text: rejected
            ? `${order.note || 'El pago fue rechazado.'} Puedes intentarlo de nuevo.`
            : 'Completa el pago para activar el enlace. Mientras tanto puedes ir armándolo y mirarlo en vista previa.' })),
        S.tab !== 'pago' ? h('a.btn.btn--light', { href: `#/cal/${cal.id}/pago` }, `Pagar ${fmt.money(order.amount)}`) : null));
    } else if (order && order.status === 'review') {
      notices.push(h('div.notice', null,
        h('span.notice__icon', null, icon('bank')),
        h('div.notice__body', null,
          h('span.notice__title', { text: 'Estamos revisando tu transferencia' }),
          h('span.notice__text', { text: 'Apenas la confirmemos, tu enlace quedará activo. Mientras tanto puedes seguir armándolo.' }))));
    } else if (cal.state === 'active') {
      notices.push(shareBox(cal, link));
    } else if (cal.state === 'expired' || cal.state === 'cancelled') {
      notices.push(h('div.notice.notice--dark', null,
        h('span.notice__icon', null, icon('lock')),
        h('div.notice__body', null,
          h('span.notice__title', { text: cal.state === 'expired' ? 'Este calendario terminó' : 'Este calendario está desactivado' }),
          h('span.notice__text', { text: cal.state === 'expired'
            ? `Estuvo disponible hasta el ${fmt.date(cal.expiresAt - 1)}.`
            : 'Escríbenos si crees que es un error.' }))));
    }

    const tabs = h('nav.tabs', { 'aria-label': 'Secciones del calendario', style: 'margin-top:22px' },
      tabLink('ventanas', `Ventanas · ${cal.filled}/${cal.total}`),
      tabLink('portada', 'Portada y enlace'),
      paid ? tabLink('estilo', 'Colores y privacidad') : null,
      !paid && S.cal.pay ? tabLink('pago', 'Pago', true) : null,
      tabLink('actividad', 'Actividad'));

    const body = h('div');
    page(h('a.back', { href: '#/' }, icon('back'), 'Mis calendarios'), head, ...notices, tabs, body);
    if (S.tab === 'portada') tabPortada(body);
    else if (S.tab === 'estilo' && paid) tabEstilo(body);
    else if (S.tab === 'pago') tabPago(body);
    else if (S.tab === 'actividad') tabActividad(body);
    else tabVentanas(body);
  }

  function tabLink(key, label, dot = false) {
    return h(`a.tab${S.tab === key ? '.is-on' : ''}`, { href: `#/cal/${S.cal.cal.id}/${key}`, 'aria-current': S.tab === key ? 'page' : null },
      dot && S.tab !== key ? h('span.tab__dot') : null, label);
  }

  function shareBox(cal, link) {
    const text = `${cal.recipient ? `${cal.recipient}, te` : 'Te'} preparé un calendario de adviento: cada día de diciembre se abre una sorpresa nueva. ${link}`;
    return h('div.share', null,
      h('span.ico', { html: P.ICON.link, style: 'color:var(--rosa)' }),
      h('span.share__url', { title: link }, P.prettyLink(cal.link).replace(/[^/]+$/, ''), h('b', { text: cal.slug })),
      h('div.share__actions', null,
        h('button.btn.btn--primary.btn--sm', { type: 'button', onclick: () => copyLink(cal.link) }, icon('copy'), 'Copiar'),
        h('a.btn.btn--line.btn--sm', { href: `https://wa.me/?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener' }, icon('whatsapp'), 'WhatsApp'),
        h('a.btn.btn--line.btn--sm.btn--icon', { href: cal.link, target: '_blank', rel: 'noopener', title: 'Abrir', 'aria-label': 'Abrir el calendario' }, icon('external'))));
  }

  /* ---------------- Pestaña: ventanas ---------------- */
  function tabVentanas(body) {
    const { cal, days } = S.cal;
    const pct = Math.round((cal.filled / cal.total) * 100);
    const grid = h('div.days');
    for (const d of days) grid.append(dayCard(d));
    body.append(h('div.card', null,
      h('div.card__head', null,
        h('div', null, h('h2.card__title', { text: 'Ventanas' }), h('p.card__sub', { text: 'Toca una ventana para cargar su regalo, mensaje, pista y foto.' })),
        h('div', { style: 'min-width:200px;flex:0 1 260px' },
          h('div.calc__line', { style: 'margin-bottom:6px' }, h('span', { text: 'Listas' }), h('span', { text: `${cal.filled} de ${cal.total}` })),
          h('div.progress', null, h('div.progress__bar', { style: `width:${pct}%` })))),
      grid));
  }

  function dayCard(d) {
    const filled = !!(d.title || d.message || d.photo);
    const flags = h('span.dayc__flags');
    if (d.photo) flags.append(h('span.flag', { title: 'Tiene foto' }, icon('photo')));
    if (d.message) flags.append(h('span.flag', { title: 'Tiene mensaje' }, icon('message')));
    if (d.openedAt) flags.append(h('span.flag.flag--done', { title: 'Ya la abrió' }, icon('check')));
    const face = h('span.dayc__face', { html: Decor.face(d.day) });
    return h(`button.dayc${filled ? '.is-filled' : ''}`, { type: 'button', dataset: { day: d.day }, onclick: () => openDrawer(d.day), 'aria-label': `Editar día ${d.day}` },
      face, flags,
      h('span.dayc__body', null,
        h('span.dayc__date', { text: fmt.dayShort(d.unlockAt) }),
        h(`span.dayc__title${d.title ? '' : '.is-empty'}`, { text: d.title || (d.message ? 'Mensaje sin título' : 'Sin regalo todavía') })));
  }

  /* ---------------- Editor de una ventana ---------------- */
  function openDrawer(day) {
    closeDrawer(false);
    const d = S.cal.days.find((x) => x.day === day);
    if (!d) return;
    const idx = S.cal.days.indexOf(d);
    const prev = S.cal.days[idx - 1];
    const next = S.cal.days[idx + 1];

    const title = h('input.input', { type: 'text', maxlength: 120, value: d.title, placeholder: 'Ej: Cupón para una cena' });
    const message = h('textarea.input', { maxlength: 2000, placeholder: 'Escribe lo que quieras decirle ese día…' });
    message.value = d.message;
    const hint = h('input.input', { type: 'text', maxlength: 200, value: d.hint, placeholder: 'Ej: Algo calentito' });
    const count = h('span.field__count');
    const status = h('span.msg.muted', { style: 'font-weight:700' });
    const saveBtn = h('button.btn.btn--primary', { type: 'button' }, icon('check'), 'Guardar');

    const dirty = () => title.value !== d.title || message.value !== d.message || hint.value !== d.hint;
    const updateCount = () => { count.textContent = `${message.value.length}/2000`; };
    const markDirty = () => { status.textContent = dirty() ? 'Cambios sin guardar' : ''; };
    [title, message, hint].forEach((n) => n.addEventListener('input', () => { updateCount(); markDirty(); }));
    updateCount();

    const photoBox = h('div.photo');
    const photoActions = h('div.photo__actions');
    const drawPhoto = () => {
      photoBox.replaceChildren(d.photo
        ? h('img', { src: d.photo, alt: `Foto del día ${d.day}` })
        : h('button.photo__empty', { type: 'button', style: 'border:0;background:none;cursor:pointer', onclick: pickPhoto }, icon('photo'), h('span', { text: 'Agregar una foto' }), h('span.field__hint', { text: 'JPG, PNG o WebP. La ajustamos automáticamente.' })));
      photoActions.replaceChildren(
        h('button.btn.btn--soft.btn--sm', { type: 'button', onclick: pickPhoto }, icon('photo'), d.photo ? 'Cambiar foto' : 'Subir foto'),
        d.photo ? h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: removePhoto }, icon('trash'), 'Quitar') : null);
    };

    const opened = d.openedAt ? h('div.notice', { style: 'margin-top:4px' },
      h('span.notice__icon', null, icon('check')),
      h('div.notice__body', null,
        h('span.notice__title', { text: 'Ya abrió esta ventana' }),
        h('span.notice__text', { text: fmt.dateTime(d.openedAt) })),
      h('button.btn.btn--line.btn--sm', { type: 'button', onclick: resetOpen }, 'Volver a cerrarla')) : null;

    const when = d.unlocked ? 'ya se puede abrir' : `se abre en ${fmt.plural(daysTo(d.unlockAt), 'día', 'días')}`;
    const panel = h('div.drawer__panel', { role: 'dialog', 'aria-modal': 'true', 'aria-label': `Día ${d.day}` },
      h('div.drawer__head', null,
        h('span', { style: `position:relative;width:46px;height:46px;flex:none;border-radius:12px;overflow:hidden`, html: Decor.face(d.day) }),
        h('div.drawer__title', null, h('p.t-title', { text: `Día ${d.day}` }), h('p.muted', { text: `${cap(fmt.dayLong(d.unlockAt))} · ${when}` })),
        h('button.btn.btn--ghost.btn--icon', { type: 'button', disabled: !prev, 'aria-label': 'Día anterior', onclick: () => moveTo(prev) }, icon('back')),
        h('button.btn.btn--ghost.btn--icon', { type: 'button', disabled: !next, 'aria-label': 'Día siguiente', onclick: () => moveTo(next) }, icon('next')),
        h('button.btn.btn--soft.btn--icon', { type: 'button', 'aria-label': 'Cerrar', onclick: () => closeDrawer(true) }, icon('close'))),
      h('div.drawer__body', null, h('div.form', null,
        h('label.field', null, h('span.field__label', { text: 'Título del regalo' }), title),
        h('label.field', null, h('span.field__row', null, h('span.field__label', { text: 'Mensaje' }), count), message),
        h('label.field', null, h('span.field__label', { text: 'Pista' }), hint, h('span.field__hint', { text: 'Se ve en la ventana cerrada, antes de su día. Déjala vacía si prefieres el misterio.' })),
        h('div.field', null, h('span.field__label', { text: 'Foto' }), photoBox, photoActions),
        opened)),
      h('div.drawer__foot', null, status, saveBtn));
    const drawer = h('div.drawer', null, panel);
    drawer.addEventListener('click', (e) => { if (e.target === drawer) closeDrawer(true); });
    document.body.append(drawer);
    document.documentElement.classList.add('locked');
    drawPhoto();
    S.drawer = { el: drawer, day: d.day, dirty, save };
    (d.title ? message : title).focus({ preventScroll: true });

    async function save(quiet = false) {
      if (!dirty()) return true;
      try {
        const res = await P.busy(saveBtn, 'Guardando…', () => api('u_day', {
          query: { id: S.cal.cal.id, day: d.day },
          body: { title: title.value, message: message.value, hint: hint.value },
        }));
        applyDay(res);
        Object.assign(d, res.day);
        status.textContent = 'Guardado';
        if (!quiet) toast(`Día ${d.day} guardado`, 'ok');
        return true;
      } catch (err) {
        toast(err.message, 'error');
        return false;
      }
    }
    saveBtn.addEventListener('click', () => save());
    panel.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') save();
    });

    async function moveTo(target) {
      if (!target) return;
      if (await save(true)) openDrawer(target.day);
    }

    function pickPhoto() {
      const input = $('#fileInput');
      input.value = '';
      input.onchange = async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const busyLayer = h('div.photo__busy', { text: 'Subiendo foto…' });
        photoBox.append(busyLayer);
        try {
          const data = await P.compressImage(file);
          const res = await api('u_photo', { query: { id: S.cal.cal.id, day: d.day }, body: { data } });
          applyDay(res);
          d.photo = res.day.photo;
          drawPhoto();
          toast('Foto guardada', 'ok');
        } catch (err) {
          busyLayer.remove();
          toast(err.message, 'error');
        }
      };
      input.click();
    }

    async function removePhoto() {
      const ok = await P.confirmDialog({ title: '¿Quitar la foto?', text: `Se borrará la foto del día ${d.day}.`, ok: 'Quitar foto', danger: true });
      if (!ok) return;
      try {
        const res = await api('u_photo_delete', { query: { id: S.cal.cal.id, day: d.day }, body: {} });
        applyDay(res);
        d.photo = '';
        drawPhoto();
      } catch (err) {
        toast(err.message, 'error');
      }
    }

    async function resetOpen() {
      const ok = await P.confirmDialog({ title: '¿Volver a cerrarla?', text: 'La ventana se verá cerrada otra vez, como si no la hubiera abierto.', ok: 'Volver a cerrar' });
      if (!ok) return;
      try {
        const res = await api('u_reset_open', { query: { id: S.cal.cal.id, day: d.day }, body: {} });
        applyDay(res);
        openDrawer(d.day);
      } catch (err) {
        toast(err.message, 'error');
      }
    }
  }

  function applyDay(res) {
    const i = S.cal.days.findIndex((x) => x.day === res.day.day);
    if (i >= 0) S.cal.days[i] = res.day;
    if (res.cal) S.cal.cal = res.cal;
    if (S.tab === 'ventanas') {
      const old = $(`.dayc[data-day="${res.day.day}"]`);
      if (old) old.replaceWith(dayCard(res.day));
      const bar = $('.card .progress__bar');
      if (bar) bar.style.width = `${Math.round((S.cal.cal.filled / S.cal.cal.total) * 100)}%`;
      const line = $('.card .calc__line span:last-child');
      if (line) line.textContent = `${S.cal.cal.filled} de ${S.cal.cal.total}`;
      const tab = $$('.tabs .tab')[0];
      if (tab) tab.textContent = `Ventanas · ${S.cal.cal.filled}/${S.cal.cal.total}`;
    }
  }

  async function closeDrawer(save) {
    const dr = S.drawer;
    if (!dr) return;
    if (save && dr.dirty()) {
      if (!(await dr.save(true))) return;
      toast(`Día ${dr.day} guardado`, 'ok');
    }
    S.drawer = null;
    dr.el.remove();
    document.documentElement.classList.remove('locked');
    const card = $(`.dayc[data-day="${dr.day}"]`);
    if (card) card.focus({ preventScroll: true });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.drawer && !$('.dialog')) closeDrawer(true);
  });
  addEventListener('beforeunload', (e) => {
    if (S.drawer && S.drawer.dirty()) e.preventDefault();
  });

  function daysTo(ms) {
    return Math.max(1, Math.ceil((ms - S.cal.now) / 864e5));
  }

  /* ---------------- Pestaña: portada y enlace ---------------- */
  function tabPortada(body) {
    const { cal, settings, order } = S.cal;
    const slug = h('input.input', { type: 'text', maxlength: 40, value: cal.slug, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Final del enlace' });
    const slugMsg = h('p.msg', { 'aria-live': 'polite' });
    const recipient = h('input.input', { type: 'text', maxlength: 40, value: cal.recipient, placeholder: 'Ej: Camila' });
    const kicker = h('input.input', { type: 'text', maxlength: 40, value: settings.kicker, placeholder: settings.kickerDefault });
    const subtitle = h('input.input', { type: 'text', maxlength: 80, value: settings.subtitle, placeholder: settings.subtitleDefault });
    const from = h('input.input', { type: 'text', maxlength: 60, value: settings.from, placeholder: 'Ej: Nico' });
    const save = h('button.btn.btn--primary.btn--lg', { type: 'submit' }, icon('check'), 'Guardar cambios');
    const msg = h('p.msg', { role: 'alert' });

    // Vista de la portada en vivo
    const pvKicker = h('span.t-label.coverprev__kicker');
    const pvSub = h('span.t-label.coverprev__sub');
    const updatePreview = () => {
      pvKicker.textContent = kicker.value.trim() || (recipient.value.trim() ? `Para ${recipient.value.trim()}` : 'Para ti');
      pvSub.textContent = `${subtitle.value.trim() || settings.subtitleDefault} · ${cal.season}`;
    };
    [kicker, subtitle, recipient].forEach((n) => n.addEventListener('input', updatePreview));
    recipient.addEventListener('input', () => { kicker.placeholder = recipient.value.trim() ? `Para ${recipient.value.trim()}` : 'Para ti'; });
    updatePreview();

    let slugTimer = 0;
    let slugOk = true;
    slug.addEventListener('input', () => {
      const clean = P.slugify(slug.value.replace(/\s+/g, '-'));
      if (slug.value !== clean && !/-$/.test(slug.value)) slug.value = clean;
      clearTimeout(slugTimer);
      slugMsg.className = 'msg';
      if (slug.value === cal.slug) { slugMsg.textContent = ''; slugOk = true; return; }
      slugMsg.textContent = 'Revisando…';
      slugTimer = setTimeout(async () => {
        try {
          const r = await api('u_slug', { query: { slug: P.slugify(slug.value), id: cal.id } });
          slugOk = r.ok;
          slugMsg.textContent = r.ok ? '¡Disponible!' : r.problem;
          slugMsg.classList.toggle('is-ok', r.ok);
        } catch { slugMsg.textContent = ''; }
      }, 350);
    });

    const form = h('form.form', { novalidate: true },
      h('div.grid2', null,
        h('div.card', null,
          h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Enlace' }), h('p.card__sub', { text: 'Es lo que vas a compartir. Puedes cambiarlo cuando quieras.' }))),
          h('div.field', null,
            h('div.affix-box', null, h('div.affix', null, h('span.affix__pre', { text: P.prettyLink('para/') }), slug)),
            slugMsg,
            h('span.field__hint', { text: 'Solo letras sin tilde, números y guiones. Si lo cambias, el enlace anterior deja de funcionar.' }))),
        h('div.card', null,
          h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Así se ve la portada' }), h('p.card__sub', { text: 'Es lo primero que verá al abrir el enlace.' }))),
          h('div.coverprev', null, pvKicker, h('span.t-display.coverprev__title', { text: 'Calendario de Adviento' }), h('span.coverprev__rule'), pvSub))),
      h('div.card', null,
        h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Textos' }), h('p.card__sub', { text: 'Si dejas un campo vacío usamos el texto de ejemplo.' }))),
        h('div.grid2', null,
          h('label.field', null, h('span.field__label', { text: 'Para (su nombre)' }), recipient),
          h('label.field', null, h('span.field__label', { text: 'De parte de' }), from, h('span.field__hint', { text: 'Aparece al final de cada mensaje.' })),
          h('label.field', null, h('span.field__label', { text: 'Texto sobre el título' }), kicker),
          h('label.field', null, h('span.field__label', { text: 'Subtítulo' }), subtitle)),
        msg,
        h('div.form__actions', { style: 'margin-top:6px' }, save)));
    body.append(form);

    if (!order || order.status !== 'paid' || (!S.me && S.admin)) {
      body.append(h('div.card', null,
        h('div.card__head', { style: 'margin:0' },
          h('div', null, h('h2.card__title', { text: 'Eliminar calendario' }), h('p.card__sub', { text: order && order.status === 'paid' ? 'Borra el calendario, sus fotos y su pedido (solo administrador).' : 'Si te equivocaste, puedes borrarlo mientras no esté pagado.' })),
          h('button.btn.btn--line', { type: 'button', onclick: deleteCal }, icon('trash'), 'Eliminar'))));
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      const cleanSlug = P.slugify(slug.value);
      if (cleanSlug.length < 3) return fieldError(slug, msg, 'El enlace necesita al menos 3 letras o números');
      if (!slugOk) return fieldError(slug, msg, slugMsg.textContent || 'Elige otro enlace');
      try {
        S.cal = await P.busy(save, 'Guardando…', () => api('u_cal_save', {
          query: { id: cal.id },
          body: { slug: cleanSlug, recipient: recipient.value, kicker: kicker.value, subtitle: subtitle.value, from: from.value },
        }));
        toast('Cambios guardados', 'ok');
        if (isLocked()) return go(`#/cal/${cal.id}/pago`);
        drawCal();
      } catch (err) {
        msg.textContent = err.message;
      }
    });
  }

  async function deleteCal() {
    const { cal } = S.cal;
    const ok = await P.confirmDialog({
      title: '¿Eliminar este calendario?',
      text: 'Se borrarán sus mensajes, fotos y el pedido. No se puede deshacer.',
      ok: 'Eliminar',
      danger: true,
    });
    if (!ok) return;
    try {
      await api('u_cal_delete', { query: { id: cal.id }, body: {} });
      S.cal = null;
      toast('Calendario eliminado');
      go('#/');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ---------------- Pago de un calendario creado (paso 4) ---------------- */
  /** Tarjetas de plan y formas de pago para el pedido de S.cal. */
  function paymentCards() {
    const { cal, order, pay } = S.cal;
    const review = order.status === 'review';
    const canChange = order.status === 'pending' || order.status === 'rejected';
    const free = !review && !!order.free;
    const opts = planOptions(cal.plan, !canChange, false, (n) => changePlan(n), free);

    const methods = h('div.paybox');
    const m = pay.methods || {};
    if (review) {
      // Transferencia avisada: falta que nos escriba por WhatsApp y que validemos el depósito.
      const wa = h('a.btn.btn--primary.btn--lg.btn--block', { href: pay.whatsapp || '#', target: '_blank', rel: 'noopener' }, icon('whatsapp'), 'Escribir por WhatsApp');
      methods.append(
        h('p', { text: 'Envíanos el mensaje por WhatsApp (ya va con tu pedido, RUT y correo). Te respondemos con los datos para transferir y, apenas confirmemos el depósito, se habilita tu calendario.' }),
        wa,
        h('div.bank', null,
          summaryRow('Pedido', order.id),
          order.rut ? summaryRow('RUT', order.rut) : null,
          summaryRow('Monto', fmt.money(order.amount))),
        h('div.form__actions', null, P.chip(P.ORDER_STATUS, 'review')));
      if (S.showWhatsapp) {
        S.showWhatsapp = false;
        requestAnimationFrame(() => wa.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      }
    } else if (free) {
      if (S.me && !S.me.emailOk) {
        methods.append(emailConfirmBox((btn) => claimFree(btn)));
      } else {
        const btn = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'button' }, icon('gift'), 'Activar gratis');
        btn.addEventListener('click', () => claimFree(btn));
        methods.append(btn);
      }
    } else if (order.amount === 0 && order.code) {
      const btn = h('button.btn.btn--primary.btn--lg.btn--block', { type: 'button' }, icon('gift'), 'Habilitar con mi código');
      btn.addEventListener('click', () => applyCode(btn, order.code));
      methods.append(btn);
    } else {
      if (m.tbk) methods.append(payOption('card', 'Pagar con Webpay', 'Débito, crédito o prepago. Se habilita al instante.', (btn) => startPayment('tbk', btn)));
      if (m.mp) methods.append(payOption('card', 'Pagar con Mercado Pago', 'Tarjeta de débito, crédito o saldo. Se habilita al instante.', (btn) => startPayment('mp', btn)));
      if (m.transfer) methods.append(payOption('whatsapp', 'Pagar con transferencia', 'Nos escribes por WhatsApp, te mandamos los datos y lo habilitamos al confirmar el depósito.', (btn) => startPayment('transfer', btn)));
      if (m.test) methods.append(payOption('flask', 'Pago de prueba', 'Modo prueba activado por el administrador: se habilita sin cobrar.', (btn) => startPayment('test', btn)));
      if (!m.mp && !m.tbk && !m.transfer && !m.test) {
        const c = S.contact || {};
        methods.append(h('div.notice', null,
          h('span.notice__icon', null, icon('card')),
          h('div.notice__body', null,
            h('span.notice__title', { text: 'Estamos habilitando los pagos' }),
            h('span.notice__text', { text: c.email || c.whatsapp
              ? `Escríbenos ${c.whatsapp ? `por WhatsApp al ${c.whatsapp}` : `a ${c.email}`} y te ayudamos a completar tu pedido ${order.id}.`
              : `Vuelve en unas horas. Tu calendario queda guardado (pedido ${order.id}).` }))));
      }
    }

    const codeBox = canChange && !free
      ? codeField((code) => applyCode(null, code), () => applyCode(null, ''), order.code ? { code: order.code, label: order.codeLabel } : null,
        order.repeat ? '¿Tienes un código de cortesía?' : '')
      : null;
    const planCard = h('div.card', null,
      h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Elige el plan' }), h('p.card__sub', { text: canChange ? 'Todos terminan el 24 de diciembre, en Nochebuena.' : 'Ya no se puede cambiar mientras revisamos el pago.' }))),
      opts,
      order.repeat ? repeatNote(order.repeatPct) : null,
      codeBox ? codeBox.el : null,
      h('div.total', { style: 'margin-top:18px' },
        h('span', null, h('span.t-label', { text: 'Total' }), h('br'), h('span.muted', { text: `Pedido ${order.id}` })),
        h('span.total__right', null,
          order.discount ? h('s.total__before', { text: fmt.money(order.base) }) : null,
          h('span.total__v', { text: free ? 'Gratis' : fmt.money(order.amount) }))));
    const until = P.dayMonth(pay.free && pay.free.until, S.season);
    const payCard = h('div.card', null,
      h('div.card__head', null, h('div', null,
        h('h2.card__title', { text: review ? 'Tu transferencia' : free ? 'Es un regalo' : 'Paga y se habilita' }),
        h('p.card__sub', { text: review ? 'Falta confirmar el depósito.' : free ? `Hasta el ${until} no se cobra.` : 'Elige cómo quieres pagar. Es un solo pago, sin suscripciones.' }))),
      methods);
    return { planCard, payCard };
  }

  /** Aplica (o quita, con '') un código al pedido abierto. Si cubre el total, queda habilitado. */
  async function applyCode(btn, code) {
    const run = () => api('u_code', { query: { id: S.cal.cal.id }, body: { code } });
    S.cal = btn ? await P.busy(btn, 'Habilitando…', run) : await run();
    if (S.cal.order && S.cal.order.status === 'paid') {
      toast('¡Código aplicado! Tu calendario está habilitado.', 'ok');
      go(`#/cal/${S.cal.cal.id}/listo`);
      return { code: S.cal.order.code, label: S.cal.order.codeLabel };
    }
    drawCal();
    return S.cal.order.code ? { code: S.cal.order.code, label: S.cal.order.codeLabel } : null;
  }

  /** Vista del administrador sobre un pedido sin pagar. */
  function tabPago(body) {
    if (!S.cal.pay || !S.cal.order) return;
    const { planCard, payCard } = paymentCards();
    body.append(h('div.grid2', null, planCard, payCard));
  }

  /** Calendario creado y sin pagar: es el paso 4 de la compra. */
  function drawCheckout() {
    const { cal, order, pay, settings } = S.cal;
    const review = !!order && order.status === 'review';
    const rejected = !!order && (order.status === 'rejected' || order.mpStatus === 'rejected');
    const prev = previewCard();
    prev.update({ recipient: cal.recipient, fromName: settings.from, slug: cal.slug, plan: cal.plan });

    const notices = [];
    if (rejected && !review) {
      notices.push(h('div.notice.notice--strong', null,
        h('span.notice__icon', null, icon('lock')),
        h('div.notice__body', null,
          h('span.notice__title', { text: 'No pudimos confirmar tu pago' }),
          h('span.notice__text', { text: `${order.note || 'El pago fue rechazado.'} Puedes intentarlo de nuevo.` }))));
    } else if (order && order.mpTried && !review) {
      const inProcess = order.mpStatus === 'pending';
      const check = h('button.btn.btn--light.btn--sm', { type: 'button' }, 'Ya pagué, revisar');
      check.addEventListener('click', () => mpCheck(check));
      notices.push(h('div.notice', null,
        h('span.notice__icon', null, icon('card')),
        h('div.notice__body', null,
          h('span.notice__title', { text: inProcess ? 'Tu pago está en proceso' : '¿Ya pagaste con Mercado Pago?' }),
          h('span.notice__text', { text: inProcess
            ? 'Mercado Pago nos avisará apenas se apruebe y se habilita solo. Si ya pagaste, no vuelvas a pagar.'
            : 'Si ya pagaste, se habilita solo en unos segundos. Si no alcanzaste a pagar, elige cómo pagar más abajo.' })),
        check));
      mpWatch();
    }

    const summary = h('div.card', null,
      h('div.card__head', null,
        h('div', null, h('h2.card__title', { text: 'Tu calendario' })),
        h('a.btn.btn--line.btn--sm', { href: `#/cal/${cal.id}/datos` }, icon('edit'), 'Cambiar datos')),
      h('div.bank', null,
        summaryRow('Para', cal.recipient || 'Sin nombre'),
        settings.from ? summaryRow('De parte de', settings.from) : null,
        summaryRow('Enlace', P.prettyLink(cal.link))));

    const parts = [...notices, summary];
    if (pay && order) {
      const { planCard, payCard } = paymentCards();
      parts.push(planCard, payCard);
    }
    const free = !review && !!order && !!order.free;
    if (!review) parts.push(unlockCard(free));

    wizPage(3,
      review ? 'Pago en revisión' : 'Paso 4 de 4',
      review ? 'Estamos revisando tu transferencia' : free ? 'Elige el plan' : 'Elige el plan y paga',
      review
        ? 'Apenas confirmemos el depósito se habilita tu calendario. Puedes cerrar esta página: tu pedido queda guardado.'
        : free ? `Es nuestro regalo: hasta el ${P.dayMonth(pay && pay.free && pay.free.until, S.season)} no se cobra. Se habilita al instante para que cargues las sorpresas.`
          : 'Apenas se confirme el pago se habilita tu calendario: cargas las sorpresas y compartes el enlace.',
      h('div.wiz__stack', null, ...parts), prev.el);
  }

  /** Pregunta por el pago de Mercado Pago del calendario abierto. Devuelve true si quedó pagado. */
  async function mpCheck(btn) {
    const id = S.cal.cal.id;
    try {
      const run = () => api('u_pay_check', { query: { id }, body: {} });
      S.cal = btn ? await P.busy(btn, 'Revisando…', run) : await run();
    } catch (err) {
      if (btn) toast(err.message, 'error');
      return false;
    }
    if (S.cal.order && S.cal.order.status === 'paid') {
      S.mpWatch = 0;
      toast('¡Pago confirmado! Tu calendario está habilitado.', 'ok');
      go(`#/cal/${id}/listo`);
      return true;
    }
    if (btn) {
      toast(S.cal.order && S.cal.order.mpStatus === 'pending'
        ? 'Tu pago sigue en proceso en Mercado Pago. Se habilita solo apenas se apruebe.'
        : 'Todavía no vemos el pago. Si recién pagaste, espera unos segundos y vuelve a revisar.', 'error');
      drawCal();
    }
    return false;
  }

  /** Después de volver de Mercado Pago se revisa el pago cada 5 segundos durante 2 minutos. */
  let mpTimer = 0;
  function mpWatch() {
    clearTimeout(mpTimer);
    if (!S.mpWatch || Date.now() - S.mpWatch > 120000 || !S.cal) return;
    const id = S.cal.cal.id;
    mpTimer = setTimeout(async () => {
      if (!S.cal || S.cal.cal.id !== id || !isLocked() || !location.hash.includes(id)) return;
      const before = S.cal.order ? S.cal.order.mpStatus : '';
      if (await mpCheck(null)) return;
      if ((S.cal.order ? S.cal.order.mpStatus : '') !== before) drawCal();
      else mpWatch();
    }, 5000);
  }

  /** Cambiar para quién es, quién lo envía y su enlace antes de pagar. */
  function drawDatos() {
    const body = h('div');
    page(
      h('a.back', { href: `#/cal/${S.cal.cal.id}/pago` }, icon('back'), 'Volver al pago'),
      stepper(3),
      h('div.page__head', null, h('div', null,
        h('p.t-label.eyebrow', { text: 'Antes de pagar' }),
        h('h1.page__title', { text: 'Cambia sus datos' }),
        h('p.page__sub', { text: 'Su nombre, quién lo envía y su enlace. Después de pagar los puedes seguir cambiando.' }))),
      body);
    tabPortada(body);
  }

  /** Pantalla de celebración: el pago se confirmó y todo quedó habilitado. */
  function drawDone() {
    const { cal, order } = S.cal;
    const courtesy = order && order.method === 'cortesia';
    const free = order && order.method === 'gratis';
    page(h('div.done', null,
      h('div.done__tiles', null, faceTile(24, 'tile'), faceTile(cal.firstDay, 'tile'), faceTile(Math.min(23, cal.firstDay + 1), 'tile')),
      h('p.t-label.eyebrow', { text: courtesy ? 'Calendario de cortesía' : free ? 'Es nuestro regalo' : 'Pago confirmado' }),
      h('h1.t-display.done__title', { text: '¡Listo! Tu calendario está habilitado' }),
      h('p.done__text', { text: `Ya puedes cargar un regalo, un mensaje y una foto en cada ventana. La primera se abre el ${fmt.dayLong(cal.firstAt)} a medianoche.` }),
      shareBox(cal, P.absLink(cal.link)),
      h('div.form__actions.done__actions', null,
        h('a.btn.btn--primary.btn--lg', { href: `#/cal/${cal.id}/ventanas` }, icon('gift'), 'Cargar las sorpresas'),
        h('a.btn.btn--line.btn--lg', { href: `${cal.link}?preview=1`, target: '_blank', rel: 'noopener' }, icon('eye'), 'Vista previa'))));
  }

  function payOption(iconName, title, sub, onClick) {
    const btn = h('button.payopt', { type: 'button' },
      h('span.payopt__icon', null, icon(iconName)),
      h('span.payopt__text', null, h('span.payopt__title', { text: title }), h('span.payopt__sub', { text: sub })));
    btn.addEventListener('click', async () => {
      try { await onClick(btn); } catch (err) { toast(err.message, 'error'); }
    });
    return btn;
  }

  async function changePlan(plan) {
    try {
      S.cal = await api('u_plan', { query: { id: S.cal.cal.id }, body: { plan } });
      toast(`Plan cambiado a ${plan} días`, 'ok');
      drawCal();
    } catch (err) {
      toast(err.message, 'error');
      drawCal();
    }
  }

  /* ---------------- Pestaña: colores y privacidad (después de pagar) ---------------- */
  function tabEstilo(body) {
    const { cal, settings } = S.cal;
    const themes = Decor.THEMES;
    let chosen = settings.theme || 'rosa';
    const grid = h('div.themes', { role: 'radiogroup', 'aria-label': 'Paleta de colores' });
    for (const [id, t] of Object.entries(themes)) {
      const input = h('input', { type: 'radio', name: 'theme', value: id, checked: id === chosen });
      input.addEventListener('change', () => { chosen = id; });
      const swatch = h('span.theme__preview', null, faceTile(24, 'theme__tile'), faceTile(cal.firstDay, 'theme__tile'), faceTile(Math.min(23, cal.firstDay + 1), 'theme__tile'));
      Decor.applyTheme(swatch, id);
      grid.append(h('label.theme', null, input, h('span.theme__box', null, swatch, h('span.theme__name', { text: t.name }))));
    }
    const saveTheme = h('button.btn.btn--primary', { type: 'button' }, icon('check'), 'Guardar paleta');
    saveTheme.addEventListener('click', async () => {
      try {
        S.cal = await P.busy(saveTheme, 'Guardando…', () => api('u_cal_save', { query: { id: cal.id }, body: { theme: chosen } }));
        toast('Paleta guardada. Así se verá su calendario.', 'ok');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Privacidad: público (por defecto) o privado con clave
    const pub = h('input', { type: 'radio', name: 'privacy', value: 'public', checked: cal.privacy !== 'private' });
    const priv = h('input', { type: 'radio', name: 'privacy', value: 'private', checked: cal.privacy === 'private' });
    const key = h('input.input', { type: 'text', maxlength: 40, autocomplete: 'off', spellcheck: 'false',
      placeholder: cal.hasKey ? 'Guardada · escribe otra para cambiarla' : 'Ej: nuestra-cancion' });
    const keyField = h('label.field', null, h('span.field__label', { text: 'Clave para abrirlo' }), key,
      h('span.field__hint', { text: 'Entre 4 y 40 caracteres. Envíasela junto con el enlace. Si la cambias, tendrá que escribir la nueva.' }));
    const syncPriv = () => { keyField.hidden = !priv.checked; };
    [pub, priv].forEach((n) => n.addEventListener('change', syncPriv));
    syncPriv();
    const savePriv = h('button.btn.btn--primary', { type: 'button' }, icon('lock'), 'Guardar privacidad');
    savePriv.addEventListener('click', async () => {
      const privacy = priv.checked ? 'private' : 'public';
      if (privacy === 'private' && !cal.hasKey && key.value.trim().length < 4) return toast('Escribe una clave de al menos 4 caracteres', 'error');
      try {
        S.cal = await P.busy(savePriv, 'Guardando…', () => api('u_cal_save', { query: { id: cal.id }, body: { privacy, key: key.value.trim() } }));
        toast(privacy === 'private' ? 'Listo: ahora es privado. Envíale la clave junto con el enlace.' : 'Listo: cualquiera con el enlace puede verlo.', 'ok');
        drawCal();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    body.append(
      h('div.card', null,
        h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Paleta de colores' }), h('p.card__sub', { text: 'Elige los colores de su calendario. Las ventanas, la portada y los destellos cambian juntos.' }))),
        grid,
        h('div.form__actions', { style: 'margin-top:16px' }, saveTheme,
          h('a.btn.btn--line', { href: `${cal.link}?preview=1`, target: '_blank', rel: 'noopener' }, icon('eye'), 'Ver cómo quedó'))),
      h('div.card', null,
        h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Privacidad' }), h('p.card__sub', { text: 'Por si alguien más encuentra el enlace.' })),
          cal.privacy === 'private' ? P.chip({ on: ['Privado', 'active'] }, 'on') : P.chip({ off: ['Público', 'plain'] }, 'off')),
        h('div.form', null,
          h('div.options.options--2', { role: 'radiogroup', 'aria-label': 'Privacidad' },
            h('label.option', null, pub, h('span.option__box', null, h('span.option__title', { text: 'Público' }),
              h('span.option__text', { text: 'Cualquiera con el enlace lo puede ver.' }))),
            h('label.option', null, priv, h('span.option__box', null, h('span.option__title', { text: 'Privado' }),
              h('span.option__text', { text: 'Se pide una clave para abrirlo.' })))),
          keyField,
          h('div.form__actions', null, savePriv))));
  }

  /* ---------------- Pestaña: actividad ---------------- */
  function tabActividad(body) {
    const { cal, days, order } = S.cal;
    const opened = days.filter((d) => d.openedAt).sort((a, b) => String(b.openedAt).localeCompare(String(a.openedAt)));
    const list = h('div.list');
    for (const d of opened) {
      list.append(h('div.list__row', null,
        h('span.list__num', { text: d.day }),
        h('div.list__main', null,
          h('div.cell-main', { text: d.title || `Día ${d.day}` }),
          h('div.cell-sub', { text: `Abierta el ${fmt.dateTime(d.openedAt)}` })),
        h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: () => openDrawer(d.day) }, 'Ver')));
    }
    body.append(
      h('div.card', null,
        h('div.card__head', null, h('div', null, h('h2.card__title', { text: 'Actividad' }), h('p.card__sub', { text: 'Lo que ha pasado en el enlace. Cuando tú lo miras con tu sesión iniciada no cuenta.' }))),
        h('div.stats', null,
          stat(cal.views, 'Visitas', cal.lastViewAt ? `Última ${fmt.ago(cal.lastViewAt, S.cal.now)}` : 'Aún nadie lo abre'),
          stat(`${cal.opened}/${cal.total}`, 'Ventanas abiertas', null),
          stat(cal.state === 'active' ? fmt.date(cal.expiresAt - 1) : '—', 'Disponible hasta', null))),
      h('div.card', null,
        h('div.card__head', null, h('h2.card__title', { text: 'Ventanas abiertas' })),
        opened.length ? list : h('p.muted', { text: cal.state === 'active'
          ? `Todavía no abre ninguna. La primera ventana se desbloquea el ${fmt.dayLong(cal.firstAt)}.`
          : 'Aparecerán aquí cuando el calendario esté activo y se abran las ventanas.' })),
      order ? h('div.card', null,
        h('div.card__head', null, h('h2.card__title', { text: 'Pedido' })),
        h('div.bank', null,
          ...[['Código', order.id], ['Plan', `${order.planName} · ${order.plan} días`], ['Monto', fmt.money(order.amount)],
            ['Estado', P.ORDER_STATUS[order.status]?.[0] || order.status], ['Forma de pago', P.METHOD[order.method] || '—'],
            ['Fecha de pago', order.paidAt ? fmt.dateTime(order.paidAt) : '—']]
            .map(([k, v]) => h('div.bank__row', null, h('span.bank__k', { text: k }), h('span.bank__v', { text: v }))))) : null);
  }

  function stat(value, label, sub) {
    return h('div.stat', null, h('div.stat__v', { text: value }), h('div.stat__k', { text: label }), sub ? h('div.cell-sub', { text: sub }) : null);
  }

  /* ------------------------------------------------------------------ */
  /* Mi cuenta                                                           */
  /* ------------------------------------------------------------------ */
  function viewAccount() {
    if (!S.me) {
      return page(h('div.card', null, h('div.empty', null,
        h('p.empty__title', { text: 'Modo administrador' }),
        h('p.empty__text', { text: 'Estás usando la sesión del panel de administración.' }),
        h('div.form__actions', null,
          h('a.btn.btn--primary', { href: 'admin.html' }, 'Ir al panel'),
          h('button.btn.btn--line', { type: 'button', onclick: logoutAdmin }, icon('logout'), 'Cerrar sesión')))));
    }
    const name = h('input.input', { type: 'text', maxlength: 60, value: S.me.name, autocomplete: 'name' });
    const phone = phoneInput(S.me.phone || '');
    const current = h('input.input', { type: 'password', autocomplete: 'current-password', placeholder: 'Tu clave actual' });
    const next = h('input.input', { type: 'password', autocomplete: 'new-password', placeholder: `Al menos ${MIN_PASS} caracteres`, maxlength: 72 });
    const msg = h('p.msg', { role: 'alert' });
    const save = h('button.btn.btn--primary', { type: 'submit' }, 'Guardar');
    const form = h('form.form', { novalidate: true },
      h('label.field', null, h('span.field__label', { text: 'Nombre' }), name),
      h('div.grid2', null,
        h('label.field', null, h('span.field__label', { text: 'Correo' }), h('input.input', { type: 'email', value: S.me.email, disabled: true })),
        h('label.field', null, h('span.field__label', { text: 'Celular' }), phone)),
      h('div.grid2', null,
        h('label.field', null, h('span.field__label', { text: 'Clave actual' }), current),
        h('div.field', null, h('label.field', null, h('span.field__label', { text: 'Clave nueva' }), next), P.passRules(next, MIN_PASS))),
      h('span.field__hint', { text: 'Deja las claves vacías si no quieres cambiarla.' }),
      msg, h('div.form__actions', null, save));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      if (!phoneOk(phone.value)) return fieldError(phone, msg, 'Revisa tu número de celular (por ejemplo +56 9 1234 5678)');
      if (next.value && !current.value) return fieldError(current, msg, 'Escribe tu clave actual');
      const problem = next.value ? P.passProblem(next.value, MIN_PASS) : '';
      if (problem) return fieldError(next, msg, problem);
      try {
        const res = await P.busy(save, 'Guardando…', () => api('u_account', { body: { name: name.value, phone: phone.value.trim(), current: current.value, password: next.value } }));
        S.me = res.user;
        renderTop();
        current.value = '';
        next.value = '';
        toast('Tu cuenta quedó actualizada', 'ok');
      } catch (err) {
        msg.textContent = err.message;
      }
    });

    page(
      h('a.back', { href: '#/' }, icon('back'), 'Mis calendarios'),
      h('div.page__head', null, h('div', null, h('p.t-label.eyebrow', { text: 'Mi cuenta' }), h('h1.page__title', { text: S.me.name }))),
      h('div.card', null, h('div.card__head', null, h('h2.card__title', { text: 'Tus datos' })), form),
      h('div.card', null, h('div.card__head', { style: 'margin:0' },
        h('div', null, h('h2.card__title', { text: 'Cerrar sesión' }), h('p.card__sub', { text: 'Se cierra en todos tus dispositivos. Tus calendarios siguen funcionando.' })),
        h('button.btn.btn--line', { type: 'button', onclick: logout }, icon('logout'), 'Cerrar sesión'))));
  }

  async function logout() {
    try { await api('u_logout', { body: {} }); } catch { /* nada */ }
    S.me = null;
    S.cal = null;
    renderTop();
    toast('Sesión cerrada');
    go('#/ingresar');
  }
  async function logoutAdmin() {
    try { await api('a_logout', { body: {} }); } catch { /* nada */ }
    S.admin = false;
    renderTop();
    go('#/ingresar');
  }

  /* ------------------------------------------------------------------ */
  /* Vuelta desde Mercado Pago                                           */
  /* ------------------------------------------------------------------ */
  async function handleMpReturn(q) {
    const orderId = q.get('pago');
    const fromTbk = q.has('tbk');
    if (q.get('tbk') === 'cancel') toast('Cancelaste el pago en Webpay. Puedes intentarlo de nuevo.', 'error');
    const paymentId = q.get('payment_id') || q.get('collection_id') || '';
    const mpStatus = q.get('status') || q.get('collection_status') || '';
    history.replaceState(null, '', location.pathname + location.hash);
    // Sin sesión: al ingresar, la lista de calendarios revisa sola el pago en Mercado Pago.
    if (!S.me && !S.admin) return;
    try {
      const list = await api('u_cals');
      const c = list.cals.find((x) => x.orderId === orderId);
      if (!c) return;
      S.cal = await api('u_pay_check', { query: { id: c.id }, body: { paymentId, tbk: fromTbk } });
      const st = S.cal.order && S.cal.order.status;
      if (st === 'paid') {
        toast('¡Pago confirmado!', 'ok');
      } else if (fromTbk) {
        if (q.get('tbk') !== 'cancel') toast('No vimos el pago todavía. Si pagaste, espera unos minutos.', 'error');
      } else if (mpStatus === 'rejected') {
        toast('Mercado Pago rechazó el pago. Puedes intentarlo de nuevo.', 'error');
      } else if (mpStatus !== 'null') {
        // Mercado Pago puede tardar unos segundos en aprobar: se sigue revisando solo.
        S.mpWatch = Date.now();
        toast(S.cal.order && S.cal.order.mpStatus === 'pending' ? 'Tu pago está en proceso. Se habilita solo apenas se apruebe.' : 'Estamos confirmando tu pago con Mercado Pago…');
      }
      S.reload = false;
      location.hash = `#/cal/${c.id}/${st === 'paid' ? 'listo' : 'pago'}`;
    } catch { /* nada */ }
  }

  /* ------------------------------------------------------------------ */
  /* Inicio                                                              */
  /* ------------------------------------------------------------------ */
  P.setUnauthorized(() => {
    S.me = null;
    S.admin = false;
    S.cal = null;
    renderTop();
    toast('Tu sesión expiró. Ingresa nuevamente.', 'error');
    viewAuth('login');
  });

  async function init() {
    try {
      const [me, plans] = await Promise.all([api('u_me'), api('plans')]);
      S.me = me.user;
      S.admin = me.admin;
      S.repeat = me.repeat || 0;
      S.freeOk = me.freeOk;
      S.free = plans.free || { on: false };
      S.plans = plans.plans;
      S.season = plans.season;
      S.salesOpen = plans.salesOpen;
      S.methods = plans.methods;
      S.contact = plans.contact || {};
    } catch (err) {
      view.replaceChildren(h('div.page', null, h('div.card', null, h('div.empty', null,
        h('p.empty__title', { text: 'No pudimos conectar' }),
        h('p.empty__text', { text: err.message }),
        h('button.btn.btn--primary', { type: 'button', onclick: () => location.reload() }, 'Reintentar')))));
      return;
    }
    renderTop();
    const q = new URLSearchParams(location.search);
    refCatch(q);
    if (q.get('pago')) await handleMpReturn(q);
    else if (q.get('ref')) history.replaceState(null, '', location.pathname + location.hash);
    addEventListener('hashchange', render);
    render();
  }
  init();
})();
