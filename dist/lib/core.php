<?php
/* Calendario de Adviento — núcleo: datos, fechas, sesiones · desarrollado por analize */
if (!defined('ADV')) { http_response_code(404); exit; }

require __DIR__ . '/config.php';
require __DIR__ . '/mail.php';
require __DIR__ . '/store.php';

/* Planes: siempre terminan el 24 de diciembre (Nochebuena) */
const PLANS = array(
    7 => array('days' => 7, 'first' => 18, 'name' => 'Semana de Navidad', 'range' => 'del 18 al 24 de diciembre'),
    14 => array('days' => 14, 'first' => 11, 'name' => 'Cuenta regresiva', 'range' => 'del 11 al 24 de diciembre'),
    24 => array('days' => 24, 'first' => 1, 'name' => 'Adviento completo', 'range' => 'del 1 al 24 de diciembre'),
);
const SESSION_SECONDS = 1209600; // 14 días (clientes)
const ADMIN_SESSION_SECONDS = 28800; // 8 horas (administrador)
const LOGIN_MAX_FAILS = 5;        // claves incorrectas seguidas antes de bloquear la cuenta
const LOGIN_LOCK_SECONDS = 900;   // bloqueo de 15 minutos
const ADMIN_MIN_PASS = 12;        // largo mínimo de la clave del administrador
const USER_MIN_PASS = 8;          // largo mínimo de la clave de los clientes
// Huella de una clave cualquiera: se compara cuando el usuario no existe, para que la respuesta
// tarde lo mismo y no se pueda adivinar qué cuentas existen.
const DUMMY_HASH = '$2y$10$5bvo2TkeLrUcEzXcl5OxhuciISWXFCqdPo8MxiRa87Y1Zs4KnApz.';
const WEAK_WORDS = array(
    'password', 'contrasena', 'contraseña', 'clave', 'qwerty', 'asdf', 'abc', 'abcd', 'admin', 'administrador',
    'adviento', 'navidad', 'calendario', 'amor', 'teamo', 'hola', 'chile', 'analize', 'usuario', 'user',
);
const MAX_PHOTO_BYTES = 10485760; // 10 MB
// Paletas de color que el cliente puede elegir para su calendario (los colores están en js/decor.js).
const THEME_IDS = array('rosa', 'rojo', 'bosque', 'noche', 'lavanda');
const MAX_OPEN_ORDERS = 8;        // calendarios sin pagar por cliente
const RESERVED_SLUGS = array(
    'demo', 'admin', 'api', 'para', 'cuenta', 'marca', 'www', 'app', 'calendario', 'calendarios', 'analize',
    'soporte', 'ayuda', 'login', 'pago', 'pagos', 'uploads', 'data', 'lib', 'css', 'js', 'fonts', 'prueba', 'test',
);

error_reporting(E_ALL);
ini_set('display_errors', '0');

$advDataDir = getenv('ADVIENTO_DATA_DIR');
define('ROOT_DIR', dirname(__DIR__));
define('DATA_DIR', $advDataDir ? rtrim($advDataDir, '/\\') : ROOT_DIR . '/data');
define('UPLOAD_DIR', ROOT_DIR . '/uploads');

/* ------------------------------------------------------------------ */
/* Respuestas                                                          */
/* ------------------------------------------------------------------ */
function respond($status, $body, $headers = array())
{
    http_response_code($status);
    foreach ($headers as $h) header($h, false);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail($status, $message, $code = '')
{
    $body = array('error' => $message);
    if ($code !== '') $body['code'] = $code;
    respond($status, $body);
}

/* ------------------------------------------------------------------ */
/* Almacenamiento: base de datos MySQL (lib/store.php) si lib/db.php    */
/* tiene los datos de conexión; si no, archivos .php con JSON en data/  */
/* (no se pueden leer desde la web).                                    */
/* ------------------------------------------------------------------ */
function ensure_dirs()
{
    $dirs = array(DATA_DIR, DATA_DIR . '/cal', UPLOAD_DIR);
    foreach ($dirs as $dir) {
        if (!is_dir($dir) && !@mkdir($dir, 0755, true)) fail(500, 'No se pudo crear la carpeta ' . basename($dir) . ' (revisa permisos)');
        if (!is_file($dir . '/index.html')) @file_put_contents($dir . '/index.html', '');
    }
    $deny = "# Nadie puede leer esta carpeta desde el navegador\n"
        . "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n"
        . "<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n";
    if (!is_file(DATA_DIR . '/.htaccess')) @file_put_contents(DATA_DIR . '/.htaccess', $deny);
}

function db_file($name)
{
    return DATA_DIR . '/' . $name . '.php';
}

function db_read($name, $fallback)
{
    if (store_on() && store_handles($name)) return store_read($name, $fallback);
    return db_read_file($name, $fallback);
}

function db_read_file($name, $fallback)
{
    $file = db_file($name);
    if (!is_file($file)) return $fallback;
    $raw = (string) @file_get_contents($file);
    $pos = strpos($raw, "\n");
    $value = json_decode($pos === false ? '' : substr($raw, $pos + 1), true);
    return is_array($value) ? $value : $fallback;
}

function db_write($name, $value)
{
    if (store_on() && store_handles($name)) {
        store_write($name, $value);
        return;
    }
    $file = db_file($name);
    $body = "<?php http_response_code(404); exit; ?>\n"
        . json_encode($value, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $tmp = $file . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (@file_put_contents($tmp, $body, LOCK_EX) === false) fail(500, 'No se pudieron guardar los datos (revisa permisos de la carpeta data)');
    if (!@rename($tmp, $file)) {
        @unlink($tmp);
        if (@file_put_contents($file, $body, LOCK_EX) === false) fail(500, 'No se pudieron guardar los datos');
    }
}

function &adv_cache()
{
    static $cache = array();
    return $cache;
}

function db_get($name, $fallback)
{
    $c = &adv_cache();
    if (!array_key_exists($name, $c)) $c[$name] = db_read($name, $fallback);
    return $c[$name];
}

function db_put($name, $value)
{
    db_write($name, $value);
    $c = &adv_cache();
    $c[$name] = $value;
}

function db_remove($name)
{
    if (store_on() && store_handles($name)) store_remove($name);
    $file = db_file($name);
    if (is_file($file)) @unlink($file);
    $c = &adv_cache();
    unset($c[$name]);
}

/** Una escritura a la vez: se toma al inicio de cada acción que guarda. */
function db_lock()
{
    static $h = null;
    if ($h !== null) return;
    $h = @fopen(DATA_DIR . '/.lock', 'c');
    if ($h) flock($h, LOCK_EX);
    else $h = false;
}

/* ------------------------------------------------------------------ */
/* Configuración interna y ajustes del negocio                         */
/* ------------------------------------------------------------------ */
function config()
{
    $c = db_get('config', array());
    if (empty($c['secret'])) {
        $c['secret'] = bin2hex(random_bytes(32));
        db_put('config', $c);
    }
    return $c;
}

function config_save($c)
{
    db_put('config', $c);
}

function settings_defaults()
{
    return array(
        'season' => 0, // 0 = automático
        'salesOpen' => true,
        'prices' => array(7 => 14990, 14 => 27990, 24 => 29990),
        // Descuento (%) desde el segundo calendario de un mismo cliente. No se suma con códigos de descuento. 0 = sin descuento.
        'repeatDiscount' => 15,
        'payTest' => false,
        'mp' => array('enabled' => false, 'token' => '', 'secret' => ''),
        // Transbank Webpay Plus: listo para activar cuando tengas el código de comercio y la llave.
        'tbk' => array('enabled' => false, 'env' => 'integracion', 'commerce' => '', 'key' => ''),
        // Transferencia: el cliente escribe por WhatsApp y el administrador le manda los datos y aprueba el pago.
        'transfer' => array('enabled' => true, 'whatsapp' => TRANSFER_WHATSAPP, 'bank' => '', 'type' => '', 'number' => '', 'holder' => '', 'rut' => '', 'email' => ''),
        'mail' => array('enabled' => false, 'from' => MAIL_FROM, 'fromName' => 'Calendario de Adviento', 'notify' => '',
            'host' => SMTP_HOST, 'port' => SMTP_PORT, 'secure' => 'ssl', 'user' => MAIL_FROM, 'pass' => ''),
        'contact' => array('email' => '', 'whatsapp' => ''),
        // Dirección del sitio que aprendió el panel (ver base_url). Vacía hasta que el administrador entra.
        'siteUrl' => '',
        // Ventas por recuperar: código de descuento y mensaje para quienes se registraron y no compraron.
        'recover' => array('code' => '', 'text' => ''),
        // Modo gratis: por tiempo limitado todos los planes cuestan $0 (es un regalo). Hasta "until" incluido (hora de Chile).
        // Para activarlo gratis se pide verificar el correo con un código y dejar un celular (que no se verifica).
        // perUser: calendarios gratis por cuenta (0 = sin límite).
        'free' => array('on' => false, 'until' => '', 'perUser' => 1),
    );
}

function settings()
{
    $raw = db_get('settings', array());
    $out = settings_defaults();
    foreach ($out as $k => $v) {
        if (!array_key_exists($k, $raw)) continue;
        if (is_array($v)) {
            if (!is_array($raw[$k])) continue;
            foreach ($v as $kk => $vv) {
                if (array_key_exists($kk, $raw[$k])) $out[$k][$kk] = $raw[$k][$kk];
            }
        } else {
            $out[$k] = $raw[$k];
        }
    }
    return $out;
}

function settings_save($s)
{
    db_put('settings', $s);
}

function price_of($plan)
{
    $p = settings()['prices'];
    return isset($p[$plan]) ? max(0, (int) $p[$plan]) : 0;
}

/* ---------------- Modo gratis (por tiempo limitado) ---------------- */
function free_conf()
{
    $f = settings()['free'];
    $until = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $f['until']) ? (string) $f['until'] : '';
    return array('on' => !empty($f['on']), 'until' => $until, 'perUser' => max(0, (int) $f['perUser']));
}

/** ¿Está corriendo ahora? Activado y con fecha de término desde hoy (la fecha de término cuenta completa). */
function free_active()
{
    $f = free_conf();
    return $f['on'] && $f['until'] !== '' && today_iso() <= $f['until'];
}

/** Calendarios que esta cuenta ya activó gratis (sin contar el pedido indicado). */
function free_used($userId, $exceptOrderId = '')
{
    $n = 0;
    foreach (orders()['list'] as $o) {
        if ($o['userId'] === $userId && $o['id'] !== $exceptOrderId && $o['status'] === 'paid' && $o['method'] === 'gratis') $n++;
    }
    return $n;
}

/** ¿Este cliente puede tener gratis un calendario más? */
function free_for($userId, $exceptOrderId = '')
{
    if ($userId === '' || $userId === 'admin' || !free_active()) return false;
    $max = free_conf()['perUser'];
    return $max === 0 || free_used($userId, $exceptOrderId) < $max;
}

/** Lo que falta para activarlo gratis: null si nada, o array(mensaje, código). */
function free_problem($u)
{
    if (!mail_ready()) return array('Por ahora no podemos verificar correos. Escríbenos y te ayudamos a activarlo.', 'mail');
    if (!email_confirmed($u)) return array('Verifica tu correo para activar tu calendario gratis.', 'confirm');
    if (trim(isset($u['phone']) ? (string) $u['phone'] : '') === '') return array('Revisa tu número de celular (por ejemplo +56 9 1234 5678)', 'phone');
    return null;
}

/** Lo que ve la página: si está corriendo, hasta cuándo y cuántos por cuenta. */
function free_public()
{
    $f = free_conf();
    return array('on' => free_active(), 'until' => $f['until'], 'perUser' => $f['perUser']);
}

function valid_plan($v)
{
    $v = (int) $v;
    return isset(PLANS[$v]) ? $v : 0;
}

function plan_days($plan)
{
    return range(PLANS[$plan]['first'], 24);
}

/* ------------------------------------------------------------------ */
/* Fechas (hora de Chile)                                              */
/* ------------------------------------------------------------------ */
function tz()
{
    static $tz = null;
    if ($tz === null) $tz = new DateTimeZone(CAL_TZ);
    return $tz;
}

function fake_today()
{
    $v = DEV_TODAY !== '' ? DEV_TODAY : (string) getenv('ADVIENTO_TODAY');
    return preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : '';
}

function now_dt()
{
    $real = new DateTime('now', tz());
    $fake = fake_today();
    return $fake !== '' ? new DateTime($fake . ' ' . $real->format('H:i:s'), tz()) : $real;
}

function now_ms()
{
    if (fake_today() !== '') return now_dt()->getTimestamp() * 1000;
    return (int) round(microtime(true) * 1000);
}

function now_iso()
{
    return gmdate('c', (int) floor(now_ms() / 1000));
}

function today_iso()
{
    return now_dt()->format('Y-m-d');
}

function iso_ms($iso)
{
    $t = $iso ? strtotime((string) $iso) : false;
    return $t ? $t * 1000 : 0;
}

function season_now()
{
    $s = (int) settings()['season'];
    if ($s >= 2020 && $s <= 2100) return $s;
    $n = now_dt();
    $y = (int) $n->format('Y');
    return ((int) $n->format('n') === 12 && (int) $n->format('j') > 25) ? $y + 1 : $y;
}

function unlock_iso($year, $day)
{
    return sprintf('%04d-12-%02d', $year, $day);
}

function unlock_at($year, $day)
{
    $d = new DateTime(unlock_iso($year, $day) . ' 00:00:00', tz());
    return $d->getTimestamp() * 1000;
}

function is_unlocked($year, $day)
{
    return today_iso() >= unlock_iso($year, $day);
}

/** Los regalos se pueden revivir hasta 6 meses después de Navidad. */
function expires_at($season)
{
    $d = new DateTime(((int) $season + 1) . '-06-25 00:00:00', tz());
    return $d->getTimestamp() * 1000;
}

function cal_state($e)
{
    if ($e['status'] === 'cancelled') return 'cancelled';
    if ($e['status'] !== 'active') return 'pending';
    if (now_ms() >= expires_at((int) $e['season'])) return 'expired';
    return 'active';
}

/* ------------------------------------------------------------------ */
/* Firmas, sesiones y cookies                                          */
/* ------------------------------------------------------------------ */
function sign($text)
{
    return hash_hmac('sha256', $text, config()['secret']);
}

function b64u($s)
{
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

function token_make($payload)
{
    $p = b64u(json_encode($payload));
    return $p . '.' . sign('tok:' . $p);
}

function token_read($raw)
{
    $parts = explode('.', (string) $raw);
    if (count($parts) !== 2 || $parts[0] === '') return null;
    if (!hash_equals(sign('tok:' . $parts[0]), $parts[1])) return null;
    $p = json_decode((string) base64_decode(strtr($parts[0], '-_', '+/')), true);
    if (!is_array($p) || empty($p['exp']) || (int) $p['exp'] < time()) return null;
    return $p;
}

function is_https()
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off') return true;
    if (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string) $_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https') return true;
    return isset($_SERVER['SERVER_PORT']) && (string) $_SERVER['SERVER_PORT'] === '443';
}

function base_path()
{
    $p = str_replace('\\', '/', dirname(isset($_SERVER['SCRIPT_NAME']) ? (string) $_SERVER['SCRIPT_NAME'] : '/api.php'));
    return rtrim($p, '/') . '/';
}

function host_name()
{
    $h = isset($_SERVER['HTTP_HOST']) ? (string) $_SERVER['HTTP_HOST'] : 'localhost';
    return preg_replace('/[^A-Za-z0-9.:\-\[\]]/', '', $h);
}

/**
 * Dirección pública del sitio: la de lib/config.php si está escrita; si no, la que el panel aprendió
 * cuando entró el administrador; y si aún no entra, la de esta visita.
 */
function base_url()
{
    if (SITE_URL !== '') return rtrim(SITE_URL, '/') . '/';
    $saved = (string) settings()['siteUrl'];
    if ($saved !== '') return $saved;
    return detected_url();
}

function detected_url()
{
    return (is_https() ? 'https' : 'http') . '://' . host_name() . base_path();
}

/**
 * Cada vez que el administrador usa el panel se guarda la dirección real del sitio (con https).
 * Así los correos, Mercado Pago y Webpay siempre vuelven al sitio correcto, aunque cambie de dominio.
 */
function site_url_learn()
{
    if (SITE_URL !== '') return;
    $url = detected_url();
    $local = (bool) preg_match('#^http://(localhost|127\.0\.0\.1)(:\d+)?/#', $url);
    if (!$local && !preg_match('#^https://[A-Za-z0-9.\-]+(:\d+)?/#', $url)) return;
    $s = settings();
    if ($s['siteUrl'] === $url) return;
    $s['siteUrl'] = $url;
    settings_save($s);
}

function cookie_header($name, $value, $maxAge, $sameSite = 'Lax', $httpOnly = true)
{
    return 'Set-Cookie: ' . $name . '=' . $value . '; Path=' . base_path() . '; Max-Age=' . (int) $maxAge
        . ($httpOnly ? '; HttpOnly' : '') . '; SameSite=' . $sameSite . (is_https() ? '; Secure' : '');
}

/** Celular en formato internacional (+56912345678). Acepta el celular chileno sin código de país. '' si no es válido. */
function clean_phone($v)
{
    $raw = trim((string) $v);
    if ($raw === '' || strlen($raw) > 30) return '';
    $digits = preg_replace('/\D/', '', $raw);
    if ($raw[0] !== '+') {
        if (strlen($digits) === 9 && $digits[0] === '9') $digits = '56' . $digits;          // 9 1234 5678
        elseif (!(strlen($digits) === 11 && substr($digits, 0, 3) === '569')) return '';   // 56 9 1234 5678
    }
    if (strlen($digits) < 8 || strlen($digits) > 15) return '';
    if (substr($digits, 0, 2) === '56' && !preg_match('/^56[2-9]\d{8}$/', $digits)) return '';
    return '+' . $digits;
}

function client_ip()
{
    return isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '?';
}

function pass_version($hash)
{
    return substr(hash('sha256', 'pv:' . (string) $hash), 0, 12);
}

/* ------------------------------------------------------------------ */
/* Entradas                                                            */
/* ------------------------------------------------------------------ */
function body_json()
{
    $type = isset($_SERVER['CONTENT_TYPE']) ? (string) $_SERVER['CONTENT_TYPE'] : '';
    if (stripos($type, 'application/json') === false) fail(415, 'Se esperaba JSON');
    $raw = file_get_contents('php://input');
    if ($raw === '' || $raw === false) return array();
    $data = json_decode($raw, true);
    if (!is_array($data)) fail(400, 'JSON inválido');
    return $data;
}

function clip($v, $max)
{
    $s = str_replace("\r\n", "\n", is_scalar($v) ? (string) $v : '');
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s);
    if (function_exists('mb_substr')) $s = mb_substr((string) $s, 0, $max, 'UTF-8');
    else $s = substr((string) $s, 0, $max * 2);
    return trim($s);
}

function one_line($v, $max)
{
    return trim(preg_replace('/\s+/u', ' ', clip($v, $max)));
}

function valid_email($v)
{
    return strlen($v) <= 120 && filter_var($v, FILTER_VALIDATE_EMAIL) !== false;
}

function clean_rut($v)
{
    return strtoupper(preg_replace('/[^0-9kK]/', '', (string) $v));
}

function valid_rut($v)
{
    $c = clean_rut($v);
    $len = strlen($c);
    if ($len < 7 || $len > 9) return false;
    $body = substr($c, 0, -1);
    $dv = substr($c, -1);
    if (!ctype_digit($body)) return false;
    $sum = 0;
    $mul = 2;
    for ($i = strlen($body) - 1; $i >= 0; $i--) {
        $sum += ((int) $body[$i]) * $mul;
        $mul = $mul === 7 ? 2 : $mul + 1;
    }
    $res = 11 - ($sum % 11);
    $expected = $res === 11 ? '0' : ($res === 10 ? 'K' : (string) $res);
    return $expected === $dv;
}

function rut_hash($rut)
{
    return sign('rut:' . clean_rut($rut));
}

function format_rut($v)
{
    $c = clean_rut($v);
    if (strlen($c) < 2) return $c;
    return number_format((int) substr($c, 0, -1), 0, ',', '.') . '-' . substr($c, -1);
}

/**
 * '' si la clave sirve; si no, el motivo.
 * $personal: datos de la persona (correo, RUT) que la clave no puede contener.
 */
function password_problem($pass, $min, $personal = array())
{
    $pass = (string) $pass;
    if (strlen($pass) < $min) return 'La clave debe tener al menos ' . $min . ' caracteres';
    if (strlen($pass) > 72) return 'La clave puede tener hasta 72 caracteres';
    if (!preg_match('/\pL/u', $pass) || !preg_match('/\d/', $pass)) return 'Usa letras y números en tu clave';
    $low = function_exists('mb_strtolower') ? mb_strtolower($pass, 'UTF-8') : strtolower($pass);
    $letters = preg_replace('/[^\pL]+/u', '', $low);
    if (in_array($letters, WEAK_WORDS, true) || preg_match('/^(.)\1+$/u', $letters)) return 'Esa clave es muy fácil de adivinar. Elige otra.';
    foreach ($personal as $p) {
        $p = strtolower(trim((string) $p));
        if (strlen($p) >= 4 && strpos($low, $p) !== false) return 'Tu clave no puede incluir tu correo ni tu RUT';
    }
    return '';
}

/* ---------- Bloqueo por cuenta: 5 claves incorrectas = 15 minutos sin poder entrar ---------- */
function login_key($kind, $ident)
{
    return 'lk:' . substr(sign('lk:' . $kind . ':' . strtolower(trim((string) $ident))), 0, 24);
}

/** Segundos que faltan para poder intentar de nuevo (0 = libre). */
function login_locked($key)
{
    $all = db_get('limits', array());
    $until = isset($all[$key]['lock']) ? (int) $all[$key]['lock'] : 0;
    return $until > time() ? $until - time() : 0;
}

function login_failed($key)
{
    $all = db_get('limits', array());
    $now = time();
    $r = isset($all[$key]) && is_array($all[$key]) && isset($all[$key]['reset']) && $all[$key]['reset'] >= $now
        ? $all[$key] : array('n' => 0, 'reset' => $now + 1800);
    $r['n'] = (int) $r['n'] + 1;
    if ($r['n'] >= LOGIN_MAX_FAILS) {
        $r = array('n' => 0, 'lock' => $now + LOGIN_LOCK_SECONDS, 'reset' => $now + LOGIN_LOCK_SECONDS);
    }
    $all[$key] = $r;
    db_put('limits', $all);
}

function login_ok($key)
{
    $all = db_get('limits', array());
    if (isset($all[$key])) {
        unset($all[$key]);
        db_put('limits', $all);
    }
}

function locked_message($seconds)
{
    $min = max(1, (int) ceil($seconds / 60));
    return 'Por seguridad bloqueamos el acceso a esta cuenta por unos minutos. Intenta de nuevo en ' . $min . ' min.';
}

function rnd_code($len)
{
    $abc = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
    $s = '';
    for ($i = 0; $i < $len; $i++) $s .= $abc[random_int(0, strlen($abc) - 1)];
    return $s;
}

/** Límite de intentos por IP (login, registro, recuperar clave). */
function rate_hit($bucket, $max, $window)
{
    $key = substr(sign('rl:' . $bucket . ':' . client_ip()), 0, 24);
    $all = db_get('limits', array());
    $now = time();
    foreach ($all as $k => $a) {
        if (!isset($a['reset']) || $a['reset'] < $now) unset($all[$k]);
    }
    if (!isset($all[$key])) $all[$key] = array('n' => 0, 'reset' => $now + $window);
    $all[$key]['n']++;
    db_put('limits', $all);
    return $all[$key]['n'] > $max;
}

/** Límite por persona o correo (no por IP): por ejemplo, cuántos correos de recuperar clave recibe una cuenta. */
function limit_hit($ident, $max, $window)
{
    $key = substr(sign('lh:' . $ident), 0, 24);
    $all = db_get('limits', array());
    $now = time();
    if (!isset($all[$key]) || !isset($all[$key]['reset']) || $all[$key]['reset'] < $now) $all[$key] = array('n' => 0, 'reset' => $now + $window);
    $all[$key]['n']++;
    db_put('limits', $all);
    return $all[$key]['n'] > $max;
}

function rate_clear($bucket)
{
    $key = substr(sign('rl:' . $bucket . ':' . client_ip()), 0, 24);
    $all = db_get('limits', array());
    if (isset($all[$key])) {
        unset($all[$key]);
        db_put('limits', $all);
    }
}

/* ------------------------------------------------------------------ */
/* Clientes y administrador                                            */
/* ------------------------------------------------------------------ */
function users()
{
    $u = db_get('users', array());
    return array(
        'list' => isset($u['list']) && is_array($u['list']) ? $u['list'] : array(),
        'emails' => isset($u['emails']) && is_array($u['emails']) ? $u['emails'] : array(),
    );
}

function users_save($u)
{
    db_put('users', $u);
}

function user_get($id)
{
    $u = users();
    return isset($u['list'][$id]) ? $u['list'][$id] : null;
}

/**
 * La sesión vale mientras no cambie la clave (v) ni se cierre la sesión (s):
 * al cerrar sesión se cambia "sv" y todas las sesiones abiertas de esa cuenta dejan de servir.
 */
function current_user()
{
    $t = token_read(isset($_COOKIE['adv_user']) ? $_COOKIE['adv_user'] : '');
    if (!$t || empty($t['u'])) return null;
    $u = user_get((string) $t['u']);
    if (!$u || !hash_equals(pass_version($u['passHash']), (string) (isset($t['v']) ? $t['v'] : ''))) return null;
    if (!hash_equals((string) (isset($u['sv']) ? $u['sv'] : ''), (string) (isset($t['s']) ? $t['s'] : ''))) return null;
    return $u;
}

function user_session_header($u)
{
    $tok = token_make(array('u' => $u['id'], 'v' => pass_version($u['passHash']), 's' => isset($u['sv']) ? (string) $u['sv'] : '', 'exp' => time() + SESSION_SECONDS));
    return cookie_header('adv_user', $tok, SESSION_SECONDS);
}

function public_user($u)
{
    return array('id' => $u['id'], 'name' => $u['name'], 'email' => $u['email'], 'phone' => isset($u['phone']) ? (string) $u['phone'] : '',
        'verified' => user_verified($u), 'emailOk' => email_confirmed($u));
}

/** Las cuentas antiguas (sin el dato) cuentan como verificadas. */
function user_verified($u)
{
    return !isset($u['verified']) || $u['verified'] === true;
}

/** ¿Demostró que el correo es suyo (con un código o recuperando la clave)? Lo pide el modo gratis. */
function email_confirmed($u)
{
    return !empty($u['emailOk']);
}

function verify_hash($userId, $code)
{
    return sign('verify:' . $userId . ':' . $code);
}

/** Crea un código de 6 números, lo envía al correo y devuelve lo que se guarda (solo su huella). */
function verify_issue($u)
{
    $code = sprintf('%06d', random_int(0, 999999));
    send_template('verify', $u['email'], user_lang($u), array('name' => $u['name'], 'code' => $code));
    return array('hash' => verify_hash($u['id'], $code), 'exp' => time() + 900, 'tries' => 0, 'sentAt' => time());
}

function admin_rec()
{
    $c = config();
    return isset($c['admin']) && is_array($c['admin']) ? $c['admin'] : null;
}

/** ¿Este RUT o correo es el del administrador? */
function admin_matches($a, $ident)
{
    $ident = trim((string) $ident);
    if (strpos($ident, '@') !== false) {
        return ADMIN_EMAIL !== '' && hash_equals(strtolower(trim(ADMIN_EMAIL)), strtolower($ident));
    }
    $rut = clean_rut($ident);
    if (!valid_rut($rut)) return false;
    if (ADMIN_RUT !== '') return hash_equals(clean_rut(ADMIN_RUT), $rut);
    return !empty($a['rutHash']) && hash_equals((string) $a['rutHash'], rut_hash($rut));
}

/**
 * Estado de la sesión del administrador:
 * 'full' = puede usar el panel · 'change' = entró con la clave temporal y debe cambiarla · '' = sin sesión.
 */
function admin_state()
{
    static $state = null;
    if ($state !== null) return $state;
    $state = '';
    $t = token_read(isset($_COOKIE['adv_admin']) ? $_COOKIE['adv_admin'] : '');
    $a = admin_rec();
    if (!$t || empty($t['a']) || !$a || empty($a['passHash'])) return $state;
    if (!hash_equals(pass_version($a['passHash']), (string) (isset($t['v']) ? $t['v'] : ''))) return $state;
    if (!hash_equals((string) (isset($a['sid']) ? $a['sid'] : ''), (string) (isset($t['s']) ? $t['s'] : ''))) return $state;
    $state = !empty($a['mustChange']) ? 'change' : 'full';
    return $state;
}

function is_admin()
{
    return admin_state() === 'full';
}

function admin_session_header($a)
{
    $tok = token_make(array('a' => 1, 'v' => pass_version($a['passHash']), 's' => isset($a['sid']) ? (string) $a['sid'] : '', 'exp' => time() + ADMIN_SESSION_SECONDS));
    return cookie_header('adv_admin', $tok, ADMIN_SESSION_SECONDS, 'Strict');
}

function admin_personal()
{
    $out = array();
    if (ADMIN_RUT !== '') $out[] = substr(clean_rut(ADMIN_RUT), 0, -1);
    if (ADMIN_EMAIL !== '') $out[] = strtolower(strstr(ADMIN_EMAIL, '@', true));
    return $out;
}

/**
 * Deja listo el acceso del administrador definido en lib/config.php (RUT, correo y clave temporal).
 * Se aplica una sola vez por cada clave temporal: después de cambiarla, volver a subir el sitio no la reemplaza.
 */
function admin_bootstrap()
{
    if (ADMIN_RUT === '' || ADMIN_TEMP_HASH === '' || !valid_rut(ADMIN_RUT)) return;
    $mark = substr(hash('sha256', 'seed:' . clean_rut(ADMIN_RUT) . ':' . ADMIN_TEMP_HASH), 0, 24);
    $cfg = config();
    if (isset($cfg['adminSeed']) && $cfg['adminSeed'] === $mark) return;
    db_lock();
    $cfg = db_read('config', $cfg);
    if (isset($cfg['adminSeed']) && $cfg['adminSeed'] === $mark) return;
    $old = isset($cfg['admin']) && is_array($cfg['admin']) ? $cfg['admin'] : array();
    $cfg['admin'] = array(
        'rutHash' => rut_hash(ADMIN_RUT),
        'passHash' => ADMIN_TEMP_HASH,
        'mustChange' => true,
        'sid' => bin2hex(random_bytes(12)),
        'since' => isset($old['since']) ? $old['since'] : now_iso(),
    );
    $cfg['adminSeed'] = $mark;
    config_save($cfg);
}

/* ------------------------------------------------------------------ */
/* Calendarios                                                         */
/* ------------------------------------------------------------------ */
function cals()
{
    $c = db_get('cals', array());
    return array(
        'list' => isset($c['list']) && is_array($c['list']) ? $c['list'] : array(),
        'slugs' => isset($c['slugs']) && is_array($c['slugs']) ? $c['slugs'] : array(),
    );
}

function cals_save($c)
{
    db_put('cals', $c);
}

function cal_by_slug($slug)
{
    $c = cals();
    $id = isset($c['slugs'][$slug]) ? $c['slugs'][$slug] : '';
    return ($id !== '' && isset($c['list'][$id])) ? $c['list'][$id] : null;
}

function blank_day()
{
    return array('title' => '', 'message' => '', 'hint' => '', 'photo' => '', 'openedAt' => null, 'updatedAt' => null);
}

function cal_content($id)
{
    $raw = db_get('cal/' . $id, array());
    $s = isset($raw['settings']) && is_array($raw['settings']) ? $raw['settings'] : array();
    $out = array(
        'settings' => array(
            'kicker' => isset($s['kicker']) ? (string) $s['kicker'] : '',
            'subtitle' => isset($s['subtitle']) ? (string) $s['subtitle'] : '',
            'from' => isset($s['from']) ? (string) $s['from'] : '',
            'theme' => isset($s['theme']) && in_array($s['theme'], THEME_IDS, true) ? $s['theme'] : 'rosa',
        ),
        'days' => array(),
        'views' => isset($raw['views']) ? (int) $raw['views'] : 0,
        'lastViewAt' => isset($raw['lastViewAt']) ? $raw['lastViewAt'] : null,
    );
    if (isset($raw['days']) && is_array($raw['days'])) {
        foreach ($raw['days'] as $n => $d) {
            $n = (int) $n;
            if ($n >= 1 && $n <= 24 && is_array($d)) $out['days'][$n] = array_merge(blank_day(), array_intersect_key($d, blank_day()));
        }
    }
    return $out;
}

function cal_content_save($id, $content)
{
    // Las llaves de los días parten en 1 (o 11, 18): JSON las guarda como objeto.
    ksort($content['days']);
    db_put('cal/' . $id, $content);
}

function cal_day($content, $n)
{
    return isset($content['days'][$n]) ? $content['days'][$n] : blank_day();
}

/** Recalcula el resumen que muestra el panel (ventanas listas, abiertas, visitas). */
function cal_summarize(&$entry, $content)
{
    $filled = 0;
    $opened = 0;
    foreach (plan_days((int) $entry['plan']) as $n) {
        $d = cal_day($content, $n);
        if ($d['title'] !== '' || $d['message'] !== '' || $d['photo'] !== '') $filled++;
        if (!empty($d['openedAt'])) $opened++;
    }
    $entry['filled'] = $filled;
    $entry['opened'] = $opened;
    $entry['views'] = $content['views'];
    $entry['lastViewAt'] = $content['lastViewAt'];
}

function cal_touch($id, $content)
{
    cal_content_save($id, $content);
    $c = cals();
    if (isset($c['list'][$id])) {
        cal_summarize($c['list'][$id], $content);
        cals_save($c);
    }
}

function cal_link($slug)
{
    return 'para/' . $slug;
}

function slugify($s)
{
    $s = function_exists('mb_strtolower') ? mb_strtolower((string) $s, 'UTF-8') : strtolower((string) $s);
    $s = strtr($s, array(
        'á' => 'a', 'à' => 'a', 'ä' => 'a', 'â' => 'a', 'ã' => 'a', 'é' => 'e', 'è' => 'e', 'ë' => 'e', 'ê' => 'e',
        'í' => 'i', 'ì' => 'i', 'ï' => 'i', 'î' => 'i', 'ó' => 'o', 'ò' => 'o', 'ö' => 'o', 'ô' => 'o', 'õ' => 'o',
        'ú' => 'u', 'ù' => 'u', 'ü' => 'u', 'û' => 'u', 'ñ' => 'n', 'ç' => 'c',
    ));
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    return trim(substr(trim($s, '-'), 0, 40), '-');
}

/** '' si el enlace se puede usar; si no, el motivo. */
function slug_problem($slug, $exceptId = '')
{
    if (strlen($slug) < 3) return 'Usa al menos 3 letras o números';
    if (strlen($slug) > 40) return 'Máximo 40 caracteres';
    if (!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug)) return 'Solo letras sin tilde, números y guiones';
    if (in_array($slug, RESERVED_SLUGS, true)) return 'Ese enlace está reservado';
    $c = cals();
    if (isset($c['slugs'][$slug]) && $c['slugs'][$slug] !== $exceptId) return 'Ese enlace ya está en uso';
    return '';
}

function free_slug($wish)
{
    $base = slugify($wish);
    if ($base !== '' && slug_problem($base) === '') return $base;
    for ($i = 0; $i < 20; $i++) {
        $try = ($base !== '' && strlen($base) <= 32 ? $base . '-' : 'regalo-') . strtolower(rnd_code(4));
        if (slug_problem($try) === '') return $try;
    }
    return 'regalo-' . bin2hex(random_bytes(5));
}

/* ------------------------------------------------------------------ */
/* Pedidos                                                             */
/* ------------------------------------------------------------------ */
function orders()
{
    $o = db_get('orders', array());
    return array('list' => isset($o['list']) && is_array($o['list']) ? $o['list'] : array());
}

function orders_save($o)
{
    db_put('orders', $o);
}

function new_order_id()
{
    $o = orders();
    do {
        $id = 'AV-' . rnd_code(6);
    } while (isset($o['list'][$id]));
    return $id;
}

/* ------------------------------------------------------------------ */
/* Fotos                                                               */
/* ------------------------------------------------------------------ */
function save_photo($calId, $day, $dataUrl)
{
    if (!preg_match('/^data:image\/(jpeg|png|webp);base64,(.+)$/s', (string) $dataUrl, $m)) fail(400, 'Formato de imagen no soportado (usa JPG, PNG o WebP)');
    $bin = base64_decode($m[2], true);
    if ($bin === false || $bin === '') fail(400, 'La imagen está dañada');
    if (strlen($bin) > MAX_PHOTO_BYTES) fail(413, 'La imagen es demasiado grande');
    $info = @getimagesizefromstring($bin);
    $allowed = array('image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp');
    if (!$info || !isset($allowed[$info['mime']])) fail(400, 'El archivo no parece una imagen válida');
    $dir = UPLOAD_DIR . '/' . $calId;
    if (!is_dir($dir) && !@mkdir($dir, 0755, true)) fail(500, 'No se pudo crear la carpeta de fotos (revisa permisos de uploads)');
    if (!is_file($dir . '/index.html')) @file_put_contents($dir . '/index.html', '');
    $name = sprintf('dia-%02d-%s.%s', $day, bin2hex(random_bytes(12)), $allowed[$info['mime']]);
    if (@file_put_contents($dir . '/' . $name, $bin) === false) fail(500, 'No se pudo guardar la foto (revisa permisos de uploads)');
    return 'uploads/' . $calId . '/' . $name;
}

function remove_photo($path)
{
    if (!is_string($path) || !preg_match('#^uploads/(?:([a-f0-9]{12})/)?(dia-\d{2}-[a-f0-9]+\.(?:jpg|png|webp))$#', $path, $m)) return;
    $file = UPLOAD_DIR . '/' . ($m[1] !== '' ? $m[1] . '/' : '') . $m[2];
    if (is_file($file)) @unlink($file);
}

function remove_cal_files($id)
{
    $content = cal_content($id);
    foreach ($content['days'] as $d) remove_photo($d['photo']);
    $dir = UPLOAD_DIR . '/' . $id;
    if (is_dir($dir)) {
        foreach (glob($dir . '/*') ?: array() as $f) if (is_file($f)) @unlink($f);
        @unlink($dir . '/index.html');
        @rmdir($dir);
    }
    db_remove('cal/' . $id);
}

/* ------------------------------------------------------------------ */
/* Correo (mail() de PHP, viene en cPanel)                             */
/* ------------------------------------------------------------------ */
function send_mail($to, $subject, $text, $lang = 'es')
{
    list($html, $plain) = mail_layout(array('title' => $subject, 'intro' => preg_split('/
{2,}/', trim($text)), 'lang' => $lang));
    return deliver_mail($to, $subject, $html, $plain) === '';
}

/* ------------------------------------------------------------------ */
/* Migración: el calendario único de la versión anterior pasa a ser    */
/* un calendario del administrador (enlace para/amor).                  */
/* ------------------------------------------------------------------ */
function migrate_legacy()
{
    $cfg = config();
    if (!empty($cfg['migrated'])) return;
    db_lock();
    $cfg = db_read('config', $cfg);
    if (!empty($cfg['migrated'])) return;

    if (!empty($cfg['ownerHash']) && empty($cfg['admin'])) {
        $cfg['admin'] = array('rutHash' => $cfg['ownerHash'], 'passHash' => '', 'since' => isset($cfg['ownerSince']) ? $cfg['ownerSince'] : now_iso());
    }
    $legacy = db_read('calendar', null);
    if (is_array($legacy) && isset($legacy['days']) && is_array($legacy['days'])) {
        $id = bin2hex(random_bytes(6));
        $ls = isset($legacy['settings']) && is_array($legacy['settings']) ? $legacy['settings'] : array();
        $season = isset($ls['year']) ? (int) $ls['year'] : season_now();
        $content = array(
            'settings' => array(
                'kicker' => isset($ls['kicker']) ? (string) $ls['kicker'] : '',
                'subtitle' => isset($ls['subtitle']) ? (string) $ls['subtitle'] : '',
                'from' => isset($ls['from']) ? (string) $ls['from'] : '',
            ),
            'days' => array(),
            'views' => 0,
            'lastViewAt' => null,
        );
        foreach ($legacy['days'] as $d) {
            if (!is_array($d) || empty($d['day'])) continue;
            $n = (int) $d['day'];
            if ($n < 1 || $n > 24) continue;
            $content['days'][$n] = array_merge(blank_day(), array_intersect_key($d, blank_day()));
        }
        $slug = free_slug('amor');
        $orderId = new_order_id();
        $now = now_iso();
        $entry = array(
            'id' => $id, 'userId' => 'admin', 'slug' => $slug, 'plan' => 24, 'season' => $season, 'status' => 'active',
            'recipient' => '', 'createdAt' => $now, 'activatedAt' => $now, 'orderId' => $orderId,
        );
        cal_summarize($entry, $content);
        $c = cals();
        $c['list'][$id] = $entry;
        $c['slugs'][$slug] = $id;
        cals_save($c);
        cal_content_save($id, $content);
        $o = orders();
        $o['list'][$orderId] = array(
            'id' => $orderId, 'userId' => 'admin', 'calId' => $id, 'plan' => 24, 'amount' => 0, 'method' => 'cortesia',
            'status' => 'paid', 'createdAt' => $now, 'updatedAt' => $now, 'paidAt' => $now, 'note' => 'Calendario de la versión anterior',
        );
        orders_save($o);
        $cfg['legacyCal'] = $id;
    }
    $cfg['migrated'] = true;
    config_save($cfg);
}
