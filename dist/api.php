<?php
/*
 * Calendario de Adviento — API en PHP (no requiere instalar nada) · desarrollado por analize
 * Todas las llamadas: api.php?a=<acción>
 *
 *  Público ........ plans · calendar&c=SLUG · open&c=SLUG&day=N · mp_webhook · consent · t (estadísticas)
 *  Clientes ....... u_me · u_register · u_login · u_logout · u_forgot · u_reset · u_account
 *                   u_cals · u_create · u_cal · u_cal_save · u_slug · u_day · u_photo · u_photo_delete
 *                   u_reset_open · u_plan · u_pay · u_pay_check · u_cal_delete
 *  Administrador .. a_me · a_login · a_logout · a_password · a_overview · a_cals · a_orders · a_users
 *                   a_order · a_cal · a_settings · a_settings_save · a_comp · a_user_link
 *                   a_stats · a_journey · a_recover · a_recover_save · a_recover_mark
 */
define('ADV', 1);
require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/pay.php';
require __DIR__ . '/lib/codes.php';
require __DIR__ . '/lib/demo.php';
require __DIR__ . '/lib/stats.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

set_exception_handler(function ($e) {
    error_log('[adviento] ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine());
    fail(500, 'Error interno del servidor');
});

$action = isset($_GET['a']) ? (string) $_GET['a'] : '';
$method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
if (!preg_match('/^[a-z_]{1,30}$/', $action)) fail(404, 'No encontrado');
if ($method !== 'GET' && $method !== 'POST' && $method !== 'HEAD') fail(405, 'Método no permitido');

// Protección contra pedidos falsos desde otros sitios (CSRF): todo POST debe venir de esta misma
// página (el navegador lo indica) y traer la cabecera propia del sitio, que otro sitio no puede enviar.
// Solo quedan fuera los avisos de Mercado Pago y la vuelta desde Webpay: ambos se verifican consultando al medio de pago.
if ($method === 'POST' && $action !== 'mp_webhook' && $action !== 'tbk_return') {
    if (!empty($_SERVER['HTTP_ORIGIN'])) {
        $o = parse_url((string) $_SERVER['HTTP_ORIGIN']);
        $originHost = (isset($o['host']) ? $o['host'] : '') . (isset($o['port']) ? ':' . $o['port'] : '');
        if (strcasecmp($originHost, host_name()) !== 0) fail(403, 'Origen no permitido');
    }
    $site = isset($_SERVER['HTTP_SEC_FETCH_SITE']) ? strtolower((string) $_SERVER['HTTP_SEC_FETCH_SITE']) : '';
    if ($site !== '' && $site !== 'same-origin') fail(403, 'Origen no permitido');
    if (!isset($_SERVER['HTTP_X_REQUESTED_WITH']) || $_SERVER['HTTP_X_REQUESTED_WITH'] !== 'adviento') fail(403, 'Solicitud no permitida');
}

ensure_dirs();
if (($method === 'POST' && $action !== 't') || $action === 'calendar') db_lock();
migrate_legacy();
admin_bootstrap();

$USER = current_user();
$ADMIN = is_admin();

/* ------------------------------------------------------------------ */
/* Ayudantes de rutas                                                  */
/* ------------------------------------------------------------------ */
function require_post()
{
    global $method;
    if ($method !== 'POST') fail(405, 'Método no permitido');
}

function actor_id()
{
    global $USER, $ADMIN;
    if ($USER) return $USER['id'];
    return $ADMIN ? 'admin' : '';
}

function can_edit($entry)
{
    global $USER, $ADMIN;
    return $ADMIN || ($USER && $entry['userId'] === $USER['id']);
}

function slug_param()
{
    $s = strtolower(trim(isset($_GET['c']) ? (string) $_GET['c'] : ''));
    if (!preg_match('/^[a-z0-9-]{1,40}$/', $s)) fail(404, 'No encontramos este calendario', 'not_found');
    return $s;
}

function day_param($plan)
{
    $n = isset($_GET['day']) ? (int) $_GET['day'] : 0;
    if (!in_array($n, plan_days((int) $plan), true)) fail(404, 'Día inválido');
    return $n;
}

/** Calendario del cliente (o cualquiera, si es el administrador) indicado en ?id= */
function my_cal()
{
    $id = isset($_GET['id']) ? (string) $_GET['id'] : '';
    $c = cals();
    if (!preg_match('/^[a-f0-9]{12}$/', $id) || !isset($c['list'][$id]) || !can_edit($c['list'][$id])) fail(404, 'Calendario no encontrado');
    return $c['list'][$id];
}

function order_of($entry)
{
    $o = orders();
    return isset($o['list'][$entry['orderId']]) ? $o['list'][$entry['orderId']] : null;
}

/* ---------- Calendarios privados: se abren con una clave ---------- */
function cal_is_private($e)
{
    return isset($e['privacy']) && $e['privacy'] === 'private' && !empty($e['keyHash']);
}

/** Calendarios privados que esta persona ya abrió con su clave (cookie firmada). */
function unlocked_cals()
{
    $t = token_read(isset($_COOKIE['adv_open']) ? $_COOKIE['adv_open'] : '');
    return $t && isset($t['c']) && is_array($t['c']) ? $t['c'] : array();
}

function cal_access_ok($e)
{
    if (!cal_is_private($e) || can_edit($e)) return true;
    $u = unlocked_cals();
    return isset($u[$e['id']]) && hash_equals((string) $e['keyVer'], (string) $u[$e['id']]);
}

function default_kicker($entry)
{
    return $entry['recipient'] !== '' ? 'Para ' . $entry['recipient'] : 'Para ti';
}

function default_subtitle($plan)
{
    return $plan . ' días · ' . $plan . ' sorpresas';
}

function entry_view($e)
{
    $plan = (int) $e['plan'];
    return array(
        'id' => $e['id'],
        'slug' => $e['slug'],
        'link' => cal_link($e['slug']),
        'plan' => $plan,
        'planName' => PLANS[$plan]['name'],
        'range' => PLANS[$plan]['range'],
        'firstDay' => PLANS[$plan]['first'],
        'total' => PLANS[$plan]['days'],
        'season' => (int) $e['season'],
        'recipient' => $e['recipient'],
        'state' => cal_state($e),
        'owner' => $e['userId'] === 'admin' ? 'admin' : 'user',
        'userId' => $e['userId'],
        'createdAt' => $e['createdAt'],
        'activatedAt' => isset($e['activatedAt']) ? $e['activatedAt'] : null,
        'expiresAt' => expires_at((int) $e['season']),
        'firstAt' => unlock_at((int) $e['season'], PLANS[$plan]['first']),
        'filled' => isset($e['filled']) ? (int) $e['filled'] : 0,
        'opened' => isset($e['opened']) ? (int) $e['opened'] : 0,
        'views' => isset($e['views']) ? (int) $e['views'] : 0,
        'lastViewAt' => isset($e['lastViewAt']) ? $e['lastViewAt'] : null,
        'orderId' => $e['orderId'],
        'privacy' => cal_is_private($e) ? 'private' : 'public',
        'hasKey' => !empty($e['keyHash']),
    );
}

function order_view($o)
{
    if (!$o) return null;
    $plan = (int) $o['plan'];
    return array(
        'id' => $o['id'],
        'calId' => $o['calId'],
        'userId' => $o['userId'],
        'plan' => $plan,
        'planName' => PLANS[$plan]['name'],
        'amount' => (int) $o['amount'],
        'method' => (string) $o['method'],
        'status' => (string) $o['status'],
        'mpStatus' => isset($o['mpStatus']) ? $o['mpStatus'] : '',
        'note' => isset($o['note']) ? (string) $o['note'] : '',
        'createdAt' => $o['createdAt'],
        'updatedAt' => isset($o['updatedAt']) ? $o['updatedAt'] : $o['createdAt'],
        'paidAt' => isset($o['paidAt']) ? $o['paidAt'] : null,
        'reviewAt' => isset($o['reviewAt']) ? $o['reviewAt'] : null,
        'base' => isset($o['base']) ? (int) $o['base'] : (int) $o['amount'],
        'discount' => isset($o['discount']) ? (int) $o['discount'] : 0,
        'code' => isset($o['code']) ? (string) $o['code'] : '',
        'codeLabel' => isset($o['codeLabel']) ? (string) $o['codeLabel'] : '',
        'rut' => !empty($o['rut']) ? format_rut($o['rut']) : '',
        'payerEmail' => isset($o['payerEmail']) ? (string) $o['payerEmail'] : '',
        'tbkStatus' => isset($o['tbkStatus']) ? (string) $o['tbkStatus'] : '',
        'mpTried' => mp_tried($o),
        'repeat' => !empty($o['repeat']),
        'repeatPct' => isset($o['repeatPct']) ? (int) $o['repeatPct'] : 0,
        'free' => !empty($o['free']),
        'mpPaymentId' => isset($o['mpPaymentId']) ? (string) $o['mpPaymentId'] : '',
    );
}

function editor_day($entry, $content, $n)
{
    $d = cal_day($content, $n);
    $d['day'] = $n;
    $d['unlockAt'] = unlock_at((int) $entry['season'], $n);
    $d['unlocked'] = is_unlocked((int) $entry['season'], $n);
    return $d;
}

function editor_data($entry)
{
    $content = cal_content($entry['id']);
    $days = array();
    foreach (plan_days((int) $entry['plan']) as $n) $days[] = editor_day($entry, $content, $n);
    $order = order_of($entry);
    $paid = $order && $order['status'] === 'paid';
    $prices = array();
    foreach (PLANS as $n => $p) $prices[] = array('plan' => $n, 'name' => $p['name'], 'range' => $p['range'], 'price' => price_of($n));
    return array(
        'now' => now_ms(),
        'today' => today_iso(),
        'cal' => entry_view($entry),
        'settings' => array_merge($content['settings'], array(
            'kickerDefault' => default_kicker($entry),
            'subtitleDefault' => default_subtitle((int) $entry['plan']),
        )),
        'days' => $days,
        'order' => order_view($order),
        'pay' => $paid ? null : array(
            'methods' => pay_methods(),
            'plans' => $prices,
            'free' => free_public(),
            // Pago por transferencia ya avisado: el enlace de WhatsApp sigue disponible.
            'whatsapp' => $order && $order['method'] === 'transfer' && !empty($order['rut']) ? transfer_whatsapp_link($order, user_get($order['userId'])) : '',
        ),
    );
}

function public_calendar($entry, $content, $preview)
{
    $plan = (int) $entry['plan'];
    $year = (int) $entry['season'];
    $days = array();
    foreach (plan_days($plan) as $n) {
        $d = cal_day($content, $n);
        $unlocked = $preview || is_unlocked($year, $n);
        $out = array(
            'day' => $n,
            'unlocked' => $unlocked,
            'unlockAt' => unlock_at($year, $n),
            'hint' => $d['hint'],
            'opened' => !$preview && !empty($d['openedAt']),
        );
        // El contenido de días bloqueados nunca sale del servidor.
        if ($unlocked) {
            $out['title'] = $d['title'];
            $out['message'] = $d['message'];
            $out['photo'] = $d['photo'];
        }
        $days[] = $out;
    }
    $s = $content['settings'];
    return array(
        'now' => now_ms(),
        'today' => today_iso(),
        'timezone' => CAL_TZ,
        'preview' => $preview,
        'demo' => false,
        'slug' => $entry['slug'],
        'plan' => $plan,
        'firstDay' => PLANS[$plan]['first'],
        'settings' => array(
            'year' => $year,
            'from' => $s['from'],
            'kicker' => $s['kicker'] !== '' ? $s['kicker'] : default_kicker($entry),
            'subtitle' => $s['subtitle'] !== '' ? $s['subtitle'] : default_subtitle($plan),
            'theme' => $s['theme'],
        ),
        'expiresAt' => expires_at($year),
        'days' => $days,
    );
}

/** Huella del código de 6 números para crear clave nueva (no se guarda el código). */
function reset_code_key($userId, $code)
{
    return sign('reset-code:' . $userId . ':' . $code);
}

/**
 * Enlace y código para crear una clave nueva. Sirven una sola vez y vencen en $hours horas.
 * Pedir uno nuevo anula los anteriores de esa cuenta. Devuelve [enlace, código].
 */
function make_reset($userId, $hours)
{
    $token = bin2hex(random_bytes(24));
    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $all = db_get('resets', array());
    $now = time();
    foreach ($all as $k => $r) {
        if (!isset($r['exp']) || $r['exp'] < $now || (isset($r['u']) && $r['u'] === $userId)) unset($all[$k]);
    }
    $exp = $now + $hours * 3600;
    $all[hash('sha256', $token)] = array('u' => $userId, 'exp' => $exp);
    $all[reset_code_key($userId, $code)] = array('u' => $userId, 'exp' => $exp);
    db_put('resets', $all);
    return array(base_url() . 'cuenta.html#/restablecer/' . $token, $code);
}

function make_reset_link($userId, $hours)
{
    list($link) = make_reset($userId, $hours);
    return $link;
}

/** Las ventanas (regalos, mensajes y fotos) se habilitan recién cuando el pedido está pagado. */
function require_paid($entry)
{
    global $ADMIN;
    if ($ADMIN) return;
    $order = order_of($entry);
    if (!$order || $order['status'] !== 'paid') fail(403, 'Completa el pago para habilitar tu calendario y cargar las sorpresas.', 'unpaid');
}

function new_calendar($ownerId, $plan, $recipient, $courtesy, $slug = '', $from = '', $code = null)
{
    $id = bin2hex(random_bytes(6));
    if ($slug === '') $slug = free_slug($recipient !== '' ? $recipient : 'regalo');
    $orderId = new_order_id();
    $now = now_iso();
    $entry = array(
        'id' => $id, 'userId' => $ownerId, 'slug' => $slug, 'plan' => $plan, 'season' => season_now(),
        'status' => $courtesy ? 'active' : 'pending', 'recipient' => $recipient, 'createdAt' => $now,
        'activatedAt' => $courtesy ? $now : null, 'orderId' => $orderId,
        'filled' => 0, 'opened' => 0, 'views' => 0, 'lastViewAt' => null,
    );
    $content = array('settings' => array('kicker' => '', 'subtitle' => '', 'from' => $from), 'days' => array(), 'views' => 0, 'lastViewAt' => null);
    // Primero el calendario y después su contenido (en la base de datos, el contenido depende del calendario).
    $c = cals();
    $c['list'][$id] = $entry;
    $c['slugs'][$slug] = $id;
    cals_save($c);
    cal_content_save($id, $content);
    $o = orders();
    $order = array(
        'id' => $orderId, 'userId' => $ownerId, 'calId' => $id, 'plan' => $plan,
        'amount' => $courtesy ? 0 : price_of($plan), 'method' => $courtesy ? 'cortesia' : '',
        'status' => $courtesy ? 'paid' : 'pending', 'createdAt' => $now, 'updatedAt' => $now, 'paidAt' => $courtesy ? $now : null,
    );
    if ($code && !$courtesy) {
        $order['code'] = $code['code'];
        $order['codeLabel'] = code_label($code);
    }
    if (!$courtesy) order_price($order);
    $o['list'][$orderId] = $order;
    orders_save($o);
    // Código de cortesía (100%): queda pagado y activo al instante.
    if (!$courtesy && $code && (int) $order['amount'] === 0 && empty($order['free'])) mark_paid($orderId, 'codigo');
    return cals()['list'][$id];
}

function delete_calendar($entry)
{
    remove_cal_files($entry['id']);
    $c = cals();
    unset($c['list'][$entry['id']]);
    if (isset($c['slugs'][$entry['slug']]) && $c['slugs'][$entry['slug']] === $entry['id']) unset($c['slugs'][$entry['slug']]);
    cals_save($c);
    $o = orders();
    foreach ($o['list'] as $k => $ord) {
        if ($ord['calId'] === $entry['id']) unset($o['list'][$k]);
    }
    orders_save($o);
}

function sort_desc_by(&$rows, $key)
{
    usort($rows, function ($a, $b) use ($key) {
        return strcmp((string) $b[$key], (string) $a[$key]);
    });
}

/* ---------- Verificación en dos pasos del administrador ---------- */
function mask_email($e)
{
    $e = (string) $e;
    $at = strpos($e, '@');
    if ($at === false) return '';
    return substr($e, 0, min(2, $at)) . str_repeat('•', max(1, $at - 2)) . substr($e, $at);
}

/** Código de 6 números para entrar al panel: se envía al correo del administrador. */
function admin_code_issue($nonce)
{
    $code = sprintf('%06d', random_int(0, 999999));
    send_template('admin_code', ADMIN_EMAIL, 'es', array('code' => $code), true);
    return array('hash' => sign('tfa:' . $nonce . ':' . $code), 'nonce' => $nonce, 'exp' => time() + 600, 'tries' => 0, 'sentAt' => time());
}

/** Desafío en curso de este navegador (o ''). */
function admin_tfa_nonce($a)
{
    $t = token_read(isset($_COOKIE['adv_admin_tfa']) ? $_COOKIE['adv_admin_tfa'] : '');
    if (!$t || empty($t['t']) || !$a || empty($a['tfaCode']) || (int) $a['tfaCode']['exp'] < time()) return '';
    return hash_equals((string) $a['tfaCode']['nonce'], (string) $t['t']) ? (string) $t['t'] : '';
}

/** Guarda el ingreso y devuelve la respuesta del login. */
function admin_login_done($a)
{
    $a['prevLoginAt'] = isset($a['lastLoginAt']) ? $a['lastLoginAt'] : null;
    $a['lastLoginAt'] = now_iso();
    $cfg = config();
    $cfg['admin'] = $a;
    config_save($cfg);
    return array('ok' => true, 'mustChange' => !empty($a['mustChange']));
}

/* ------------------------------------------------------------------ */
/* Rutas públicas                                                      */
/* ------------------------------------------------------------------ */
switch ($action) {
    case 'plans':
        $s = settings();
        $plans = array();
        foreach (PLANS as $n => $p) {
            $plans[] = array('plan' => $n, 'name' => $p['name'], 'range' => $p['range'], 'first' => $p['first'], 'days' => $p['days'], 'price' => price_of($n));
        }
        respond(200, array(
            'plans' => $plans,
            'season' => season_now(),
            'salesOpen' => (bool) $s['salesOpen'],
            'methods' => pay_methods(),
            'contact' => $s['contact'],
            'privacyEmail' => $s['contact']['email'] !== '' ? $s['contact']['email'] : (string) $s['mail']['from'],
            'repeatDiscount' => repeat_pct(),
            'free' => free_public(),
            'today' => today_iso(),
            'now' => now_ms(),
        ));

    case 'calendar':
        $slug = slug_param();
        if ($slug === 'demo') respond(200, demo_calendar());
        $entry = cal_by_slug($slug);
        if (!$entry) fail(404, 'No encontramos este calendario', 'not_found');
        $owner = can_edit($entry);
        $state = cal_state($entry);
        $preview = isset($_GET['preview']) && $owner;
        if ($state === 'cancelled' && !$preview) fail(404, 'No encontramos este calendario', 'not_found');
        if ($state === 'pending' && !$preview) fail(403, 'Este calendario todavía no está activo', 'inactive');
        if ($state === 'expired' && !$preview) fail(410, 'Este calendario ya terminó', 'expired');
        if (!cal_access_ok($entry)) fail(401, 'Este calendario es privado', 'private');
        $content = cal_content($entry['id']);
        if (!$preview && !$owner && now_ms() - iso_ms($content['lastViewAt']) > 900000) {
            $content['views']++;
            $content['lastViewAt'] = now_iso();
            cal_touch($entry['id'], $content);
        }
        respond(200, public_calendar($entry, $content, $preview));

    case 'open':
        require_post();
        $slug = slug_param();
        if ($slug === 'demo') respond(200, array('ok' => true));
        $entry = cal_by_slug($slug);
        if (!$entry || cal_state($entry) !== 'active') fail(404, 'No encontramos este calendario', 'not_found');
        if (!cal_access_ok($entry)) fail(401, 'Este calendario es privado', 'private');
        $n = day_param($entry['plan']);
        if (!is_unlocked((int) $entry['season'], $n)) fail(403, 'Aún no se puede abrir');
        // Quien arma el calendario puede mirarlo sin "gastar" la sorpresa.
        if (can_edit($entry)) respond(200, array('ok' => true, 'owner' => true));
        $content = cal_content($entry['id']);
        if (empty($content['days'][$n]['openedAt'])) {
            $content['days'][$n] = cal_day($content, $n);
            $content['days'][$n]['openedAt'] = now_iso();
            cal_touch($entry['id'], $content);
        }
        respond(200, array('ok' => true));

    case 'cal_unlock':
        // Abrir un calendario privado con su clave. Queda recordado en este navegador por 6 meses.
        require_post();
        $slug = slug_param();
        if (rate_hit('unlock', 12, 900)) fail(429, 'Demasiados intentos. Espera unos minutos.');
        $b = body_json();
        $entry = cal_by_slug($slug);
        if (!$entry || cal_state($entry) === 'cancelled') fail(404, 'No encontramos este calendario', 'not_found');
        if (!cal_is_private($entry)) respond(200, array('ok' => true));
        $key = isset($b['key']) ? (string) $b['key'] : '';
        if (strlen($key) > 100 || !password_verify(trim($key), $entry['keyHash'])) fail(403, 'Esa clave no es correcta');
        rate_clear('unlock');
        $open = unlocked_cals();
        $open[$entry['id']] = $entry['keyVer'];
        $open = array_slice($open, -20, null, true);
        $tok = token_make(array('c' => $open, 'exp' => time() + 15552000));
        respond(200, array('ok' => true), array(cookie_header('adv_open', $tok, 15552000)));

    case 'tbk_return':
        // Vuelta desde Webpay (Transbank). Se confirma con Transbank antes de activar nada.
        db_lock();
        $token = isset($_POST['token_ws']) ? (string) $_POST['token_ws'] : (isset($_GET['token_ws']) ? (string) $_GET['token_ws'] : '');
        $aborted = isset($_POST['TBK_TOKEN']) || isset($_GET['TBK_TOKEN']);
        $buy = isset($_POST['TBK_ORDEN_COMPRA']) ? (string) $_POST['TBK_ORDEN_COMPRA'] : (isset($_GET['TBK_ORDEN_COMPRA']) ? (string) $_GET['TBK_ORDEN_COMPRA'] : '');
        $orderId = '';
        if ($token !== '' && !$aborted && preg_match('/^[A-Za-z0-9]{20,80}$/', $token) && pay_methods()['tbk']) $orderId = tbk_commit($token);
        if ($orderId === '' && $buy !== '') $orderId = preg_replace('/-[A-Z0-9]{4}$/', '', preg_replace('/[^A-Z0-9\-]/', '', $buy));
        header('Content-Type: text/html; charset=utf-8');
        header('Location: ' . base_url() . 'cuenta.html?pago=' . rawurlencode($orderId) . ($aborted ? '&tbk=cancel' : ''), true, 303);
        exit;

    case 'mp_webhook':
        // Aviso de Mercado Pago. Nada de lo que trae se usa directamente: el pago se confirma
        // preguntándole a Mercado Pago con tu token (monto, moneda y pedido incluidos).
        $raw = file_get_contents('php://input');
        $b = json_decode($raw ? $raw : '', true);
        if (!is_array($b)) $b = array();
        $type = isset($_GET['type']) ? (string) $_GET['type'] : (isset($_GET['topic']) ? (string) $_GET['topic']
            : (isset($b['type']) ? (string) $b['type'] : (isset($b['topic']) ? (string) $b['topic'] : '')));
        $mid = isset($_GET['data_id']) ? (string) $_GET['data_id'] : (isset($b['data']['id']) ? (string) $b['data']['id']
            : (isset($_GET['id']) ? (string) $_GET['id'] : ''));
        $mid = preg_replace('/[^A-Za-z0-9]/', '', substr($mid, 0, 80));
        if ($mid !== '' && pay_methods()['mp'] && in_array($type, array('payment', 'order', 'merchant_order', 'topic_merchant_order_wh'), true)) {
            if (!mp_signature_ok($mid)) {
                // Sin firma válida (o el aviso no la trae) igual se revisa, porque la confirmación sale de Mercado Pago;
                // solo se limita cuántos avisos así se aceptan para que nadie haga consultas sin fin.
                error_log('[adviento] Aviso de Mercado Pago sin firma válida (' . $type . ' ' . $mid . ')');
                if (rate_hit('mp-unsigned', 30, 600)) fail(429, 'Demasiados avisos');
            }
            db_lock();
            if ($type === 'payment') {
                if (ctype_digit($mid)) mp_sync('', $mid);
            } elseif ($type === 'order') {
                mp_sync_order($mid);
            } else {
                mp_sync_merchant($mid);
            }
        }
        respond(200, array('ok' => true));

    /* ---------------- Cookies y estadísticas propias ---------------- */
    // Aceptar o rechazar: adv_consent la puede leer la página (para no volver a preguntar);
    // adv_vid (el identificador del navegador) solo existe si acepta, y la página no puede leerlo.
    case 'consent':
        require_post();
        if (rate_hit('consent', 40, 3600)) fail(429, 'Demasiados intentos. Espera un rato e inténtalo de nuevo.');
        $b = body_json();
        $yes = isset($b['choice']) && $b['choice'] === 'yes';
        $headers = array(cookie_header('adv_consent', $yes ? 'yes' : 'no', 31536000, 'Lax', false));
        if ($yes) {
            $_COOKIE['adv_consent'] = 'yes';
            $raw = vid_read() !== '' ? (string) $_COOKIE['adv_vid'] : vid_make();
            $_COOKIE['adv_vid'] = $raw;
            $headers[] = cookie_header('adv_vid', $raw, 31536000);
            if ($USER) stats_link($USER['id']);
        } else {
            $headers[] = cookie_header('adv_vid', '', 0);
        }
        if (!$ADMIN && !stats_is_bot()) stats_consent_count($yes);
        respond(200, array('ok' => true, 'consent' => $yes ? 'yes' : 'no'), $headers);

    // Lo que hace cada visita (páginas, secciones, planes, pasos de la compra). Se descarta sin consentimiento.
    case 't':
        require_post();
        $vid = vid_read();
        if ($vid === '' || $ADMIN || stats_is_bot()) respond(200, array('ok' => true));
        $b = body_json();
        $sid = isset($b['sid']) && preg_match('/^[a-z0-9]{8,16}$/', (string) $b['sid']) ? (string) $b['sid'] : '';
        $list = isset($b['ev']) && is_array($b['ev']) ? array_slice($b['ev'], 0, 30) : array();
        if (stats_db()) {
            // Un mismo navegador no puede anotar más de 600 cosas por hora
            $st = pdo()->prepare('SELECT COUNT(*) FROM `adv_events` WHERE `vid` = ? AND `at` >= ?');
            $st->execute(array($vid, gmdate('Y-m-d H:i:s', time() - 3600)));
            if ((int) $st->fetchColumn() > 600) respond(200, array('ok' => true));
        }
        $rows = array();
        $now = time();
        foreach ($list as $e) {
            if (!is_array($e)) continue;
            // Cada evento trae hace cuántos milisegundos pasó (la página los envía en grupos)
            $at = gmdate('Y-m-d H:i:s', $now - intdiv(max(0, min(120000, isset($e['a']) ? (int) $e['a'] : 0)), 1000));
            $type = isset($e['t']) ? (string) $e['t'] : '';
            $page = isset($e['p']) ? (string) $e['p'] : '';
            if (!in_array($type, STATS_TYPES, true) || $type === 'signup' || $type === 'login') continue;
            if (!in_array($page, STATS_PAGES, true) || $page === 'server') continue;
            $name = preg_replace('/[^\p{L}\p{N} ._:¿?¡!-]/u', '', one_line(isset($e['n']) ? $e['n'] : '', 40));
            $d = isset($e['d']) && is_array($e['d']) ? $e['d'] : array();
            $data = array();
            if (isset($d['ref']) && preg_match('/^[a-z0-9.-]{1,60}$/', (string) $d['ref'])) $data['ref'] = (string) $d['ref'];
            if (isset($d['utm']) && preg_match('/^[A-Za-z0-9_.-]{1,30}$/', (string) $d['utm'])) $data['utm'] = (string) $d['utm'];
            if (isset($d['dev']) && in_array($d['dev'], array('mobile', 'tablet', 'desktop'), true)) $data['dev'] = $d['dev'];
            if (isset($d['w'])) $data['w'] = max(0, min(9999, (int) $d['w']));
            if (isset($d['lang']) && in_array($d['lang'], array('es', 'en'), true)) $data['lang'] = $d['lang'];
            if (isset($d['plan']) && isset(PLANS[(int) $d['plan']])) $data['plan'] = (int) $d['plan'];
            if (isset($d['m']) && preg_match('/^[a-z]{1,12}$/', (string) $d['m'])) $data['m'] = (string) $d['m'];
            if (isset($d['s'])) $data['s'] = max(0, min(3600, (int) $d['s']));
            $rows[] = array('at' => $at, 'vid' => $vid, 'sid' => $sid, 'uid' => $USER ? $USER['id'] : null, 'type' => $type, 'page' => $page,
                'name' => $name, 'data' => $data ? json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null);
        }
        stats_add($rows);
        if (mt_rand(1, 300) === 1) stats_cleanup();
        respond(200, array('ok' => true));

    /* ---------------- Clientes: cuenta ---------------- */
    case 'u_me':
        if ($USER) stats_link($USER['id']);
        respond(200, array('user' => $USER ? public_user($USER) : null, 'admin' => $ADMIN, 'mail' => mail_ready(),
            'repeat' => $USER ? repeat_for($USER['id']) : 0,
            // Modo gratis: ¿a esta cuenta le queda un calendario gratis? (una cuenta nueva, sí)
            'freeOk' => $USER ? free_for($USER['id']) : free_active()));

    case 'u_register':
        require_post();
        if (rate_hit('register', 8, 3600)) fail(429, 'Demasiados intentos. Espera un rato e inténtalo de nuevo.');
        $b = body_json();
        $name = one_line(isset($b['name']) ? $b['name'] : '', 60);
        $email = strtolower(trim(isset($b['email']) ? (string) $b['email'] : ''));
        $pass = isset($b['password']) ? (string) $b['password'] : '';
        $phone = clean_phone(isset($b['phone']) ? $b['phone'] : '');
        if ($name === '') fail(400, 'Escribe tu nombre');
        if (!valid_email($email)) fail(400, 'Revisa tu correo');
        // El celular es para hacer seguimiento de la compra (por ejemplo, si queda a medias)
        if ($phone === '') fail(400, 'Revisa tu número de celular (por ejemplo +56 9 1234 5678)', 'phone');
        $problem = password_problem($pass, USER_MIN_PASS, array(strstr($email, '@', true)));
        if ($problem !== '') fail(400, $problem);
        $u = users();
        if (isset($u['emails'][$email])) fail(409, 'Ya existe una cuenta con ese correo. Ingresa con tu clave.');
        $now = now_iso();
        $new = array('id' => 'u' . bin2hex(random_bytes(6)), 'name' => $name, 'email' => $email, 'phone' => $phone,
            'passHash' => password_hash($pass, PASSWORD_DEFAULT), 'sv' => bin2hex(random_bytes(6)), 'createdAt' => $now, 'lastLoginAt' => $now,
            'lang' => req_lang(),
            // Con los correos activos, la cuenta se verifica con un código de 6 números enviado al correo.
            'verified' => !mail_ready());
        if (!$new['verified']) $new['verify'] = verify_issue($new);
        $u['list'][$new['id']] = $new;
        $u['emails'][$email] = $new['id'];
        users_save($u);
        // Con cookies aceptadas, este navegador queda asociado a la cuenta nueva
        stats_link($new['id']);
        stats_server_event('signup', $new['id']);
        respond(200, array('user' => public_user($new)), array(user_session_header($new)));

    case 'u_verify':
        require_post();
        if (!$USER) fail(401, 'Ingresa a tu cuenta para continuar.');
        if (user_verified($USER) && email_confirmed($USER)) respond(200, array('user' => public_user($USER)));
        if (rate_hit('verify', 20, 900)) fail(429, 'Demasiados intentos. Espera unos minutos.');
        $b = body_json();
        $code = preg_replace('/\D/', '', isset($b['code']) ? (string) $b['code'] : '');
        $u = users();
        $me = $u['list'][$USER['id']];
        $v = isset($me['verify']) && is_array($me['verify']) ? $me['verify'] : null;
        if (!$v || $v['exp'] < time()) fail(400, 'El código venció. Pide uno nuevo con "Reenviar código".', 'expired');
        if ((int) $v['tries'] >= 5) fail(429, 'Demasiados intentos con este código. Pide uno nuevo.', 'expired');
        if (strlen($code) !== 6 || !hash_equals($v['hash'], verify_hash($me['id'], $code))) {
            $u['list'][$me['id']]['verify']['tries'] = (int) $v['tries'] + 1;
            users_save($u);
            fail(400, 'Ese código no es correcto');
        }
        $me['verified'] = true;
        $me['emailOk'] = now_iso();
        unset($me['verify']);
        $u['list'][$me['id']] = $me;
        users_save($u);
        respond(200, array('user' => public_user($me)));

    case 'u_verify_resend':
        require_post();
        if (!$USER) fail(401, 'Ingresa a tu cuenta para continuar.');
        if (user_verified($USER) && email_confirmed($USER)) respond(200, array('ok' => true));
        if (!mail_ready()) fail(503, 'Por ahora no podemos enviar el código. Escríbenos y te ayudamos.', 'mail');
        if (rate_hit('verify-send', 5, 3600)) fail(429, 'Ya enviamos varios códigos. Espera un rato e inténtalo de nuevo.');
        $u = users();
        $me = $u['list'][$USER['id']];
        if (isset($me['verify']['sentAt']) && time() - (int) $me['verify']['sentAt'] < 45) fail(429, 'Espera unos segundos antes de pedir otro código.');
        $u['list'][$me['id']]['verify'] = verify_issue($me);
        users_save($u);
        respond(200, array('ok' => true));

    case 'u_login':
        require_post();
        if (rate_hit('login', 10, 600)) fail(429, 'Demasiados intentos. Espera unos minutos.');
        $b = body_json();
        $email = strtolower(trim(isset($b['email']) ? (string) $b['email'] : ''));
        $pass = isset($b['password']) ? (string) $b['password'] : '';
        if (strlen($email) > 120 || strlen($pass) > 200) fail(400, 'Correo o clave incorrectos');
        $key = login_key('user', $email);
        $wait = login_locked($key);
        if ($wait) fail(429, locked_message($wait));
        $u = users();
        $id = isset($u['emails'][$email]) ? $u['emails'][$email] : '';
        $found = $id !== '' && isset($u['list'][$id]) ? $u['list'][$id] : null;
        // Si el correo no existe se compara igual con una huella cualquiera, para no revelar qué correos están registrados.
        $okPass = password_verify($pass, $found ? (string) $found['passHash'] : DUMMY_HASH);
        if (!$found || !$okPass) {
            login_failed($key);
            fail(403, 'Correo o clave incorrectos');
        }
        login_ok($key);
        rate_clear('login');
        if (password_needs_rehash($found['passHash'], PASSWORD_DEFAULT)) $found['passHash'] = password_hash($pass, PASSWORD_DEFAULT);
        if (empty($found['sv'])) $found['sv'] = bin2hex(random_bytes(6));
        $found['lang'] = req_lang();
        $found['lastLoginAt'] = now_iso();
        $u['list'][$id] = $found;
        users_save($u);
        stats_link($id);
        stats_server_event('login', $id);
        respond(200, array('user' => public_user($found)), array(user_session_header($found)));

    case 'u_logout':
        require_post();
        // Cerrar sesión invalida la sesión en todos los dispositivos.
        if ($USER) {
            $u = users();
            $u['list'][$USER['id']]['sv'] = bin2hex(random_bytes(6));
            users_save($u);
        }
        respond(200, array('ok' => true), array(cookie_header('adv_user', '', 0)));

    case 'u_forgot':
        // Recuperar la clave: llega un correo con un código de 6 números y un enlace (vale 2 horas).
        // La respuesta es la misma exista o no la cuenta, para que nadie pueda averiguar qué correos están registrados.
        require_post();
        if (rate_hit('forgot', 8, 3600)) fail(429, 'Demasiados intentos. Espera un rato.');
        $b = body_json();
        $email = strtolower(trim(isset($b['email']) ? (string) $b['email'] : ''));
        if (!valid_email($email)) fail(400, 'Revisa tu correo');
        $u = users();
        $sent = true;
        if (isset($u['emails'][$email]) && !limit_hit('forgot-mail:' . $email, 4, 3600)) {
            db_lock();
            $found = $u['list'][$u['emails'][$email]];
            list($link, $code) = make_reset($found['id'], 2);
            $err = send_template('reset', $found['email'], user_lang($found), array('name' => $found['name'], 'url' => $link, 'code' => $code), true);
            if ($err !== '') {
                error_log('[adviento] No se pudo enviar el correo para recuperar la clave: ' . $err);
                $sent = false;
            }
        }
        respond(200, array('ok' => true, 'sent' => $sent, 'contact' => settings()['contact']));

    case 'u_reset':
        require_post();
        if (rate_hit('reset', 20, 3600)) fail(429, 'Demasiados intentos. Espera un rato.');
        $b = body_json();
        $token = isset($b['token']) ? (string) $b['token'] : '';
        $pass = isset($b['password']) ? (string) $b['password'] : '';
        $all = db_get('resets', array());
        $u = users();
        $lk = '';
        if ($token !== '') {
            // Con el enlace del correo
            $key = hash('sha256', $token);
            if (!preg_match('/^[a-f0-9]{48}$/', $token) || !isset($all[$key]) || $all[$key]['exp'] < time()) fail(400, 'El enlace venció o ya se usó. Pide uno nuevo.');
        } else {
            // Con el código de 6 números (5 intentos fallidos = 15 minutos de espera)
            $email = strtolower(trim(isset($b['email']) ? (string) $b['email'] : ''));
            $code = preg_replace('/\D/', '', isset($b['code']) ? (string) $b['code'] : '');
            if (strlen($code) !== 6) fail(400, 'Escribe los 6 números que te llegaron', 'code');
            $lk = login_key('reset', $email);
            $wait = login_locked($lk);
            if ($wait) fail(429, 'Demasiados intentos. Pide un código nuevo en ' . max(1, (int) ceil($wait / 60)) . ' min.');
            $key = isset($u['emails'][$email]) ? reset_code_key($u['emails'][$email], $code) : '';
            if ($key === '' || !isset($all[$key]) || $all[$key]['exp'] < time()) {
                login_failed($lk);
                fail(400, 'Ese código no es correcto o ya venció', 'code');
            }
        }
        $uid = $all[$key]['u'];
        if (!isset($u['list'][$uid])) fail(400, 'El enlace ya no es válido');
        $problem = password_problem($pass, USER_MIN_PASS, array(strstr($u['list'][$uid]['email'], '@', true)));
        if ($problem !== '') fail(400, $problem);
        // El enlace y el código sirven una sola vez: se borran los de esta cuenta.
        foreach ($all as $k => $r) {
            if (isset($r['u']) && $r['u'] === $uid) unset($all[$k]);
        }
        db_put('resets', $all);
        if ($lk !== '') login_ok($lk);
        $u['list'][$uid]['passHash'] = password_hash($pass, PASSWORD_DEFAULT);
        $u['list'][$uid]['sv'] = bin2hex(random_bytes(6));
        $u['list'][$uid]['lastLoginAt'] = now_iso();
        $u['list'][$uid]['verified'] = true; // demostró que el correo es suyo
        $u['list'][$uid]['emailOk'] = now_iso();
        users_save($u);
        login_ok(login_key('user', $u['list'][$uid]['email']));
        respond(200, array('user' => public_user($u['list'][$uid])), array(user_session_header($u['list'][$uid])));

    /* ---------------- Administrador: acceso ---------------- */
    case 'a_me':
        $st = admin_state();
        respond(200, array('authenticated' => $st !== '', 'mustChange' => $st === 'change', 'configured' => (bool) admin_rec(),
            'twoFactor' => $st === '' && admin_tfa_nonce(admin_rec()) !== '', 'email' => mask_email(ADMIN_EMAIL)));

    case 'a_login':
        require_post();
        if (rate_hit('admin', 10, 600)) fail(429, 'Demasiados intentos. Espera unos minutos.');
        $b = body_json();
        $ident = one_line(isset($b['user']) ? $b['user'] : (isset($b['rut']) ? $b['rut'] : ''), 120);
        $pass = isset($b['password']) ? (string) $b['password'] : '';
        $a = admin_rec();
        if (!$a || empty($a['passHash'])) fail(503, 'El panel aún no tiene administrador. Revisa ADMIN_RUT en lib/config.php.');
        // Hay un solo administrador: el bloqueo por intentos fallidos protege esa cuenta sin importar desde dónde se intente.
        $key = login_key('admin', 'panel');
        $wait = login_locked($key);
        if ($wait) fail(429, locked_message($wait));
        $who = $ident !== '' && strlen($pass) <= 200 && admin_matches($a, $ident);
        $okPass = password_verify($pass, $who ? (string) $a['passHash'] : DUMMY_HASH);
        if (!$who || !$okPass) {
            login_failed($key);
            fail(403, 'El RUT, el correo o la clave no son correctos');
        }
        login_ok($key);
        rate_clear('admin');
        if (empty($a['mustChange']) && password_needs_rehash($a['passHash'], PASSWORD_DEFAULT)) $a['passHash'] = password_hash($pass, PASSWORD_DEFAULT);
        if (empty($a['sid'])) $a['sid'] = bin2hex(random_bytes(12));
        // Verificación en dos pasos: la clave sola no basta, falta el código que llega al correo.
        if (!empty($a['tfa'])) {
            $nonce = bin2hex(random_bytes(12));
            $a['tfaCode'] = admin_code_issue($nonce);
            $cfg = config();
            $cfg['admin'] = $a;
            config_save($cfg);
            $tok = token_make(array('t' => $nonce, 'exp' => time() + 600));
            respond(200, array('ok' => false, 'twoFactor' => true, 'email' => mask_email(ADMIN_EMAIL)),
                array(cookie_header('adv_admin_tfa', $tok, 600, 'Strict')));
        }
        respond(200, admin_login_done($a), array(admin_session_header($a)));

    case 'a_login_code':
        // Segundo paso: el código de 6 números (o un código de respaldo).
        require_post();
        if (rate_hit('admin-code', 12, 600)) fail(429, 'Demasiados intentos. Espera unos minutos.');
        $a = admin_rec();
        $nonce = admin_tfa_nonce($a);
        if ($nonce === '') fail(401, 'El código venció. Vuelve a ingresar con tu clave.', 'tfa_expired');
        $b = body_json();
        $raw = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', isset($b['code']) ? (string) $b['code'] : ''));
        $ok = false;
        if (preg_match('/^\d{6}$/', $raw)) {
            $ok = hash_equals((string) $a['tfaCode']['hash'], sign('tfa:' . $nonce . ':' . $raw));
        } elseif (strlen($raw) === 8 && !empty($a['backup'])) {
            $h = sign('bk:' . $raw);
            foreach ($a['backup'] as $i => $bh) {
                if (hash_equals((string) $bh, $h)) {
                    $ok = true;
                    array_splice($a['backup'], $i, 1); // cada código de respaldo sirve una sola vez
                    break;
                }
            }
        }
        $cfg = config();
        if (!$ok) {
            $a['tfaCode']['tries'] = (int) $a['tfaCode']['tries'] + 1;
            if ($a['tfaCode']['tries'] >= 5) unset($a['tfaCode']);
            $cfg['admin'] = $a;
            config_save($cfg);
            fail(403, isset($a['tfaCode']) ? 'Ese código no es correcto' : 'Demasiados intentos. Vuelve a ingresar con tu clave.', isset($a['tfaCode']) ? '' : 'tfa_expired');
        }
        unset($a['tfaCode']);
        respond(200, admin_login_done($a), array(admin_session_header($a), cookie_header('adv_admin_tfa', '', 0, 'Strict')));

    case 'a_login_resend':
        require_post();
        if (rate_hit('admin-resend', 4, 900)) fail(429, 'Ya enviamos varios códigos. Espera unos minutos.');
        $a = admin_rec();
        $nonce = admin_tfa_nonce($a);
        if ($nonce === '') fail(401, 'El código venció. Vuelve a ingresar con tu clave.', 'tfa_expired');
        if (time() - (int) $a['tfaCode']['sentAt'] < 45) fail(429, 'Espera unos segundos antes de pedir otro código.');
        $a['tfaCode'] = admin_code_issue($nonce);
        $cfg = config();
        $cfg['admin'] = $a;
        config_save($cfg);
        respond(200, array('ok' => true));

    case 'a_logout':
        require_post();
        // Cerrar sesión invalida todas las sesiones abiertas del panel.
        if (admin_state() !== '') {
            $cfg = config();
            $cfg['admin']['sid'] = bin2hex(random_bytes(12));
            config_save($cfg);
        }
        respond(200, array('ok' => true), array(cookie_header('adv_admin', '', 0, 'Strict')));

    case 'a_password':
        // Disponible también con la clave temporal: es lo único que se puede hacer antes de cambiarla.
        require_post();
        if (admin_state() === '') fail(401, 'Tu sesión expiró. Ingresa nuevamente.');
        if (rate_hit('admin-pass', 10, 600)) fail(429, 'Demasiados intentos. Espera unos minutos.');
        $b = body_json();
        $a = admin_rec();
        $current = isset($b['current']) ? (string) $b['current'] : '';
        $next = isset($b['password']) ? (string) $b['password'] : '';
        if (strlen($current) > 200 || !password_verify($current, $a['passHash'])) fail(403, 'Tu clave actual no es correcta');
        $problem = password_problem($next, ADMIN_MIN_PASS, admin_personal());
        if ($problem !== '') fail(400, $problem);
        if (password_verify($next, $a['passHash'])) fail(400, 'La clave nueva tiene que ser distinta de la actual');
        $a['passHash'] = password_hash($next, PASSWORD_DEFAULT);
        $a['mustChange'] = false;
        $a['sid'] = bin2hex(random_bytes(12)); // cierra cualquier otra sesión abierta
        $a['passChangedAt'] = now_iso();
        $cfg = config();
        $cfg['admin'] = $a;
        config_save($cfg);
        respond(200, array('ok' => true), array(admin_session_header($a)));
}

/* ------------------------------------------------------------------ */
/* Clientes: sus calendarios (el administrador también puede entrar)   */
/* ------------------------------------------------------------------ */
if (strpos($action, 'u_') === 0) {
    if (!$USER && !$ADMIN) fail(401, 'Ingresa a tu cuenta para continuar.');
    if ($USER && !$ADMIN && !user_verified($USER) && $action !== 'u_account') fail(403, 'Verifica tu correo para continuar.', 'verify');

    switch ($action) {
        case 'u_account':
            require_post();
            if (!$USER) fail(400, 'Esta opción es para cuentas de clientes');
            $b = body_json();
            $u = users();
            $me = $u['list'][$USER['id']];
            if (isset($b['name'])) {
                $name = one_line($b['name'], 60);
                if ($name === '') fail(400, 'Escribe tu nombre');
                $me['name'] = $name;
            }
            if (isset($b['phone'])) {
                $phone = clean_phone($b['phone']);
                if ($phone === '') fail(400, 'Revisa tu número de celular (por ejemplo +56 9 1234 5678)', 'phone');
                $me['phone'] = $phone;
            }
            if (!empty($b['password'])) {
                if (rate_hit('account-pass', 10, 600)) fail(429, 'Demasiados intentos. Espera unos minutos.');
                $current = isset($b['current']) ? (string) $b['current'] : '';
                if (strlen($current) > 200 || !password_verify($current, $me['passHash'])) fail(403, 'Tu clave actual no es correcta');
                $problem = password_problem((string) $b['password'], USER_MIN_PASS, array(strstr($me['email'], '@', true)));
                if ($problem !== '') fail(400, $problem);
                if (password_verify((string) $b['password'], $me['passHash'])) fail(400, 'La clave nueva tiene que ser distinta de la actual');
                $me['passHash'] = password_hash((string) $b['password'], PASSWORD_DEFAULT);
                $me['sv'] = bin2hex(random_bytes(6)); // cierra la sesión en los otros dispositivos
            }
            $u['list'][$me['id']] = $me;
            users_save($u);
            respond(200, array('user' => public_user($me)), array(user_session_header($me)));

        case 'u_cals':
            $actor = actor_id();
            mp_reconcile(function ($o) use ($actor) { return $o['userId'] === $actor; }, 2);
            $rows = array();
            $o = orders();
            foreach (cals()['list'] as $e) {
                if ($e['userId'] !== $actor) continue;
                $v = entry_view($e);
                $v['order'] = order_view(order_reprice(isset($o['list'][$e['orderId']]) ? $o['list'][$e['orderId']] : null));
                $rows[] = $v;
            }
            sort_desc_by($rows, 'createdAt');
            $s = settings();
            $plans = array();
            foreach (PLANS as $n => $p) $plans[] = array('plan' => $n, 'name' => $p['name'], 'range' => $p['range'], 'price' => price_of($n));
            respond(200, array('cals' => $rows, 'plans' => $plans, 'season' => season_now(), 'salesOpen' => (bool) $s['salesOpen'], 'adminMode' => !$USER, 'now' => now_ms(),
                'repeat' => $USER ? repeat_for($USER['id']) : 0,
                'free' => free_public(), 'freeOk' => $USER ? free_for($USER['id']) : false));

        case 'u_create':
            require_post();
            $b = body_json();
            $plan = valid_plan(isset($b['plan']) ? $b['plan'] : 0);
            if (!$plan) fail(400, 'Elige un plan');
            $recipient = one_line(isset($b['recipient']) ? $b['recipient'] : '', 40);
            if ($recipient === '') fail(400, 'Escribe para quién es el calendario', 'recipient');
            $from = one_line(isset($b['from']) ? $b['from'] : '', 60);
            $slug = strtolower(trim(isset($b['slug']) ? (string) $b['slug'] : ''));
            if ($slug !== '') {
                $problem = slug_problem($slug);
                if ($problem !== '') fail(409, $problem, 'slug');
            }
            $courtesy = !$USER && $ADMIN;
            $code = null;
            if (!$courtesy && !empty($b['code'])) {
                $why = '';
                $code = code_find($b['code'], $plan, $why);
                if (!$code) fail(400, $why, 'code');
                $why = repeat_code_problem($code, repeat_for($USER['id']));
                if ($why !== '') fail(400, $why, 'code');
            }
            if (!$courtesy && !settings()['salesOpen']) fail(403, 'Las ventas están cerradas por ahora');
            if (!$courtesy) {
                $open = 0;
                foreach (orders()['list'] as $ord) {
                    if ($ord['userId'] === $USER['id'] && in_array($ord['status'], array('pending', 'review', 'rejected'), true)) $open++;
                }
                if ($open >= MAX_OPEN_ORDERS) fail(429, 'Tienes varios calendarios sin pagar. Paga o elimina alguno para crear otro.');
            }
            $entry = new_calendar(actor_id(), $plan, $recipient, $courtesy, $slug, $from, $code);
            $order = order_of($entry);
            // Modo gratis: con el correo verificado y el celular, queda activo al instante.
            if ($USER && $order && !empty($order['free']) && $order['status'] !== 'paid' && !free_problem($USER)) {
                mark_paid($order['id'], 'gratis', array('code' => '', 'codeLabel' => ''));
                $entry = cals()['list'][$entry['id']];
                $order = order_of($entry);
            }
            if ($USER && $order && $order['status'] !== 'paid' && empty($order['free'])) {
                send_template('pending', $USER['email'], user_lang($USER), array(
                    'name' => $USER['name'], 'recipient' => $recipient, 'order' => $order['id'],
                    'plan' => $plan . ' días', 'amount' => '$' . number_format((int) $order['amount'], 0, ',', '.'),
                    'url' => base_url() . 'cuenta.html#/cal/' . $entry['id'] . '/pago'));
            }
            respond(200, editor_data($entry));

        case 'u_code_check':
            // Revisa un código antes de crear el calendario (paso 4).
            require_post();
            if (rate_hit('code', 30, 900)) fail(429, 'Demasiados intentos. Espera unos minutos.');
            $b = body_json();
            $plan = valid_plan(isset($b['plan']) ? $b['plan'] : 0);
            if (!$plan) fail(400, 'Elige un plan');
            $why = '';
            $code = code_find(isset($b['code']) ? $b['code'] : '', $plan, $why);
            if (!$code) fail(400, $why);
            if ($USER) {
                $why = repeat_code_problem($code, repeat_for($USER['id']));
                if ($why !== '') fail(400, $why);
            }
            $price = price_of($plan);
            $off = code_discount($code, $price);
            respond(200, array('code' => $code['code'], 'label' => code_label($code), 'discount' => $off, 'total' => max(0, $price - $off),
                'plans' => !empty($code['plans']) ? array_map('intval', $code['plans']) : array()));

        case 'u_code':
            // Aplicar o quitar un código en un pedido ya creado y sin pagar.
            require_post();
            if (rate_hit('code', 30, 900)) fail(429, 'Demasiados intentos. Espera unos minutos.');
            $entry = my_cal();
            $order = order_of($entry);
            if (!$order || !in_array($order['status'], array('pending', 'rejected'), true)) fail(409, 'Este pedido ya no se puede cambiar');
            $b = body_json();
            $raw = isset($b['code']) ? (string) $b['code'] : '';
            $o = orders();
            $ord = $o['list'][$order['id']];
            if (trim($raw) === '') {
                $ord['code'] = '';
                $ord['codeLabel'] = '';
            } else {
                $why = '';
                $code = code_find($raw, (int) $ord['plan'], $why);
                if (!$code) fail(400, $why);
                $why = repeat_code_problem($code, repeat_for($ord['userId'], $ord['id']));
                if ($why !== '') fail(400, $why);
                $ord['code'] = $code['code'];
                $ord['codeLabel'] = code_label($code);
            }
            order_price($ord);
            $ord['updatedAt'] = now_iso();
            $o['list'][$ord['id']] = $ord;
            orders_save($o);
            if ((int) $ord['amount'] === 0 && $ord['code'] !== '' && empty($ord['free'])) mark_paid($ord['id'], 'codigo');
            respond(200, editor_data(cals()['list'][$entry['id']]));

        case 'u_free':
            // Modo gratis: activar sin pagar un calendario ya creado (pide correo verificado y celular).
            require_post();
            if (!$USER) fail(400, 'Esta opción es para cuentas de clientes');
            $entry = my_cal();
            $order = order_reprice(order_of($entry));
            if (!$order || !in_array($order['status'], array('pending', 'rejected'), true)) fail(409, 'Este pedido ya no se puede cambiar');
            if (empty($order['free'])) {
                fail(409, free_active() ? 'Ya usaste tu calendario gratis. Este tiene el precio normal.' : 'El período gratis ya terminó. Este calendario tiene el precio normal.', 'free_over');
            }
            $why = free_problem($USER);
            if ($why) fail(400, $why[0], $why[1]);
            mark_paid($order['id'], 'gratis', array('code' => '', 'codeLabel' => ''));
            respond(200, editor_data(cals()['list'][$entry['id']]));

        case 'u_cal':
            $entry = my_cal();
            order_reprice(order_of($entry));
            respond(200, editor_data($entry));

        case 'u_cal_save':
            require_post();
            $entry = my_cal();
            $b = body_json();
            $c = cals();
            $e = $c['list'][$entry['id']];
            if (array_key_exists('slug', $b)) {
                $slug = strtolower(trim((string) $b['slug']));
                if ($slug !== $e['slug']) {
                    $problem = slug_problem($slug, $e['id']);
                    if ($problem !== '') fail(400, $problem);
                    unset($c['slugs'][$e['slug']]);
                    $c['slugs'][$slug] = $e['id'];
                    $e['slug'] = $slug;
                }
            }
            if (array_key_exists('recipient', $b)) $e['recipient'] = one_line($b['recipient'], 40);
            if (array_key_exists('privacy', $b)) {
                require_paid($entry);
                if ($b['privacy'] === 'private') {
                    $key = isset($b['key']) ? trim((string) $b['key']) : '';
                    if ($key !== '') {
                        if (strlen($key) < 4 || strlen($key) > 40) fail(400, 'La clave del calendario debe tener entre 4 y 40 caracteres');
                        $e['keyHash'] = password_hash($key, PASSWORD_DEFAULT);
                        $e['keyVer'] = bin2hex(random_bytes(6)); // quien la tenía guardada debe escribir la nueva
                    } elseif (empty($e['keyHash'])) {
                        fail(400, 'Escribe una clave para el calendario privado');
                    }
                    $e['privacy'] = 'private';
                } else {
                    $e['privacy'] = 'public';
                }
            }
            $c['list'][$e['id']] = $e;
            cals_save($c);
            $content = cal_content($e['id']);
            $limits = array('kicker' => 40, 'subtitle' => 80, 'from' => 60);
            foreach ($limits as $k => $max) {
                if (array_key_exists($k, $b)) $content['settings'][$k] = one_line($b[$k], $max);
            }
            if (array_key_exists('theme', $b)) {
                require_paid($entry);
                if (!in_array($b['theme'], THEME_IDS, true)) fail(400, 'Paleta inválida');
                $content['settings']['theme'] = $b['theme'];
            }
            cal_content_save($e['id'], $content);
            respond(200, editor_data($e));

        case 'u_slug':
            $slug = strtolower(trim(isset($_GET['slug']) ? (string) $_GET['slug'] : ''));
            $id = isset($_GET['id']) ? (string) $_GET['id'] : '';
            $problem = slug_problem($slug, $id);
            respond(200, array('slug' => $slug, 'ok' => $problem === '', 'problem' => $problem));

        case 'u_day':
            require_post();
            $entry = my_cal();
            require_paid($entry);
            $n = day_param($entry['plan']);
            $b = body_json();
            $content = cal_content($entry['id']);
            $d = cal_day($content, $n);
            $limits = array('title' => 120, 'message' => 2000, 'hint' => 200);
            foreach ($limits as $k => $max) {
                if (array_key_exists($k, $b)) $d[$k] = clip($b[$k], $max);
            }
            $d['updatedAt'] = now_iso();
            $content['days'][$n] = $d;
            cal_touch($entry['id'], $content);
            respond(200, array('day' => editor_day($entry, $content, $n), 'cal' => entry_view(cals()['list'][$entry['id']])));

        case 'u_photo':
            require_post();
            $entry = my_cal();
            require_paid($entry);
            $n = day_param($entry['plan']);
            $b = body_json();
            $path = save_photo($entry['id'], $n, isset($b['data']) ? $b['data'] : '');
            $content = cal_content($entry['id']);
            $d = cal_day($content, $n);
            remove_photo($d['photo']);
            $d['photo'] = $path;
            $d['updatedAt'] = now_iso();
            $content['days'][$n] = $d;
            cal_touch($entry['id'], $content);
            respond(200, array('day' => editor_day($entry, $content, $n), 'cal' => entry_view(cals()['list'][$entry['id']])));

        case 'u_photo_delete':
            require_post();
            $entry = my_cal();
            require_paid($entry);
            $n = day_param($entry['plan']);
            $content = cal_content($entry['id']);
            $d = cal_day($content, $n);
            remove_photo($d['photo']);
            $d['photo'] = '';
            $d['updatedAt'] = now_iso();
            $content['days'][$n] = $d;
            cal_touch($entry['id'], $content);
            respond(200, array('day' => editor_day($entry, $content, $n), 'cal' => entry_view(cals()['list'][$entry['id']])));

        case 'u_reset_open':
            require_post();
            $entry = my_cal();
            require_paid($entry);
            $n = day_param($entry['plan']);
            $content = cal_content($entry['id']);
            $d = cal_day($content, $n);
            $d['openedAt'] = null;
            $content['days'][$n] = $d;
            cal_touch($entry['id'], $content);
            respond(200, array('day' => editor_day($entry, $content, $n), 'cal' => entry_view(cals()['list'][$entry['id']])));

        case 'u_plan':
            require_post();
            $entry = my_cal();
            $order = order_of($entry);
            if ($order && $order['status'] === 'paid') fail(409, 'Este calendario ya está pagado');
            $b = body_json();
            $plan = valid_plan(isset($b['plan']) ? $b['plan'] : 0);
            if (!$plan) fail(400, 'Elige un plan');
            $c = cals();
            $c['list'][$entry['id']]['plan'] = $plan;
            $content = cal_content($entry['id']);
            cal_summarize($c['list'][$entry['id']], $content);
            cals_save($c);
            if ($order) {
                $o = orders();
                $ord = $o['list'][$order['id']];
                $ord['plan'] = $plan;
                order_price($ord); // el código de descuento se recalcula con el nuevo plan
                $ord['updatedAt'] = now_iso();
                $o['list'][$order['id']] = $ord;
                orders_save($o);
            }
            respond(200, editor_data($c['list'][$entry['id']]));

        case 'u_pay':
            require_post();
            $entry = my_cal();
            $order = order_of($entry);
            if (!$order) fail(404, 'No encontramos el pedido');
            if ($order['status'] === 'paid') fail(409, 'Este calendario ya está pagado');
            if ($order['status'] === 'refunded') fail(409, 'Este pedido fue reembolsado');
            $order = order_reprice($order);
            if (!empty($order['free'])) fail(409, 'Este calendario es gratis: actívalo con el botón "Activar gratis".', 'free');
            $b = body_json();
            $m = isset($b['method']) ? (string) $b['method'] : '';
            $methods = pay_methods();
            $o = orders();
            if ($m === 'mp') {
                if (!$methods['mp']) fail(400, 'Mercado Pago no está disponible');
                list($prefId, $url) = mp_checkout($order);
                $o['list'][$order['id']]['mpPrefId'] = $prefId;
                $o['list'][$order['id']]['updatedAt'] = now_iso();
                orders_save($o);
                respond(200, array('redirect' => $url));
            }
            if ($m === 'tbk') {
                if (!$methods['tbk']) fail(400, 'Webpay no está disponible');
                list($url, $token) = tbk_create($order);
                $o['list'][$order['id']]['tbkStatus'] = '';
                $o['list'][$order['id']]['updatedAt'] = now_iso();
                orders_save($o);
                respond(200, array('post' => array('url' => $url, 'token_ws' => $token)));
            }
            if ($m === 'transfer') {
                // Transferencia: el cliente escribe por WhatsApp con su RUT y correo; el administrador valida y aprueba.
                if (!$methods['transfer']) fail(400, 'La transferencia no está disponible');
                $rut = clean_rut(isset($b['rut']) ? $b['rut'] : '');
                if (!valid_rut($rut)) fail(400, 'Revisa el RUT: el dígito verificador no coincide.', 'rut');
                $now = now_iso();
                $ord = $o['list'][$order['id']];
                $ord['status'] = 'review';
                $ord['method'] = 'transfer';
                $ord['rut'] = $rut;
                $ord['payerEmail'] = $USER ? $USER['email'] : ADMIN_EMAIL;
                $ord['reviewAt'] = $now;
                $ord['updatedAt'] = $now;
                $o['list'][$order['id']] = $ord;
                orders_save($o);
                send_template('transfer', admin_notify_email(), 'es', array(
                    'order' => $ord['id'], 'plan' => $ord['plan'] . ' días', 'amount' => '$' . number_format((int) $ord['amount'], 0, ',', '.'),
                    'name' => $USER ? $USER['name'] : 'Administrador', 'email' => $ord['payerEmail'], 'rut' => format_rut($rut)));
                $data = editor_data(cals()['list'][$entry['id']]);
                $data['whatsapp'] = transfer_whatsapp_link($ord, $USER);
                respond(200, $data);
            }
            if ($m === 'test') {
                if (!$methods['test']) fail(400, 'El modo prueba está desactivado');
                mark_paid($order['id'], 'prueba');
                respond(200, editor_data(cals()['list'][$entry['id']]));
            }
            fail(400, 'Elige una forma de pago');

        case 'u_pay_check':
            // Vuelta desde Mercado Pago (o "Ya pagué, revisar"): se pregunta a Mercado Pago por el pago de este pedido.
            require_post();
            if (rate_hit('pay-check', 60, 900)) fail(429, 'Demasiadas consultas. Espera unos minutos.');
            $entry = my_cal();
            $order = order_of($entry);
            $b = body_json();
            if ($order && $order['status'] !== 'paid' && $order['status'] !== 'refunded' && pay_methods()['mp'] && empty($b['tbk']) && mp_tried($order)) {
                db_lock();
                $o = orders();
                $o['list'][$order['id']]['mpCheckedAt'] = now_iso();
                orders_save($o);
                mp_sync($order['id'], isset($b['paymentId']) ? preg_replace('/\D/', '', (string) $b['paymentId']) : '');
            }
            respond(200, editor_data(cals()['list'][$entry['id']]));

        case 'u_cal_delete':
            require_post();
            $entry = my_cal();
            $order = order_of($entry);
            if (!$ADMIN && $order && in_array($order['status'], array('paid', 'review'), true)) {
                fail(403, $order['status'] === 'paid'
                    ? 'Un calendario pagado no se puede eliminar. Escríbenos si necesitas ayuda.'
                    : 'Estamos revisando tu transferencia; espera la confirmación antes de eliminarlo.');
            }
            delete_calendar($entry);
            respond(200, array('ok' => true));
    }
    fail(404, 'No encontrado');
}

/* ------------------------------------------------------------------ */
/* Administrador                                                       */
/* ------------------------------------------------------------------ */
if (strpos($action, 'a_') !== 0) fail(404, 'No encontrado');
if (!$ADMIN) fail(401, 'Tu sesión expiró. Ingresa nuevamente.');
site_url_learn();

function owner_label($userId, $users)
{
    if ($userId === 'admin') return array('name' => 'Administrador', 'email' => '');
    return isset($users[$userId]) ? array('name' => $users[$userId]['name'], 'email' => $users[$userId]['email']) : array('name' => '(sin cuenta)', 'email' => '');
}

function settings_view()
{
    $s = settings();
    $tok = trim((string) $s['mp']['token']);
    $s['mp']['tokenSet'] = $tok !== '';
    $s['mp']['tokenHint'] = $tok !== '' ? substr($tok, 0, 8) . '…' . substr($tok, -4) : '';
    unset($s['mp']['token']);
    $s['mp']['secretSet'] = trim((string) $s['mp']['secret']) !== '';
    unset($s['mp']['secret']);
    $s['mail']['passSet'] = (string) $s['mail']['pass'] !== '';
    unset($s['mail']['pass']);
    $tk = trim((string) $s['tbk']['key']);
    $s['tbk']['keySet'] = $tk !== '';
    $s['tbk']['keyHint'] = $tk !== '' ? substr($tk, 0, 4) . '…' . substr($tk, -4) : '';
    unset($s['tbk']['key']);
    $s['tbkReturn'] = base_url() . 'api.php?a=tbk_return';
    $s['seasonAuto'] = season_now();
    $s['methods'] = pay_methods();
    $s['mailAvailable'] = function_exists('mail');
    $s['curlAvailable'] = function_exists('curl_init') || ini_get('allow_url_fopen');
    $s['webhook'] = base_url() . 'api.php?a=mp_webhook';
    $s['freeActive'] = free_active();
    $s['freeUsed'] = 0;
    foreach (orders()['list'] as $o) {
        if ($o['status'] === 'paid' && $o['method'] === 'gratis') $s['freeUsed']++;
    }
    $s['today'] = today_iso();
    $s['siteUrlNow'] = base_url();
    $a = admin_rec();
    $s['account'] = array(
        'rut' => ADMIN_RUT !== '' ? format_rut(ADMIN_RUT) : '',
        'email' => ADMIN_EMAIL,
        'minPass' => ADMIN_MIN_PASS,
        'lastLoginAt' => isset($a['prevLoginAt']) ? $a['prevLoginAt'] : null,
        'passChangedAt' => isset($a['passChangedAt']) ? $a['passChangedAt'] : null,
        'tfa' => !empty($a['tfa']),
        'backupLeft' => !empty($a['backup']) ? count($a['backup']) : 0,
    );
    return $s;
}

switch ($action) {
    case 'a_overview':
        mp_reconcile(null, 3);
        $orders = orders()['list'];
        $cals = cals()['list'];
        $users = users()['list'];
        $tzNow = now_dt();
        $month = $tzNow->format('Y-m');
        $series = array();
        for ($i = 29; $i >= 0; $i--) {
            $d = clone $tzNow;
            $d->modify('-' . $i . ' days');
            $series[$d->format('Y-m-d')] = array('date' => $d->format('Y-m-d'), 'amount' => 0, 'count' => 0);
        }
        $revenue = 0;
        $monthRevenue = 0;
        $paid = 0;
        $byPlan = array();
        foreach (PLANS as $n => $p) $byPlan[$n] = array('plan' => $n, 'name' => $p['name'], 'count' => 0, 'amount' => 0);
        $byMethod = array(
            'mp' => array('count' => 0, 'amount' => 0), 'transfer' => array('count' => 0, 'amount' => 0),
            'cortesia' => array('count' => 0, 'amount' => 0), 'prueba' => array('count' => 0, 'amount' => 0),
            'tbk' => array('count' => 0, 'amount' => 0), 'codigo' => array('count' => 0, 'amount' => 0),
            'gratis' => array('count' => 0, 'amount' => 0),
        );
        $pending = array('count' => 0, 'amount' => 0, 'stale' => 0);
        $review = array('count' => 0, 'amount' => 0);
        $refunded = array('count' => 0, 'amount' => 0);
        $created = 0;
        foreach ($orders as $o) {
            $real = !in_array($o['method'], array('cortesia', 'prueba', 'codigo', 'gratis'), true);
            if ($real) $created++;
            if ($o['status'] === 'paid') {
                $m = isset($byMethod[$o['method']]) ? $o['method'] : 'transfer';
                $byMethod[$m]['count']++;
                $byMethod[$m]['amount'] += (int) $o['amount'];
                if (!$real) continue;
                $revenue += (int) $o['amount'];
                $paid++;
                $byPlan[(int) $o['plan']]['count']++;
                $byPlan[(int) $o['plan']]['amount'] += (int) $o['amount'];
                $pd = new DateTime((string) $o['paidAt']);
                $pd->setTimezone(tz());
                $key = $pd->format('Y-m-d');
                if (isset($series[$key])) {
                    $series[$key]['amount'] += (int) $o['amount'];
                    $series[$key]['count']++;
                }
                if ($pd->format('Y-m') === $month) $monthRevenue += (int) $o['amount'];
            } elseif ($o['status'] === 'pending' || $o['status'] === 'rejected') {
                $pending['count']++;
                $pending['amount'] += (int) $o['amount'];
                if (now_ms() - iso_ms($o['createdAt']) > 3 * 86400000) $pending['stale']++;
            } elseif ($o['status'] === 'review') {
                $review['count']++;
                $review['amount'] += (int) $o['amount'];
            } elseif ($o['status'] === 'refunded') {
                $refunded['count']++;
                $refunded['amount'] += (int) $o['amount'];
            }
        }
        $states = array('active' => 0, 'pending' => 0, 'expired' => 0, 'cancelled' => 0);
        $filledSum = 0;
        $slotSum = 0;
        foreach ($cals as $e) {
            $states[cal_state($e)]++;
            if (cal_state($e) === 'active') {
                $filledSum += isset($e['filled']) ? (int) $e['filled'] : 0;
                $slotSum += PLANS[(int) $e['plan']]['days'];
            }
        }
        $newUsers = 0;
        foreach ($users as $u) {
            $d = new DateTime((string) $u['createdAt']);
            $d->setTimezone(tz());
            if ($d->format('Y-m') === $month) $newUsers++;
        }
        $recent = array_values($orders);
        sort_desc_by($recent, 'updatedAt');
        $recent = array_slice($recent, 0, 8);
        foreach ($recent as &$r) {
            $r = order_view($r);
            $r['owner'] = owner_label($r['userId'], $users);
            $r['recipient'] = isset($cals[$r['calId']]) ? $cals[$r['calId']]['recipient'] : '';
        }
        unset($r);
        respond(200, array(
            'now' => now_ms(),
            'today' => today_iso(),
            'season' => season_now(),
            'simulatedToday' => fake_today() !== '' ? fake_today() : null,
            'revenue' => $revenue,
            'monthRevenue' => $monthRevenue,
            'paidCount' => $paid,
            'avgTicket' => $paid ? (int) round($revenue / $paid) : 0,
            'conversion' => $created ? $paid / $created : 0,
            'ordersCreated' => $created,
            'pending' => $pending,
            'review' => $review,
            'refunded' => $refunded,
            'states' => $states,
            'fillRate' => $slotSum ? $filledSum / $slotSum : 0,
            'customers' => count($users),
            'newCustomers' => $newUsers,
            'series' => array_values($series),
            'byPlan' => array_values($byPlan),
            'byMethod' => $byMethod,
            'recent' => $recent,
            'methods' => pay_methods(),
            'free' => free_public(),
        ));

    case 'a_cals':
        $users = users()['list'];
        $orders = orders()['list'];
        $rows = array();
        foreach (cals()['list'] as $e) {
            $v = entry_view($e);
            $v['ownerInfo'] = owner_label($e['userId'], $users);
            $v['order'] = order_view(isset($orders[$e['orderId']]) ? $orders[$e['orderId']] : null);
            $rows[] = $v;
        }
        sort_desc_by($rows, 'createdAt');
        respond(200, array('cals' => $rows, 'now' => now_ms()));

    case 'a_orders':
        mp_reconcile(null, 3);
        $users = users()['list'];
        $cals = cals()['list'];
        $rows = array();
        foreach (orders()['list'] as $o) {
            $v = order_view($o);
            $v['owner'] = owner_label($o['userId'], $users);
            $v['recipient'] = isset($cals[$o['calId']]) ? $cals[$o['calId']]['recipient'] : '';
            $v['slug'] = isset($cals[$o['calId']]) ? $cals[$o['calId']]['slug'] : '';
            $rows[] = $v;
        }
        sort_desc_by($rows, 'updatedAt');
        respond(200, array('orders' => $rows, 'now' => now_ms()));

    case 'a_users':
        $stats = array();
        foreach (cals()['list'] as $e) {
            if (!isset($stats[$e['userId']])) $stats[$e['userId']] = array('cals' => 0, 'active' => 0, 'spent' => 0);
            $stats[$e['userId']]['cals']++;
            if (cal_state($e) === 'active') $stats[$e['userId']]['active']++;
        }
        foreach (orders()['list'] as $o) {
            if ($o['status'] === 'paid' && $o['method'] !== 'prueba' && isset($stats[$o['userId']])) $stats[$o['userId']]['spent'] += (int) $o['amount'];
        }
        $rows = array();
        foreach (users()['list'] as $u) {
            $st = isset($stats[$u['id']]) ? $stats[$u['id']] : array('cals' => 0, 'active' => 0, 'spent' => 0);
            $rows[] = array_merge(public_user($u), $st, array('createdAt' => $u['createdAt'], 'lastLoginAt' => isset($u['lastLoginAt']) ? $u['lastLoginAt'] : null,
                'tracked' => isset($u['vids']) && is_array($u['vids']) ? count($u['vids']) : 0));
        }
        sort_desc_by($rows, 'createdAt');
        respond(200, array('users' => $rows));

    case 'a_order':
        require_post();
        $b = body_json();
        $id = isset($b['id']) ? (string) $b['id'] : '';
        $act = isset($b['action']) ? (string) $b['action'] : '';
        $o = orders();
        if (!isset($o['list'][$id])) fail(404, 'Pedido no encontrado');
        $order = $o['list'][$id];
        $methodOk = array('transfer', 'mp', 'tbk', 'cortesia');
        if ($act === 'approve') {
            if ($order['status'] === 'paid') fail(409, 'Este pedido ya está pagado');
            db_lock();
            // Si pasó por Mercado Pago, primero se pregunta ahí: si el pago está, queda registrado con su número.
            if (mp_tried($order) && pay_methods()['mp']) {
                mp_sync($id);
                if (orders()['list'][$id]['status'] === 'paid') respond(200, array('order' => order_view(orders()['list'][$id]), 'found' => 'mp'));
            }
            $m = isset($b['method']) ? (string) $b['method'] : '';
            if (!in_array($m, $methodOk, true)) $m = $order['method'] !== '' ? $order['method'] : (mp_tried($order) ? 'mp' : 'transfer');
            mark_paid($id, $m);
        } elseif ($act === 'method') {
            // Corregir la forma de pago de un pedido ya pagado (no cambia nada más).
            if ($order['status'] !== 'paid') fail(409, 'Solo se corrige en pedidos pagados');
            $m = isset($b['method']) ? (string) $b['method'] : '';
            if (!in_array($m, array('transfer', 'mp', 'tbk'), true)) fail(400, 'Elige la forma de pago');
            $o['list'][$id]['method'] = $m;
            $o['list'][$id]['updatedAt'] = now_iso();
            orders_save($o);
        } elseif ($act === 'mp_check') {
            if (!pay_methods()['mp']) fail(400, 'Mercado Pago no está activado en Ajustes');
            db_lock();
            $o['list'][$id]['mpCheckedAt'] = now_iso();
            orders_save($o);
            mp_sync($id);
            $now = orders()['list'][$id];
            respond(200, array('order' => order_view($now), 'found' => ($now['status'] === 'paid' && $now['method'] === 'mp') ? 'mp' : ''));
        } elseif ($act === 'reject') {
            if ($order['status'] === 'paid') fail(409, 'Un pedido pagado no se rechaza: usa reembolsar');
            $o['list'][$id]['status'] = 'rejected';
            $o['list'][$id]['note'] = clip(isset($b['note']) ? $b['note'] : 'No encontramos la transferencia', 200);
            $o['list'][$id]['updatedAt'] = now_iso();
            orders_save($o);
            $u = user_get($order['userId']);
            if ($u) send_template('rejected', $u['email'], user_lang($u), array('name' => $u['name'], 'order' => $id,
                'note' => $o['list'][$id]['note'], 'url' => base_url() . 'cuenta.html#/cal/' . $order['calId'] . '/pago'));
        } elseif ($act === 'refund') {
            if ($order['status'] !== 'paid') fail(409, 'Solo se reembolsa un pedido pagado');
            mark_refunded($id, clip(isset($b['note']) ? $b['note'] : 'Reembolsado', 200));
        } else {
            fail(400, 'Acción inválida');
        }
        respond(200, array('order' => order_view(orders()['list'][$id])));

    case 'a_cal':
        require_post();
        $b = body_json();
        $id = isset($b['id']) ? (string) $b['id'] : '';
        $act = isset($b['action']) ? (string) $b['action'] : '';
        $c = cals();
        if (!isset($c['list'][$id])) fail(404, 'Calendario no encontrado');
        $entry = $c['list'][$id];
        if ($act === 'delete') {
            delete_calendar($entry);
            respond(200, array('ok' => true));
        }
        if ($act === 'activate') {
            $order = order_of($entry);
            if ($order && $order['status'] !== 'paid') mark_paid($order['id'], 'cortesia', array('note' => 'Activado por el administrador'));
            $c = cals();
            $c['list'][$id]['status'] = 'active';
            if (empty($c['list'][$id]['activatedAt'])) $c['list'][$id]['activatedAt'] = now_iso();
            cals_save($c);
        } elseif ($act === 'deactivate') {
            $c['list'][$id]['status'] = 'cancelled';
            cals_save($c);
        } else {
            fail(400, 'Acción inválida');
        }
        respond(200, array('cal' => entry_view(cals()['list'][$id])));

    case 'a_settings':
        respond(200, array('settings' => settings_view()));

    case 'a_mail_test':
        // Envía un correo de prueba al correo del administrador (aunque los correos estén desactivados).
        require_post();
        if (rate_hit('mail-test', 6, 600)) fail(429, 'Demasiadas pruebas. Espera unos minutos.');
        $b = body_json();
        $to = strtolower(trim(isset($b['to']) ? (string) $b['to'] : ''));
        if (!valid_email($to)) $to = ADMIN_EMAIL;
        $err = send_template('test', $to, 'es', array(), true);
        if ($err !== '') fail(502, 'No se pudo enviar: ' . $err);
        respond(200, array('ok' => true, 'to' => $to));

    case 'a_tfa_start':
        // Activar la verificación en dos pasos: primero se comprueba que el código llega al correo.
        require_post();
        if (rate_hit('tfa-start', 5, 900)) fail(429, 'Ya enviamos varios códigos. Espera unos minutos.');
        $cfg = config();
        $code = sprintf('%06d', random_int(0, 999999));
        $err = send_template('admin_code', ADMIN_EMAIL, 'es', array('code' => $code), true);
        if ($err !== '') fail(502, 'No se pudo enviar el código: ' . $err . '. Revisa los correos en Ajustes.');
        $cfg['admin']['tfaSetup'] = array('hash' => sign('tfa-setup:' . $code), 'exp' => time() + 600, 'tries' => 0);
        config_save($cfg);
        respond(200, array('ok' => true, 'email' => mask_email(ADMIN_EMAIL)));

    case 'a_tfa_enable':
        require_post();
        $b = body_json();
        $cfg = config();
        $a = $cfg['admin'];
        $setup = isset($a['tfaSetup']) ? $a['tfaSetup'] : null;
        if (!$setup || $setup['exp'] < time() || $setup['tries'] >= 5) fail(400, 'El código venció. Pide uno nuevo.');
        $code = preg_replace('/\D/', '', isset($b['code']) ? (string) $b['code'] : '');
        if (!hash_equals($setup['hash'], sign('tfa-setup:' . $code))) {
            $cfg['admin']['tfaSetup']['tries'] = $setup['tries'] + 1;
            config_save($cfg);
            fail(400, 'Ese código no es correcto');
        }
        // Códigos de respaldo: sirven una vez cada uno si algún día no llega el correo.
        $plain = array();
        $hashes = array();
        for ($i = 0; $i < 8; $i++) {
            $c8 = rnd_code(8);
            $plain[] = substr($c8, 0, 4) . '-' . substr($c8, 4);
            $hashes[] = sign('bk:' . $c8);
        }
        unset($a['tfaSetup']);
        $a['tfa'] = true;
        $a['backup'] = $hashes;
        $cfg['admin'] = $a;
        config_save($cfg);
        respond(200, array('ok' => true, 'backup' => $plain));

    case 'a_tfa_disable':
        require_post();
        $b = body_json();
        $cfg = config();
        if (!password_verify(isset($b['password']) ? (string) $b['password'] : '', $cfg['admin']['passHash'])) fail(403, 'Tu clave no es correcta');
        $cfg['admin']['tfa'] = false;
        unset($cfg['admin']['backup'], $cfg['admin']['tfaSetup'], $cfg['admin']['tfaCode']);
        config_save($cfg);
        respond(200, array('ok' => true));

    case 'a_codes':
        $rows = array_values(codes()['list']);
        sort_desc_by($rows, 'createdAt');
        $stats = code_stats();
        $refs = referrals()['list'];
        $empty = array('paid' => 0, 'pending' => 0, 'revenue' => 0, 'discount' => 0, 'buyers' => 0, 'lastAt' => null);
        foreach ($rows as &$r) {
            $r['label'] = code_label($r);
            $r['stats'] = isset($stats[$r['code']]) ? $stats[$r['code']] : $empty;
            $r['ref'] = isset($refs[$r['code']]) ? $refs[$r['code']] : null;
            if ($r['ref']) $r['ref']['pendingReward'] = max(0, $r['stats']['paid'] - (int) (isset($r['ref']['rewarded']) ? $r['ref']['rewarded'] : 0));
        }
        unset($r);
        respond(200, array('codes' => $rows, 'prices' => settings()['prices'], 'site' => base_url()));

    case 'a_code_orders':
        // Quiénes compraron con un código (para premiar a los promotores).
        $code = clean_code(isset($_GET['code']) ? $_GET['code'] : '');
        $users = users()['list'];
        $cals = cals()['list'];
        $rows = array();
        foreach (orders()['list'] as $o) {
            if (!isset($o['code']) || $o['code'] !== $code || $code === '') continue;
            if (!in_array($o['status'], array('paid', 'pending', 'review', 'rejected'), true) || $o['method'] === 'prueba') continue;
            $v = order_view($o);
            $v['owner'] = owner_label($o['userId'], $users);
            $v['recipient'] = isset($cals[$o['calId']]) ? $cals[$o['calId']]['recipient'] : '';
            $rows[] = $v;
        }
        sort_desc_by($rows, 'createdAt');
        respond(200, array('orders' => $rows));

    case 'a_ref_reward':
        // Marca como entregado el incentivo de un promotor por todas sus ventas pagadas hasta hoy.
        require_post();
        $b = body_json();
        $code = clean_code(isset($b['code']) ? $b['code'] : '');
        $r = referrals();
        if (!isset($r['list'][$code])) fail(404, 'Código de referido no encontrado');
        $stats = code_stats();
        $r['list'][$code]['rewarded'] = isset($stats[$code]) ? (int) $stats[$code]['paid'] : 0;
        $r['list'][$code]['rewardedAt'] = now_iso();
        referrals_save($r);
        respond(200, array('ok' => true));

    case 'a_code_save':
        require_post();
        $b = body_json();
        $code = clean_code(isset($b['code']) ? $b['code'] : '');
        if (strlen($code) < 4 || strlen($code) > 24) fail(400, 'El código debe tener entre 4 y 24 letras o números');
        $type = isset($b['type']) ? (string) $b['type'] : '';
        if (!in_array($type, array('percent', 'amount', 'free'), true)) fail(400, 'Elige el tipo de descuento');
        $value = (int) (isset($b['value']) ? $b['value'] : 0);
        if ($type === 'percent' && ($value < 1 || $value > 100)) fail(400, 'El porcentaje debe ir de 1 a 100');
        if ($type === 'amount' && ($value < 1 || $value > 1000000)) fail(400, 'Escribe el monto del descuento');
        if ($type === 'free') $value = 100;
        $plans = array();
        if (isset($b['plans']) && is_array($b['plans'])) {
            foreach ($b['plans'] as $pl) if (valid_plan($pl)) $plans[] = (int) $pl;
        }
        $expires = isset($b['expires']) ? (string) $b['expires'] : '';
        if ($expires !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $expires)) fail(400, 'Revisa la fecha de vencimiento');
        $ref = isset($b['ref']) && is_array($b['ref']) ? $b['ref'] : null;
        if ($ref !== null && one_line(isset($ref['name']) ? $ref['name'] : '', 60) === '') fail(400, 'Escribe el nombre del promotor');
        if ($ref !== null && $type === 'free') fail(400, 'Un código de referido debe ser un descuento, no una cortesía');
        $all = codes();
        $old = isset($all['list'][$code]) ? $all['list'][$code] : null;
        if ($old && empty($b['update'])) fail(409, 'Ya existe un código con ese nombre');
        $all['list'][$code] = array(
            'code' => $code, 'type' => $type, 'value' => $value, 'plans' => array_values(array_unique($plans)),
            'maxUses' => max(0, (int) (isset($b['maxUses']) ? $b['maxUses'] : 0)), 'uses' => $old ? (int) $old['uses'] : 0,
            'expires' => $expires, 'active' => array_key_exists('active', $b) ? (bool) $b['active'] : true,
            'note' => one_line(isset($b['note']) ? $b['note'] : '', 80), 'createdAt' => $old ? $old['createdAt'] : now_iso(),
        );
        codes_save($all);
        if ($ref !== null) {
            // Código de referido: se guarda a qué promotor pertenece.
            $r = referrals();
            $prev = isset($r['list'][$code]) ? $r['list'][$code] : array();
            $r['list'][$code] = array_merge($prev, array(
                'name' => one_line($ref['name'], 60),
                'contact' => one_line(isset($ref['contact']) ? $ref['contact'] : '', 80),
                'createdAt' => isset($prev['createdAt']) ? $prev['createdAt'] : now_iso(),
            ));
            referrals_save($r);
        }
        respond(200, array('ok' => true));

    case 'a_code_delete':
        require_post();
        $b = body_json();
        $code = clean_code(isset($b['code']) ? $b['code'] : '');
        $all = codes();
        if (!isset($all['list'][$code])) fail(404, 'Código no encontrado');
        unset($all['list'][$code]);
        codes_save($all);
        $r = referrals();
        if (isset($r['list'][$code])) {
            unset($r['list'][$code]);
            referrals_save($r);
        }
        respond(200, array('ok' => true));

    case 'a_settings_save':
        require_post();
        $b = body_json();
        $s = settings();
        if (array_key_exists('season', $b)) {
            $y = (int) $b['season'];
            if ($y !== 0 && ($y < 2020 || $y > 2100)) fail(400, 'Año inválido');
            $s['season'] = $y;
        }
        if (array_key_exists('salesOpen', $b)) $s['salesOpen'] = (bool) $b['salesOpen'];
        if (array_key_exists('payTest', $b)) $s['payTest'] = (bool) $b['payTest'];
        if (isset($b['prices']) && is_array($b['prices'])) {
            foreach (PLANS as $n => $p) {
                if (!isset($b['prices'][$n])) continue;
                $v = (int) $b['prices'][$n];
                if ($v < 0 || $v > 10000000) fail(400, 'Precio inválido');
                $s['prices'][$n] = $v;
            }
        }
        if (isset($b['repeatDiscount'])) {
            $v = (int) $b['repeatDiscount'];
            if ($v < 0 || $v > 90) fail(400, 'El descuento por compra adicional debe ir de 0 a 90%');
            $s['repeatDiscount'] = $v;
        }
        if (isset($b['mp']) && is_array($b['mp'])) {
            if (array_key_exists('enabled', $b['mp'])) $s['mp']['enabled'] = (bool) $b['mp']['enabled'];
            if (isset($b['mp']['token']) && trim((string) $b['mp']['token']) !== '') $s['mp']['token'] = one_line($b['mp']['token'], 200);
            if (!empty($b['mp']['clearToken'])) $s['mp']['token'] = '';
            if (isset($b['mp']['secret']) && trim((string) $b['mp']['secret']) !== '') $s['mp']['secret'] = one_line($b['mp']['secret'], 200);
        }
        if (isset($b['transfer']) && is_array($b['transfer'])) {
            if (array_key_exists('enabled', $b['transfer'])) $s['transfer']['enabled'] = (bool) $b['transfer']['enabled'];
            foreach (array('bank' => 60, 'type' => 40, 'number' => 40, 'holder' => 80, 'rut' => 20, 'email' => 120) as $k => $max) {
                if (array_key_exists($k, $b['transfer'])) $s['transfer'][$k] = one_line($b['transfer'][$k], $max);
            }
            if (array_key_exists('whatsapp', $b['transfer'])) {
                $wa = preg_replace('/[^0-9+]/', '', (string) $b['transfer']['whatsapp']);
                if ($wa !== '' && strlen(preg_replace('/\D/', '', $wa)) < 8) fail(400, 'Revisa el número de WhatsApp');
                $s['transfer']['whatsapp'] = $wa;
            }
        }
        if (isset($b['mail']) && is_array($b['mail'])) {
            if (array_key_exists('enabled', $b['mail'])) $s['mail']['enabled'] = (bool) $b['mail']['enabled'];
            foreach (array('from', 'notify', 'user') as $k) {
                if (!array_key_exists($k, $b['mail'])) continue;
                $v = strtolower(one_line($b['mail'][$k], 120));
                if ($v !== '' && !valid_email($v)) fail(400, 'Revisa el correo ' . ($k === 'from' ? 'remitente' : ($k === 'user' ? 'de usuario SMTP' : 'de avisos')));
                $s['mail'][$k] = $v;
            }
            if (array_key_exists('fromName', $b['mail'])) $s['mail']['fromName'] = one_line($b['mail']['fromName'], 60);
            if (array_key_exists('host', $b['mail'])) {
                $hst = strtolower(trim((string) $b['mail']['host']));
                if ($hst !== '' && !preg_match('/^[a-z0-9.\-]{3,100}$/', $hst)) fail(400, 'Revisa el servidor de correo');
                $s['mail']['host'] = $hst;
            }
            if (array_key_exists('port', $b['mail'])) {
                $pt = (int) $b['mail']['port'];
                if ($pt < 1 || $pt > 65535) fail(400, 'Revisa el puerto del correo');
                $s['mail']['port'] = $pt;
            }
            if (array_key_exists('secure', $b['mail']) && in_array($b['mail']['secure'], array('ssl', 'tls', 'none'), true)) $s['mail']['secure'] = $b['mail']['secure'];
            if (isset($b['mail']['pass']) && (string) $b['mail']['pass'] !== '') $s['mail']['pass'] = substr((string) $b['mail']['pass'], 0, 200);
            if (!empty($b['mail']['clearPass'])) $s['mail']['pass'] = '';
        }
        if (isset($b['tbk']) && is_array($b['tbk'])) {
            if (array_key_exists('enabled', $b['tbk'])) $s['tbk']['enabled'] = (bool) $b['tbk']['enabled'];
            if (array_key_exists('env', $b['tbk']) && in_array($b['tbk']['env'], array('integracion', 'produccion'), true)) $s['tbk']['env'] = $b['tbk']['env'];
            if (array_key_exists('commerce', $b['tbk'])) $s['tbk']['commerce'] = preg_replace('/\D/', '', (string) $b['tbk']['commerce']);
            if (isset($b['tbk']['key']) && trim((string) $b['tbk']['key']) !== '') $s['tbk']['key'] = one_line($b['tbk']['key'], 200);
            if (!empty($b['tbk']['clearKey'])) $s['tbk']['key'] = '';
        }
        if (isset($b['contact']) && is_array($b['contact'])) {
            if (array_key_exists('email', $b['contact'])) {
                $v = strtolower(one_line($b['contact']['email'], 120));
                if ($v !== '' && !valid_email($v)) fail(400, 'Revisa el correo de contacto');
                $s['contact']['email'] = $v;
            }
            if (array_key_exists('whatsapp', $b['contact'])) $s['contact']['whatsapp'] = preg_replace('/[^0-9+]/', '', (string) $b['contact']['whatsapp']);
        }
        if (isset($b['free']) && is_array($b['free'])) {
            $f = $s['free'];
            if (array_key_exists('until', $b['free'])) {
                $d = trim((string) $b['free']['until']);
                if ($d !== '' && (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $d, $mm) || !checkdate((int) $mm[2], (int) $mm[3], (int) $mm[1]))) fail(400, 'Revisa la fecha de término');
                $f['until'] = $d;
            }
            if (array_key_exists('perUser', $b['free'])) {
                $n = (int) $b['free']['perUser'];
                if ($n < 0 || $n > 50) fail(400, 'Calendarios gratis por cuenta: de 0 a 50 (0 = sin límite)');
                $f['perUser'] = $n;
            }
            if (array_key_exists('on', $b['free'])) $f['on'] = (bool) $b['free']['on'];
            if ($f['on']) {
                if ($f['until'] === '') fail(400, 'Elige hasta qué día es gratis');
                if ($f['until'] < today_iso()) fail(400, 'Esa fecha ya pasó: elige hoy o un día después');
                // Se pide verificar el correo de cada cliente con un código: sin correos activos no se puede.
                if (empty($s['mail']['enabled'])) fail(400, 'Para activar el modo gratis primero activa los correos en Ajustes: con ellos se verifica el correo de cada cliente.');
            }
            $s['free'] = $f;
        }
        settings_save($s);
        respond(200, array('settings' => settings_view()));

    case 'a_comp':
        require_post();
        $b = body_json();
        $plan = valid_plan(isset($b['plan']) ? $b['plan'] : 0);
        if (!$plan) fail(400, 'Elige un plan');
        $email = strtolower(trim(isset($b['email']) ? (string) $b['email'] : ''));
        $owner = 'admin';
        if ($email !== '') {
            $u = users();
            if (!isset($u['emails'][$email])) fail(404, 'No hay ningún cliente con ese correo. Pídele que cree su cuenta primero.');
            $owner = $u['emails'][$email];
        }
        $entry = new_calendar($owner, $plan, one_line(isset($b['recipient']) ? $b['recipient'] : '', 40), true);
        respond(200, array('cal' => entry_view($entry)));

    case 'a_stats':
        $days = isset($_GET['days']) ? (int) $_GET['days'] : 30;
        if (!in_array($days, array(7, 30, 90), true)) $days = 30;
        stats_import_files();
        respond(200, stats_report($days));

    case 'a_journey':
        $u = user_get(isset($_GET['u']) ? (string) $_GET['u'] : '');
        if (!$u) fail(404, 'Cliente no encontrado');
        respond(200, array('user' => public_user($u) + array('createdAt' => $u['createdAt'], 'tracked' => isset($u['vids']) ? count($u['vids']) : 0),
            'visits' => stats_journey($u)));

    // Quienes crearon su cuenta y todavía no compran: para escribirles con un descuento
    case 'a_recover':
        $paid = stats_paid_users();
        $pend = array();
        foreach (orders()['list'] as $o) {
            if ($o['status'] === 'pending' && (!isset($pend[$o['userId']]) || $o['createdAt'] > $pend[$o['userId']]['at'])) {
                $pend[$o['userId']] = array('at' => $o['createdAt'], 'plan' => (int) $o['plan'], 'amount' => (int) $o['amount']);
            }
        }
        $list = array();
        foreach (users()['list'] as $u) {
            if (!isset($paid[$u['id']])) $list[$u['id']] = $u;
        }
        $progress = stats_progress($list);
        $rows = array();
        foreach ($list as $u) {
            $p = $progress[$u['id']];
            $pe = isset($pend[$u['id']]) ? $pend[$u['id']] : null;
            $rows[] = array_merge(public_user($u), array(
                'createdAt' => $u['createdAt'],
                'lastLoginAt' => isset($u['lastLoginAt']) ? $u['lastLoginAt'] : null,
                'lastSeen' => $p['lastSeen'],
                'stage' => $pe ? ($p['rank'] >= 5 ? $p['stage'] : 'Tiene un pedido sin pagar') : $p['stage'],
                'plan' => $pe ? $pe['plan'] : $p['plan'],
                'amount' => $pe ? $pe['amount'] : 0,
                'tracked' => isset($u['vids']) && is_array($u['vids']) ? count($u['vids']) : 0,
                'contactedAt' => isset($u['recoverAt']) ? $u['recoverAt'] : null,
            ));
        }
        usort($rows, function ($a, $b) {
            $x = $a['lastSeen'] ?: $a['createdAt'];
            $y = $b['lastSeen'] ?: $b['createdAt'];
            return strcmp($y, $x);
        });
        $codes = array();
        foreach (codes()['list'] as $c) {
            if (!empty($c['active']) && $c['type'] !== 'free' && (empty($c['expires']) || $c['expires'] >= today_iso())) {
                $codes[] = array('code' => $c['code'], 'label' => code_label($c));
            }
        }
        respond(200, array('users' => $rows, 'recover' => settings()['recover'], 'codes' => $codes, 'site' => base_url(), 'now' => now_ms()));

    case 'a_recover_save':
        require_post();
        $b = body_json();
        $s = settings();
        $code = clean_code(isset($b['code']) ? $b['code'] : '');
        if ($code !== '' && !isset(codes()['list'][$code])) fail(404, 'Ese código no existe');
        $s['recover'] = array('code' => $code, 'text' => clip(isset($b['text']) ? $b['text'] : '', 600));
        settings_save($s);
        respond(200, array('recover' => $s['recover']));

    case 'a_recover_mark':
        require_post();
        $b = body_json();
        $uid = isset($b['userId']) ? (string) $b['userId'] : '';
        $u = users();
        if (!isset($u['list'][$uid])) fail(404, 'Cliente no encontrado');
        if (!empty($b['done'])) $u['list'][$uid]['recoverAt'] = now_iso();
        else unset($u['list'][$uid]['recoverAt']);
        users_save($u);
        respond(200, array('contactedAt' => isset($u['list'][$uid]['recoverAt']) ? $u['list'][$uid]['recoverAt'] : null));

    case 'a_user_link':
        require_post();
        $b = body_json();
        $uid = isset($b['userId']) ? (string) $b['userId'] : '';
        if (!user_get($uid)) fail(404, 'Cliente no encontrado');
        respond(200, array('link' => make_reset_link($uid, 24)));
}

fail(404, 'No encontrado');
