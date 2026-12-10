<?php
/*
 * Servidor local para desarrollo: imita las reglas de dist/.htaccess y la CSP estricta del hosting.
 *
 *     php -S localhost:8080 -t dist tools/dev-router.php
 *
 * Antes: copia dist/lib/config.example.php a config.php y dist/lib/db.example.php a db.php
 * (con DB_NAME vacío guarda todo en archivos dentro de dist/data/, sin MySQL).
 */
$uri = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
$root = rtrim($_SERVER['DOCUMENT_ROOT'], '/\\');
$csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'";

// Lo interno no se sirve nunca (como en .htaccess)
if (preg_match('#^/(data|lib)(/|$)#', $uri) || preg_match('#\.(md|json|log|tmp|ini|lock|bak|sql|sh|py)$#', $uri)) {
    http_response_code(403);
    exit('Prohibido');
}
if (preg_match('#^/(admin|cuenta)/?$#', $uri, $m)) {
    header('Location: /' . $m[1] . '.html');
    exit;
}
if (preg_match('#^/marca(/|\.html)?$#', $uri)) {
    header('Location: /marca.php');
    exit;
}

// Los PHP se cargan aquí mismo y no dentro de una función: sus variables tienen que quedar globales, como en el hosting.
$php = '';
if (preg_match('#^/para/([A-Za-z0-9-]{1,40})/?$#', $uri, $m)) {
    $_GET['c'] = $m[1];
    $php = $root . '/calendario.php';
    $uri = '/calendario.php';
}
$file = $php !== '' ? $php : $root . $uri;
if (is_dir($file)) $file = rtrim($file, '/') . '/index.html';
if (!is_file($file)) {
    http_response_code(404);
    exit('No encontrado');
}
if (substr($file, -4) === '.php') {
    header('Content-Security-Policy: ' . $csp);
    $_SERVER['SCRIPT_NAME'] = $uri;
    $_SERVER['PHP_SELF'] = $uri;
    $_SERVER['SCRIPT_FILENAME'] = $file;
    chdir(dirname($file));
    unset($m, $php);
    require $file;
    return true;
}
if (substr($file, -5) === '.html') {
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-cache');
    header('Content-Security-Policy: ' . $csp);
    readfile($file);
    return true;
}
return false;
