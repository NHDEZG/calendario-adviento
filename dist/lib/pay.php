<?php
/* Pagos: Mercado Pago (Checkout Pro), Transbank Webpay Plus, transferencia por WhatsApp y modo prueba · desarrollado por analize */
if (!defined('ADV')) { http_response_code(404); exit; }

function pay_methods()
{
    $s = settings();
    return array(
        'mp' => !empty($s['mp']['enabled']) && trim((string) $s['mp']['token']) !== '',
        'tbk' => !empty($s['tbk']['enabled']) && trim((string) $s['tbk']['commerce']) !== '' && trim((string) $s['tbk']['key']) !== '',
        'transfer' => !empty($s['transfer']['enabled']) && preg_replace('/\D/', '', (string) $s['transfer']['whatsapp']) !== '',
        'test' => !empty($s['payTest']),
    );
}

/** Número de WhatsApp para transferencias, solo dígitos (formato de wa.me). */
function transfer_whatsapp()
{
    return preg_replace('/\D/', '', (string) settings()['transfer']['whatsapp']);
}

/** Enlace de WhatsApp con el mensaje listo: pedido, plan, monto, correo y RUT del cliente. */
function transfer_whatsapp_link($order, $user)
{
    $plan = (int) $order['plan'];
    $lines = array(
        'Hola, quiero pagar mi Calendario de Adviento por transferencia.',
        '',
        'Pedido: ' . $order['id'],
        'Plan: ' . $plan . ' días (' . PLANS[$plan]['name'] . ')',
        'Monto: $' . number_format((int) $order['amount'], 0, ',', '.'),
        'Nombre: ' . ($user ? $user['name'] : 'Administrador'),
        'Correo: ' . (isset($order['payerEmail']) ? $order['payerEmail'] : ($user ? $user['email'] : '')),
        'RUT: ' . (isset($order['rut']) ? format_rut($order['rut']) : ''),
    );
    return 'https://wa.me/' . transfer_whatsapp() . '?text=' . rawurlencode(implode("
", $lines));
}

/* ---------------- HTTP sin librerías (curl o streams) ---------------- */
function http_json($method, $url, $headers, $body = null)
{
    $payload = $body === null ? null : json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, array(
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_CONNECTTIMEOUT => 8,
        ));
        if ($payload !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
        $res = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return array($res === false ? 0 : $status, $res === false ? null : json_decode((string) $res, true));
    }
    $ctx = stream_context_create(array('http' => array(
        'method' => $method,
        'header' => implode("\r\n", $headers),
        'content' => $payload === null ? '' : $payload,
        'timeout' => 20,
        'ignore_errors' => true,
    )));
    $res = @file_get_contents($url, false, $ctx);
    $status = 0;
    if (isset($http_response_header[0]) && preg_match('#\s(\d{3})(\s|$)#', $http_response_header[0], $m)) $status = (int) $m[1];
    return array($status, $res === false ? null : json_decode((string) $res, true));
}

/* ---------------- Mercado Pago ---------------- */
function mp_api($method, $path, $body = null)
{
    $token = trim((string) settings()['mp']['token']);
    $headers = array('Authorization: Bearer ' . $token, 'Content-Type: application/json', 'Accept: application/json');
    if ($method === 'POST') $headers[] = 'X-Idempotency-Key: ' . bin2hex(random_bytes(16));
    // MP_API_BASE solo existe en el sitio de prueba local (simulador); en el hosting siempre es la API real.
    return http_json($method, (defined('MP_API_BASE') ? MP_API_BASE : 'https://api.mercadopago.com') . $path, $headers, $body);
}

/** Crea la preferencia de pago y devuelve [id, url del checkout]. */
function mp_checkout($order)
{
    $back = base_url() . 'cuenta.html?pago=' . rawurlencode($order['id']);
    $u = user_get($order['userId']);
    list($status, $res) = mp_api('POST', '/checkout/preferences', array(
        'items' => array(array(
            'id' => 'plan-' . $order['plan'],
            'title' => 'Calendario de Adviento · ' . $order['plan'] . ' días',
            'description' => PLANS[$order['plan']]['name'],
            'quantity' => 1,
            'currency_id' => 'CLP',
            'unit_price' => (int) $order['amount'],
        )),
        // Datos de quien paga: Mercado Pago los usa para aprobar más pagos (menos rechazos por seguridad).
        'payer' => $u ? array('name' => first_name($u['name']), 'email' => $u['email']) : array(),
        'external_reference' => $order['id'],
        'metadata' => array('order_id' => $order['id']),
        'back_urls' => array('success' => $back, 'pending' => $back, 'failure' => $back),
        'auto_return' => 'approved',
        // source_news=webhooks: solo avisos nuevos (webhooks), sin duplicados del sistema antiguo (IPN).
        'notification_url' => base_url() . 'api.php?a=mp_webhook&source_news=webhooks',
        'statement_descriptor' => 'ADVIENTO',
    ));
    if ($status < 200 || $status >= 300 || empty($res['init_point'])) {
        error_log('[adviento] Mercado Pago ' . $status . ' ' . json_encode($res));
        fail(502, 'Mercado Pago no respondió. Intenta de nuevo en unos minutos.');
    }
    return array(isset($res['id']) ? (string) $res['id'] : '', (string) $res['init_point']);
}

/**
 * Firma de los avisos (webhooks) de Mercado Pago: x-signature = "ts=...,v1=..." y x-request-id.
 * Se calcula HMAC-SHA256 de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" con la clave secreta del panel.
 * Si no hay clave guardada, se acepta el aviso igual: de todos modos el pago se confirma consultando a Mercado Pago.
 */
function mp_signature_ok($dataId)
{
    $secret = trim((string) settings()['mp']['secret']);
    if ($secret === '') return true;
    $sig = isset($_SERVER['HTTP_X_SIGNATURE']) ? (string) $_SERVER['HTTP_X_SIGNATURE'] : '';
    $req = isset($_SERVER['HTTP_X_REQUEST_ID']) ? (string) $_SERVER['HTTP_X_REQUEST_ID'] : '';
    $ts = '';
    $v1 = '';
    foreach (explode(',', $sig) as $part) {
        $kv = explode('=', trim($part), 2);
        if (count($kv) !== 2) continue;
        if ($kv[0] === 'ts') $ts = $kv[1];
        if ($kv[0] === 'v1') $v1 = $kv[1];
    }
    if ($ts === '' || $v1 === '') return false;
    $manifest = 'id:' . strtolower($dataId) . ';';
    if ($req !== '') $manifest .= 'request-id:' . $req . ';';
    $manifest .= 'ts:' . $ts . ';';
    return hash_equals(hash_hmac('sha256', $manifest, $secret), $v1);
}

/** ¿El cliente pasó por Mercado Pago con este pedido? */
function mp_tried($order)
{
    return !empty($order['mpPrefId']) || !empty($order['mpPaymentId']) || !empty($order['mpOrderId']) || !empty($order['mpStatus']);
}

/** Aviso de tipo "order" (API de Orders): se consulta la order y sus pagos. */
function mp_sync_order($id)
{
    if (!preg_match('/^[A-Za-z0-9]{6,64}$/', $id)) return;
    list($st, $ord) = mp_api('GET', '/v1/orders/' . rawurlencode($id));
    if ($st !== 200 || !is_array($ord)) return;
    $ref = isset($ord['external_reference']) ? (string) $ord['external_reference'] : '';
    $o = orders();
    if ($ref === '' || !isset($o['list'][$ref])) return;
    mp_sync($ref); // los pagos de esa order también aparecen en la búsqueda de pagos
    $order = orders()['list'][$ref];
    if ($order['status'] === 'paid' || $order['status'] === 'refunded') return;
    $status = isset($ord['status']) ? (string) $ord['status'] : '';
    $paid = isset($ord['total_paid_amount']) ? (float) $ord['total_paid_amount'] : 0;
    $cur = isset($ord['currency']) ? (string) $ord['currency'] : (isset($ord['currency_id']) ? (string) $ord['currency_id'] : 'CLP');
    if ($status === 'processed' && $cur === 'CLP' && $paid + 0.5 >= (float) $order['amount']) {
        mark_paid($ref, 'mp', array('mpOrderId' => $id, 'mpStatus' => 'approved'));
    }
}

/** Aviso de tipo "merchant_order": se buscan los pagos de ese pedido. */
function mp_sync_merchant($id)
{
    if (!ctype_digit($id)) return;
    list($st, $mo) = mp_api('GET', '/merchant_orders/' . $id);
    if ($st !== 200 || !is_array($mo) || empty($mo['external_reference'])) return;
    mp_sync((string) $mo['external_reference']);
}

/**
 * Por si un aviso de Mercado Pago no llegó: revisa pedidos que pasaron por Mercado Pago y siguen sin pagar
 * (cada uno como máximo cada 2 minutos, y $max por visita). También corrige pedidos aprobados a mano que en
 * realidad se pagaron con Mercado Pago. $only: función que elige qué pedidos mirar (o null = todos).
 * Devuelve cuántos pedidos quedaron pagados.
 */
function mp_reconcile($only = null, $max = 3)
{
    if (!pay_methods()['mp']) return 0;
    $now = time();
    $todo = array();
    foreach (orders()['list'] as $id => $ord) {
        if (!mp_tried($ord)) continue;
        if ($only !== null && !$only($ord)) continue;
        $checked = !empty($ord['mpCheckedAt']) ? (int) (iso_ms($ord['mpCheckedAt']) / 1000) : 0;
        if (in_array($ord['status'], array('pending', 'review', 'rejected'), true)) {
            if ($now - (int) (iso_ms($ord['createdAt']) / 1000) > 45 * 86400) continue;
            if ($now - $checked < 120) continue;
        } elseif ($ord['status'] === 'paid' && $ord['method'] !== 'mp' && empty($ord['mpPaymentId'])) {
            if ($checked) continue; // se revisa una sola vez
        } else {
            continue;
        }
        $todo[$id] = isset($ord['updatedAt']) ? (string) $ord['updatedAt'] : '';
    }
    if (!$todo) return 0;
    arsort($todo); // primero los más recientes
    $todo = array_slice(array_keys($todo), 0, $max);
    db_lock();
    $o = orders();
    foreach ($todo as $id) $o['list'][$id]['mpCheckedAt'] = now_iso();
    orders_save($o);
    $n = 0;
    foreach ($todo as $id) {
        $before = orders()['list'][$id]['status'];
        mp_sync($id);
        if ($before !== 'paid' && orders()['list'][$id]['status'] === 'paid') $n++;
    }
    return $n;
}

/** Consulta a Mercado Pago (nunca se confía en lo que llega por la URL). */
function mp_sync($orderId, $paymentId = '')
{
    $payments = array();
    if ($paymentId !== '' && ctype_digit($paymentId)) {
        list($st, $p) = mp_api('GET', '/v1/payments/' . $paymentId);
        if ($st === 200 && is_array($p)) $payments[] = $p;
    }
    if ($orderId !== '') {
        list($st, $res) = mp_api('GET', '/v1/payments/search?sort=date_created&criteria=desc&external_reference=' . rawurlencode($orderId));
        if ($st === 200 && !empty($res['results']) && is_array($res['results'])) $payments = array_merge($payments, $res['results']);
    }
    foreach ($payments as $p) mp_apply($p);
}

function mp_apply($p)
{
    $ref = isset($p['external_reference']) ? (string) $p['external_reference'] : '';
    $o = orders();
    if ($ref === '' || !isset($o['list'][$ref])) return;
    $order = $o['list'][$ref];
    $status = isset($p['status']) ? (string) $p['status'] : '';
    $pid = isset($p['id']) ? (string) $p['id'] : '';

    if ($status === 'approved') {
        $amount = isset($p['transaction_amount']) ? (float) $p['transaction_amount'] : 0;
        $currency = isset($p['currency_id']) ? (string) $p['currency_id'] : '';
        if ($currency !== 'CLP' || $amount + 0.5 < (float) $order['amount']) {
            error_log('[adviento] Pago ' . $pid . ' no coincide con el pedido ' . $ref);
            return;
        }
        if ($order['status'] === 'paid' && $order['method'] !== 'mp' && empty($order['mpPaymentId'])) {
            // Se aprobó a mano (por ejemplo como transferencia) pero el pago está en Mercado Pago: se corrige el registro.
            $o['list'][$ref]['method'] = 'mp';
            $o['list'][$ref]['mpPaymentId'] = $pid;
            $o['list'][$ref]['mpStatus'] = 'approved';
            $o['list'][$ref]['updatedAt'] = now_iso();
            orders_save($o);
        } elseif ($order['status'] !== 'paid' && $order['status'] !== 'refunded') {
            mark_paid($ref, 'mp', array('mpPaymentId' => $pid, 'mpStatus' => 'approved'));
        }
    } elseif ($status === 'refunded' || $status === 'charged_back') {
        if ($order['status'] === 'paid' && isset($order['mpPaymentId']) && $order['mpPaymentId'] === $pid) mark_refunded($ref, 'Reembolsado en Mercado Pago');
    } elseif ($order['status'] !== 'paid' && $order['status'] !== 'refunded') {
        $map = array('pending' => 'pending', 'in_process' => 'pending', 'authorized' => 'pending', 'rejected' => 'rejected', 'cancelled' => 'rejected');
        if (isset($map[$status])) {
            $o['list'][$ref]['mpStatus'] = $map[$status];
            $o['list'][$ref]['updatedAt'] = now_iso();
            orders_save($o);
        }
    }
}

/* ---------------- Cambios de estado ---------------- */
function mark_paid($orderId, $method, $extra = array())
{
    $o = orders();
    if (!isset($o['list'][$orderId])) return null;
    $now = now_iso();
    $order = array_merge($o['list'][$orderId], $extra, array('status' => 'paid', 'method' => $method, 'paidAt' => $now, 'updatedAt' => $now));
    if ($method === 'cortesia') $order['amount'] = 0;
    $o['list'][$orderId] = $order;
    orders_save($o);

    $c = cals();
    if (isset($c['list'][$order['calId']])) {
        $c['list'][$order['calId']]['status'] = 'active';
        $c['list'][$order['calId']]['activatedAt'] = $now;
        $c['list'][$order['calId']]['plan'] = (int) $order['plan'];
        cals_save($c);
        $entry = $c['list'][$order['calId']];
        $u = user_get($order['userId']);
        if ($u && $method !== 'prueba') {
            $plan = (int) $entry['plan'];
            send_template('paid', $u['email'], user_lang($u), array(
                'name' => $u['name'], 'recipient' => $entry['recipient'], 'order' => $orderId,
                'link' => base_url() . cal_link($entry['slug']), 'first' => PLANS[$plan]['first'],
                'url' => base_url() . 'cuenta.html#/cal/' . $entry['id'] . '/listo',
                'free' => $method === 'gratis',
            ));
        }
    }
    if (code_count_use($order)) {
        $o = orders();
        $o['list'][$orderId]['codeCounted'] = true;
        orders_save($o);
    }
    return $order;
}

function mark_refunded($orderId, $note)
{
    $o = orders();
    if (!isset($o['list'][$orderId])) return;
    $o['list'][$orderId]['status'] = 'refunded';
    $o['list'][$orderId]['note'] = $note;
    $o['list'][$orderId]['updatedAt'] = now_iso();
    orders_save($o);
    $calId = $o['list'][$orderId]['calId'];
    $c = cals();
    if (isset($c['list'][$calId])) {
        $c['list'][$calId]['status'] = 'cancelled';
        cals_save($c);
    }
}

function admin_notify_email()
{
    $to = trim((string) settings()['mail']['notify']);
    return $to !== '' ? $to : ADMIN_EMAIL;
}

function notify_admin($subject, $text)
{
    $to = admin_notify_email();
    if ($to !== '') send_mail($to, $subject, $text);
}

/* ---------------- Transbank Webpay Plus (API REST) ---------------- */
/* Para probar: ambiente "integración" con el código de comercio 597055555532 y la llave de prueba de Transbank. */
function tbk_base()
{
    return settings()['tbk']['env'] === 'produccion' ? 'https://webpay3g.transbank.cl' : 'https://webpay3gint.transbank.cl';
}

function tbk_api($method, $path, $body = null)
{
    $t = settings()['tbk'];
    $headers = array('Tbk-Api-Key-Id: ' . trim((string) $t['commerce']), 'Tbk-Api-Key-Secret: ' . trim((string) $t['key']),
        'Content-Type: application/json', 'Accept: application/json');
    return http_json($method, tbk_base() . '/rswebpaytransaction/api/webpay/v1.2' . $path, $headers, $body);
}

/** Crea la transacción y devuelve [url, token] para enviar al cliente a Webpay. */
function tbk_create($order)
{
    list($status, $res) = tbk_api('POST', '/transactions', array(
        'buy_order' => substr($order['id'] . '-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 4)), 0, 26),
        'session_id' => substr(sha1($order['id'] . $order['userId']), 0, 20),
        'amount' => (int) $order['amount'],
        'return_url' => base_url() . 'api.php?a=tbk_return',
    ));
    if ($status < 200 || $status >= 300 || empty($res['token']) || empty($res['url'])) {
        error_log('[adviento] Transbank ' . $status . ' ' . json_encode($res));
        fail(502, 'Webpay no respondió. Intenta de nuevo en unos minutos.');
    }
    return array((string) $res['url'], (string) $res['token']);
}

/** Confirma la transacción al volver de Webpay. Devuelve el código del pedido o ''. */
function tbk_commit($token)
{
    list($status, $res) = tbk_api('PUT', '/transactions/' . rawurlencode($token));
    if ($status !== 200 || !is_array($res)) return '';
    $orderId = preg_replace('/-[A-Z0-9]{4}$/', '', (string) (isset($res['buy_order']) ? $res['buy_order'] : ''));
    $o = orders();
    if (!isset($o['list'][$orderId])) return '';
    $order = $o['list'][$orderId];
    $ok = isset($res['response_code'], $res['status']) && (int) $res['response_code'] === 0 && $res['status'] === 'AUTHORIZED'
        && (int) $res['amount'] === (int) $order['amount'];
    if ($ok && $order['status'] !== 'paid' && $order['status'] !== 'refunded') {
        mark_paid($orderId, 'tbk', array('tbkAuth' => isset($res['authorization_code']) ? (string) $res['authorization_code'] : '', 'tbkCard' => isset($res['card_detail']['card_number']) ? (string) $res['card_detail']['card_number'] : ''));
    } elseif (!$ok && $order['status'] !== 'paid') {
        $o['list'][$orderId]['tbkStatus'] = 'rejected';
        $o['list'][$orderId]['updatedAt'] = now_iso();
        orders_save($o);
    }
    return $orderId;
}
