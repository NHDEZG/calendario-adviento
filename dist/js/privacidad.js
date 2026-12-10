/* Política de privacidad: correo de contacto desde los ajustes del sitio · desarrollado por analize */
(() => {
  'use strict';
  const a = document.getElementById('privacyMail');
  if (!a) return;
  fetch('api.php?a=plans', { cache: 'no-store', credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const mail = d && d.privacyEmail;
      if (!mail) return;
      a.href = `mailto:${mail}`;
      a.textContent = mail;
      a.setAttribute('translate', 'no');
    })
    .catch(() => {});
})();
