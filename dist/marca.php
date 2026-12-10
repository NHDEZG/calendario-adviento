<?php
/* Manual de marca: privado, solo lo ve el administrador con su sesión del panel · desarrollado por analize */
define('ADV', 1);
require __DIR__ . '/lib/core.php';

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
if (!is_admin()) {
    header('Location: admin.html', true, 302);
    exit;
}
header('Content-Type: text/html; charset=utf-8');
readfile(__DIR__ . '/lib/marca.html');
