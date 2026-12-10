<?php
/*
 * Calendario de Adviento — datos en MySQL / MariaDB · desarrollado por analize
 *
 * El resto del sitio sigue usando db_get()/db_put() con las mismas colecciones (users, cals, orders...).
 * Aquí cada colección se lee de sus tablas y, al guardar, solo se escriben las filas que cambiaron.
 * Todas las consultas son preparadas (PDO, sin emulación): los datos nunca se mezclan con el SQL,
 * así que no hay inyección SQL. Los nombres de tablas y columnas salen solo de este archivo.
 *
 * Si lib/db.php no tiene datos de conexión, el sitio sigue guardando en archivos (data/) como antes.
 */
if (!defined('ADV')) { http_response_code(404); exit; }

if (is_file(__DIR__ . '/db.php')) require __DIR__ . '/db.php';

function store_on()
{
    return defined('DB_NAME') && DB_NAME !== '';
}

/** Colecciones que viven en la base de datos. */
function store_handles($name)
{
    return in_array($name, array('config', 'settings', 'referrals', 'consents', 'users', 'cals', 'orders', 'codes', 'limits', 'resets'), true)
        || preg_match('#^cal/[a-f0-9]{12}$#', $name);
}

/** Colecciones que se guardan enteras como un documento JSON en adv_config (sin tabla propia). */
function st_doc($name)
{
    return in_array($name, array('config', 'settings', 'referrals', 'consents'), true);
}

/** Conexión (una por visita). Si falla, el sitio responde "no disponible" sin mostrar detalles. */
function pdo()
{
    static $pdo = null;
    if ($pdo) return $pdo;
    try {
        $dsn = 'mysql:host=' . DB_HOST . ';port=' . (int) DB_PORT . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, array(
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false, // consultas preparadas de verdad en el servidor
            PDO::ATTR_STRINGIFY_FETCHES => false,
            PDO::ATTR_TIMEOUT => 10,
        ));
        $pdo->exec("SET time_zone = '+00:00'");
        $pdo->exec("SET SESSION sql_mode = 'STRICT_ALL_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
    } catch (PDOException $e) {
        $pdo = null;
        error_log('[adviento] MySQL: no se pudo conectar (' . $e->getCode() . ')');
        fail(503, 'El sitio está en mantención. Intenta de nuevo en unos minutos.');
    }
    store_boot($pdo);
    return $pdo;
}

/** Revisa que existan las tablas y, la primera vez, copia los datos que había en archivos. */
function store_boot($pdo)
{
    try {
        $schema = $pdo->query("SELECT `value` FROM `adv_config` WHERE `name` = 'schema'")->fetchColumn();
    } catch (PDOException $e) {
        error_log('[adviento] MySQL: faltan las tablas (importa base-de-datos/adviento.sql)');
        fail(503, 'El sitio está en mantención. Intenta de nuevo en unos minutos.');
    }
    if ($schema === false) $pdo->exec("INSERT INTO `adv_config` (`name`, `value`, `updated_at`) VALUES ('schema', '1', UTC_TIMESTAMP())");
    $done = $pdo->query("SELECT `value` FROM `adv_config` WHERE `name` = 'imported'")->fetchColumn();
    if ($done !== false) return;
    db_lock();
    $done = $pdo->query("SELECT `value` FROM `adv_config` WHERE `name` = 'imported'")->fetchColumn();
    if ($done === false) store_import_files($pdo);
}

/* ------------------------------------------------------------------ */
/* Conversión de valores                                               */
/* ------------------------------------------------------------------ */
/** Fecha ISO (como la usa el sitio) → DATETIME en UTC. */
function st_t($iso, $default = null)
{
    if ($iso === null || $iso === '') return $default;
    $ts = strtotime((string) $iso);
    return $ts === false ? $default : gmdate('Y-m-d H:i:s', $ts);
}

/** DATETIME en UTC → fecha ISO. */
function st_iso($v)
{
    if ($v === null || $v === '') return null;
    $ts = strtotime($v . ' UTC');
    return $ts === false ? null : gmdate('c', $ts);
}

function st_now()
{
    return gmdate('Y-m-d H:i:s');
}

/** Datos que no tienen columna propia se guardan juntos en "extra" (JSON), para no perder nada. */
function st_extra($rec, $known)
{
    $rest = array_diff_key($rec, array_flip($known));
    return $rest ? json_encode($rest, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null;
}

function st_merge_extra($rec, $extra)
{
    if ($extra === null || $extra === '') return $rec;
    $more = json_decode($extra, true);
    return is_array($more) ? $rec + $more : $rec;
}

function st_str($v, $max)
{
    $s = (string) $v;
    return function_exists('mb_substr') ? mb_substr($s, 0, $max, 'UTF-8') : substr($s, 0, $max);
}

/* ------------------------------------------------------------------ */
/* Filas ↔ registros del sitio                                         */
/* ------------------------------------------------------------------ */
function st_user_row($u)
{
    $v = isset($u['verify']) && is_array($u['verify']) ? $u['verify'] : null;
    return array(
        'id' => (string) $u['id'],
        'name' => st_str($u['name'], 60),
        'email' => st_str($u['email'], 120),
        'pass_hash' => (string) $u['passHash'],
        'session_version' => isset($u['sv']) ? (string) $u['sv'] : '',
        'lang' => isset($u['lang']) && $u['lang'] === 'en' ? 'en' : 'es',
        'verified' => (!isset($u['verified']) || $u['verified'] === true) ? 1 : 0,
        'verify_hash' => $v ? (string) $v['hash'] : null,
        'verify_expires' => $v ? (int) $v['exp'] : null,
        'verify_tries' => $v ? (int) $v['tries'] : 0,
        'verify_sent' => $v && isset($v['sentAt']) ? (int) $v['sentAt'] : null,
        'extra' => st_extra($u, array('id', 'name', 'email', 'passHash', 'sv', 'lang', 'verified', 'verify', 'createdAt', 'lastLoginAt')),
        'created_at' => st_t(isset($u['createdAt']) ? $u['createdAt'] : null, st_now()),
        'last_login_at' => st_t(isset($u['lastLoginAt']) ? $u['lastLoginAt'] : null),
    );
}

function st_user_rec($r)
{
    $u = array('id' => $r['id'], 'name' => $r['name'], 'email' => $r['email'], 'passHash' => $r['pass_hash'],
        'sv' => $r['session_version'], 'lang' => $r['lang'], 'verified' => (int) $r['verified'] === 1,
        'createdAt' => st_iso($r['created_at']), 'lastLoginAt' => st_iso($r['last_login_at']));
    if ($r['verify_hash'] !== null) {
        $u['verify'] = array('hash' => $r['verify_hash'], 'exp' => (int) $r['verify_expires'], 'tries' => (int) $r['verify_tries']);
        if ($r['verify_sent'] !== null) $u['verify']['sentAt'] = (int) $r['verify_sent'];
    }
    return st_merge_extra($u, $r['extra']);
}

function st_cal_row($e)
{
    return array(
        'id' => (string) $e['id'],
        'user_id' => (string) $e['userId'],
        'slug' => (string) $e['slug'],
        'plan' => (int) $e['plan'],
        'season' => (int) $e['season'],
        'status' => (string) $e['status'],
        'recipient' => st_str(isset($e['recipient']) ? $e['recipient'] : '', 40),
        'privacy' => isset($e['privacy']) && $e['privacy'] === 'private' ? 'private' : 'public',
        'key_hash' => !empty($e['keyHash']) ? (string) $e['keyHash'] : null,
        'key_version' => !empty($e['keyVer']) ? (string) $e['keyVer'] : null,
        'order_id' => (string) $e['orderId'],
        'filled' => isset($e['filled']) ? (int) $e['filled'] : 0,
        'opened' => isset($e['opened']) ? (int) $e['opened'] : 0,
        'views' => isset($e['views']) ? (int) $e['views'] : 0,
        'last_view_at' => st_t(isset($e['lastViewAt']) ? $e['lastViewAt'] : null),
        'extra' => st_extra($e, array('id', 'userId', 'slug', 'plan', 'season', 'status', 'recipient', 'privacy', 'keyHash', 'keyVer',
            'orderId', 'filled', 'opened', 'views', 'lastViewAt', 'createdAt', 'activatedAt')),
        'created_at' => st_t(isset($e['createdAt']) ? $e['createdAt'] : null, st_now()),
        'activated_at' => st_t(isset($e['activatedAt']) ? $e['activatedAt'] : null),
    );
}

function st_cal_rec($r)
{
    $e = array('id' => $r['id'], 'userId' => $r['user_id'], 'slug' => $r['slug'], 'plan' => (int) $r['plan'], 'season' => (int) $r['season'],
        'status' => $r['status'], 'recipient' => $r['recipient'], 'privacy' => $r['privacy'], 'orderId' => $r['order_id'],
        'filled' => (int) $r['filled'], 'opened' => (int) $r['opened'], 'views' => (int) $r['views'], 'lastViewAt' => st_iso($r['last_view_at']),
        'createdAt' => st_iso($r['created_at']), 'activatedAt' => st_iso($r['activated_at']));
    if ($r['key_hash'] !== null) $e['keyHash'] = $r['key_hash'];
    if ($r['key_version'] !== null) $e['keyVer'] = $r['key_version'];
    return st_merge_extra($e, $r['extra']);
}

const ST_ORDER_COLS = array(
    // registro => array(columna, tipo)   tipo: s texto · n texto o NULL · i número · in número o NULL · b sí/no · t fecha
    'id' => array('id', 's'), 'userId' => array('user_id', 's'), 'calId' => array('cal_id', 'n'), 'plan' => array('plan', 'i'),
    'base' => array('base', 'in'), 'discount' => array('discount', 'i'), 'amount' => array('amount', 'i'),
    'method' => array('method', 's'), 'status' => array('status', 's'), 'code' => array('code', 'n'), 'codeLabel' => array('code_label', 'n'),
    'codeCounted' => array('code_counted', 'b'), 'rut' => array('rut', 'n'), 'payerEmail' => array('payer_email', 'n'), 'note' => array('note', 'n'),
    'mpPrefId' => array('mp_pref_id', 'n'), 'mpPaymentId' => array('mp_payment_id', 'n'), 'mpStatus' => array('mp_status', 'n'),
    'tbkStatus' => array('tbk_status', 'n'), 'tbkAuth' => array('tbk_auth', 'n'), 'tbkCard' => array('tbk_card', 'n'),
    'createdAt' => array('created_at', 't'), 'updatedAt' => array('updated_at', 't'), 'paidAt' => array('paid_at', 't'), 'reviewAt' => array('review_at', 't'),
);

function st_order_row($o)
{
    $row = array();
    foreach (ST_ORDER_COLS as $k => $c) {
        $v = isset($o[$k]) ? $o[$k] : null;
        switch ($c[1]) {
            case 's': $row[$c[0]] = (string) $v; break;
            case 'n': $row[$c[0]] = $v === null || $v === '' ? null : (string) $v; break;
            case 'i': $row[$c[0]] = (int) $v; break;
            case 'in': $row[$c[0]] = $v === null ? null : (int) $v; break;
            case 'b': $row[$c[0]] = empty($v) ? 0 : 1; break;
            case 't': $row[$c[0]] = st_t($v, in_array($k, array('createdAt', 'updatedAt'), true) ? st_now() : null); break;
        }
    }
    if ($row['note'] !== null) $row['note'] = st_str($row['note'], 200);
    $row['extra'] = st_extra($o, array_keys(ST_ORDER_COLS));
    return $row;
}

function st_order_rec($r)
{
    $o = array();
    foreach (ST_ORDER_COLS as $k => $c) {
        $v = $r[$c[0]];
        if ($c[1] === 'b') { if ((int) $v === 1) $o[$k] = true; continue; }
        if ($v === null) { if (in_array($k, array('paidAt', 'reviewAt', 'calId'), true)) $o[$k] = null; continue; }
        $o[$k] = $c[1] === 't' ? st_iso($v) : ($c[1] === 'i' || $c[1] === 'in' ? (int) $v : $v);
    }
    return st_merge_extra($o, $r['extra']);
}

function st_code_row($c)
{
    $plans = isset($c['plans']) && is_array($c['plans']) ? array_map('intval', $c['plans']) : array();
    return array(
        'code' => (string) $c['code'], 'type' => (string) $c['type'], 'value' => (int) $c['value'], 'plans' => implode(',', $plans),
        'max_uses' => (int) $c['maxUses'], 'uses' => (int) $c['uses'],
        'expires' => !empty($c['expires']) ? (string) $c['expires'] : null, 'active' => empty($c['active']) ? 0 : 1,
        'note' => st_str(isset($c['note']) ? $c['note'] : '', 80), 'created_at' => st_t(isset($c['createdAt']) ? $c['createdAt'] : null, st_now()),
    );
}

function st_code_rec($r)
{
    return array('code' => $r['code'], 'type' => $r['type'], 'value' => (int) $r['value'],
        'plans' => $r['plans'] === '' ? array() : array_map('intval', explode(',', $r['plans'])),
        'maxUses' => (int) $r['max_uses'], 'uses' => (int) $r['uses'], 'expires' => $r['expires'] === null ? '' : (string) $r['expires'],
        'active' => (int) $r['active'] === 1, 'note' => $r['note'], 'createdAt' => st_iso($r['created_at']));
}

function st_day_row($calId, $n, $d)
{
    return array(
        'cal_id' => $calId, 'day' => (int) $n,
        'title' => st_str(isset($d['title']) ? $d['title'] : '', 120),
        'message' => st_str(isset($d['message']) ? $d['message'] : '', 2000),
        'hint' => st_str(isset($d['hint']) ? $d['hint'] : '', 200),
        'photo' => isset($d['photo']) ? (string) $d['photo'] : '',
        'opened_at' => st_t(isset($d['openedAt']) ? $d['openedAt'] : null),
        'updated_at' => st_t(isset($d['updatedAt']) ? $d['updatedAt'] : null),
    );
}

function st_content_row($calId, $c)
{
    $s = isset($c['settings']) && is_array($c['settings']) ? $c['settings'] : array();
    return array(
        'cal_id' => $calId,
        'kicker' => st_str(isset($s['kicker']) ? $s['kicker'] : '', 40),
        'subtitle' => st_str(isset($s['subtitle']) ? $s['subtitle'] : '', 80),
        'from_name' => st_str(isset($s['from']) ? $s['from'] : '', 60),
        'theme' => isset($s['theme']) && in_array($s['theme'], THEME_IDS, true) ? $s['theme'] : 'rosa',
        'views' => isset($c['views']) ? (int) $c['views'] : 0,
        'last_view_at' => st_t(isset($c['lastViewAt']) ? $c['lastViewAt'] : null),
    );
}

/* ------------------------------------------------------------------ */
/* Lectura y escritura por colección                                   */
/* ------------------------------------------------------------------ */
/** Lo último que se leyó o escribió de cada colección: así se escriben solo los cambios. */
function &st_snap()
{
    static $snap = array();
    return $snap;
}

/** Convierte el valor que usa el sitio en filas de la base de datos: [tabla => [clave => fila]]. */
function st_rows($name, $value)
{
    $out = array();
    if (st_doc($name)) {
        $out['adv_config'] = array($name => array('name' => $name, 'value' => json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)));
    } elseif ($name === 'users') {
        $rows = array();
        foreach ((isset($value['list']) ? $value['list'] : array()) as $u) $rows[$u['id']] = st_user_row($u);
        $out['adv_users'] = $rows;
    } elseif ($name === 'cals') {
        $rows = array();
        foreach ((isset($value['list']) ? $value['list'] : array()) as $e) $rows[$e['id']] = st_cal_row($e);
        $out['adv_calendars'] = $rows;
    } elseif ($name === 'orders') {
        $rows = array();
        foreach ((isset($value['list']) ? $value['list'] : array()) as $o) $rows[$o['id']] = st_order_row($o);
        $out['adv_orders'] = $rows;
    } elseif ($name === 'codes') {
        $rows = array();
        foreach ((isset($value['list']) ? $value['list'] : array()) as $c) $rows[$c['code']] = st_code_row($c);
        $out['adv_codes'] = $rows;
    } elseif ($name === 'limits') {
        $rows = array();
        foreach ($value as $k => $l) {
            if (!is_array($l)) continue;
            $rows[$k] = array('k' => (string) $k, 'hits' => isset($l['n']) ? (int) $l['n'] : 0, 'reset_at' => isset($l['reset']) ? (int) $l['reset'] : 0,
                'locked_until' => isset($l['lock']) ? (int) $l['lock'] : null);
        }
        $out['adv_rate_limits'] = $rows;
    } elseif ($name === 'resets') {
        $rows = array();
        foreach ($value as $k => $r) {
            if (is_array($r) && isset($r['u'])) $rows[$k] = array('token_hash' => (string) $k, 'user_id' => (string) $r['u'], 'expires_at' => (int) $r['exp']);
        }
        $out['adv_password_resets'] = $rows;
    } else { // cal/<id>
        $id = substr($name, 4);
        $out['adv_calendar_content'] = $value ? array($id => st_content_row($id, $value)) : array();
        $days = array();
        if (isset($value['days']) && is_array($value['days'])) {
            foreach ($value['days'] as $n => $d) $days[$id . ':' . (int) $n] = st_day_row($id, $n, $d);
        }
        $out['adv_calendar_days'] = $days;
    }
    return $out;
}

const ST_KEYS = array(
    'adv_config' => array('name'), 'adv_users' => array('id'), 'adv_calendars' => array('id'), 'adv_orders' => array('id'),
    'adv_codes' => array('code'), 'adv_rate_limits' => array('k'), 'adv_password_resets' => array('token_hash'),
    'adv_calendar_content' => array('cal_id'), 'adv_calendar_days' => array('cal_id', 'day'),
);

function store_read($name, $fallback)
{
    $pdo = pdo();
    if (st_doc($name)) {
        $st = $pdo->prepare('SELECT `value` FROM `adv_config` WHERE `name` = ?');
        $st->execute(array($name));
        $raw = $st->fetchColumn();
        $value = $raw === false ? null : json_decode($raw, true);
        if (!is_array($value)) {
            st_remember($name, $raw === false ? array() : st_rows($name, array()));
            return $fallback;
        }
    } elseif ($name === 'users') {
        $value = array('list' => array(), 'emails' => array());
        foreach ($pdo->query('SELECT * FROM `adv_users` ORDER BY `created_at`, `id`') as $r) {
            $u = st_user_rec($r);
            $value['list'][$u['id']] = $u;
            $value['emails'][strtolower($u['email'])] = $u['id'];
        }
    } elseif ($name === 'cals') {
        $value = array('list' => array(), 'slugs' => array());
        foreach ($pdo->query('SELECT * FROM `adv_calendars` ORDER BY `created_at`, `id`') as $r) {
            $e = st_cal_rec($r);
            $value['list'][$e['id']] = $e;
            $value['slugs'][$e['slug']] = $e['id'];
        }
    } elseif ($name === 'orders') {
        $value = array('list' => array());
        foreach ($pdo->query('SELECT * FROM `adv_orders` ORDER BY `created_at`, `id`') as $r) {
            $o = st_order_rec($r);
            $value['list'][$o['id']] = $o;
        }
    } elseif ($name === 'codes') {
        $value = array('list' => array());
        foreach ($pdo->query('SELECT * FROM `adv_codes` ORDER BY `created_at`, `code`') as $r) {
            $c = st_code_rec($r);
            $value['list'][$c['code']] = $c;
        }
    } elseif ($name === 'limits') {
        $value = array();
        foreach ($pdo->query('SELECT * FROM `adv_rate_limits`') as $r) {
            $l = array('n' => (int) $r['hits'], 'reset' => (int) $r['reset_at']);
            if ($r['locked_until'] !== null) $l['lock'] = (int) $r['locked_until'];
            $value[$r['k']] = $l;
        }
    } elseif ($name === 'resets') {
        $value = array();
        foreach ($pdo->query('SELECT * FROM `adv_password_resets`') as $r) $value[$r['token_hash']] = array('u' => $r['user_id'], 'exp' => (int) $r['expires_at']);
    } else { // cal/<id>
        $id = substr($name, 4);
        $st = $pdo->prepare('SELECT * FROM `adv_calendar_content` WHERE `cal_id` = ?');
        $st->execute(array($id));
        $c = $st->fetch();
        $st = $pdo->prepare('SELECT * FROM `adv_calendar_days` WHERE `cal_id` = ? ORDER BY `day`');
        $st->execute(array($id));
        $days = array();
        foreach ($st->fetchAll() as $d) {
            $days[(int) $d['day']] = array('title' => $d['title'], 'message' => $d['message'], 'hint' => $d['hint'], 'photo' => $d['photo'],
                'openedAt' => st_iso($d['opened_at']), 'updatedAt' => st_iso($d['updated_at']));
        }
        if (!$c && !$days) {
            st_remember($name, st_rows($name, array()));
            return $fallback;
        }
        $value = array(
            'settings' => $c ? array('kicker' => $c['kicker'], 'subtitle' => $c['subtitle'], 'from' => $c['from_name'], 'theme' => $c['theme']) : array(),
            'days' => $days,
            'views' => $c ? (int) $c['views'] : 0,
            'lastViewAt' => $c ? st_iso($c['last_view_at']) : null,
        );
    }
    st_remember($name, st_rows($name, $value));
    return $value;
}

function st_remember($name, $rows)
{
    $snap = &st_snap();
    $snap[$name] = $rows;
}

function store_write($name, $value)
{
    $snap = &st_snap();
    if (!isset($snap[$name])) store_read($name, array());
    $old = $snap[$name];
    $new = st_rows($name, $value);
    $pdo = pdo();
    $pdo->beginTransaction();
    try {
        // Primero la portada (si es un calendario nuevo, su fila ya existe) y después las ventanas.
        foreach ($new as $table => $rows) st_sync($pdo, $table, isset($old[$table]) ? $old[$table] : array(), $rows, st_doc($name));
        $pdo->commit();
    } catch (Exception $e) {
        $pdo->rollBack();
        error_log('[adviento] MySQL al guardar ' . preg_replace('/[^a-z\/0-9]/', '', $name) . ': ' . $e->getMessage());
        fail(500, 'No se pudieron guardar los datos. Intenta de nuevo.');
    }
    $snap[$name] = $new;
}

function store_remove($name)
{
    // Solo se usa para el contenido de un calendario (al eliminarlo).
    $id = substr($name, 4);
    $pdo = pdo();
    $st = $pdo->prepare('DELETE FROM `adv_calendar_days` WHERE `cal_id` = ?');
    $st->execute(array($id));
    $st = $pdo->prepare('DELETE FROM `adv_calendar_content` WHERE `cal_id` = ?');
    $st->execute(array($id));
    $snap = &st_snap();
    unset($snap[$name]);
}

/** Escribe solo las diferencias entre lo que había ($old) y lo nuevo ($new). */
function st_sync($pdo, $table, $old, $new, $isConfig = false)
{
    $keys = ST_KEYS[$table];
    $where = implode(' AND ', array_map(function ($k) { return '`' . $k . '` = ?'; }, $keys));
    $keyVals = function ($row) use ($keys) {
        $v = array();
        foreach ($keys as $k) $v[] = $row[$k];
        return $v;
    };
    foreach ($old as $id => $row) {
        if (isset($new[$id])) continue;
        $st = $pdo->prepare('DELETE FROM `' . $table . '` WHERE ' . $where);
        $st->execute($keyVals($row));
    }
    foreach ($new as $id => $row) {
        if ($isConfig) $row['updated_at'] = st_now();
        if (!isset($old[$id])) {
            $cols = array_keys($row);
            $sql = 'INSERT INTO `' . $table . '` (`' . implode('`, `', $cols) . '`) VALUES (' . implode(', ', array_fill(0, count($cols), '?')) . ')';
            if ($isConfig) $sql .= ' ON DUPLICATE KEY UPDATE `value` = VALUES(`value`), `updated_at` = VALUES(`updated_at`)';
            $st = $pdo->prepare($sql);
            $st->execute(array_values($row));
            continue;
        }
        $prev = $old[$id];
        if ($isConfig) $prev['updated_at'] = $row['updated_at'];
        $changed = array();
        foreach ($row as $col => $v) {
            if (!array_key_exists($col, $prev) || $prev[$col] !== $v) $changed[$col] = $v;
        }
        if (!$changed) continue;
        $set = implode(', ', array_map(function ($c) { return '`' . $c . '` = ?'; }, array_keys($changed)));
        $st = $pdo->prepare('UPDATE `' . $table . '` SET ' . $set . ' WHERE ' . $where);
        $st->execute(array_merge(array_values($changed), $keyVals($row)));
    }
}

/* ------------------------------------------------------------------ */
/* Primera vez: copiar a la base de datos lo que había en data/        */
/* ------------------------------------------------------------------ */
function store_import_files($pdo)
{
    $hasFiles = is_file(DATA_DIR . '/config.php');
    $pdo->beginTransaction();
    try {
        $counts = array();
        if ($hasFiles) {
            $users = db_read_file('users', array());
            $userRows = array();
            foreach ((isset($users['list']) ? $users['list'] : array()) as $u) $userRows[$u['id']] = st_user_row($u);
            st_sync($pdo, 'adv_users', array(), $userRows);

            $cals = db_read_file('cals', array());
            $calRows = array();
            foreach ((isset($cals['list']) ? $cals['list'] : array()) as $e) $calRows[$e['id']] = st_cal_row($e);
            st_sync($pdo, 'adv_calendars', array(), $calRows);
            foreach (array_keys($calRows) as $id) {
                $content = db_read_file('cal/' . $id, null);
                if (!is_array($content)) continue;
                foreach (st_rows('cal/' . $id, $content) as $table => $rows) st_sync($pdo, $table, array(), $rows);
            }

            $orders = db_read_file('orders', array());
            $orderRows = array();
            foreach ((isset($orders['list']) ? $orders['list'] : array()) as $o) {
                if (!empty($o['calId']) && !isset($calRows[$o['calId']])) $o['calId'] = null; // calendario ya eliminado
                $orderRows[$o['id']] = st_order_row($o);
            }
            st_sync($pdo, 'adv_orders', array(), $orderRows);

            $codes = db_read_file('codes', array());
            $codeRows = array();
            foreach ((isset($codes['list']) ? $codes['list'] : array()) as $c) $codeRows[$c['code']] = st_code_row($c);
            st_sync($pdo, 'adv_codes', array(), $codeRows);

            $resets = array();
            foreach (db_read_file('resets', array()) as $k => $r) {
                if (is_array($r) && isset($r['u'], $userRows[$r['u']]) && (int) $r['exp'] > time()) $resets[$k] = $r;
            }
            foreach (st_rows('resets', $resets) as $table => $rows) st_sync($pdo, $table, array(), $rows);

            foreach (array('config', 'settings', 'referrals') as $n) {
                $v = db_read_file($n, null);
                if (is_array($v)) foreach (st_rows($n, $v) as $table => $rows) st_sync($pdo, $table, array(), $rows, true);
            }
            $counts = array('users' => count($userRows), 'calendars' => count($calRows), 'orders' => count($orderRows), 'codes' => count($codeRows));
        }
        $st = $pdo->prepare("INSERT INTO `adv_config` (`name`, `value`, `updated_at`) VALUES ('imported', ?, UTC_TIMESTAMP())");
        $st->execute(array(json_encode(array('at' => gmdate('c'), 'fromFiles' => $hasFiles, 'counts' => $counts))));
        $pdo->commit();
        if ($hasFiles) error_log('[adviento] Datos copiados de data/ a MySQL: ' . json_encode($counts));
    } catch (Exception $e) {
        $pdo->rollBack();
        error_log('[adviento] MySQL: no se pudieron copiar los datos de data/: ' . $e->getMessage());
        fail(503, 'El sitio está en mantención. Intenta de nuevo en unos minutos.');
    }
}
