<?php
/* Códigos de descuento y de cortesía (se crean en el panel → Códigos) · desarrollado por analize */
if (!defined('ADV')) { http_response_code(404); exit; }

function codes()
{
    $c = db_get('codes', array());
    return array('list' => isset($c['list']) && is_array($c['list']) ? $c['list'] : array());
}

function codes_save($c)
{
    db_put('codes', $c);
}

function clean_code($v)
{
    return strtoupper(preg_replace('/[^A-Za-z0-9\-]/', '', (string) $v));
}

/** Código listo para usarse (o null). $why recibe el motivo si no sirve. */
function code_find($raw, $plan, &$why)
{
    $why = '';
    $code = clean_code($raw);
    $all = codes()['list'];
    if ($code === '' || !isset($all[$code])) {
        $why = 'Ese código no existe';
        return null;
    }
    $c = $all[$code];
    if (empty($c['active'])) $why = 'Ese código ya no está activo';
    elseif (!empty($c['expires']) && today_iso() > $c['expires']) $why = 'Ese código ya venció';
    elseif ((int) $c['maxUses'] > 0 && (int) $c['uses'] >= (int) $c['maxUses']) $why = 'Ese código ya se usó todas las veces permitidas';
    elseif (!empty($c['plans']) && !in_array((int) $plan, array_map('intval', $c['plans']), true)) $why = 'Ese código no sirve para este plan';
    return $why === '' ? $c : null;
}

/** Descuento en pesos de un código sobre un precio. */
function code_discount($c, $price)
{
    if ($c['type'] === 'free') return $price;
    if ($c['type'] === 'percent') return (int) min($price, round($price * max(0, min(100, (int) $c['value'])) / 100));
    return (int) min($price, max(0, (int) $c['value']));
}

/** Texto corto del descuento: "20% de descuento", "$5.000 de descuento", "Cortesía". */
function code_label($c)
{
    if ($c['type'] === 'free') return 'Cortesía (gratis)';
    if ($c['type'] === 'percent') return (int) $c['value'] . '% de descuento';
    return '$' . number_format((int) $c['value'], 0, ',', '.') . ' de descuento';
}

/* ---------------- Compra adicional: desde el segundo calendario ---------------- */
/** % de descuento de una compra adicional (0 = desactivado). */
function repeat_pct()
{
    return max(0, min(90, (int) settings()['repeatDiscount']));
}

/** ¿El cliente ya pagó otro calendario (con dinero)? Las cortesías y los códigos gratis no cuentan. */
function repeat_buyer($userId, $exceptOrderId = '')
{
    if ($userId === '' || $userId === 'admin') return false;
    foreach (orders()['list'] as $o) {
        if ($o['userId'] === $userId && $o['id'] !== $exceptOrderId && $o['status'] === 'paid' && (int) $o['amount'] > 0) return true;
    }
    return false;
}

/** % que le toca a este cliente en su próximo calendario (0 si es su primera compra). */
function repeat_for($userId, $exceptOrderId = '')
{
    $pct = repeat_pct();
    return $pct > 0 && repeat_buyer($userId, $exceptOrderId) ? $pct : 0;
}

/** En una compra adicional no se aceptan códigos de descuento (sí los de cortesía). Devuelve el motivo o ''. */
function repeat_code_problem($code, $pct)
{
    if ($pct <= 0 || !$code || $code['type'] === 'free') return '';
    return 'Por ser tu segunda compra ya tienes ' . $pct . '% de descuento, y no se puede sumar con códigos de descuento.';
}

/** Recalcula el monto de un pedido según su plan, su código y si es una compra adicional. */
function order_price(&$order)
{
    $base = price_of((int) $order['plan']);
    $order['base'] = $base;
    $order['discount'] = 0;
    $order['repeat'] = false;
    unset($order['repeatPct']);
    // Modo gratis: mientras dure (y le queden calendarios gratis a la cuenta), el plan cuesta $0.
    if (isset($order['userId']) && free_for((string) $order['userId'], isset($order['id']) ? (string) $order['id'] : '')) {
        $order['free'] = true;
        $order['discount'] = $base;
        $order['amount'] = 0;
        return;
    }
    unset($order['free']);
    if (!empty($order['code'])) {
        $why = '';
        $c = code_find($order['code'], (int) $order['plan'], $why);
        if ($c) $order['discount'] = code_discount($c, $base);
        else {
            $order['code'] = '';
            $order['codeLabel'] = '';
        }
    }
    // Sin código: si ya compró antes, tiene el descuento de compra adicional.
    if (empty($order['code']) && isset($order['userId'])) {
        $pct = repeat_for((string) $order['userId'], isset($order['id']) ? (string) $order['id'] : '');
        if ($pct > 0) {
            $order['repeat'] = true;
            $order['repeatPct'] = $pct;
            $order['discount'] = (int) round($base * $pct / 100);
        }
    }
    $order['amount'] = max(0, $base - $order['discount']);
}

/** Pedido sin pagar: recalcula su precio (por ejemplo, si mientras tanto pagó otro calendario) y lo guarda si cambió. */
function order_reprice($order)
{
    if (!$order || !in_array($order['status'], array('pending', 'rejected'), true) || $order['method'] === 'cortesia') return $order;
    $new = $order;
    order_price($new);
    if ((int) $new['amount'] === (int) $order['amount'] && !empty($new['repeat']) === !empty($order['repeat'])
        && !empty($new['free']) === !empty($order['free'])) return $order;
    $new['updatedAt'] = now_iso();
    $o = orders();
    $o['list'][$order['id']] = $new;
    orders_save($o);
    return $new;
}

/* ---------------- Códigos de referidos (promotores) ---------------- */
/* El código en sí es un código de descuento normal (por defecto 10%); aquí se guarda a quién pertenece. */
function referrals()
{
    $r = db_get('referrals', array());
    return array('list' => isset($r['list']) && is_array($r['list']) ? $r['list'] : array());
}

function referrals_save($r)
{
    db_put('referrals', $r);
}

/** Ventas por código: pagadas (sin pruebas ni cortesías), en proceso, total vendido y última venta. */
function code_stats()
{
    $out = array();
    foreach (orders()['list'] as $o) {
        $code = isset($o['code']) ? (string) $o['code'] : '';
        if ($code === '') continue;
        if (!isset($out[$code])) $out[$code] = array('paid' => 0, 'pending' => 0, 'revenue' => 0, 'discount' => 0, 'buyers' => array(), 'lastAt' => null);
        $s = &$out[$code];
        if ($o['status'] === 'paid' && $o['method'] !== 'prueba') {
            $s['paid']++;
            $s['revenue'] += (int) $o['amount'];
            $s['discount'] += isset($o['discount']) ? (int) $o['discount'] : 0;
            $s['buyers'][$o['userId']] = true;
            $at = isset($o['paidAt']) ? (string) $o['paidAt'] : '';
            if ($at !== '' && ($s['lastAt'] === null || $at > $s['lastAt'])) $s['lastAt'] = $at;
        } elseif (in_array($o['status'], array('pending', 'review', 'rejected'), true)) {
            $s['pending']++;
        }
        unset($s);
    }
    foreach ($out as $k => $s) $out[$k]['buyers'] = count($s['buyers']);
    return $out;
}

/** Suma un uso al código cuando el pedido se paga (una sola vez por pedido). */
function code_count_use($order)
{
    if (empty($order['code']) || !empty($order['codeCounted'])) return false;
    $c = codes();
    if (!isset($c['list'][$order['code']])) return false;
    $c['list'][$order['code']]['uses'] = (int) $c['list'][$order['code']]['uses'] + 1;
    codes_save($c);
    return true;
}
