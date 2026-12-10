<?php
/* Calendario por enlace: /para/<nombre> · desarrollado por analize */
define('ADV', 1);
require __DIR__ . '/lib/core.php';

$slug = strtolower(trim(isset($_GET['c']) ? (string) $_GET['c'] : ''));
if (!preg_match('/^[a-z0-9-]{1,40}$/', $slug)) $slug = '';

$title = 'Calendario de Adviento';
$desc = 'Una sorpresa para cada día de diciembre.';
if ($slug === 'demo') {
    $title = 'Calendario de Adviento · muestra';
} elseif ($slug !== '') {
    $entry = cal_by_slug($slug);
    // Un calendario privado no muestra para quién es ni en el título de la pestaña.
    if ($entry && cal_state($entry) === 'active' && !(isset($entry['privacy']) && $entry['privacy'] === 'private')) {
        if ($entry['recipient'] !== '') $title = 'Un calendario de adviento para ' . $entry['recipient'];
        $n = PLANS[(int) $entry['plan']]['days'];
        $desc = $n . ' días · ' . $n . ' sorpresas. Se abre una ventana cada día de diciembre.';
    }
}

$h = function ($s) {
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
};
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
echo strtr((string) file_get_contents(__DIR__ . '/lib/calendario.html'), array(
    '{{BASE}}' => $h(base_path()),
    '{{SLUG}}' => $h($slug),
    '{{TITLE}}' => $h($title),
    '{{DESC}}' => $h($desc),
));
