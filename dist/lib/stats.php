<?php
/*
 * Calendario de Adviento — estadísticas propias (sin servicios externos) · desarrollado por analize
 *
 * Solo se anota algo si la persona aceptó las cookies (adv_consent=yes) y tiene su identificador adv_vid,
 * que crea el servidor (firmado, así nadie lo puede inventar). No se cuentan el administrador ni los robots.
 * Si la persona crea su cuenta o ingresa, su adv_vid queda asociado a la cuenta (lista "vids" del cliente):
 * así el panel muestra su recorrido completo, también el de antes de registrarse.
 *
 * Dónde se guarda: con base de datos, en la tabla adv_events (se crea sola si el usuario de MySQL tiene permiso;
 * si no, importa base-de-datos/estadisticas.sql). Sin base de datos o sin la tabla: data/stats/AAAA-MM.php.
 * Los datos de navegación se borran a los 13 meses (lo dice la política de privacidad).
 */
if (!defined('ADV')) { http_response_code(404); exit; }

const STATS_TYPES = array('view', 'reach', 'depth', 'plan_view', 'plan_click', 'click', 'faq', 'auth', 'step', 'pay', 'leave', 'open', 'signup', 'login');
const STATS_PAGES = array('home', 'cuenta', 'privacidad', 'licencia', 'demo', 'server');
const STATS_KEEP_DAYS = 396; // 13 meses
const STATS_SQL = "CREATE TABLE IF NOT EXISTS `adv_events` (
  `id`   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `at`   DATETIME     NOT NULL COMMENT 'UTC',
  `vid`  CHAR(16)     NOT NULL COMMENT 'navegador (cookie adv_vid)',
  `sid`  VARCHAR(16)  NOT NULL DEFAULT '' COMMENT 'visita',
  `uid`  VARCHAR(20)  NULL     COMMENT 'cliente, si ya ingresó',
  `type` VARCHAR(12)  NOT NULL,
  `page` VARCHAR(12)  NOT NULL,
  `name` VARCHAR(40)  NOT NULL DEFAULT '',
  `data` VARCHAR(400) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_events_at` (`at`),
  KEY `ix_events_vid` (`vid`),
  KEY `ix_events_uid` (`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

function consent_yes()
{
    return isset($_COOKIE['adv_consent']) && $_COOKIE['adv_consent'] === 'yes';
}

/** Identificador nuevo del navegador: 16 caracteres al azar + firma. */
function vid_make()
{
    $r = bin2hex(random_bytes(8));
    return $r . '.' . substr(sign('vid:' . $r), 0, 10);
}

/** El identificador de este navegador, si aceptó las cookies y la firma es válida ('' si no). */
function vid_read()
{
    if (!consent_yes()) return '';
    $raw = isset($_COOKIE['adv_vid']) ? (string) $_COOKIE['adv_vid'] : '';
    if (!preg_match('/^([a-f0-9]{16})\.([a-f0-9]{10})$/', $raw, $m)) return '';
    return hash_equals(substr(sign('vid:' . $m[1]), 0, 10), $m[2]) ? $m[1] : '';
}

function stats_is_bot()
{
    $ua = isset($_SERVER['HTTP_USER_AGENT']) ? strtolower((string) $_SERVER['HTTP_USER_AGENT']) : '';
    return $ua === '' || (bool) preg_match('/bot|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|preview/', $ua);
}

/** ¿Se guarda en la base de datos? (la tabla se crea la primera vez; si no hay permiso, se reintenta una vez al día) */
function stats_db()
{
    static $ok = null;
    if ($ok !== null) return $ok;
    if (!store_on()) return $ok = false;
    $pdo = pdo();
    try {
        $pdo->query('SELECT 1 FROM `adv_events` LIMIT 1');
        return $ok = true;
    } catch (PDOException $e) { /* falta la tabla */ }
    $c = config();
    if (!empty($c['statsTry']) && time() - (int) $c['statsTry'] < 86400) return $ok = false;
    try {
        $pdo->exec(STATS_SQL);
        return $ok = true;
    } catch (PDOException $e) {
        error_log('[adviento] estadísticas: no se pudo crear adv_events; se guardan en data/stats (importa base-de-datos/estadisticas.sql)');
        $c['statsTry'] = time();
        config_save($c);
        return $ok = false;
    }
}

function stats_dir()
{
    $dir = DATA_DIR . '/stats';
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
        @file_put_contents($dir . '/index.html', '');
    }
    return $dir;
}

/** Guarda eventos ya validados: cada uno con at (UTC), vid, sid, uid, type, page, name, data (JSON o null). */
function stats_add($rows)
{
    if (!$rows) return;
    if (stats_db()) {
        $sql = 'INSERT INTO `adv_events` (`at`, `vid`, `sid`, `uid`, `type`, `page`, `name`, `data`) VALUES '
            . implode(', ', array_fill(0, count($rows), '(?, ?, ?, ?, ?, ?, ?, ?)'));
        $args = array();
        foreach ($rows as $r) array_push($args, $r['at'], $r['vid'], $r['sid'], $r['uid'], $r['type'], $r['page'], $r['name'], $r['data']);
        pdo()->prepare($sql)->execute($args);
        return;
    }
    $file = stats_dir() . '/' . substr($rows[0]['at'], 0, 7) . '.php';
    $lines = is_file($file) ? '' : "<?php exit; ?>\n"; // nadie puede leerlo desde el navegador
    foreach ($rows as $r) $lines .= json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
    @file_put_contents($file, $lines, FILE_APPEND | LOCK_EX);
}

/** Eventos desde una fecha (UTC 'Y-m-d H:i:s'). $who limita a un cliente: array('uid' => ..., 'vids' => [...]). */
function stats_read($since, $who = null)
{
    if (stats_db()) {
        $sql = 'SELECT `at`, `vid`, `sid`, `uid`, `type`, `page`, `name`, `data` FROM `adv_events` WHERE `at` >= ?';
        $args = array($since);
        if ($who) {
            $or = array('`uid` = ?');
            $args[] = $who['uid'];
            if ($who['vids']) {
                $or[] = '`vid` IN (' . implode(', ', array_fill(0, count($who['vids']), '?')) . ')';
                $args = array_merge($args, $who['vids']);
            }
            $sql .= ' AND (' . implode(' OR ', $or) . ')';
        }
        $st = pdo()->prepare($sql . ' ORDER BY `at`, `id`');
        $st->execute($args);
        return $st->fetchAll();
    }
    $out = array();
    $from = substr($since, 0, 7);
    foreach (glob(stats_dir() . '/*.php') ?: array() as $file) {
        if (basename($file, '.php') < $from) continue;
        $fh = @fopen($file, 'r');
        if (!$fh) continue;
        while (($line = fgets($fh)) !== false) {
            if ($line[0] !== '{') continue;
            $r = json_decode($line, true);
            if (!is_array($r) || $r['at'] < $since) continue;
            if ($who && $r['uid'] !== $who['uid'] && !in_array($r['vid'], $who['vids'], true)) continue;
            $out[] = $r;
        }
        fclose($fh);
    }
    usort($out, function ($a, $b) { return strcmp($a['at'], $b['at']); });
    return $out;
}

/** Si las visitas se guardaron en archivos y después apareció la tabla, se pasan a la base de datos (una vez). */
function stats_import_files()
{
    if (!stats_db() || !is_dir(DATA_DIR . '/stats')) return;
    foreach (glob(DATA_DIR . '/stats/*.php') ?: array() as $file) {
        $fh = @fopen($file, 'r');
        if (!$fh) continue;
        $batch = array();
        while (($line = fgets($fh)) !== false) {
            if ($line[0] !== '{') continue;
            $r = json_decode($line, true);
            if (!is_array($r) || empty($r['at']) || empty($r['vid'])) continue;
            $batch[] = array('at' => $r['at'], 'vid' => $r['vid'], 'sid' => (string) $r['sid'], 'uid' => $r['uid'] ?: null, 'type' => $r['type'],
                'page' => $r['page'], 'name' => (string) $r['name'], 'data' => $r['data']);
            if (count($batch) >= 200) { stats_add($batch); $batch = array(); }
        }
        fclose($fh);
        stats_add($batch);
        @unlink($file);
    }
}

/** Borra la navegación de más de 13 meses (se llama de vez en cuando, al anotar). */
function stats_cleanup()
{
    $limit = gmdate('Y-m-d H:i:s', time() - STATS_KEEP_DAYS * 86400);
    if (stats_db()) {
        pdo()->prepare('DELETE FROM `adv_events` WHERE `at` < ?')->execute(array($limit));
        return;
    }
    foreach (glob(stats_dir() . '/*.php') ?: array() as $file) {
        if (basename($file, '.php') < substr($limit, 0, 7)) @unlink($file);
    }
}

/** Un evento que anota el servidor (crear cuenta, ingresar), si este navegador aceptó las cookies. */
function stats_server_event($type, $uid)
{
    $vid = vid_read();
    if ($vid === '' || stats_is_bot()) return;
    stats_add(array(array('at' => gmdate('Y-m-d H:i:s'), 'vid' => $vid, 'sid' => '', 'uid' => $uid, 'type' => $type, 'page' => 'server', 'name' => '', 'data' => null)));
}

/** Asocia este navegador a la cuenta del cliente (hasta 10 navegadores por cuenta). */
function stats_link($userId)
{
    $vid = vid_read();
    if ($vid === '' || !$userId) return;
    $u = users();
    if (!isset($u['list'][$userId])) return;
    $v = isset($u['list'][$userId]['vids']) && is_array($u['list'][$userId]['vids']) ? $u['list'][$userId]['vids'] : array();
    if (in_array($vid, $v, true)) return;
    array_unshift($v, $vid);
    $u['list'][$userId]['vids'] = array_slice($v, 0, 10);
    users_save($u);
}

/** Cuenta cuántas personas aceptan o rechazan las cookies, por día (sin identificar a nadie). */
function stats_consent_count($yes)
{
    $all = db_get('consents', array());
    $day = now_dt()->format('Y-m-d');
    if (!isset($all[$day])) $all[$day] = array('y' => 0, 'n' => 0);
    $all[$day][$yes ? 'y' : 'n']++;
    ksort($all);
    db_put('consents', array_slice($all, -400, null, true));
}

/* ------------------------------------------------------------------ */
/* Lectura para el panel                                               */
/* ------------------------------------------------------------------ */
const STATS_SECTIONS = array(
    'portada' => 'Portada', 'como-funciona' => 'Cómo funciona', 'lo-que-recibe' => 'Lo que recibe', 'planes' => 'Planes',
    'preguntas' => 'Preguntas', 'final' => 'Llamado final', 'pie' => 'Pie de página',
);
const STATS_FUNNEL = array(
    'visit' => 'Entraron al sitio', 'plans' => 'Vieron los planes', 'choose' => 'Eligieron un plan', 'account' => 'Crearon su cuenta o ingresaron',
    'para' => 'Paso 2 · Para quién', 'enlace' => 'Paso 3 · Su enlace', 'plan' => 'Paso 4 · Plan y pago', 'pay' => 'Fueron a pagar', 'paid' => 'Pagaron',
);

/** De dónde llegó una visita: campaña (utm), sitio de origen o directo. */
function stats_source($d)
{
    if (!empty($d['utm']) && is_string($d['utm'])) return ucfirst(strtolower(substr($d['utm'], 0, 30)));
    $ref = !empty($d['ref']) ? strtolower((string) $d['ref']) : '';
    if ($ref === '') return 'Directo';
    $known = array('instagram' => 'Instagram', 'facebook' => 'Facebook', 'fb.' => 'Facebook', 'google' => 'Google', 'tiktok' => 'TikTok',
        'whatsapp' => 'WhatsApp', 'wa.me' => 'WhatsApp', 't.co' => 'X', 'twitter' => 'X', 'x.com' => 'X', 'bing' => 'Bing', 'pinterest' => 'Pinterest',
        'youtube' => 'YouTube', 'linkedin' => 'LinkedIn', 'mercadopago' => 'Mercado Pago');
    foreach ($known as $k => $name) {
        if (strpos($ref, $k) !== false) return $name;
    }
    return preg_replace('/^www\./', '', $ref);
}

/** Navegadores de cada cliente (para unir su recorrido) y cliente de cada navegador. */
function stats_vid_owner()
{
    $map = array();
    foreach (users()['list'] as $u) {
        foreach (isset($u['vids']) && is_array($u['vids']) ? $u['vids'] : array() as $v) $map[$v] = $u['id'];
    }
    return $map;
}

/** Clientes que pagaron (sin contar el modo prueba), con la fecha del primer pago. */
function stats_paid_users()
{
    $paid = array();
    foreach (orders()['list'] as $o) {
        if ($o['status'] !== 'paid' || $o['method'] === 'prueba') continue;
        $at = !empty($o['paidAt']) ? $o['paidAt'] : $o['createdAt'];
        if (!isset($paid[$o['userId']]) || $at < $paid[$o['userId']]) $paid[$o['userId']] = $at;
    }
    return $paid;
}

function stats_local_day($utc)
{
    $d = new DateTime($utc, new DateTimeZone('UTC'));
    return $d->setTimezone(tz())->format('Y-m-d');
}

/** Todo lo que muestra la sección Estadísticas del panel, para los últimos $days días. */
function stats_report($days)
{
    $sinceTs = time() - $days * 86400;
    $since = gmdate('Y-m-d H:i:s', $sinceTs);
    $rows = stats_read($since);

    $daily = array();
    $today = now_dt();
    for ($i = $days - 1; $i >= 0; $i--) {
        $d = clone $today;
        $d->modify('-' . $i . ' days');
        $daily[$d->format('Y-m-d')] = array();
    }
    $vids = array();
    $sids = array();
    $views = 0;
    $home = array();
    $reach = array_fill_keys(array_keys(STATS_SECTIONS), array());
    $depth = array(25 => array(), 50 => array(), 75 => array(), 100 => array());
    $plans = array();
    foreach (PLANS as $n => $p) $plans[$n] = array('view' => array(), 'click' => array(), 'pick' => array());
    $stage = array_fill_keys(array_keys(STATS_FUNNEL), array());
    $faq = array();
    $clicks = array();
    $device = array();
    $source = array();
    $seconds = array();
    $demo = array('views' => array(), 'opens' => 0);
    $vidUid = stats_vid_owner();

    foreach ($rows as $r) {
        $v = $r['vid'];
        $s = (string) $r['sid'];
        $d = $r['data'] ? json_decode($r['data'], true) : array();
        if (!is_array($d)) $d = array();
        if (!empty($r['uid'])) $vidUid[$v] = $r['uid'];
        if ($r['type'] === 'signup' || $r['type'] === 'login') {
            $stage['account'][$v] = 1;
            continue; // los anota el servidor: no son visitas
        }
        $vids[$v] = 1;
        if ($s !== '') $sids[$s] = 1;
        $day = stats_local_day($r['at']);
        if (isset($daily[$day])) $daily[$day][$v] = 1;
        $name = (string) $r['name'];
        switch ($r['type']) {
            case 'view':
                $views++;
                $stage['visit'][$v] = 1;
                if ($r['page'] === 'home') $home[$v] = 1;
                if ($r['page'] === 'demo') $demo['views'][$v] = 1;
                if (!empty($d['dev'])) $device[$v] = (string) $d['dev'];
                if ($s !== '' && !isset($source[$s])) $source[$s] = stats_source($d);
                break;
            case 'reach':
                if ($r['page'] === 'home' && isset($reach[$name])) $reach[$name][$v] = 1;
                if ($name === 'planes') $stage['plans'][$v] = 1;
                break;
            case 'depth':
                if (isset($depth[(int) $name])) $depth[(int) $name][$v] = 1;
                break;
            case 'plan_view':
                if (isset($plans[(int) $name])) $plans[(int) $name]['view'][$v] = 1;
                $stage['plans'][$v] = 1;
                break;
            case 'plan_click':
                if (isset($plans[(int) $name])) $plans[(int) $name]['click'][$v] = 1;
                $stage['choose'][$v] = 1;
                break;
            case 'auth':
                $stage['choose'][$v] = 1;
                break;
            case 'step':
                $n = (int) $name;
                if ($n >= 2) $stage['para'][$v] = 1;
                if ($n >= 3) $stage['enlace'][$v] = 1;
                if ($n >= 4) $stage['plan'][$v] = 1;
                break;
            case 'pay':
                $stage['pay'][$v] = 1;
                $p = isset($d['plan']) ? (int) $d['plan'] : 0;
                if (isset($plans[$p])) $plans[$p]['pick'][$v] = 1;
                break;
            case 'leave':
                if ($s !== '') $seconds[$s] = (isset($seconds[$s]) ? $seconds[$s] : 0) + min(3600, max(0, (int) (isset($d['s']) ? $d['s'] : 0)));
                break;
            case 'faq':
                $faq[$name] = (isset($faq[$name]) ? $faq[$name] : 0) + 1;
                break;
            case 'click':
                $clicks[$name] = (isset($clicks[$name]) ? $clicks[$name] : 0) + 1;
                break;
            case 'open':
                if ($r['page'] === 'demo') $demo['opens']++;
                break;
        }
    }

    // Pagaron: navegadores cuyo cliente tiene un pedido pagado en el período
    $paidUsers = stats_paid_users();
    $sinceIso = gmdate('c', $sinceTs);
    foreach ($vids + $stage['account'] as $v => $_) {
        $uid = isset($vidUid[$v]) ? $vidUid[$v] : '';
        if ($uid !== '' && isset($paidUsers[$uid]) && strtotime($paidUsers[$uid]) >= $sinceTs) $stage['paid'][$v] = 1;
    }
    // Cada etapa incluye a quienes llegaron más lejos (alguien puede saltarse una página)
    $keys = array_keys(STATS_FUNNEL);
    $acc = array();
    $funnel = array();
    for ($i = count($keys) - 1; $i >= 0; $i--) {
        $acc += $stage[$keys[$i]];
        $funnel[$i] = array('key' => $keys[$i], 'label' => STATS_FUNNEL[$keys[$i]], 'count' => count($acc));
    }
    ksort($funnel);

    // Ventas y registros del período (no dependen de las cookies)
    $sold = array_fill_keys(array_keys(PLANS), array('count' => 0, 'amount' => 0));
    $purchases = 0;
    $revenue = 0;
    foreach (orders()['list'] as $o) {
        if ($o['status'] !== 'paid' || $o['method'] === 'prueba') continue;
        $at = !empty($o['paidAt']) ? $o['paidAt'] : $o['createdAt'];
        if (strtotime($at) < $sinceTs) continue;
        $purchases++;
        $amount = in_array($o['method'], array('cortesia'), true) ? 0 : (int) $o['amount'];
        $revenue += $amount;
        if (isset($sold[(int) $o['plan']])) {
            $sold[(int) $o['plan']]['count']++;
            $sold[(int) $o['plan']]['amount'] += $amount;
        }
    }
    $signups = 0;
    foreach (users()['list'] as $u) {
        if (!empty($u['createdAt']) && strtotime($u['createdAt']) >= $sinceTs) $signups++;
    }
    $consents = array('yes' => 0, 'no' => 0);
    foreach (db_get('consents', array()) as $day => $c) {
        if ($day >= substr($sinceIso, 0, 10)) {
            $consents['yes'] += (int) $c['y'];
            $consents['no'] += (int) $c['n'];
        }
    }

    $count = function ($set) { return count($set); };
    $top = function ($map, $max) {
        arsort($map);
        $out = array();
        foreach (array_slice($map, 0, $max, true) as $k => $n) $out[] = array('name' => (string) $k, 'count' => $n);
        return $out;
    };
    $devCount = array();
    foreach ($device as $dv) $devCount[$dv] = (isset($devCount[$dv]) ? $devCount[$dv] : 0) + 1;
    $srcCount = array();
    foreach ($source as $src) $srcCount[$src] = (isset($srcCount[$src]) ? $srcCount[$src] : 0) + 1;
    $times = array_values($seconds);
    sort($times);

    $planRows = array();
    foreach (PLANS as $n => $p) {
        $planRows[] = array('plan' => $n, 'name' => $p['name'], 'views' => count($plans[$n]['view']), 'clicks' => count($plans[$n]['click']),
            'picks' => count($plans[$n]['pick']), 'sold' => $sold[$n]['count'], 'revenue' => $sold[$n]['amount']);
    }
    $reachRows = array();
    foreach (STATS_SECTIONS as $k => $label) $reachRows[] = array('key' => $k, 'label' => $label, 'count' => count($reach[$k]));
    $series = array();
    foreach ($daily as $day => $set) $series[] = array('date' => $day, 'visitors' => count($set));

    return array(
        'days' => $days,
        'storage' => stats_db() ? 'db' : 'files',
        'dbOn' => store_on(),
        'visitors' => count($vids),
        'sessions' => count($sids),
        'views' => $views,
        'avgSeconds' => $times ? (int) round(array_sum($times) / count($times)) : 0,
        'medianSeconds' => $times ? (int) $times[(int) floor(count($times) / 2)] : 0,
        'signups' => $signups,
        'purchases' => $purchases,
        'revenue' => $revenue,
        'consents' => $consents,
        'series' => $series,
        'home' => count($home),
        'reach' => $reachRows,
        'depth' => array_map($count, $depth),
        'plans' => $planRows,
        'funnel' => array_values($funnel),
        'sources' => $top($srcCount, 8),
        'devices' => $top($devCount, 3),
        'faq' => $top($faq, 8),
        'clicks' => $top($clicks, 10),
        'demo' => array('visitors' => count($demo['views']), 'opens' => $demo['opens']),
    );
}

/** Recorrido de un cliente: sus visitas (también las de antes de registrarse), de la más nueva a la más antigua. */
function stats_journey($user)
{
    $who = array('uid' => $user['id'], 'vids' => isset($user['vids']) && is_array($user['vids']) ? array_values($user['vids']) : array());
    $rows = stats_read(gmdate('Y-m-d H:i:s', time() - STATS_KEEP_DAYS * 86400), $who);
    $visits = array();
    $last = array(); // navegador => última visita y hora (lo que anota el servidor va en la visita en curso)
    foreach ($rows as $r) {
        $ts = strtotime($r['at'] . ' UTC');
        if ($r['sid'] !== '') $key = $r['sid'];
        elseif (isset($last[$r['vid']]) && $ts - $last[$r['vid']][1] < 1800) $key = $last[$r['vid']][0];
        else $key = 'srv-' . $r['vid'] . '-' . substr($r['at'], 0, 13);
        $last[$r['vid']] = array($key, $ts);
        if (!isset($visits[$key])) $visits[$key] = array('start' => $r['at'], 'end' => $r['at'], 'source' => '', 'device' => '', 'events' => array());
        $v = &$visits[$key];
        $v['end'] = $r['at'];
        $d = $r['data'] ? json_decode($r['data'], true) : array();
        if (!is_array($d)) $d = array();
        if ($r['type'] === 'view' && $v['source'] === '') {
            $v['source'] = stats_source($d);
            $v['device'] = isset($d['dev']) ? (string) $d['dev'] : '';
        }
        if (count($v['events']) < 60) {
            $v['events'][] = array('at' => gmdate('c', strtotime($r['at'] . ' UTC')), 'type' => $r['type'], 'page' => $r['page'], 'name' => (string) $r['name'],
                'plan' => isset($d['plan']) ? (int) $d['plan'] : 0, 'method' => isset($d['m']) ? (string) $d['m'] : '', 'seconds' => isset($d['s']) ? (int) $d['s'] : 0);
        }
        unset($v);
    }
    foreach ($visits as &$v) {
        $v['start'] = gmdate('c', strtotime($v['start'] . ' UTC'));
        $v['end'] = gmdate('c', strtotime($v['end'] . ' UTC'));
    }
    unset($v);
    $visits = array_values($visits);
    usort($visits, function ($a, $b) { return strcmp($b['start'], $a['start']); });
    return array_slice($visits, 0, 40);
}

/** Hasta dónde llegó cada cliente en la compra (para la lista de ventas por recuperar). */
function stats_progress($users)
{
    $uidOf = stats_vid_owner();
    $want = array();
    foreach ($users as $u) $want[$u['id']] = array('stage' => '', 'rank' => 0, 'plan' => 0, 'lastSeen' => null);
    if (!$want) return $want;
    $rank = array('auth' => 1, 'signup' => 2, 'login' => 2, 'step2' => 3, 'step3' => 4, 'step4' => 5, 'pay' => 6);
    $labels = array(1 => 'Vio el registro', 2 => 'Creó su cuenta', 3 => 'Paso 2 · Para quién', 4 => 'Paso 3 · Su enlace', 5 => 'Paso 4 · Plan y pago', 6 => 'Fue a pagar');
    foreach (stats_read(gmdate('Y-m-d H:i:s', time() - 120 * 86400)) as $r) {
        $uid = !empty($r['uid']) ? $r['uid'] : (isset($uidOf[$r['vid']]) ? $uidOf[$r['vid']] : '');
        if ($uid === '' || !isset($want[$uid])) continue;
        $w = &$want[$uid];
        $w['lastSeen'] = gmdate('c', strtotime($r['at'] . ' UTC'));
        $k = $r['type'] === 'step' ? 'step' . (int) $r['name'] : $r['type'];
        if (isset($rank[$k]) && $rank[$k] >= $w['rank']) {
            $w['rank'] = $rank[$k];
            $w['stage'] = $labels[$rank[$k]];
        }
        if ($r['type'] === 'pay' || $r['type'] === 'plan_click') {
            $d = $r['data'] ? json_decode($r['data'], true) : array();
            $p = $r['type'] === 'pay' ? (isset($d['plan']) ? (int) $d['plan'] : 0) : (int) $r['name'];
            if (isset(PLANS[$p])) $w['plan'] = $p;
        }
        unset($w);
    }
    return $want;
}
