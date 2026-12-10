<?php
/* Correos: envío por SMTP (cuenta del hosting) con plantillas de la marca, en español o inglés · desarrollado por analize */
if (!defined('ADV')) { http_response_code(404); exit; }

/** Datos de envío: lo que se guardó en Ajustes, o los valores de lib/config.php. */
function mail_conf()
{
    $m = settings()['mail'];
    $from = valid_email((string) $m['from']) ? (string) $m['from'] : MAIL_FROM;
    return array(
        'enabled' => !empty($m['enabled']),
        'from' => $from,
        'name' => trim((string) $m['fromName']) !== '' ? one_line($m['fromName'], 60) : 'Calendario de Adviento',
        'host' => trim((string) $m['host']) !== '' ? trim((string) $m['host']) : SMTP_HOST,
        'port' => (int) $m['port'] > 0 ? (int) $m['port'] : SMTP_PORT,
        'secure' => in_array($m['secure'], array('ssl', 'tls', 'none'), true) ? $m['secure'] : 'ssl',
        'user' => trim((string) $m['user']) !== '' ? trim((string) $m['user']) : $from,
        'pass' => (string) $m['pass'],
    );
}

/** ¿Se pueden enviar correos? (los activa el administrador en Ajustes después de probarlos) */
function mail_ready()
{
    return mail_conf()['enabled'];
}

function mail_header_text($s)
{
    return '=?UTF-8?B?' . base64_encode(str_replace(array("\r", "\n"), ' ', (string) $s)) . '?=';
}

/** Arma el mensaje completo (texto + HTML) con sus cabeceras. */
function mail_build($c, $to, $subject, $html, $text)
{
    $boundary = 'adv-' . bin2hex(random_bytes(12));
    $domain = substr(strrchr($c['from'], '@'), 1);
    $headers = array(
        'Date: ' . date('r'),
        'From: ' . mail_header_text($c['name']) . ' <' . $c['from'] . '>',
        'Reply-To: ' . $c['from'],
        'Message-ID: <' . bin2hex(random_bytes(16)) . '@' . $domain . '>',
        'MIME-Version: 1.0',
        'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
        'X-Mailer: Calendario de Adviento',
    );
    $body = '--' . $boundary . "\r\n"
        . "Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($text)) . "\r\n"
        . '--' . $boundary . "\r\n"
        . "Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
        . chunk_split(base64_encode($html)) . "\r\n"
        . '--' . $boundary . "--\r\n";
    return array($headers, $body);
}

/** Envío por SMTP con usuario y clave. Devuelve '' si salió bien, o el motivo del error. */
function smtp_send($c, $to, $subject, $headers, $body)
{
    if ($c['pass'] === '') return 'Falta la clave del correo';
    $remote = ($c['secure'] === 'ssl' ? 'ssl://' : 'tcp://') . $c['host'] . ':' . $c['port'];
    $ctx = stream_context_create(array('ssl' => array('verify_peer' => true, 'verify_peer_name' => true, 'SNI_enabled' => true, 'peer_name' => $c['host'])));
    $fp = @stream_socket_client($remote, $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) return 'No se pudo conectar con ' . $c['host'] . ':' . $c['port'] . ' (' . $errstr . ')';
    stream_set_timeout($fp, 20);
    $read = function () use ($fp) {
        $data = '';
        while (($line = fgets($fp, 515)) !== false) {
            $data .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') break;
        }
        return $data;
    };
    $step = function ($cmd, $ok) use ($fp, $read) {
        if ($cmd !== null) fwrite($fp, $cmd . "\r\n");
        $r = $read();
        if (!in_array((int) substr($r, 0, 3), (array) $ok, true)) throw new RuntimeException(trim($r) !== '' ? trim($r) : 'sin respuesta');
        return $r;
    };
    try {
        $step(null, 220);
        $ehlo = 'EHLO ' . preg_replace('/[^A-Za-z0-9.\-]/', '', preg_replace('/:\d+$/', '', host_name()) ?: 'localhost');
        $step($ehlo, 250);
        if ($c['secure'] === 'tls') {
            $step('STARTTLS', 220);
            if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) throw new RuntimeException('No se pudo iniciar TLS');
            $step($ehlo, 250);
        }
        $step('AUTH LOGIN', 334);
        $step(base64_encode($c['user']), 334);
        $step(base64_encode($c['pass']), 235);
        $step('MAIL FROM:<' . $c['from'] . '>', 250);
        $step('RCPT TO:<' . $to . '>', array(250, 251));
        $step('DATA', 354);
        $msg = implode("\r\n", array_merge($headers, array('To: <' . $to . '>', 'Subject: ' . mail_header_text($subject)))) . "\r\n\r\n" . $body;
        $msg = preg_replace('/^\./m', '..', str_replace("\r\n", "\n", $msg));
        $step(str_replace("\n", "\r\n", $msg) . "\r\n.", 250);
        @fwrite($fp, "QUIT\r\n");
        fclose($fp);
        return '';
    } catch (Exception $e) {
        @fwrite($fp, "QUIT\r\n");
        @fclose($fp);
        $why = preg_replace('/\s+/', ' ', $e->getMessage());
        return strpos($why, '535') === 0 ? 'El correo o la clave no son correctos (535)' : 'El servidor respondió: ' . substr($why, 0, 160);
    }
}

/**
 * Envía un correo. Usa SMTP si hay clave guardada; si falla, intenta con mail() del hosting.
 * $force = true lo envía aunque los correos estén desactivados (correo de prueba).
 * Devuelve '' si salió bien, o el motivo del error.
 */
function deliver_mail($to, $subject, $html, $text, $force = false)
{
    $c = mail_conf();
    if (!$force && !$c['enabled']) return 'Los correos están desactivados';
    if (!valid_email((string) $to)) return 'Correo de destino inválido';
    list($headers, $body) = mail_build($c, $to, $subject, $html, $text);
    // Sitio de prueba local: los correos se guardan en una carpeta en vez de enviarse.
    if (MAIL_OUTBOX !== '') {
        if (!is_dir(MAIL_OUTBOX)) @mkdir(MAIL_OUTBOX, 0755, true);
        $file = MAIL_OUTBOX . '/' . gmdate('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '.eml';
        @file_put_contents($file, implode("\r\n", array_merge($headers, array('To: <' . $to . '>', 'Subject: ' . $subject))) . "\r\n\r\n" . $text);
        return '';
    }
    $err = $c['pass'] !== '' ? smtp_send($c, $to, $subject, $headers, $body) : 'Sin clave SMTP';
    if ($err === '') return '';
    error_log('[adviento] SMTP: ' . $err);
    if (function_exists('mail') && @mail($to, mail_header_text($subject), $body, implode("\r\n", $headers), '-f' . $c['from'])) return '';
    return $err;
}

/* ------------------------------------------------------------------ */
/* Plantillas                                                          */
/* ------------------------------------------------------------------ */
function mail_e($s)
{
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
}

/**
 * Correo con la marca. $p: title, intro (párrafos), code (número grande), button => [texto, url], outro, lang.
 * Devuelve [html, texto].
 */
function mail_layout($p)
{
    $lang = isset($p['lang']) && $p['lang'] === 'en' ? 'en' : 'es';
    $paras = isset($p['intro']) ? (array) $p['intro'] : array();
    $outro = isset($p['outro']) ? (array) $p['outro'] : array();
    $html = '<!doctype html><html lang="' . $lang . '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>'
        . '<body style="margin:0;padding:0;background:#F7CFD8;font-family:Nunito,Segoe UI,Helvetica,Arial,sans-serif;color:#8E0F43">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7CFD8;padding:28px 12px"><tr><td align="center">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:24px;overflow:hidden">'
        . '<tr><td style="background:#FF2E88;padding:26px 28px;text-align:center">'
        . '<div style="font-family:Georgia,Times New Roman,serif;font-weight:700;font-size:24px;color:#FFFFFF">Calendario de Adviento</div></td></tr>'
        . '<tr><td style="padding:30px 28px 8px">'
        . '<h1 style="margin:0 0 14px;font-family:Georgia,Times New Roman,serif;font-size:26px;line-height:1.2;color:#8E0F43">' . mail_e($p['title']) . '</h1>';
    foreach ($paras as $t) $html .= '<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#8E0F43">' . mail_e($t) . '</p>';
    if (!empty($p['code'])) {
        $html .= '<div style="margin:18px 0 22px;padding:18px;border-radius:16px;background:#FFF0F6;text-align:center;font-family:Georgia,Times New Roman,serif;font-weight:700;font-size:36px;letter-spacing:10px;color:#FF2E88">'
            . mail_e($p['code']) . '</div>';
    }
    if (!empty($p['button'])) {
        $html .= '<p style="margin:22px 0 24px;text-align:center"><a href="' . mail_e($p['button'][1]) . '" style="display:inline-block;padding:14px 28px;border-radius:999px;background:#FF2E88;color:#FFFFFF;font-weight:800;font-size:16px;text-decoration:none">'
            . mail_e($p['button'][0]) . '</a></p>';
    }
    foreach ($outro as $t) $html .= '<p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#A0466A">' . mail_e($t) . '</p>';
    $html .= '</td></tr><tr><td style="padding:18px 28px 26px;text-align:center;font-size:12px;color:#A0466A">'
        . ($lang === 'en' ? 'Made by' : 'Desarrollado por') . ' <b style="color:#FF2E88">analize</b><br>'
        . '<a href="' . mail_e(base_url()) . '" style="color:#A0466A">' . mail_e(preg_replace('#^https?://#', '', rtrim(base_url(), '/'))) . '</a>'
        . '</td></tr></table></td></tr></table></body></html>';

    $text = $p['title'] . "\n\n" . implode("\n\n", $paras);
    if (!empty($p['code'])) $text .= "\n\n" . $p['code'];
    if (!empty($p['button'])) $text .= "\n\n" . $p['button'][0] . ': ' . $p['button'][1];
    if ($outro) $text .= "\n\n" . implode("\n\n", $outro);
    $text .= "\n\n—\nCalendario de Adviento · " . ($lang === 'en' ? 'made by' : 'desarrollado por') . " analize\n" . base_url();
    return array($html, $text);
}

/** Idioma de la persona (se guarda al crear la cuenta). */
function user_lang($u)
{
    return isset($u['lang']) && $u['lang'] === 'en' ? 'en' : 'es';
}

/** Idioma elegido en el sitio (botón ES / EN). */
function req_lang()
{
    return isset($_COOKIE['adv_lang']) && $_COOKIE['adv_lang'] === 'en' ? 'en' : 'es';
}

function first_name($n)
{
    $parts = preg_split('/\s+/', trim((string) $n));
    return $parts && $parts[0] !== '' ? $parts[0] : '';
}

/**
 * Correos de la tienda. $kind: verify, pending, paid, reset, rejected, transfer, admin_code, test.
 * Devuelve '' si salió bien, o el motivo del error.
 */
function send_template($kind, $to, $lang, $v = array(), $force = false)
{
    $en = $lang === 'en';
    $name = isset($v['name']) ? first_name($v['name']) : '';
    $hi = $name !== '' ? ($en ? 'Hi ' . $name . ',' : 'Hola ' . $name . ',') : ($en ? 'Hi,' : 'Hola,');
    $who = isset($v['recipient']) && $v['recipient'] !== '' ? $v['recipient'] : '';
    switch ($kind) {
        case 'verify':
            $subject = $en ? 'Your verification code: ' . $v['code'] : 'Tu código de verificación: ' . $v['code'];
            $p = array('title' => $en ? 'Verify your email' : 'Verifica tu correo',
                'intro' => array($hi, $en ? 'Enter this code on the page where you asked for it. It is valid for 15 minutes.' : 'Escribe este código en la página donde lo pediste. Vale por 15 minutos.'),
                'code' => $v['code'],
                'outro' => array($en ? 'If it was not you, you can ignore this email.' : 'Si no fuiste tú, puedes ignorar este correo.'));
            break;
        case 'pending':
            $subject = $en ? 'Your calendar is almost ready' : 'Tu calendario está casi listo';
            $p = array('title' => $en ? 'Only the payment is missing' : 'Solo falta el pago',
                'intro' => array($hi, $en
                    ? 'Your advent calendar' . ($who !== '' ? ' for ' . $who : '') . ' is saved (order ' . $v['order'] . '). As soon as the payment is confirmed it will be enabled, so you can load the surprises and share the link.'
                    : 'Tu calendario de adviento' . ($who !== '' ? ' para ' . $who : '') . ' quedó guardado (pedido ' . $v['order'] . '). Apenas se confirme el pago se habilita para que cargues las sorpresas y compartas el enlace.',
                    ($en ? 'Plan: ' : 'Plan: ') . $v['plan'] . ' · ' . $v['amount']),
                'button' => array($en ? 'Complete the payment' : 'Completar el pago', $v['url']));
            break;
        case 'paid':
            $free = !empty($v['free']);
            $subject = $en ? 'Your advent calendar is ready!' : '¡Tu calendario de adviento está habilitado!';
            $p = array('title' => $free ? ($en ? 'Your calendar is ready!' : '¡Tu calendario está listo!') : ($en ? 'Payment confirmed!' : '¡Pago confirmado!'),
                'intro' => array($hi, $free
                    ? ($en
                        ? 'Your calendar' . ($who !== '' ? ' for ' . $who : '') . ' is enabled, free of charge: it is our gift (order ' . $v['order'] . '). Load a gift, a message and a photo in each window.'
                        : 'Tu calendario' . ($who !== '' ? ' para ' . $who : '') . ' ya está habilitado y no tiene costo: es nuestro regalo (pedido ' . $v['order'] . '). Carga un regalo, un mensaje y una foto en cada ventana.')
                    : ($en
                        ? 'We received your payment (order ' . $v['order'] . '). Your calendar' . ($who !== '' ? ' for ' . $who : '') . ' is enabled: load a gift, a message and a photo in each window.'
                        : 'Recibimos tu pago (pedido ' . $v['order'] . '). Tu calendario' . ($who !== '' ? ' para ' . $who : '') . ' ya está habilitado: carga un regalo, un mensaje y una foto en cada ventana.'),
                    ($en ? 'Link to share: ' : 'Enlace para compartir: ') . $v['link'],
                    $en ? 'The first window opens on December ' . $v['first'] . ' at midnight (Chile time).' : 'La primera ventana se abre el ' . $v['first'] . ' de diciembre a medianoche (hora de Chile).'),
                'button' => array($en ? 'Load the surprises' : 'Cargar las sorpresas', $v['url']));
            break;
        case 'reset':
            $code = isset($v['code']) ? (string) $v['code'] : '';
            $subject = $code !== ''
                ? ($en ? 'Your code to reset your password: ' . $code : 'Tu código para recuperar la clave: ' . $code)
                : ($en ? 'Reset your password' : 'Recupera tu clave');
            $p = array('title' => $en ? 'Create a new password' : 'Crea una clave nueva',
                'intro' => array($hi, $code !== ''
                    ? ($en ? 'Type this code on the page where you asked for it, or open the button below. It is valid for 2 hours.' : 'Escribe este código en la página donde lo pediste, o abre el botón de abajo. Vale por 2 horas.')
                    : ($en ? 'Open this link to create a new password. It is valid for 2 hours.' : 'Abre este enlace para crear una clave nueva. Vale por 2 horas.')),
                'code' => $code,
                'button' => array($en ? 'Create new password' : 'Crear clave nueva', $v['url']),
                'outro' => array($en ? 'If it was not you, ignore this email: your password does not change.' : 'Si no fuiste tú, ignora este correo: tu clave no cambia.'));
            break;
        case 'rejected':
            $subject = $en ? 'We could not confirm your payment' : 'No pudimos confirmar tu pago';
            $p = array('title' => $subject,
                'intro' => array($hi, ($en ? 'We could not confirm the payment for order ' : 'No pudimos confirmar el pago del pedido ') . $v['order'] . '. ' . $v['note']),
                'button' => array($en ? 'Try again' : 'Intentar de nuevo', $v['url']));
            break;
        case 'transfer':
            // Aviso para el administrador
            $subject = 'Transferencia por confirmar · ' . $v['order'];
            $p = array('title' => 'Nuevo pago por transferencia',
                'intro' => array('Pedido ' . $v['order'] . ' · ' . $v['plan'] . ' · ' . $v['amount'],
                    'Cliente: ' . $v['name'] . ' · ' . $v['email'] . ' · RUT ' . $v['rut'],
                    'Te escribirá por WhatsApp. Cuando confirmes el depósito, apruébalo en Pagos.'),
                'button' => array('Abrir Pagos', base_url() . 'admin.html#/pagos'));
            break;
        case 'admin_code':
            $subject = 'Código para entrar al panel: ' . $v['code'];
            $p = array('title' => 'Verificación en dos pasos',
                'intro' => array('Escribe este código para entrar al panel de administración. Vale por 10 minutos.'),
                'code' => $v['code'],
                'outro' => array('Si no estabas intentando entrar, cambia tu clave del panel.'));
            break;
        default: // test
            $subject = 'Correo de prueba · Calendario de Adviento';
            $p = array('title' => '¡Los correos funcionan!',
                'intro' => array('Este es un correo de prueba enviado desde ' . mail_conf()['from'] . '.', 'Si te llegó bien (y no a spam), ya puedes activar los correos en Ajustes.'));
    }
    $p['lang'] = $lang;
    list($html, $text) = mail_layout($p);
    return deliver_mail($to, $subject, $html, $text, $force);
}
