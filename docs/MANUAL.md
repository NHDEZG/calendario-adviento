# Manual de operación

> Cómo publicar, configurar y mantener el sitio. La presentación del proyecto está en el [README](../README.md).

Servicio para regalar calendarios de adviento: cada cliente compra un plan (7, 14 o 24 días), arma su calendario
con un regalo, mensaje, pista y foto por ventana, y comparte un enlace con el nombre que elija.
Cada ventana se abre a medianoche (hora de Chile) y los regalos se pueden revivir hasta 6 meses después de Navidad.

*Desarrollado por **analize**.*

## Publicar

Sube **el contenido de la carpeta `dist/`** a la carpeta pública del dominio (por ejemplo `public_html/`).
Antes, crea `dist/lib/config.php` y `dist/lib/db.php` a partir de `config.example.php` y `db.example.php` (esos dos archivos tienen tus datos y claves, y no se suben al repositorio).
Necesita PHP 7.4 o superior y la base de datos MySQL `tucuenta_adviento` (ver más abajo). No hay que instalar nada más.

## Base de datos (MySQL)

Todo se guarda en MySQL: clientes, calendarios, ventanas, pedidos, códigos, ajustes y el acceso del panel.
Las fotos siguen en `uploads/`.

**Primera vez (una sola vez):**

1. cPanel → **Bases de datos MySQL**: el usuario `tucuenta_adviento` debe estar agregado a la base
   `tucuenta_adviento` con **solo** estos permisos: `SELECT`, `INSERT`, `UPDATE`, `DELETE`.
2. cPanel → **phpMyAdmin** → base `tucuenta_adviento` → **Importar** → `base-de-datos/adviento.sql`.
3. Sube `dist/`. En la primera visita, el sitio copia solo a la base de datos lo que había en `data/`
   (cuentas, calendarios, pedidos, códigos y ajustes). Los archivos de `data/` quedan como respaldo; no se borran.

- Los datos de conexión están en `lib/db.php` (protegido: no se puede abrir desde el navegador). Si algún día
  cambias la clave de la base de datos en cPanel, cámbiala también ahí.
- Si la base de datos no responde o faltan las tablas, los visitantes ven "El sitio está en mantención" y el
  motivo queda en el registro de errores de PHP (nunca se muestran claves ni detalles).
- Para volver a guardar en archivos, deja `DB_NAME` vacío en `lib/db.php`.

| Página | Dirección |
|---|---|
| Página de venta | https://analize.cl/amor/ |
| Cuenta del cliente | https://analize.cl/amor/cuenta.html |
| Administración | https://analize.cl/amor/admin.html |
| Calendario de cada cliente | https://analize.cl/amor/para/nombre |
| Muestra | https://analize.cl/amor/para/demo |
| Manual de marca (solo el administrador) | https://analize.cl/amor/marca.php |

**Al actualizar el sitio, nunca reemplaces `data/` ni `uploads/` del servidor**: ahí están las cuentas, pedidos, regalos y fotos.

## Primer ingreso al panel

El administrador ya viene configurado en `lib/config.php` (`ADMIN_RUT` y `ADMIN_EMAIL`); nadie más puede tomar el panel.
Entra a `admin.html` con tu RUT **o** tu correo y la clave temporal. El panel te obliga a crear una clave personal
(al menos 12 caracteres, con letras y números) antes de mostrar nada. La clave temporal se aplica una sola vez:
volver a subir el sitio no la reactiva.

**Si olvidas tu clave:** genera una huella nueva con `password_hash()` de PHP, pégala en `ADMIN_TEMP_HASH` dentro de
`lib/config.php` y sube solo ese archivo. Entra con esa clave temporal y crea una nueva.

Después, en **Ajustes**:

1. Revisa los precios (por defecto $14.990, $27.990 y $29.990).
2. **Correos** (salen desde `calendarioadviento@analize.cl`): escribe la clave de esa cuenta, guarda, toca
   *Enviar correo de prueba* y, si te llega, activa *Enviar correos*. Desde ahí:
   - las cuentas nuevas se verifican con un código de 6 números que llega al correo,
   - el cliente recibe un correo cuando su pedido queda esperando el pago y otro cuando se confirma.
   Si tu hosting usa otro servidor o puerto, se cambia ahí mismo (por defecto `mail.analize.cl`, puerto 465 SSL).
3. Formas de pago:
   - **Transferencia por WhatsApp** (activa): el cliente escribe su RUT y le abrimos WhatsApp a tu número con el
     pedido, el monto, su correo y su RUT. Tú le mandas los datos, validas el depósito y lo apruebas en **Pagos**
     (puedes buscar por RUT o correo).
   - **Mercado Pago**: pega el *Access token* de producción y la *clave secreta de Webhooks* en Ajustes → Mercado Pago,
     y copia la dirección del aviso (webhook) que aparece ahí en tu aplicación de Mercado Pago (evento *Pagos*).
     Los pagos se confirman solos de tres formas: el aviso de Mercado Pago, cuando el cliente vuelve al sitio (la
     página revisa el pago durante 2 minutos) y cada vez que se abre el panel o la cuenta del cliente (revisa los
     pedidos que pasaron por Mercado Pago y siguen pendientes). Nunca se confía en el aviso: siempre se le pregunta
     a Mercado Pago con tu token (monto, moneda y pedido).
   - **Webpay (Transbank)**: listo para activar cuando tengas las credenciales.
     Para probar Webpay usa el ambiente *Integración* con el código 597055555532 y la llave de prueba de Transbank.
   - En **Pagos**, *Aprobar* pregunta cómo pagó el cliente (si pasó por Mercado Pago, primero se busca el pago allá),
     *Buscar en Mercado Pago* revisa un pedido al instante y *Forma de pago* corrige un pedido ya pagado.
     Un pedido aprobado a mano como transferencia que en realidad se pagó con Mercado Pago se corrige solo.
4. **Verificación en dos pasos** (Ajustes, abajo): además de la clave, el panel pide un código que llega a tu correo.
   Al activarla te da 8 códigos de respaldo: guárdalos por si algún día no llega el correo.
5. El **modo prueba** activa calendarios sin cobrar: úsalo solo para probar y déjalo apagado al vender.

## Códigos de descuento y cortesía

En el panel → **Códigos**: crea códigos por porcentaje, por monto o de cortesía (gratis), con planes, máximo de usos
y fecha de vencimiento. El cliente lo escribe en el paso 4; si es de cortesía, su calendario queda habilitado sin pagar.

## Segundo calendario: 15% de descuento

Un cliente que ya pagó un calendario tiene un descuento automático en los siguientes (15% por defecto; se cambia en
Ajustes → Precios, y 0 lo desactiva). Ese descuento no se suma con códigos de descuento ni de referidos; los códigos
de cortesía (gratis) sí sirven. Si crea el segundo antes de pagar el primero, el descuento aparece apenas paga el
primero. Las cortesías y los calendarios gratis por código no cuentan como compra.

## Referidos (promotores)

En el panel → **Referidos**: crea un código para cada promotor (nombre, contacto y descuento; por defecto 10%).
Quien compra con ese código recibe el descuento y ahí ves cuántas personas compraron con cada uno, cuánto vendieron y
cuántas ventas faltan por premiar. El botón **Enlace** copia un enlace (`?ref=CODIGO`) que el promotor puede
compartir: quien entra por él ya lleva el código puesto en el paso 4. En **Ventas** está el detalle de cada compra y
el botón para marcar su incentivo como entregado (el contador "Por premiar" vuelve a cero).

## Clave olvidada (clientes)

En "¿Olvidaste tu clave?" el cliente escribe su correo y le llega un **código de 6 números** (y un botón) para crear
una clave nueva él mismo, sin pasar por ti. Vale 2 horas y sirve una vez; 5 códigos incorrectos bloquean 15 minutos y
llegan como máximo 4 correos por hora a una misma cuenta. Este correo se envía aunque los correos estén desactivados
en Ajustes (necesita la clave del correo guardada). Desde **Clientes → Enlace de clave** puedes seguir generando un
enlace a mano si alguien te lo pide.

## Dirección del sitio

El sitio está en **https://calendarioadviento.cl/** (fijado en `SITE_URL`, dentro de `lib/config.php`). Esa dirección
se usa en los enlaces de los correos y en la vuelta desde Mercado Pago / Webpay. Si algún día cambias de dominio,
cámbiala ahí (o déjala vacía y el sitio usará la dirección desde donde entras al panel). El ejemplo de enlace de la
página principal (`calendarioadviento.cl/para/graci-ver`) está en `index.html`.

## Cómo compra un cliente

Son 4 pasos: **1** crea su cuenta, **2** dice para quién es, **3** elige el enlace y **4** elige el plan y paga.
El calendario se crea recién en el paso 4 y queda bloqueado hasta que el pago se confirma (Webpay y Mercado Pago al
instante, transferencia cuando la apruebas en **Pagos**). Ahí se habilita todo: cargar regalos, mensajes y fotos,
elegir la **paleta de colores** (5 paletas) y dejarlo **público o privado con clave** (por defecto es público).

## Precios y modo gratis

En el panel, **Precios** tiene lo que cuesta cada plan, el descuento desde el segundo calendario y el **modo gratis**:
por tiempo limitado todos los planes bajan a $0 (es un regalo) hasta la fecha que elijas, incluida completa (hasta las
23:59, hora de Chile).

- Para encenderlo, los **correos tienen que estar activos** (Ajustes → Correos): cada cliente verifica su correo con un
  código de 6 números antes de activar su calendario gratis. También deja su celular, que no se verifica.
- **Calendarios gratis por cuenta** (por defecto 1): los siguientes de esa cuenta tienen el precio normal. 0 = sin límite.
- Mientras está encendido, la página principal lo cuenta como un regalo: aviso arriba del título ("Nuestro regalo de
  Navidad · Gratis hasta el …"), precios tachados con "Gratis", preguntas frecuentes y llamado final ajustados. El último
  paso de la compra dice "Es un regalo" y crea el calendario activo al instante.
- Al terminar la fecha (o al apagarlo) vuelven solos los precios normales: los calendarios que se activaron gratis
  siguen activos, y los que quedaron creados sin activar pasan al precio normal.
- En **Resumen** aparecen como "Gratis (modo gratis)" y no cuentan como ventas ni ingresos.

## Cookies y política de privacidad

Al entrar, la página muestra un aviso de cookies con **Aceptar** y **Rechazar** (mismo tamaño). Solo si la persona
acepta se guarda la cookie `adv_vid` (un código al azar que crea el servidor) y se anota su visita; si rechaza, no se
anota nada. Cualquiera puede cambiar su elección con el enlace **Cookies** del pie de página. La política está en
`privacidad.html` (enlace en el pie y en el registro) y toma el correo de contacto de **Ajustes**.
El texto de la política lo redactamos nosotros: conviene que lo revise un abogado antes de lanzar.

## Visitas (estadísticas propias)

En el panel, **Visitas** muestra (7, 30 o 90 días): cuántas personas entran, visitantes por día, **hasta dónde llegan**
en la página principal (cada sección y cuánto bajan), **qué planes miran, eligen y compran**, el **recorrido de compra**
paso a paso (dónde se quedan), de dónde llegan (Instagram, Google, WhatsApp, campañas con `utm_source`), desde qué
equipo, qué preguntas abren y qué botones tocan. Todo queda en tu propio servidor, sin Google Analytics ni terceros.
Solo cuenta a quienes aceptan las cookies; las ventas y los registros sí aparecen siempre. Tu navegación con la sesión
del panel abierta no se cuenta.

- Cuando alguien crea su cuenta o ingresa, su navegador queda **asociado a su cuenta**: en **Clientes → Recorrido** ves
  todo lo que hizo, también antes de registrarse.
- Las visitas se guardan en la tabla `adv_events`, que el sitio crea solo. Si tu usuario de MySQL no tiene permiso para
  crear tablas, el panel lo avisa: importa `base-de-datos/estadisticas.sql` en phpMyAdmin (mientras tanto se guardan en
  `data/stats/` y se pasan solas a la tabla). Se borran a los 13 meses.

## Celular y ventas por recuperar

Al crear su cuenta, el cliente deja su **celular** (las cuentas que ya existían lo dan una vez antes de su próxima
compra, y lo pueden cambiar en **Mi cuenta**). En **Por recuperar** están quienes crearon su cuenta y todavía no
compran, con hasta qué paso llegaron y su última visita. Eliges un código de descuento, ajustas el mensaje una vez y
cada fila tiene **WhatsApp** y **Correo** con el mensaje ya armado con su nombre y el código. Marca **contactado**
para no escribirle dos veces.

## Fluidez en todos los equipos

- Los brillos de las luces, el destello de las ventanas y el candado ahora se animan con la tarjeta de video
  (opacidad y movimiento), sin redibujar la página en cada cuadro.
- Todo lo que se repite (destellos, luces, ventanitas que flotan) se **pausa cuando su sección no está en pantalla**.
- El calendario en miniatura, su brillo y el texto de la portada se mueven sin recalcular toda la portada.
- En equipos con poca memoria o con ahorro de datos, y en los que al cargar no alcanzan a dibujar fluido, el sitio
  pasa solo a un **modo liviano**: menos nieve, sin el fondo que se mueve y sin el vidrio esmerilado del menú. En los
  demás equipos todo se ve igual que antes.
- Las fuentes se precargan, así el texto aparece de una vez y no salta.

## Idioma

El sitio, el panel del cliente y los calendarios se pueden ver en **español o inglés** (botón ES · EN). La primera vez
se elige según el idioma del teléfono. Lo que escribe cada cliente no se traduce. Los correos llegan en el idioma de su
cuenta. El panel de administración queda en español.

## Al subir esta versión

- Sube todo `dist/` como siempre (sin reemplazar `data/` ni `uploads/`). Esta versión trae el **modo gratis** (panel →
  Precios): no hay archivos nuevos ni cambios en la base de datos. Para encenderlo, primero activa los correos en Ajustes.
- Versión anterior: archivos nuevos `privacidad.html`, `js/consent.js`, `js/privacidad.js` y `lib/stats.php`.
- Entra al panel → **Visitas**: si aparece el aviso "Las visitas se están guardando en archivos", importa
  `base-de-datos/estadisticas.sql` en phpMyAdmin.
- Revisa en **Ajustes** que el correo de contacto esté puesto: es el que muestra la política de privacidad.
- `lib/db.php` vuelve a tener los datos de la base de datos (en la versión anterior quedó vacío por error, así que el
  sitio seguía guardando en `data/`). Al subir esta versión, la primera visita copia todo lo de `data/` a MySQL
  (clientes, calendarios, pedidos y códigos); los archivos de `data/` quedan como respaldo.
- Después de subir, revisa en Ajustes → Mercado Pago que la dirección del aviso sea
  `https://calendarioadviento.cl/api.php?a=mp_webhook&source_news=webhooks`; si en Mercado Pago tenías otra, cámbiala.
- `marca.html` ahora solo redirige a `marca.php`, que pide la sesión del panel: así el manual de marca queda privado.

## Seguridad

- Base de datos con consultas preparadas (PDO, sin emulación) en todas las operaciones: no hay inyección SQL.
  El usuario de la base de datos solo puede leer y escribir filas (no puede borrar ni cambiar tablas).
- Claves cifradas con bcrypt. Clientes: mínimo 8 caracteres con letras y números. Administrador: mínimo 12.
- 5 claves incorrectas seguidas bloquean esa cuenta 15 minutos; además hay un límite de intentos por conexión.
- Sesiones en cookies `HttpOnly` y `Secure`; la del panel dura 8 horas y es `SameSite=Strict`.
  Cerrar sesión o cambiar la clave cierra las sesiones abiertas en otros equipos.
- Todo pedido que modifica datos debe venir del propio sitio (protección CSRF).
- Verificación en dos pasos opcional para el panel, con códigos de respaldo de un solo uso.
- Las cuentas nuevas se verifican por correo (con los correos activos).
- Los calendarios privados piden su clave en el servidor: sin la clave no se entrega nada del calendario.
- Los enlaces de los correos usan la dirección que el panel aprendió (o `SITE_URL` si la fijas), no la que llega en
  cada visita, para que nadie pueda falsificar los enlaces de recuperación de clave.
- Los avisos de Mercado Pago se verifican con su firma (clave secreta de Webhooks) y, de todos modos, cada pago se
  confirma consultando a Mercado Pago con tu token.
- El sitio fuerza HTTPS.

## El calendario de la versión anterior

Si ya tenías regalos cargados, se trasladan solos a un calendario de cortesía del administrador con el enlace
`para/amor`. Lo ves y editas en **Mis calendarios** (desde el panel), y puedes cambiar su enlace.

## Probar otra fecha

En `lib/config.php` cambia `DEV_TODAY` (por ejemplo `'2026-12-10'`) para ver todo como si fuera ese día.
Déjalo en `''` en producción. La **vista previa** de cada calendario muestra todas las ventanas solo a su dueño.

## Estructura de `dist/`

- `index.html`: página de venta · `cuenta.html`: panel del cliente · `admin.html`: administración
- `privacidad.html`: política de privacidad y cookies · `js/consent.js`: aviso de cookies y estadísticas
- `calendario.php` + `lib/calendario.html`: el calendario que ve cada persona (`para/nombre`)
- `api.php`: todas las acciones; nunca entrega el contenido de una ventana antes de su fecha
- `lib/`: configuración, datos, pagos y muestra (protegido; no se puede abrir desde el navegador)
- `css/brand.css`: colores, tipografías y radios (única fuente de la marca)
- `fonts/`: Fraunces y Nunito alojadas en el sitio (el dominio no permite Google Fonts)
- `data/`, `uploads/`: se llenan solas; protegidas con `.htaccess`

## Marca

- Paleta: Rosa Navidad `#FF2E88`, Frambuesa `#8E0F43`, Rosado palo `#F7CFD8`, Blanco `#FFFFFF` y Dorado `#F2C14E` (solo para luz).
- Tipografías: Fraunces (títulos y números) y Nunito (todo lo demás). Sin cursivas ni manuscritas.
