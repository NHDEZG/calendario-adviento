<p align="center">
  <img src="docs/img/banner.png" alt="Calendario de adviento hecho por ti" width="100%">
</p>

<h1 align="center">Calendario de Adviento</h1>

<p align="center">
  Una plataforma para regalar calendarios de adviento digitales: una sorpresa en cada ventana,<br>
  un enlace con el nombre de quien lo recibe y una ventana nueva cada día de diciembre.
</p>

<p align="center">
  <a href="https://calendarioadviento.cl"><img alt="Sitio: calendarioadviento.cl" src="https://img.shields.io/badge/sitio-calendarioadviento.cl-FF2E88?style=flat-square"></a>
  <img alt="PHP 7.4+" src="https://img.shields.io/badge/PHP-7.4%2B-8E0F43?style=flat-square&logo=php&logoColor=white">
  <img alt="MySQL o archivos" src="https://img.shields.io/badge/MySQL-o%20archivos-8E0F43?style=flat-square&logo=mysql&logoColor=white">
  <img alt="JavaScript sin frameworks" src="https://img.shields.io/badge/JavaScript-sin%20frameworks-8E0F43?style=flat-square&logo=javascript&logoColor=white">
  <a href="LICENCIA.md"><img alt="Licencia: PolyForm Noncommercial" src="https://img.shields.io/badge/licencia-uso%20no%20comercial-F7CFD8?style=flat-square&labelColor=8E0F43"></a>
  <a href="#documentado-por-claude"><img alt="Documentado por Claude" src="https://img.shields.io/badge/documentado%20por-Claude-D97757?style=flat-square&logo=claude&logoColor=white"></a>
</p>

<p align="center">
  <a href="https://calendarioadviento.cl"><b>Ver el sitio</b></a> ·
  <a href="https://calendarioadviento.cl/para/demo"><b>Abrir la muestra</b></a> ·
  <a href="docs/MANUAL.md">Manual de operación</a> ·
  <a href="LICENCIA.md">Licencia</a>
</p>

---

## Qué es

**Calendario de Adviento** es un servicio para regalar diciembre, una ventana a la vez. Quien regala arma un calendario
de 7, 14 o 24 días, carga en cada ventana un regalo, un mensaje, una pista y una foto, y comparte un enlace como
`calendarioadviento.cl/para/su-nombre`. Quien lo recibe abre una ventana nueva cada día a medianoche (hora de Chile),
y lo puede revivir hasta junio.

Es un producto real y en uso, de [Analize Group SpA](https://calendarioadviento.cl/licencia.html): el servicio puede ser
gratuito o de pago según lo defina su administración. Este repositorio es su código fuente, publicado como portafolio.

<p align="center">
  <img src="docs/img/inicio.png" alt="Página principal" width="100%">
</p>

## Capturas

<table>
  <tr>
    <td width="50%"><img src="docs/img/calendario-portada.png" alt="Portada del regalo, con su cinta"><br><sub><b>El regalo.</b> Quien lo recibe primero ve una portada con cinta y la abre con un toque o arrastrándola.</sub></td>
    <td width="50%"><img src="docs/img/calendario-abierto.png" alt="El calendario abierto, con sus 24 ventanas"><br><sub><b>El calendario.</b> Ventanas en 3D con diseño propio; las de días futuros muestran candado, cuenta regresiva y pista.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/img/planes.png" alt="Planes de 7, 14 y 24 días"><br><sub><b>Los planes.</b> Todos terminan en Nochebuena; los precios y el modo gratis vienen del panel.</sub></td>
    <td width="50%"><img src="docs/img/panel-precios.png" alt="Panel de administración: precios y modo gratis"><br><sub><b>El panel.</b> Precios, modo gratis por tiempo limitado, pagos, clientes, visitas y ventas por recuperar.</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/img/inicio-movil.png" alt="Página principal en el celular" width="31%">&nbsp;
  <img src="docs/img/calendario-portada-movil.png" alt="Portada del regalo en el celular" width="31%">&nbsp;
  <img src="docs/img/calendario-abierto-movil.png" alt="Calendario abierto en el celular" width="31%">
  <br><sub>Pensado primero para el celular: así se abre casi siempre un regalo.</sub>
</p>

<details>
<summary>Ver la página principal completa</summary>
<p align="center"><img src="docs/img/pagina-completa.jpg" alt="Página principal completa" width="720"></p>
</details>

## Qué hace

**Para quien regala**
- Compra en 4 pasos: cuenta (con verificación del correo), para quién es, su enlace y el plan.
- Editor del calendario: regalo, mensaje, pista y foto por ventana (las fotos se comprimen en el navegador), cinco
  paletas de color, portada propia y la opción de dejarlo privado con clave.
- Vista previa, enlace listo para WhatsApp y aviso de qué ventanas ya se abrieron.

**Para quien lo recibe**
- Un calendario con portada de regalo, ventanas en 3D que se abren a medianoche y un modo "revivir" hasta junio.
- El contenido de las ventanas que aún no tocan **nunca sale del servidor**: no hay forma de espiarlo.

**Para quien administra**
- Panel con ventas, pagos, clientes, calendarios, visitas (estadísticas propias, sin Google Analytics) y
  *Por recuperar* (quienes se registraron y no compraron, con mensaje listo para WhatsApp o correo).
- Precios, **modo gratis por tiempo limitado**, códigos de descuento y de cortesía, referidos y descuento automático
  desde el segundo calendario.
- Pagos con Mercado Pago (Checkout Pro y webhooks), transferencia aprobada a mano y Webpay listo para activar.

## Cómo está hecho

Sin frameworks ni dependencias: se sube la carpeta `dist/` a un hosting compartido con PHP y funciona.

| Parte | Cómo |
| --- | --- |
| Servidor | PHP 7.4+ puro: una API JSON (`api.php`) y la lógica en `lib/` |
| Datos | MySQL con PDO y consultas preparadas; si no hay base de datos, guarda en archivos (`data/`) y los importa solo |
| Interfaz | HTML, CSS y JavaScript sin frameworks ni compilación; ventanas en 3D con CSS |
| Seguridad | CSP estricta (sin scripts en línea), cabecera anti-CSRF, claves con bcrypt, verificación en dos pasos del panel, límites de intentos |
| Correos | SMTP propio, con plantillas de la marca en español e inglés |
| Idiomas | Español e inglés con un diccionario propio (`js/i18n.js`) |
| Privacidad | Aviso de cookies con *Aceptar* y *Rechazar*; las estadísticas solo cuentan a quien acepta |
| Fluidez | Las animaciones se pausan fuera de pantalla y hay un modo liviano automático para equipos lentos |

```mermaid
flowchart LR
  A["index.html<br>página de venta"] --> API
  B["cuenta.html<br>compra y editor"] --> API
  C["admin.html<br>panel"] --> API
  D["/para/su-nombre<br>calendario.php"] --> API
  API["api.php<br>API JSON"] --> L["lib/<br>core · store · pay · mail · stats"]
  L --> DB[("MySQL<br>o data/")]
  MP["Mercado Pago"] -- webhook --> API
  L -- SMTP --> M["correos"]
```

## Estructura

```
dist/                     el sitio, tal cual se sube al hosting
├── index.html            página de venta
├── cuenta.html           cuenta del cliente: compra en 4 pasos y editor
├── admin.html            panel de administración
├── calendario.php        el calendario que abre quien lo recibe (/para/su-nombre)
├── privacidad.html       política de privacidad y cookies
├── licencia.html         términos del servicio y licencia del código
├── api.php               toda la API
├── lib/                  lógica del servidor (bloqueada para el navegador)
├── js/  css/  fonts/
base-de-datos/            esquema MySQL
docs/                     manual de operación e imágenes de este README
tools/                    servidor local de desarrollo y versionado de CSS/JS
```

## Probarlo en tu computador

Necesitas PHP 7.4 o superior (no hace falta MySQL para probar).

```bash
cp dist/lib/config.example.php dist/lib/config.php   # tus datos de administrador
cp dist/lib/db.example.php dist/lib/db.php           # con DB_NAME vacío guarda en archivos
php -S localhost:8080 -t dist tools/dev-router.php
```

Abre `http://localhost:8080`. El servidor local imita las reglas del hosting (enlaces `/para/...`, carpetas
bloqueadas y la CSP estricta). Para entrar al panel, sigue las instrucciones de `config.example.php`.
Cómo publicarlo, conectar MySQL, Mercado Pago y los correos está en el [manual de operación](docs/MANUAL.md).

> Después de cambiar CSS o JS, corre `python tools/stamp_assets.py dist`: el hosting guarda esos archivos en caché por
> un año y así cada página pide la versión nueva.

## Licencia

**El código es libre para usar y estudiar, pero no para comercializarlo.** Se publica bajo la licencia
[PolyForm Noncommercial 1.0.0](LICENSE) ([resumen en español](LICENCIA.md)):

- **Puedes** leerlo, estudiarlo, usarlo en proyectos personales, de investigación o en la educación, y compartir cambios
  sin fines comerciales.
- **No puedes** venderlo, ofrecerlo como servicio pagado ni usarlo en un negocio sin autorización escrita de
  Analize Group SpA.

El nombre y la marca *Calendario de Adviento*, el dominio `calendarioadviento.cl` y la marca *analize* no se licencian.
Las tipografías Fraunces y Nunito usan la [SIL Open Font License 1.1](dist/fonts/OFL.txt).

`Required Notice: Copyright 2026 Analize Group SpA (https://calendarioadviento.cl)`

## Documentado por Claude

El código de este proyecto está **documentado por [Claude](https://www.anthropic.com/claude)**, el asistente de IA de
Anthropic: los comentarios del código, este README, el [manual de operación](docs/MANUAL.md) y los textos de ayuda del
panel fueron escritos con Claude.

---

<p align="center">
  <sub>Desarrollado por <b>analize</b> · un servicio de Analize Group SpA · Chile</sub>
</p>
