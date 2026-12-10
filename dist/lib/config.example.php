<?php
/* ================================================================
 * Calendario de Adviento — configuración · desarrollado por analize
 *
 * EJEMPLO: cópialo como config.php y pon tus datos. config.php no se sube al repositorio.
 * Para la clave temporal del primer ingreso, genera su huella con:
 *     php -r "echo password_hash('tu-clave-temporal', PASSWORD_DEFAULT);"
 * Los precios, pagos y correos se cambian desde el panel (admin.html).
 * ================================================================ */
if (!defined('ADV')) { http_response_code(404); exit; }

// Administrador del panel (admin.html): entra con este RUT o con este correo.
// Nadie más puede crear ni tomar el acceso al panel.
const ADMIN_RUT = '12.345.678-5';
const ADMIN_EMAIL = 'admin@ejemplo.cl';

// Clave temporal del primer ingreso. Aquí solo está su huella cifrada (bcrypt), nunca la clave.
// El panel obliga a cambiarla al entrar y se aplica una sola vez.
// Si algún día olvidas tu clave: genera una huella nueva con password_hash() de PHP,
// pégala aquí y vuelve a subir este archivo. Al entrar, el panel te pedirá crear una clave nueva.
const ADMIN_TEMP_HASH = '';

// Dirección pública del sitio (enlaces de los correos y vuelta de Mercado Pago / Webpay).
// Si cambias de dominio, cámbiala aquí. Vacía = automática: usa la dirección desde donde entras al panel.
const SITE_URL = '';

// Correos: salen desde esta cuenta del hosting. La clave NO va aquí: se escribe en el panel (Ajustes → Correos),
// donde queda guardada en el servidor. Ahí mismo puedes cambiar el servidor o el puerto si tu hosting usa otros.
const MAIL_FROM = 'calendario@ejemplo.cl';
const SMTP_HOST = 'mail.ejemplo.cl';
const SMTP_PORT = 465; // 465 = SSL · 587 = TLS

// Solo para pruebas locales: carpeta donde se guardan los correos en vez de enviarlos. Vacío en producción.
const MAIL_OUTBOX = '';

// WhatsApp al que escriben los clientes que pagan por transferencia (se puede cambiar en Ajustes).
const TRANSFER_WHATSAPP = '+56900000000';

// Zona horaria: cada ventana se abre a la medianoche de este lugar.
const CAL_TZ = 'America/Santiago';

// Solo para pruebas: simula una fecha (ej: '2026-12-10'). Déjalo vacío en producción.
const DEV_TODAY = '';
