/* Idioma del sitio: español (original) o inglés · desarrollado por analize
 *
 * Se carga antes que los demás scripts. En inglés traduce los textos de la página a medida que aparecen
 * (también los que se agregan después: avisos, diálogos, errores del servidor), usando el diccionario de abajo.
 * El contenido que escribe cada cliente (regalos, mensajes, nombres) no se traduce.
 * El idioma se recuerda en este navegador y en la cookie adv_lang (la usa el servidor para los correos).
 */
(function (root) {
  'use strict';

  const doc = root.document;
  const stored = (() => { try { return localStorage.getItem('adv:lang'); } catch { return null; } })();
  const cookie = (doc.cookie.match(/(?:^|;\s*)adv_lang=(en|es)/) || [])[1];
  const browser = (navigator.language || '').toLowerCase().startsWith('en') ? 'en' : 'es';
  const LANG = stored === 'en' || stored === 'es' ? stored : (cookie || browser);
  const basePath = new URL('./', location.href).pathname;

  function remember(lang) {
    try { localStorage.setItem('adv:lang', lang); } catch { /* nada */ }
    doc.cookie = `adv_lang=${lang}; Path=${basePath}; Max-Age=31536000; SameSite=Lax`;
  }
  if (cookie !== LANG) remember(LANG);

  function set(lang) {
    if (lang === LANG) return;
    remember(lang);
    location.reload();
  }

  /* ---------- Botón ES · EN (en cada [data-lang-slot]) ---------- */
  const GLOBE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>';
  function toggle() {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'lang';
    b.dataset.lang = LANG;
    b.setAttribute('translate', 'no');
    b.setAttribute('aria-label', LANG === 'en' ? 'Cambiar a español' : 'Switch to English');
    b.innerHTML = `<span class="lang__globe">${GLOBE}</span>`
      + '<span class="lang__track"><span class="lang__thumb" aria-hidden="true"></span>'
      + `<span class="lang__o${LANG === 'es' ? ' is-on' : ''}">ES</span><span class="lang__o${LANG === 'en' ? ' is-on' : ''}">EN</span></span>`;
    b.addEventListener('click', () => {
      // Primero se desliza la opción elegida y después se recarga la página en el otro idioma.
      const next = LANG === 'en' ? 'es' : 'en';
      document.querySelectorAll('.lang').forEach((x) => {
        x.dataset.lang = next;
        x.querySelectorAll('.lang__o').forEach((o, i) => o.classList.toggle('is-on', (i === 1) === (next === 'en')));
      });
      setTimeout(() => set(next), 280);
    });
    return b;
  }
  function mountToggles(scope) {
    (scope || doc).querySelectorAll('[data-lang-slot]').forEach((slot) => {
      if (!slot.querySelector('.lang')) slot.append(toggle());
    });
  }

  const api = { lang: LANG, locale: LANG === 'en' ? 'en-US' : 'es-CL', set, t: (s) => s };
  root.I18N = api;
  mountToggles();
  if (LANG !== 'en') return;
  doc.documentElement.lang = 'en';

  /* ------------------------------------------------------------------ */
  /* Diccionario: textos exactos                                         */
  /* ------------------------------------------------------------------ */
  const EXACT = {
    // Marca y navegación
    'Calendario de Adviento': 'Advent Calendar',
    'Calendario': 'Advent',
    'de Adviento': 'Calendar',
    'Calendario de Adviento, inicio': 'Advent Calendar, home',
    'Calendario de Adviento · Regala una sorpresa para cada día de diciembre': 'Advent Calendar · Give a surprise for every day of December',
    'Mi cuenta · Calendario de Adviento': 'My account · Advent Calendar',
    'Calendario de Adviento · muestra': 'Advent Calendar · sample',
    'Cómo funciona': 'How it works',
    'Planes': 'Plans',
    'Preguntas': 'FAQ',
    'Ver muestra': 'See sample',
    'Ver una muestra': 'See a sample',
    'Ingresar': 'Log in',
    'Regalar': 'Give one',
    'Menú': 'Menu',
    'Abrir menú': 'Open menu',
    'Cerrar menú': 'Close menu',
    'Secciones': 'Sections',
    'Mi cuenta': 'My account',
    'Desarrollado por': 'Made by',
    'Escríbenos': 'Write to us',
    'Cargando': 'Loading',
    'Inicio': 'Home',

    // Portada (inicio)
    'Regala un calendario de adviento': 'Give an advent calendar',
    'hecho por ti': 'made by you',
    'Carga un regalo, un mensaje o una foto en cada ventana y comparte un enlace. Cada día de diciembre se abre una sorpresa nueva.':
      'Add a gift, a message or a photo to each window and share a link. Every day of December a new surprise opens.',
    'Crear mi calendario': 'Create my calendar',
    'Hoy ·': 'Today ·',
    'HOY': 'TODAY',
    'Hoy': 'Today',
    'de diciembre': 'December',
    'Desayuno en la cama': 'Breakfast in bed',
    'Una carta escrita a mano': 'A handwritten letter',
    'Noche de películas': 'Movie night',
    'Una nota para G.': 'A note for G.',
    'Paseo sorpresa': 'Surprise outing',
    'Cena para dos': 'Dinner for two',
    'El gran regalo de Navidad': 'The big Christmas gift',
    'Nochebuena': 'Christmas Eve',

    // Cómo funciona
    'Tres pasos': 'Three steps',
    'y diciembre queda listo': 'and December is ready',
    'Elige tu calendario': 'Choose your calendar',
    '7, 14 o 24 ventanas. Todas terminan el 24 de diciembre, en Nochebuena.': '7, 14 or 24 windows. They all end on December 24, Christmas Eve.',
    'Llénalo de sorpresas': 'Fill it with surprises',
    'Para cada ventana escribe un mensaje, sube una foto o cuenta qué regalo le espera. Puedes editarlo cuando quieras.':
      'For each window write a message, upload a photo or tell them which gift awaits. You can edit it whenever you want.',
    'Comparte el enlace': 'Share the link',
    'Envíale': 'Send them',
    '. Cada medianoche se abre una ventana nueva.': '. Every midnight a new window opens.',
    'su-nombre': 'their-name',

    // Lo que recibe
    'Una ventana nueva': 'A new window',
    'cada día': 'every day',
    ', con su propio diseño': ', each with its own design',
    'Esto es lo que recibe tu persona especial: un calendario que se abre de a poco, directo en su celular.':
      'This is what your special someone gets: a calendar that opens little by little, right on their phone.',
    'Se abre solo en su día': 'It only opens on its day',
    'Antes de la fecha se ve con candado, una cuenta regresiva y la pista que tú escribas. Nadie puede espiar antes de tiempo.':
      'Before the date it shows a lock, a countdown and the hint you write. No one can peek early.',
    'Mensajes y fotos': 'Messages and photos',
    'Cada ventana guarda un título, un mensaje y una foto. Ideal para cupones, recuerdos o pistas del regalo real.':
      'Each window holds a title, a message and a photo. Perfect for coupons, memories or clues to the real gift.',
    'Un enlace con su nombre': 'A link with their name',
    'Tú eliges cómo se llama el enlace. Lo abre desde el celular, sin descargar nada ni crear cuentas.':
      'You choose the link name. They open it on their phone, without downloading anything or creating accounts.',
    'Vista previa para ti': 'A preview just for you',
    'Mira cómo quedó cada ventana antes de compartirlo, y revisa en tu panel qué días ya abrió.':
      'See how each window looks before sharing it, and check in your dashboard which days they have opened.',
    'Seis meses para revivirlo': 'Six months to relive it',
    'Después de Navidad las sorpresas quedan guardadas hasta el 24 de junio de': 'After Christmas the surprises stay saved until June 24,',
    'Hecho con detalle': 'Made with care',
    'Ventanas en 3D, nieve, luces y confeti al abrir. Cada día tiene una ilustración distinta.':
      '3D windows, snow, lights and confetti when they open. Every day has a different illustration.',
    'Abrir la muestra': 'Open the sample',

    // Planes
    'Elige cuántas': 'Choose how many',
    'sorpresas': 'surprises',
    'regalar': 'to give',
    'Todos terminan en Nochebuena: tú eliges desde qué día empieza la magia. Un solo pago, sin suscripciones.':
      'They all end on Christmas Eve: you choose the day the magic begins. One payment, no subscriptions.',
    'Semana de Navidad': 'Christmas Week',
    'Cuenta regresiva': 'Countdown',
    'Adviento completo': 'Full Advent',
    'El clásico': 'The classic',
    'La última semana antes de Navidad, con una sorpresa cada noche.': 'The last week before Christmas, with a surprise every night.',
    'Dos semanas para que la espera de Navidad sea la mejor parte.': 'Two weeks to make waiting for Christmas the best part.',
    'El calendario tradicional: todo diciembre, un regalo por día.': 'The traditional calendar: all of December, one gift a day.',
    'Todos los planes incluyen': 'Every plan includes',
    'Fotos, mensajes y pistas': 'Photos, messages and hints',
    'Enlace con su nombre': 'A link with their name',
    'Vista previa solo para ti': 'Preview just for you',
    'Para revivir hasta junio': 'Relive it until June',
    'Ventas cerradas': 'Sales closed',
    'Por ahora no estamos recibiendo pedidos nuevos. ¡Vuelve pronto!': 'We are not taking new orders right now. Come back soon!',
    'Por ahora no estamos recibiendo pedidos nuevos.': 'We are not taking new orders right now.',

    // Preguntas
    'Todo lo que necesitas': 'Everything you need',
    'saber': 'to know',
    'Lo que más nos preguntan antes de regalar un calendario, respondido en corto.': 'What people ask us most before giving a calendar, answered briefly.',
    '¿Cuándo se abre cada ventana?': 'When does each window open?',
    'A medianoche, hora de Chile, del día que le corresponde. Antes de eso se ve con candado, una cuenta regresiva y la pista que hayas escrito.':
      'At midnight, Chile time, on its day. Before that it shows a lock, a countdown and the hint you wrote.',
    '¿Cómo es la compra?': 'How does buying work?',
    'Son 4 pasos: creas tu cuenta, nos dices para quién es, eliges su enlace y pagas el plan. Apenas se confirma el pago se habilita tu calendario: cargas los regalos, mensajes y fotos cuando quieras y compartes el enlace.':
      'It takes 4 steps: you create your account, tell us who it is for, choose their link and pay for the plan. As soon as the payment is confirmed your calendar is enabled: add the gifts, messages and photos whenever you want and share the link.',
    '¿Puedo cambiar cosas después de pagar?': 'Can I change things after paying?',
    'Sí, todo el mes. Puedes editar mensajes, fotos y pistas cuando quieras; cada ventana muestra su contenido recién cuando llega su día.':
      'Yes, all month. You can edit messages, photos and hints whenever you want; each window only shows its content when its day comes.',
    '¿Cómo pago?': 'How do I pay?',
    'Con Webpay, Mercado Pago o por transferencia (nos escribes por WhatsApp y te mandamos los datos). Tu calendario se habilita apenas se confirma el pago.':
      'With Webpay, Mercado Pago or bank transfer (message us on WhatsApp and we will send you the details). Your calendar is enabled as soon as the payment is confirmed.',
    '¿Qué pasa después de Navidad?': 'What happens after Christmas?',
    'El calendario sigue disponible hasta el 24 de junio de': 'The calendar stays available until June 24,',
    ', para revivir cada sorpresa las veces que quiera.': ', so they can relive every surprise as many times as they like.',
    '¿La otra persona necesita instalar algo?': 'Does the other person need to install anything?',
    'No. Solo abre el enlace desde su celular o computador. No necesita cuenta ni aplicación.': 'No. They just open the link on their phone or computer. No account or app needed.',
    '¿Y si quiero regalar más de uno?': 'What if I want to give more than one?',
    'Desde tu panel puedes crear todos los calendarios que quieras, cada uno con su propio enlace.': 'From your dashboard you can create as many calendars as you want, each with its own link.',
    'Sí. Desde tu panel puedes crear todos los calendarios que quieras, cada uno con su propio enlace. Cada calendario se paga aparte.': 'Yes. From your dashboard you can create as many calendars as you want, each with its own link. Each calendar is paid separately.',
    'Desde el segundo tienes un': 'From the second one you get',
    '% de descuento': '% off',
    ', que se aplica solo al pagar (no se suma con códigos de descuento).': ', applied automatically at checkout (it cannot be combined with discount codes).',
    'Compra adicional': 'Additional purchase',
    '¿Tienes un código de cortesía?': 'Have a courtesy code?',

    // Cierre
    'Diciembre': 'December',
    'Haz que cada día': 'Make every day',
    'cuente': 'count',
    'Arma tu calendario hoy y compártelo antes del 1 de diciembre.': 'Build your calendar today and share it before December 1.',
    '¿Ya es diciembre? Aún estás a tiempo: las ventanas de los días que ya pasaron se abren al instante.':
      'Is it already December? There is still time: windows for days that have passed open instantly.',
    'Regalar un calendario': 'Give a calendar',

    // Calendario (lo que ve quien lo recibe)
    'Abrir el calendario': 'Open the calendar',
    'Desliza hacia arriba': 'Swipe up',
    'Haz click para abrir': 'Click to open',
    'Una sorpresa cada día': 'A surprise every day',
    'Preparando las sorpresas…': 'Getting the surprises ready…',
    'Toca una ventanita para verla de cerca. Cada día de diciembre se desbloquea una nueva sorpresa.':
      'Tap a window to see it up close. Every day of December a new surprise unlocks.',
    'Ventanas del calendario': 'Calendar windows',
    'Ventana del calendario': 'Calendar window',
    'Conoce el calendario de adviento': 'Discover the advent calendar',
    '¿Quieres regalar uno? Crea tu calendario': 'Want to give one? Create your calendar',
    'Cerrar': 'Close',
    'Vista previa · solo tú la ves': 'Preview · only you can see it',
    'Esto es una muestra · Crear el mío': 'This is a sample · Create mine',
    'Clave': 'Password',
    'Clave del calendario': 'Calendar password',
    'Abrir': 'Open',
    'Este calendario es privado': 'This calendar is private',
    'Escribe la clave que te dieron para abrirlo.': 'Enter the password you were given to open it.',
    'Esa clave no es correcta': 'That password is not correct',
    'No encontramos este calendario': 'We could not find this calendar',
    'Revisa que el enlace esté completo.': 'Check that the link is complete.',
    'Este calendario aún no está listo': 'This calendar is not ready yet',
    'Quien te lo regala lo está terminando de preparar. Vuelve pronto.': 'The person giving it to you is still preparing it. Come back soon.',
    'Este calendario ya terminó': 'This calendar has ended',
    'Las sorpresas se podían revivir hasta seis meses después de Navidad.': 'The surprises could be relived until six months after Christmas.',
    'No se pudo cargar el calendario': 'The calendar could not be loaded',
    'Revisa tu conexión y recarga la página.': 'Check your connection and reload the page.',
    'No se pudo conectar con el servidor': 'Could not connect to the server',
    'No se pudo abrir': 'Could not open it',
    'Falta el enlace del calendario': 'The calendar link is missing',
    'Para la vista previa ingresa a tu panel': 'Log in to your dashboard to see the preview',
    'Pista': 'Hint',
    'Toca para voltear': 'Tap to flip',
    'Toca para abrir': 'Tap to open',
    'Ej: Camila': 'E.g. Camila',
    'Ej: Nico': 'E.g. Nico',
    'Ej: NAVIDAD20': 'E.g. XMAS20',
    'tucorreo@ejemplo.cl': 'you@example.com',
    'Mínimo 8 caracteres': 'At least 8 characters',
    'Una sorpresa para ti': 'A surprise for you',
    'Vista previa: todo está desbloqueado': 'Preview: everything is unlocked',
    'Esta ventana se desbloquea el': 'This window unlocks on',
    '¡Feliz Navidad!': 'Merry Christmas!',
    'Día': 'Day',
    'día': 'day',
    'días': 'days',
    'hora': 'hour',
    'horas': 'hours',
    'seg': 'sec',
    'Para ti': 'For you',

    // Panel del cliente
    'Administrador': 'Admin',
    'Mis calendarios': 'My calendars',
    'Panel': 'Dashboard',
    'Volver al inicio': 'Back to home',
    'Crear cuenta': 'Sign up',
    'Crear cuenta y continuar': 'Create account and continue',
    'Ingresar y continuar': 'Log in and continue',
    'Tu nombre': 'Your name',
    'Correo': 'Email',
    'Tu clave': 'Your password',
    'Creando cuenta…': 'Creating account…',
    'Ingresando…': 'Logging in…',
    'Regala diciembre, un día a la vez': 'Give December, one day at a time',
    'Hola de nuevo': 'Welcome back',
    'Son 4 pasos: creas tu cuenta, nos dices para quién es, eliges su enlace y pagas el plan. Ahí se habilita tu calendario para cargar las sorpresas.':
      'It takes 4 steps: you create your account, tell us who it is for, choose their link and pay for the plan. Then your calendar is enabled so you can add the surprises.',
    'Ingresa para seguir armando tus calendarios, ver quién los abrió y compartir el enlace.': 'Log in to keep building your calendars, see who opened them and share the link.',
    'Estás eligiendo': 'You are choosing',
    'Solo usamos tu correo para tu cuenta y tus pedidos.': 'We only use your email for your account and your orders.',
    '¿Olvidaste tu clave?': 'Forgot your password?',
    'Recupera tu clave': 'Reset your password',
    'Te enviaremos un enlace para crear una clave nueva.': 'We will send you a link to create a new password.',
    'Correo de tu cuenta': 'Your account email',
    'Enviarme un enlace': 'Send me a link',
    'Enviando…': 'Sending…',
    'Volver a ingresar': 'Back to log in',
    'Si ese correo tiene cuenta, te llegará un enlace en unos minutos. Revisa también spam.': 'If that email has an account, a link will arrive in a few minutes. Check spam too.',
    'Escribe tu nombre': 'Enter your name',
    'Revisa tu correo': 'Check your email',
    'Escribe tu clave': 'Enter your password',
    'Las claves no coinciden': 'The passwords do not match',
    'Crea tu clave nueva': 'Create your new password',
    'Después quedarás con tu sesión iniciada.': 'You will stay logged in afterwards.',
    'Clave nueva': 'New password',
    'Repite la clave': 'Repeat the password',
    'Repítela': 'Repeat it',
    'Guardar clave nueva': 'Save new password',
    'Guardando…': 'Saving…',
    'Listo, tu clave quedó guardada': 'Done, your password was saved',
    'Letras y números': 'Letters and numbers',
    'Requisitos de la clave': 'Password requirements',
    'Usa letras y números en tu clave': 'Use letters and numbers in your password',
    'Esa clave es muy fácil de adivinar. Elige otra.': 'That password is too easy to guess. Choose another one.',
    'La clave puede tener hasta 72 caracteres': 'The password can have up to 72 characters',
    'Tu clave no puede incluir tu correo ni tu RUT': 'Your password cannot include your email',
    'Último detalle de tu cuenta': 'One last step for your account',
    'Código': 'Code',
    'Código de 6 números': '6-digit code',
    'Verificar y continuar': 'Verify and continue',
    'Verificando…': 'Verifying…',
    'Reenviar código': 'Resend code',
    'Usar otro correo': 'Use another email',
    'Te enviamos un código de 6 números a': 'We sent a 6-digit code to',
    '. Vale por 15 minutos; si no lo ves, revisa spam.': '. It is valid for 15 minutes; if you do not see it, check spam.',
    'Escribe los 6 números': 'Enter the 6 digits',
    '¡Listo, tu cuenta está verificada!': 'Done, your account is verified!',
    'Te enviamos un código nuevo': 'We sent you a new code',
    'Enviarme un código': 'Send me a code',
    'Te enviaremos un código de 6 números para crear una clave nueva.': 'We will send you a 6-digit code to create a new password.',
    'Si': 'If',
    'tiene una cuenta, te llegó un código de 6 números. Vale por 2 horas; si no lo ves, revisa spam.': 'has an account, a 6-digit code is on its way. It is valid for 2 hours; if you do not see it, check spam.',
    'Escribe los 6 números del correo': 'Enter the 6 digits from the email',
    'Escribe los 6 números que te llegaron': 'Enter the 6 digits you received',
    'Ese código no es correcto o ya venció': 'That code is not correct or it expired',
    'No pudimos enviar el correo. Intenta de nuevo en unos minutos.': 'We could not send the email. Try again in a few minutes.',
    'Revisa tu correo.': 'Check your email.',
    'Demasiadas consultas. Espera unos minutos.': 'Too many requests. Wait a few minutes.',
    'Ya pagué, revisar': 'I paid, check now',
    '¿Ya pagaste con Mercado Pago?': 'Did you already pay with Mercado Pago?',
    'Si ya pagaste, se habilita solo en unos segundos. Si no alcanzaste a pagar, elige cómo pagar más abajo.': 'If you already paid, it is enabled automatically in a few seconds. If you did not finish paying, choose how to pay below.',
    'Mercado Pago nos avisará apenas se apruebe y se habilita solo. Si ya pagaste, no vuelvas a pagar.': 'Mercado Pago will let us know as soon as it is approved and it is enabled automatically. If you already paid, do not pay again.',
    '¡Pago confirmado! Tu calendario está habilitado.': 'Payment confirmed! Your calendar is enabled.',
    'Tu pago sigue en proceso en Mercado Pago. Se habilita solo apenas se apruebe.': 'Your payment is still being processed by Mercado Pago. It is enabled automatically as soon as it is approved.',
    'Todavía no vemos el pago. Si recién pagaste, espera unos segundos y vuelve a revisar.': 'We do not see the payment yet. If you just paid, wait a few seconds and check again.',
    'Mercado Pago rechazó el pago. Puedes intentarlo de nuevo.': 'Mercado Pago declined the payment. You can try again.',
    'Tu pago está en proceso. Se habilita solo apenas se apruebe.': 'Your payment is being processed. It is enabled automatically as soon as it is approved.',
    'Estamos confirmando tu pago con Mercado Pago…': 'We are confirming your payment with Mercado Pago…',

    'Tu cuenta': 'Your account',
    'Para quién': 'Who it is for',
    'Su enlace': 'Their link',
    'Plan y pago': 'Plan and payment',
    '¿Para quién es?': 'Who is it for?',
    'Con su nombre armamos la portada y el enlace que le vas a enviar.': 'We use their name for the cover and the link you will send them.',
    'Su nombre o apodo': 'Their name or nickname',
    'Aparece en la portada y en su enlace.': 'It appears on the cover and in their link.',
    'De parte de (opcional)': 'From (optional)',
    'Tu nombre o como te dice. Firma cada mensaje.': 'Your name or what they call you. It signs every message.',
    'Continuar': 'Continue',
    'Atrás': 'Back',
    'Escribe para quién es': 'Write who it is for',
    'Así lo verá': 'How they will see it',
    'Elige su enlace': 'Choose their link',
    'Es la dirección que le vas a enviar. Cada calendario tiene la suya.': 'It is the address you will send them. Every calendar has its own.',
    'Solo letras sin tilde, números y guiones. Lo puedes cambiar después.': 'Only plain letters, numbers and hyphens. You can change it later.',
    'Solo letras sin tilde, números y guiones. Si lo cambias, el enlace anterior deja de funcionar.': 'Only plain letters, numbers and hyphens. If you change it, the old link stops working.',
    'Solo letras sin tilde, números y guiones': 'Only plain letters, numbers and hyphens',
    'Revisando…': 'Checking…',
    '¡Está disponible!': 'It is available!',
    '¡Disponible!': 'Available!',
    'Usa al menos 3 letras o números': 'Use at least 3 letters or numbers',
    'No pudimos revisarlo. Intenta de nuevo.': 'We could not check it. Try again.',
    'Elige otro enlace': 'Choose another link',
    'Ese enlace ya está en uso': 'That link is already taken',
    'Ese enlace está reservado': 'That link is reserved',
    'Máximo 40 caracteres': 'Maximum 40 characters',
    'Final del enlace': 'End of the link',
    'Elige el plan y paga': 'Choose the plan and pay',
    'Apenas se confirme el pago se habilita tu calendario: cargas las sorpresas y compartes el enlace.': 'As soon as the payment is confirmed your calendar is enabled: add the surprises and share the link.',
    'Tu calendario': 'Your calendar',
    'Para': 'For',
    'De parte de': 'From',
    'Enlace': 'Link',
    'Cambiar': 'Change',
    'Elige el plan': 'Choose the plan',
    'Todos terminan el 24 de diciembre, en Nochebuena.': 'They all end on December 24, Christmas Eve.',
    'Total': 'Total',
    'Un solo pago, sin suscripciones': 'One payment, no subscriptions',
    'Paga y se habilita': 'Pay and it is enabled',
    'Elige cómo quieres pagar.': 'Choose how you want to pay.',
    'Elige cómo quieres pagar. Es un solo pago, sin suscripciones.': 'Choose how you want to pay. It is a single payment, no subscriptions.',
    'Pagar con Webpay': 'Pay with Webpay',
    'Débito, crédito o prepago. Se habilita al instante.': 'Debit, credit or prepaid. Enabled instantly.',
    'Pagar con Mercado Pago': 'Pay with Mercado Pago',
    'Tarjeta de débito, crédito o saldo. Se habilita al instante.': 'Debit or credit card, or balance. Enabled instantly.',
    'Pagar con transferencia': 'Pay by bank transfer',
    'Nos escribes por WhatsApp, te mandamos los datos y lo habilitamos al confirmar el depósito.': 'You message us on WhatsApp, we send you the details and enable it when we confirm the deposit.',
    'Pago de prueba': 'Test payment',
    'Modo prueba activado por el administrador: se habilita sin cobrar.': 'Test mode enabled by the admin: enabled without charging.',
    'Estamos habilitando los pagos': 'We are enabling payments',
    'Guarda tu calendario y vuelve en unas horas para pagarlo.': 'Save your calendar and come back in a few hours to pay for it.',
    'Guardar y pagar después': 'Save and pay later',
    'Al pagar se habilita': 'When you pay you get',
    'Cargar un regalo, un mensaje, una pista y una foto en cada ventana': 'A gift, a message, a hint and a photo in every window',
    'Elegir la paleta de colores y dejarlo público o privado con clave': 'Choose the color palette and make it public or private with a password',
    'Su enlace, listo para compartir por WhatsApp': 'Their link, ready to share on WhatsApp',
    'La vista previa y el aviso de qué ventanas ya abrió': 'The preview and which windows they have opened',
    'Cortesía': 'Complimentary',
    'Crear calendario de cortesía': 'Create complimentary calendar',
    'Como administrador, el calendario queda activo sin pago.': 'As admin, the calendar is active without payment.',
    '¿Tienes un código de descuento?': 'Have a discount code?',
    'Código de descuento': 'Discount code',
    'Aplicar': 'Apply',
    'Quitar': 'Remove',
    'Código aplicado': 'Code applied',
    'Habilitar con mi código': 'Enable with my code',
    'Tu código cubre el total: no tienes que pagar nada.': 'Your code covers the total: you do not need to pay anything.',
    'Cortesía (gratis)': 'Complimentary (free)',
    '¡Código aplicado! Tu calendario está habilitado.': 'Code applied! Your calendar is enabled.',
    'Preparando tu calendario…': 'Preparing your calendar…',
    'Conectando con Mercado Pago…': 'Connecting to Mercado Pago…',
    'Conectando con Webpay…': 'Connecting to Webpay…',
    'Preparando el mensaje…': 'Preparing the message…',
    'Habilitando…': 'Enabling…',
    '¡Pago de prueba aprobado!': 'Test payment approved!',
    'Pagar con transferencia ': 'Pay by bank transfer',
    'Escribe el RUT de quien va a transferir. Lo usamos para encontrar tu depósito. Después te llevamos a WhatsApp con el mensaje listo.':
      'Enter the RUT (Chilean ID) of the person making the transfer. We use it to find your deposit. Then we take you to WhatsApp with the message ready.',
    'RUT de quien transfiere': 'RUT of the person transferring',
    'Revisa el RUT: el dígito verificador no coincide.': 'Check the RUT: the check digit does not match.',
    'Listo. Ahora envíanos el mensaje por WhatsApp.': 'Done. Now send us the message on WhatsApp.',
    'Escribir por WhatsApp': 'Message us on WhatsApp',
    'Envíanos el mensaje por WhatsApp (ya va con tu pedido, RUT y correo). Te respondemos con los datos para transferir y, apenas confirmemos el depósito, se habilita tu calendario.':
      'Send us the message on WhatsApp (it already includes your order, RUT and email). We reply with the transfer details and, as soon as we confirm the deposit, your calendar is enabled.',
    'Pedido': 'Order',
    'Monto': 'Amount',
    'Tu transferencia': 'Your transfer',
    'Falta confirmar el depósito.': 'The deposit is waiting for confirmation.',
    'Ya no se puede cambiar mientras revisamos el pago.': 'It can no longer be changed while we review the payment.',
    'Pago en revisión': 'Payment under review',
    'Estamos revisando tu transferencia': 'We are reviewing your transfer',
    'Apenas confirmemos el depósito se habilita tu calendario. Puedes cerrar esta página: tu pedido queda guardado.':
      'As soon as we confirm the deposit your calendar is enabled. You can close this page: your order is saved.',
    'No pudimos confirmar tu pago': 'We could not confirm your payment',
    'Tu pago está en proceso': 'Your payment is being processed',
    'Mercado Pago nos avisará apenas se apruebe. Si ya pagaste, no vuelvas a pagar.': 'Mercado Pago will notify us as soon as it is approved. If you already paid, do not pay again.',
    'Cambiar datos': 'Change details',
    'Sin nombre': 'No name',
    'Antes de pagar': 'Before paying',
    'Cambia sus datos': 'Change their details',
    'Su nombre, quién lo envía y su enlace. Después de pagar los puedes seguir cambiando.': 'Their name, who sends it and their link. You can keep changing them after paying.',
    'Volver al pago': 'Back to payment',
    'Pago confirmado': 'Payment confirmed',
    'Calendario de cortesía': 'Complimentary calendar',
    '¡Listo! Tu calendario está habilitado': 'Done! Your calendar is enabled',
    'Cargar las sorpresas': 'Add the surprises',
    'Vista previa': 'Preview',
    'Cancelaste el pago en Webpay. Puedes intentarlo de nuevo.': 'You cancelled the payment in Webpay. You can try again.',
    '¡Pago confirmado!': 'Payment confirmed!',
    'Tu pago está en proceso. Te avisaremos cuando se apruebe.': 'Your payment is being processed. We will let you know when it is approved.',
    'No vimos el pago todavía. Si pagaste, espera unos minutos.': 'We have not seen the payment yet. If you paid, wait a few minutes.',

    'Toca un calendario para cargar sus regalos, ver su enlace o revisar quién lo abrió.': 'Tap a calendar to add its gifts, see its link or check who opened it.',
    'Todavía no tienes calendarios. Crea el primero en un par de minutos.': 'You do not have any calendars yet. Create your first one in a couple of minutes.',
    'Nuevo calendario': 'New calendar',
    'Calendarios del administrador': 'Admin calendars',
    'Modo administrador': 'Admin mode',
    'Los calendarios que crees aquí son de cortesía': 'The calendars you create here are complimentary',
    'Quedan activos sin pago. Para editar el de un cliente, ábrelo desde el panel de administración.': 'They are active without payment. To edit a customer calendar, open it from the admin dashboard.',
    'Tu primer calendario': 'Your first calendar',
    'Elige 7, 14 o 24 días, carga un regalo para cada ventana y comparte el enlace.': 'Choose 7, 14 or 24 days, add a gift to each window and share the link.',
    'Regalar otro calendario': 'Give another calendar',
    'Cada uno con su enlace y sus sorpresas.': 'Each one with its own link and surprises.',
    'Ver mi pedido': 'See my order',
    'Editar': 'Edit',
    'Copiar enlace': 'Copy link',
    'Estamos confirmando tu transferencia. Al aprobarla se habilita.': 'We are confirming your transfer. It is enabled once approved.',
    'Falta el último paso: elige el plan y paga para habilitarlo.': 'One last step: choose the plan and pay to enable it.',
    'Ventanas listas': 'Windows ready',
    'Sin destinatario aún': 'No recipient yet',
    'Enlace copiado': 'Link copied',
    'No se pudo copiar': 'Could not copy',
    'Copiar': 'Copy',
    'No se pudo cargar': 'Could not load',
    'Volver a mis calendarios': 'Back to my calendars',
    'Las ventas están cerradas': 'Sales are closed',
    'Volver': 'Back',
    'Secciones del calendario': 'Calendar sections',
    'Portada y enlace': 'Cover and link',
    'Colores y privacidad': 'Colors and privacy',
    'Pago': 'Payment',
    'Actividad': 'Activity',
    'Ventanas': 'Windows',
    'Toca una ventana para cargar su regalo, mensaje, pista y foto.': 'Tap a window to add its gift, message, hint and photo.',
    'Listas': 'Ready',
    'Tiene foto': 'Has a photo',
    'Tiene mensaje': 'Has a message',
    'Ya la abrió': 'Already opened',
    'Mensaje sin título': 'Untitled message',
    'Sin regalo todavía': 'No gift yet',
    'Título del regalo': 'Gift title',
    'Ej: Cupón para una cena': 'E.g. Dinner coupon',
    'Mensaje': 'Message',
    'Escribe lo que quieras decirle ese día…': 'Write what you want to tell them that day…',
    'Se ve en la ventana cerrada, antes de su día. Déjala vacía si prefieres el misterio.': 'It shows on the closed window before its day. Leave it empty if you prefer the mystery.',
    'Ej: Algo calentito': 'E.g. Something warm',
    'Foto': 'Photo',
    'Agregar una foto': 'Add a photo',
    'JPG, PNG o WebP. La ajustamos automáticamente.': 'JPG, PNG or WebP. We adjust it automatically.',
    'Subir foto': 'Upload photo',
    'Cambiar foto': 'Change photo',
    'Subiendo foto…': 'Uploading photo…',
    'Foto guardada': 'Photo saved',
    '¿Quitar la foto?': 'Remove the photo?',
    'Quitar foto': 'Remove photo',
    'Guardar': 'Save',
    'Guardado': 'Saved',
    'Cambios sin guardar': 'Unsaved changes',
    'Día anterior': 'Previous day',
    'Día siguiente': 'Next day',
    'Ya abrió esta ventana': 'They already opened this window',
    'Volver a cerrarla': 'Close it again',
    '¿Volver a cerrarla?': 'Close it again?',
    'La ventana se verá cerrada otra vez, como si no la hubiera abierto.': 'The window will look closed again, as if it had not been opened.',
    'Volver a cerrar': 'Close again',
    'ya se puede abrir': 'can be opened now',
    'Enlace': 'Link',
    'Es lo que vas a compartir. Puedes cambiarlo cuando quieras.': 'It is what you will share. You can change it whenever you want.',
    'Así se ve la portada': 'This is how the cover looks',
    'Es lo primero que verá al abrir el enlace.': 'It is the first thing they will see when they open the link.',
    'Textos': 'Texts',
    'Si dejas un campo vacío usamos el texto de ejemplo.': 'If you leave a field empty we use the sample text.',
    'Para (su nombre)': 'For (their name)',
    'Aparece al final de cada mensaje.': 'It appears at the end of each message.',
    'Texto sobre el título': 'Text above the title',
    'Subtítulo': 'Subtitle',
    'Guardar cambios': 'Save changes',
    'Cambios guardados': 'Changes saved',
    'El enlace necesita al menos 3 letras o números': 'The link needs at least 3 letters or numbers',
    'Eliminar calendario': 'Delete calendar',
    'Si te equivocaste, puedes borrarlo mientras no esté pagado.': 'If you made a mistake, you can delete it while it is unpaid.',
    'Borra el calendario, sus fotos y su pedido (solo administrador).': 'Deletes the calendar, its photos and its order (admin only).',
    'Eliminar': 'Delete',
    '¿Eliminar este calendario?': 'Delete this calendar?',
    'Se borrarán sus mensajes, fotos y el pedido. No se puede deshacer.': 'Its messages, photos and order will be deleted. This cannot be undone.',
    'Calendario eliminado': 'Calendar deleted',
    'Paleta de colores': 'Color palette',
    'Elige los colores de su calendario. Las ventanas, la portada y los destellos cambian juntos.': 'Choose the colors of their calendar. The windows, the cover and the sparkles change together.',
    'Guardar paleta': 'Save palette',
    'Ver cómo quedó': 'See how it looks',
    'Paleta guardada. Así se verá su calendario.': 'Palette saved. This is how their calendar will look.',
    'Rosa Navidad': 'Christmas Pink',
    'Rojo clásico': 'Classic Red',
    'Bosque nevado': 'Snowy Forest',
    'Noche estrellada': 'Starry Night',
    'Lavanda': 'Lavender',
    'Privacidad': 'Privacy',
    'Por si alguien más encuentra el enlace.': 'In case someone else finds the link.',
    'Público': 'Public',
    'Privado': 'Private',
    'Cualquiera con el enlace lo puede ver.': 'Anyone with the link can see it.',
    'Se pide una clave para abrirlo.': 'A password is required to open it.',
    'Clave para abrirlo': 'Password to open it',
    'Entre 4 y 40 caracteres. Envíasela junto con el enlace. Si la cambias, tendrá que escribir la nueva.': 'Between 4 and 40 characters. Send it together with the link. If you change it, they will need to enter the new one.',
    'Guardada · escribe otra para cambiarla': 'Saved · type another one to change it',
    'Ej: nuestra-cancion': 'E.g. our-song',
    'Guardar privacidad': 'Save privacy',
    'Escribe una clave de al menos 4 caracteres': 'Enter a password of at least 4 characters',
    'Listo: ahora es privado. Envíale la clave junto con el enlace.': 'Done: it is now private. Send them the password together with the link.',
    'Listo: cualquiera con el enlace puede verlo.': 'Done: anyone with the link can see it.',
    'Lo que ha pasado en el enlace. Cuando tú lo miras con tu sesión iniciada no cuenta.': 'What has happened on the link. When you look at it while logged in, it does not count.',
    'Visitas': 'Visits',
    'Ventanas abiertas': 'Windows opened',
    'Disponible hasta': 'Available until',
    'Aún nadie lo abre': 'No one has opened it yet',
    'Ver': 'View',
    'Aparecerán aquí cuando el calendario esté activo y se abran las ventanas.': 'They will appear here when the calendar is active and the windows are opened.',
    'Código': 'Code',
    'Plan': 'Plan',
    'Estado': 'Status',
    'Forma de pago': 'Payment method',
    'Fecha de pago': 'Payment date',
    'Este calendario terminó': 'This calendar has ended',
    'Este calendario está desactivado': 'This calendar is deactivated',
    'Escríbenos si crees que es un error.': 'Write to us if you think this is a mistake.',
    'Tu calendario aún no está publicado': 'Your calendar is not published yet',
    'Completa el pago para activar el enlace. Mientras tanto puedes ir armándolo y mirarlo en vista previa.': 'Complete the payment to activate the link.',
    'Apenas la confirmemos, tu enlace quedará activo. Mientras tanto puedes seguir armándolo.': 'As soon as we confirm it, your link will be active.',
    'Tus datos': 'Your details',
    'Nombre': 'Name',
    'Clave actual': 'Current password',
    'Tu clave actual': 'Your current password',
    'Deja las claves vacías si no quieres cambiarla.': 'Leave the passwords empty if you do not want to change it.',
    'Tu cuenta quedó actualizada': 'Your account was updated',
    'Cerrar sesión': 'Log out',
    'Se cierra en todos tus dispositivos. Tus calendarios siguen funcionando.': 'It logs you out on all your devices. Your calendars keep working.',
    'Sesión cerrada': 'Logged out',
    'Estás usando la sesión del panel de administración.': 'You are using the admin dashboard session.',
    'Ir al panel': 'Go to the dashboard',
    'No pudimos conectar': 'We could not connect',
    'Reintentar': 'Try again',
    'Tu sesión expiró. Ingresa nuevamente.': 'Your session expired. Please log in again.',
    'Cancelar': 'Cancel',
    'Confirmar': 'Confirm',

    // Estados
    'Activo': 'Active',
    'Pago pendiente': 'Payment pending',
    'Vencido': 'Expired',
    'Desactivado': 'Deactivated',
    'Pendiente': 'Pending',
    'Por confirmar': 'To confirm',
    'Pagado': 'Paid',
    'Rechazado': 'Rejected',
    'Anulado': 'Cancelled',
    'Reembolsado': 'Refunded',
    'Transferencia': 'Transfer',
    'Prueba': 'Test',
    'recién': 'just now',
    'ayer': 'yesterday',
    'nunca': 'never',

    // Mensajes del servidor
    'Correo o clave incorrectos': 'Incorrect email or password',
    'Ya existe una cuenta con ese correo. Ingresa con tu clave.': 'An account with that email already exists. Log in with your password.',
    'Revisa tu correo ': 'Check your email',
    'Demasiados intentos. Espera unos minutos.': 'Too many attempts. Wait a few minutes.',
    'Demasiados intentos. Espera un rato e inténtalo de nuevo.': 'Too many attempts. Wait a while and try again.',
    'Demasiados intentos. Espera un rato.': 'Too many attempts. Wait a while.',
    'Demasiados intentos con este código. Pide uno nuevo.': 'Too many attempts with this code. Request a new one.',
    'Ese código no es correcto': 'That code is not correct',
    'El código venció. Pide uno nuevo con "Reenviar código".': 'The code expired. Request a new one with "Resend code".',
    'Espera unos segundos antes de pedir otro código.': 'Wait a few seconds before requesting another code.',
    'Ya enviamos varios códigos. Espera un rato e inténtalo de nuevo.': 'We already sent several codes. Wait a while and try again.',
    'Verifica tu correo para continuar.': 'Verify your email to continue.',
    'Ingresa a tu cuenta para continuar.': 'Log in to your account to continue.',
    'El enlace venció o ya se usó. Pide uno nuevo.': 'The link expired or was already used. Request a new one.',
    'El enlace ya no es válido': 'The link is no longer valid',
    'Tu clave actual no es correcta': 'Your current password is not correct',
    'La clave nueva tiene que ser distinta de la actual': 'The new password must be different from the current one',
    'Elige un plan': 'Choose a plan',
    'Escribe para quién es el calendario': 'Write who the calendar is for',
    'Las ventas están cerradas por ahora': 'Sales are closed for now',
    'Tienes varios calendarios sin pagar. Paga o elimina alguno para crear otro.': 'You have several unpaid calendars. Pay for or delete one to create another.',
    'Completa el pago para habilitar tu calendario y cargar las sorpresas.': 'Complete the payment to enable your calendar and add the surprises.',
    'Este calendario ya está pagado': 'This calendar is already paid',
    'Este pedido fue reembolsado': 'This order was refunded',
    'Este pedido ya no se puede cambiar': 'This order can no longer be changed',
    'No encontramos el pedido': 'We could not find the order',
    'Calendario no encontrado': 'Calendar not found',
    'Elige una forma de pago': 'Choose a payment method',
    'Mercado Pago no está disponible': 'Mercado Pago is not available',
    'Webpay no está disponible': 'Webpay is not available',
    'La transferencia no está disponible': 'Bank transfer is not available',
    'El modo prueba está desactivado': 'Test mode is disabled',
    'Mercado Pago no respondió. Intenta de nuevo en unos minutos.': 'Mercado Pago did not respond. Try again in a few minutes.',
    'Webpay no respondió. Intenta de nuevo en unos minutos.': 'Webpay did not respond. Try again in a few minutes.',
    'La clave del calendario debe tener entre 4 y 40 caracteres': 'The calendar password must have between 4 and 40 characters',
    'Escribe una clave para el calendario privado': 'Enter a password for the private calendar',
    'Paleta inválida': 'Invalid palette',
    'Ese código no existe': 'That code does not exist',
    'Ese código ya no está activo': 'That code is no longer active',
    'Ese código ya venció': 'That code has expired',
    'Ese código ya se usó todas las veces permitidas': 'That code has reached its usage limit',
    'Ese código no sirve para este plan': 'That code does not apply to this plan',
    'Formato de imagen no soportado (usa JPG, PNG o WebP)': 'Image format not supported (use JPG, PNG or WebP)',
    'La imagen está dañada': 'The image is damaged',
    'La imagen es demasiado grande': 'The image is too large',
    'El archivo no parece una imagen válida': 'The file does not look like a valid image',
    'Usa una foto JPG, PNG o WebP': 'Use a JPG, PNG or WebP photo',
    'No se pudo leer la imagen': 'The image could not be read',
    'No hay conexión con el servidor': 'No connection to the server',
    'Error interno del servidor': 'Internal server error',
    'Aún no se puede abrir': 'It cannot be opened yet',
    'Este calendario todavía no está activo': 'This calendar is not active yet',
    'Solicitud no permitida': 'Request not allowed',
    'Origen no permitido': 'Origin not allowed',
    // Cookies, privacidad y celular
    'Cookies': 'Cookies',
    'Usamos cookies': 'We use cookies',
    'Son propias, no de terceros: nos dicen qué partes del sitio se visitan para mejorarlo y ofrecerte promociones. Si rechazas, no anotamos nada de tu visita.': 'They are our own, not third-party: they tell us which parts of the site people visit so we can improve it and offer you promotions. If you decline, we record nothing about your visit.',
    'Política de privacidad': 'Privacy policy',
    'Aceptar': 'Accept',
    'Rechazar': 'Decline',
    'Celular': 'Mobile number',
    'Solo para ayudarte con tu compra. No lo compartimos.': 'Only to help you with your purchase. We never share it.',
    'Al crear tu cuenta aceptas la': 'By creating your account you accept the',
    'política de privacidad': 'privacy policy',
    'Revisa tu número de celular (por ejemplo +56 9 1234 5678)': 'Check your mobile number (for example +56 9 1234 5678)',
    'Solo para ayudarte con tu compra: por ejemplo, avisarte si queda pendiente. No lo compartimos.': 'Only to help you with your purchase, for example to let you know if it is still pending. We never share it.',
    'Un dato más de tu cuenta': 'One more detail for your account',
    '¿A qué número te escribimos?': 'Which number can we reach you at?',
    'Lo pedimos una sola vez.': 'We only ask once.',
    'Guardar y continuar': 'Save and continue',
    'Política de privacidad · Calendario de Adviento': 'Privacy policy · Advent Calendar',
    'Política de privacidad y cookies': 'Privacy and cookie policy',
    'Última actualización: 24 de noviembre de 2026': 'Last updated: November 24, 2026',
    'Quién es responsable': 'Who is responsible',
    'Analize Group SpA, que administra Calendario de Adviento (calendarioadviento.cl), es responsable de los datos que nos entregas en este sitio.':
      'Analize Group SpA, which runs Calendario de Adviento (calendarioadviento.cl), is responsible for the data you give us on this site.',
    'Calendario de Adviento (calendarioadviento.cl), desarrollado por analize, es responsable de los datos que nos entregas en este sitio.': 'Calendario de Adviento (calendarioadviento.cl), developed by analize, is responsible for the data you give us on this site.',
    'Para cualquier consulta o solicitud sobre tus datos escríbenos a': 'For any question or request about your data, write to',
    'nuestro correo de contacto': 'our contact email',
    'Tratamos tus datos según la Ley N° 19.628 sobre Protección de la Vida Privada y sus modificaciones.': 'We handle your data under Chilean Law No. 19,628 on the Protection of Private Life and its amendments.',
    'Qué datos guardamos': 'What data we keep',
    'Los de tu cuenta: nombre, correo, número de celular y tu clave (guardada cifrada, nadie puede leerla).': 'Your account: name, email, mobile number and your password (stored encrypted; nobody can read it).',
    'Los de tus calendarios: lo que cargas en cada ventana (mensajes, fotos, regalos) y el nombre de quien lo recibe.': 'Your calendars: what you add to each window (messages, photos, gifts) and the name of the person who receives it.',
    'Los de tus pedidos: plan, monto, estado del pago y, si pagas por transferencia, el RUT que nos indicas. Los datos de tu tarjeta los maneja el medio de pago (Mercado Pago o Webpay); nosotros no los vemos ni los guardamos.': 'Your orders: plan, amount, payment status and, if you pay by bank transfer, the RUT you give us. Your card details are handled by the payment provider (Mercado Pago or Webpay); we never see or store them.',
    'Tu navegación, solo si aceptas las cookies: qué páginas y secciones ves, hasta dónde bajas, qué plan miras, en qué paso de la compra quedas, desde dónde llegaste (por ejemplo, Instagram), el tipo de equipo y la fecha y hora de cada visita.': 'Your browsing, only if you accept cookies: which pages and sections you see, how far you scroll, which plan you look at, which step of the purchase you reach, where you came from (for example, Instagram), your type of device and the date and time of each visit.',
    'Para qué los usamos': 'What we use them for',
    'Para crear y mantener tu cuenta, tus calendarios y tus pedidos.': 'To create and keep your account, your calendars and your orders.',
    'Para escribirte por correo o WhatsApp sobre tu compra; por ejemplo, si empezaste un calendario y no lo terminaste, con un descuento para completarlo.': 'To write to you by email or WhatsApp about your purchase; for example, if you started a calendar and did not finish it, with a discount to complete it.',
    'Para enviarte novedades y promociones de Calendario de Adviento. Puedes pedirnos que no te escribamos más cuando quieras.': 'To send you news and promotions from Calendario de Adviento. You can ask us to stop writing to you at any time.',
    'Para tener estadísticas propias: cuántas personas visitan el sitio, qué partes ven y qué planes prefieren, y así mejorar el sitio y nuestras ofertas.': 'To keep our own statistics: how many people visit the site, which parts they see and which plans they prefer, so we can improve the site and our offers.',
    'No vendemos tus datos ni los compartimos con otras empresas para sus propios fines. Solo los ven quienes administran el sitio y los servicios que lo hacen funcionar: el hosting, el envío de correos y los medios de pago.': 'We do not sell your data or share it with other companies for their own purposes. Only the people who run the site and the services that make it work can see it: hosting, email delivery and payment providers.',
    'Usamos solo cookies propias. No usamos cookies de publicidad ni de redes sociales.': 'We only use our own cookies. We do not use advertising or social media cookies.',
    'Necesaria. Mantiene tu sesión iniciada.': 'Necessary. Keeps you signed in.',
    'Necesaria. Recuerda el idioma que elegiste.': 'Necessary. Remembers the language you chose.',
    'Necesaria. Recuerda si aceptaste o rechazaste las cookies.': 'Necessary. Remembers whether you accepted or declined cookies.',
    'Estadísticas, solo si aceptas. Es un código al azar que reconoce tu navegador entre visitas. Si creas una cuenta o ingresas, lo asociamos a tu cuenta para entender tu recorrido por el sitio y ayudarte con tu compra.': 'Statistics, only if you accept. It is a random code that recognizes your browser between visits. If you create an account or sign in, we link it to your account to understand your path through the site and help you with your purchase.',
    'Las cookies de estadísticas duran 12 meses. Si las rechazas, no anotamos nada de tu navegación. Puedes cambiar tu elección cuando quieras.': 'Statistics cookies last 12 months. If you decline them, we record nothing about your browsing. You can change your choice at any time.',
    'Cambiar mi elección de cookies': 'Change my cookie choice',
    'Cuánto tiempo los guardamos': 'How long we keep them',
    'Los datos de tu cuenta y tus pedidos, mientras tengas tu cuenta y por el tiempo que exija la ley (por ejemplo, la tributaria).': 'Your account and order data, for as long as you have your account and for as long as the law requires (for example, tax law).',
    'Los datos de navegación, hasta 13 meses. Después se borran solos.': 'Browsing data, for up to 13 months. After that it is deleted automatically.',
    'Tus derechos': 'Your rights',
    'Puedes pedirnos ver tus datos, corregirlos, borrarlos, que no los usemos para enviarte ofertas o una copia de ellos. Escríbenos al correo de contacto y te responderemos dentro de los plazos que fija la ley.': 'You can ask us to see your data, correct it, delete it, stop using it to send you offers, or give you a copy. Write to the contact email and we will answer within the time limits set by law.',
    'Seguridad': 'Security',
    'El sitio funciona siempre con conexión cifrada (HTTPS). Las claves se guardan cifradas y el panel de administración pide un código adicional para entrar.': 'The site always uses an encrypted connection (HTTPS). Passwords are stored encrypted and the admin panel asks for an extra code to sign in.',
    'Para comprar en el sitio tienes que ser mayor de edad.': 'You must be of legal age to buy on the site.',
    'Si cambiamos esta política, actualizaremos la fecha de arriba.': 'If we change this policy, we will update the date above.',

    // Pie de página legal y Términos y licencia
    'calendarioadviento.cl es un servicio de Analize Group SpA: puede ser gratuito o de pago, según lo defina su administración. Su código fuente es libre para usar y estudiar, pero no para comercializarlo.':
      'calendarioadviento.cl is a service of Analize Group SpA: it may be free or paid, as its management decides. Its source code is free to use and study, but not to sell or profit from.',
    'Términos y licencia': 'Terms and license',
    'Términos': 'Terms',
    'Uso del servicio y licencia del código': 'Use of the service and code license',
    'Última actualización: 9 de diciembre de 2026': 'Last updated: December 9, 2026',
    'Quién está detrás': 'Who is behind it',
    'calendarioadviento.cl es un servicio de Analize Group SpA. El sitio y su código fueron desarrollados por analize.':
      'calendarioadviento.cl is a service of Analize Group SpA. The site and its code were developed by analize.',
    'Para cualquier consulta escríbenos a': 'For any question write to us at',
    'Gratis o de pago': 'Free or paid',
    'El servicio puede ser gratuito o de pago, según lo defina la administración de Analize Group SpA.':
      'The service may be free or paid, as the management of Analize Group SpA decides.',
    'Antes de crear tu calendario, la página principal y el último paso de la compra muestran si en ese momento es gratis (y hasta qué fecha) o cuánto cuesta cada plan.':
      'Before you create your calendar, the home page and the last step of checkout show whether it is free at that moment (and until when) or how much each plan costs.',
    'Un calendario que ya está activo sigue activo con las condiciones que tenía al activarlo, aunque después cambien los precios o termine un período gratis.':
      'A calendar that is already active stays active with the terms it had when it was activated, even if prices change later or a free period ends.',
    'Código fuente': 'Source code',
    'El código de este sitio está publicado en': 'The code of this site is published on',
    'bajo la licencia': 'under the',
    'Puedes': 'You may',
    ', sin pedir permiso:': ', without asking:',
    'Usarlo y estudiarlo para aprender, en proyectos personales, en investigación o en la educación.':
      'Use and study it to learn, in personal projects, in research or in education.',
    'Modificarlo y compartirlo, siempre sin fines comerciales.': 'Change and share it, always for noncommercial purposes.',
    'No puedes': 'You may not',
    ', sin autorización por escrito de Analize Group SpA:': ', without written permission from Analize Group SpA:',
    'Venderlo, ni venderlo modificado.': 'Sell it, or sell a modified version.',
    'Ofrecerlo como servicio pagado o usarlo en un negocio, por ejemplo para vender calendarios de adviento.':
      'Offer it as a paid service or use it in a business, for example to sell advent calendars.',
    'Usarlo de cualquier otra forma para obtener ingresos.': 'Use it in any other way to make money.',
    'Si lo compartes, incluye el texto de la licencia y este aviso:': 'If you share it, include the license text and this notice:',
    '¿Quieres usarlo con fines comerciales? Escríbenos y lo conversamos.': 'Want to use it commercially? Write to us and we will talk.',
    'Marca y contenido': 'Brand and content',
    'La licencia cubre el código. El nombre y la marca Calendario de Adviento, el dominio calendarioadviento.cl, la marca analize y las imágenes y videos de difusión no forman parte de ella: no se pueden usar con fines comerciales ni para hacer pasar otro sitio por este.':
      'The license covers the code. The Calendario de Adviento name and brand, the calendarioadviento.cl domain, the analize brand and the promotional images and videos are not part of it: they cannot be used commercially or to pass another site off as this one.',
    'Las tipografías Fraunces y Nunito se usan bajo la licencia SIL Open Font License 1.1.': 'The Fraunces and Nunito typefaces are used under the SIL Open Font License 1.1.',
    'Sin garantía': 'No warranty',
    'Como dice la licencia, el código se publica tal cual, sin garantías de ningún tipo.': 'As the license says, the code is published as is, without warranties of any kind.',
    'Si cambiamos estos términos, actualizaremos la fecha de arriba.': 'If we change these terms, we will update the date above.',
    'Términos y licencia · Calendario de Adviento': 'Terms and license · Advent Calendar',

    // Modo gratis (un regalo por tiempo limitado)
    'Nuestro regalo de Navidad': 'Our Christmas gift',
    'Es nuestro regalo': 'It is our gift',
    'Gratis por tiempo limitado': 'Free for a limited time',
    'Crear mi calendario gratis': 'Create my calendar for free',
    'Gratis': 'Free',
    'Es un regalo': 'It is a gift',
    'Es un regalo, sin pagos': 'A gift, no payment',
    'Al crearlo se habilita': 'When you create it you get',
    'Activar gratis': 'Activate for free',
    'Activando…': 'Activating…',
    'Verifica tu correo para activarlo gratis': 'Verify your email to activate it for free',
    'Toca el botón y te enviamos un código de 6 números a': 'Tap the button and we will send a 6-digit code to',
    'Enviarme el código': 'Send me the code',
    'Verificar y activar': 'Verify and activate',
    'Correo verificado': 'Email verified',
    'Te enviamos el código. Si no lo ves, revisa spam.': 'We sent you the code. If you do not see it, check spam.',
    '¡Listo! Tu calendario gratis está habilitado.': 'Done! Your free calendar is enabled.',
    'Ya usaste tu calendario gratis. Este tiene el precio normal.': 'You already used your free calendar. This one has the regular price.',
    'Es gratis por tiempo limitado: actívalo en el último paso.': 'It is free for a limited time: activate it in the last step.',
    'Verifica tu correo para activar tu calendario gratis.': 'Verify your email to activate your free calendar.',
    'Por ahora no podemos verificar correos. Escríbenos y te ayudamos a activarlo.': 'We cannot verify emails right now. Write to us and we will help you activate it.',
    'Por ahora no podemos enviar el código. Escríbenos y te ayudamos.': 'We cannot send the code right now. Write to us and we will help you.',
    'Este calendario es gratis: actívalo con el botón "Activar gratis".': 'This calendar is free: activate it with the "Activate for free" button.',
    'El período gratis ya terminó. Este calendario tiene el precio normal.': 'The free period is over. This calendar has the regular price.',
  };

  /* ------------------------------------------------------------------ */
  /* Diccionario: frases con partes variables                            */
  /* ------------------------------------------------------------------ */
  const T = (s) => (Object.prototype.hasOwnProperty.call(EXACT, s) ? EXACT[s] : s);
  const days = (n) => (Number(n) === 1 ? `${n} day` : `${n} days`);
  const MES = { enero: 'January', febrero: 'February', marzo: 'March', abril: 'April', mayo: 'May', junio: 'June', julio: 'July',
    agosto: 'August', septiembre: 'September', octubre: 'October', noviembre: 'November', diciembre: 'December' };
  /** "24 de diciembre" → "December 24" ("24 de diciembre de 2027" → "December 24, 2027"). */
  const fecha = (a) => {
    const m = /^(\d+) de ([a-z]+)(?: de (\d{4}))?$/.exec(a);
    return m && MES[m[2]] ? `${MES[m[2]]} ${m[1]}${m[3] ? `, ${m[3]}` : ''}` : a;
  };
  const FECHA = '(\\d+ de [a-z]+(?: de \\d{4})?)';
  const re = (s) => new RegExp(`^${s.replace(/[.?()]/g, (c) => `\\${c}`).replace('@', FECHA)}$`);
  const PATTERNS = [
    // Modo gratis (la fecha va en el lugar de @)
    [re('Gratis hasta el @'), (m, a) => `Free until ${fecha(a)}`],
    [re('Hasta el @'), (m, a) => `Until ${fecha(a)}`],
    [re('Hasta el @ no se cobra.'), (m, a) => `No charge until ${fecha(a)}.`],
    [/^[Dd]el (\d+) al 24 de diciembre · Gratis hasta el (.+)\.$/, (m, a, b) => `December ${a} to 24 · Free until ${fecha(b)}.`],
    [/^Elegir (\d+) días gratis$/, (m, a) => `Choose ${a} days for free`],
    [re('Este año te lo regalamos: todos los planes son gratis hasta el @. Solo verificas tu correo y dejas tu celular.'),
      (m, a) => `This year it is on us: every plan is free until ${fecha(a)}. You only verify your email and leave your phone number.`],
    [re('Hasta el @ tu calendario es gratis: es nuestro regalo de Navidad.'), (m, a) => `Until ${fecha(a)} your calendar is free: it is our Christmas gift.`],
    [re('Hasta el @ no pagas nada: todos los planes son gratis. Solo verificas tu correo con un código y dejas tu celular.'),
      (m, a) => `Until ${fecha(a)} you pay nothing: every plan is free. You only verify your email with a code and leave your phone number.`],
    [re('Son 4 pasos: creas tu cuenta, nos dices para quién es, eliges su enlace y el plan. Hasta el @ es gratis: verificas tu correo y se habilita al instante para que cargues los regalos, mensajes y fotos.'),
      (m, a) => `It takes 4 steps: you create your account, tell us who it is for, choose its link and the plan. Until ${fecha(a)} it is free: you verify your email and it is enabled right away so you can add the gifts, messages and photos.`],
    [re('Son 4 pasos: creas tu cuenta, nos dices para quién es, eliges su enlace y el plan. Hasta el @ es gratis: solo verificas tu correo.'),
      (m, a) => `It takes 4 steps: you create your account, tell us who it is for, choose its link and the plan. Until ${fecha(a)} it is free: you only verify your email.`],
    [re('Es nuestro regalo: hasta el @ no se cobra. Se habilita al instante para que cargues las sorpresas.'),
      (m, a) => `It is our gift: no charge until ${fecha(a)}. It is enabled right away so you can add the surprises.`],
    [re('Sí. Desde tu panel puedes crear todos los calendarios que quieras, cada uno con su propio enlace. Hasta el @, todos son gratis.'),
      (m, a) => `Yes. From your panel you can create as many calendars as you want, each with its own link. Until ${fecha(a)}, they are all free.`],
    [re('Sí. Desde tu panel puedes crear todos los calendarios que quieras, cada uno con su propio enlace. Hasta el @, el primero de cada cuenta es gratis; los siguientes tienen el precio normal.'),
      (m, a) => `Yes. From your panel you can create as many calendars as you want, each with its own link. Until ${fecha(a)}, the first one for each account is free; the next ones have the regular price.`],
    [/^Sí\. Desde tu panel puedes crear todos los calendarios que quieras, cada uno con su propio enlace\. Hasta el (.+), los primeros (\d+) de cada cuenta son gratis; los siguientes tienen el precio normal\.$/,
      (m, a, n) => `Yes. From your panel you can create as many calendars as you want, each with its own link. Until ${fecha(a)}, the first ${n} for each account are free; the next ones have the regular price.`],

    [/^\$([\d.]+) por día$/, (m, a) => `$${a} per day`],
    [/^Elegir (\d+) días$/, (m, a) => `Choose ${a} days`],
    [/^(\d+) días · (\d+) al 24 de diciembre$/, (m, a, b) => `${a} days · December ${b} to 24`],
    [/^(\d+) días · (\d+) sorpresas(?: · (\d+))?$/, (m, a, b, y) => `${a} days · ${b} surprises${y ? ` · ${y}` : ''}`],
    [/^(\d+) días$/, (m, a) => days(a)],
    [/^Falta 1 día para (.+)$/, (m, a) => `1 day until ${T(a) === a ? targetEn(a) : T(a)}`],
    [/^Faltan (\d+) días para (.+)$/, (m, n, a) => `${n} days until ${T(a) === a ? targetEn(a) : T(a)}`],
    [/^Con (.+)\. Tu calendario se habilita apenas se confirma el pago\.$/, (m, a) => `With ${a
      .replace('Webpay (débito, crédito o prepago)', 'Webpay (debit, credit or prepaid)')
      .replace('transferencia (nos escribes por WhatsApp y te mandamos los datos)', 'bank transfer (message us on WhatsApp and we will send you the details)')
      .replace(/ o /g, ' or ')}. Your calendar is enabled as soon as the payment is confirmed.`],
    [/^Calendario de Adviento · (\d+)$/, (m, y) => `Advent Calendar · ${y}`],
    [/^Un calendario de adviento para (.+)$/, (m, a) => `An advent calendar for ${a}`],
    [/^Hola, (.+)$/, (m, a) => `Hi, ${a}`],
    [/^¡Bienvenido, (.+)!$/, (m, a) => `Welcome, ${a}!`],
    [/^Paso (\d) de (\d)$/, (m, a, b) => `Step ${a} of ${b}`],
    [/^[Dd]el (\d+) al 24 de diciembre$/, (m, a) => `December ${a} to 24`],
    [/^[Dd]el (\d+) al 24 de diciembre de (\d+) ·$/, (m, a, y) => `December ${a} to 24, ${y} ·`],
    [/^[Dd]el (\d+) al 24 de diciembre · (\$[\d.]+)\. Lo confirmas en el último paso\.$/, (m, a, p) => `December ${a} to 24 · ${p}. You confirm it in the last step.`],
    [/^(.+) · (\d+) días · diciembre (\d+)$/, (m, a, n, y) => `${T(a)} · ${n} days · December ${y}`],
    [/^(.+) · (\d+) días$/, (m, a, n) => `${T(a)} · ${n} days`],
    [/^Ventanas · (\d+)\/(\d+)$/, (m, a, b) => `Windows · ${a}/${b}`],
    [/^(\d+) de (\d+)$/, (m, a, b) => `${a} of ${b}`],
    [/^(\d+) de (\d+) abiertas$/, (m, a, b) => `${a} of ${b} opened`],
    [/^(\d+) abiertas?$/, (m, a) => `${a} opened`],
    [/^(\d+) visitas?$/, (m, a) => (Number(a) === 1 ? '1 visit' : `${a} visits`)],
    [/^(\d+)\/(\d+) listas$/, (m, a, b) => `${a}/${b} ready`],
    [/^Para (.+)$/, (m, a) => `For ${a}`],
    [/^De parte de (.+)$/, (m, a) => `From ${a}`],
    [/^Día (\d+)$/, (m, a) => `Day ${a}`],
    [/^Día (\d+) guardado$/, (m, a) => `Day ${a} saved`],
    [/^Editar día (\d+)$/, (m, a) => `Edit day ${a}`],
    [/^Foto del día (\d+)$/, (m, a) => `Photo for day ${a}`],
    [/^Se borrará la foto del día (\d+)\.$/, (m, a) => `The photo for day ${a} will be deleted.`],
    [/^(.+) · se abre en (\d+) días?$/, (m, a, n) => `${a} · opens in ${days(n)}`],
    [/^(.+) · ya se puede abrir$/, (m, a) => `${a} · can be opened now`],
    [/^Abierta el (.+)$/, (m, a) => `Opened ${a}`],
    [/^Última (.+)$/, (m, a) => `Last ${tr(a, true) || a}`],
    [/^hace (\d+) min$/, (m, a) => `${a} min ago`],
    [/^hace (\d+) h$/, (m, a) => `${a} h ago`],
    [/^hace (\d+) días$/, (m, a) => `${a} days ago`],
    [/^Todavía no abre ninguna\. La primera ventana se desbloquea el (.+)\.$/, (m, a) => `None opened yet. The first window unlocks on ${a}.`],
    [/^Ya puedes cargar un regalo, un mensaje y una foto en cada ventana\. La primera se abre el (.+) a medianoche\.$/,
      (m, a) => `You can now add a gift, a message and a photo to each window. The first one opens on ${a} at midnight.`],
    [/^Estuvo disponible hasta el (.+)\.$/, (m, a) => `It was available until ${a}.`],
    [/^Pedido (AV-[A-Z0-9]+)$/, (m, a) => `Order ${a}`],
    [/^Plan cambiado a (\d+) días$/, (m, a) => `Plan changed to ${a} days`],
    [/^Pagar (\$[\d.]+)$/, (m, a) => `Pay ${a}`],
    [/^Completar pago · (\$[\d.]+)$/, (m, a) => `Complete payment · ${a}`],
    [/^Vuelve en unas horas\. Tu calendario queda guardado \(pedido (.+)\)\.$/, (m, a) => `Come back in a few hours. Your calendar is saved (order ${a}).`],
    [/^Escríbenos por WhatsApp al (.+) y te ayudamos a completar tu pedido( .+)?\.$/, (m, a, b) => `Message us on WhatsApp at ${a} and we will help you complete your order${b || ''}.`],
    [/^Escríbenos a (.+) y te ayudamos a completar tu pedido( .+)?\.$/, (m, a, b) => `Write to us at ${a} and we will help you complete your order${b || ''}.`],
    [/^Escríbenos por WhatsApp al (.+) y te enviaremos un enlace para crear una clave nueva\.$/, (m, a) => `Message us on WhatsApp at ${a} and we will send you a link to create a new password.`],
    [/^Escríbenos a (.+) y te enviaremos un enlace para crear una clave nueva\.$/, (m, a) => `Write to us at ${a} and we will send you a link to create a new password.`],
    [/^Escríbenos a quien te vendió el calendario y te enviaremos un enlace para crear una clave nueva\.$/, () => 'Contact whoever sold you the calendar and they will send you a link to create a new password.'],
    [/^No pudimos enviarte el correo en este momento\. Intenta de nuevo en unos minutos o escríbenos por WhatsApp al (.+)\.$/, (m, a) => `We could not send you the email right now. Try again in a few minutes or message us on WhatsApp at ${a}.`],
    [/^No pudimos enviarte el correo en este momento\. Intenta de nuevo en unos minutos o escríbenos a quien te vendió el calendario\.$/, () => 'We could not send you the email right now. Try again in a few minutes or contact whoever sold you the calendar.'],
    [/^No pudimos enviarte el correo en este momento\. Intenta de nuevo en unos minutos o escríbenos a (.+)\.$/, (m, a) => `We could not send you the email right now. Try again in a few minutes or write to us at ${a}.`],
    [/^Demasiados intentos\. Pide un código nuevo en (\d+) min\.$/, (m, a) => `Too many attempts. Request a new code in ${a} min.`],
    [/^(.+)\. Elige otro enlace\.$/, (m, a) => `${T(a)}. Choose another link.`],
    [/^(.+) Puedes intentarlo de nuevo\.$/, (m, a) => `${T(a)} You can try again.`],
    [/^· (.+)$/, (m, a) => `· ${a.replace(/(\d+)% de descuento/, '$1% off').replace(/(\$[\d.]+) de descuento/, '$1 off').replace('Cortesía (gratis)', 'Complimentary (free)')}`],
    [/^(\d+)% de descuento$/, (m, a) => `${a}% off`],
    [/^· (\d+)% de descuento$/, (m, a) => `· ${a}% off`],
    [/^Tu próximo calendario tiene (\d+)% de descuento$/, (m, a) => `Your next calendar is ${a}% off`],
    [/^Por ser tu segunda compra ya tienes (\d+)% de descuento, y no se puede sumar con códigos de descuento\.$/, (m, a) => `As this is your second purchase you already get ${a}% off, and it cannot be combined with discount codes.`],
    [/^(\$[\d.]+) de descuento$/, (m, a) => `${a} off`],
    [/^Al menos (\d+) caracteres$/, (m, a) => `At least ${a} characters`],
    [/^La clave debe tener al menos (\d+) caracteres$/, (m, a) => `The password must have at least ${a} characters`],
    [/^Por seguridad bloqueamos el acceso a esta cuenta por unos minutos\. Intenta de nuevo en (\d+) min\.$/,
      (m, a) => `For security we blocked access to this account for a few minutes. Try again in ${a} min.`],
    [/^Cambiar (.+)$/, (m, a) => `Change ${T(a.charAt(0).toUpperCase() + a.slice(1)).toLowerCase()}`],

    // Calendario
    [/^Abrir la ventana del día (\d+)$/, (m, a) => `Open the window for day ${a}`],
    [/^Día (\d+) abierto$/, (m, a) => `Day ${a} opened`],
    [/^Día (\d+) bloqueado\. Toca para ver cuándo se abre$/, (m, a) => `Day ${a} locked. Tap to see when it opens`],
    [/^Día (\d+) de diciembre$/, (m, a) => `December ${a}`],
    [/^Día (\d+): bloqueada$/, (m, a) => `Day ${a}: locked`],
    [/^Día (\d+): lista para abrir$/, (m, a) => `Day ${a}: ready to open`],
    [/^Día (\d+): abierta$/, (m, a) => `Day ${a}: opened`],
    [/^Día (\d+): (.+)$/, (m, a, b) => `Day ${a}: ${b}`],
    [/^Sorpresa del día (\d+)$/, (m, a) => `Surprise for day ${a}`],
    [/^Se desbloqueó la ventanita (\d+)$/, (m, a) => `Window ${a} just unlocked`],
    [/^Gracias por estos (\d+) días$/, (m, a) => `Thank you for these ${a} days`],
    [/^Hoy es (\d+) de diciembre · la ventanita (\d+) te espera$/, (m, a, b) => `Today is December ${a} · window ${b} is waiting for you`],
    [/^Hoy es (\d+) de diciembre · vuelve mañana por otra sorpresa$/, (m, a) => `Today is December ${a} · come back tomorrow for another surprise`],
    [/^Faltan (\d+) días para Navidad$/, (m, a) => `${a} days until Christmas`],
    [/^Toca una ventanita para verla de cerca\. Desde el (\d+) de diciembre se desbloquea una nueva sorpresa cada día\.$/,
      (m, a) => `Tap a window to see it up close. From December ${a} a new surprise unlocks every day.`],
  ];
  function targetEn(a) {
    return { 'tu primer regalo': 'your first gift', 'este regalo': 'this gift', Navidad: 'Christmas', diciembre: 'December' }[a] || a;
  }

  /** Traduce un texto (respeta los espacios de los bordes). null = no hay traducción. */
  function tr(raw, inner) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
    const core = m[2];
    if (!core || !/[A-Za-zÁÉÍÓÚáéíóúÑñ¿¡]/.test(core)) return null;
    let out;
    if (Object.prototype.hasOwnProperty.call(EXACT, core)) out = EXACT[core];
    else if (Object.prototype.hasOwnProperty.call(EXACT, core + ' ')) out = EXACT[core + ' '];
    else {
      for (const [re, fn] of PATTERNS) {
        const mm = re.exec(core);
        if (mm) { out = fn(...mm); break; }
      }
    }
    if (out === undefined || out === core) return null;
    return inner ? out : m[1] + out + m[3];
  }
  api.t = (s) => tr(s) || s;

  /* ------------------------------------------------------------------ */
  /* Traducción de la página                                             */
  /* ------------------------------------------------------------------ */
  // Lo que escribe cada cliente no se traduce.
  const SKIP = 'script, style, [translate="no"], .notranslate, .gift__title, .gift__msg, .gift__from, .grid .opened__title, .cover__kicker, .hero__kicker[data-kicker], .back__hint, .codebox, .bank__v > span:first-child';
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];

  function text(node) {
    const p = node.parentElement;
    if (!p || p.closest(SKIP)) return;
    const out = tr(node.data);
    if (out !== null) node.data = out;
  }
  function attrs(el) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const out = tr(v);
      if (out !== null) el.setAttribute(a, out);
    }
  }
  function walk(rootNode) {
    if (rootNode.nodeType === 3) return text(rootNode);
    if (rootNode.nodeType !== 1 || rootNode.closest(SKIP)) return;
    attrs(rootNode);
    const w = doc.createTreeWalker(rootNode, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeType === 1 && n.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) text(n);
      else attrs(n);
    }
  }

  const title = tr(doc.title);
  if (title) doc.title = title;
  walk(doc.body);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach((n) => { walk(n); if (n.nodeType === 1) mountToggles(n); });
      else if (m.type === 'characterData') text(m.target);
      else if (m.type === 'attributes') {
        const v = m.target.getAttribute(m.attributeName);
        const out = v ? tr(v) : null;
        if (out !== null) m.target.setAttribute(m.attributeName, out);
      }
    }
  }).observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
})(window);
