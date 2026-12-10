<?php
/* ================================================================
 * Calendario de Adviento — conexión a la base de datos MySQL · desarrollado por analize
 *
 * Este archivo tiene la clave de la base de datos: no lo compartas ni lo copies a otro lugar.
 * Está protegido: la carpeta lib/ no se puede abrir desde el navegador y, aunque se pidiera,
 * este archivo no muestra nada.
 *
 * EJEMPLO: cópialo como db.php. db.php tiene la clave real y nunca se sube al repositorio.
 * Con DB_NAME vacío ('') el sitio guarda todo en archivos dentro de data/ (sirve para probar sin MySQL).
 * ================================================================ */
if (!defined('ADV')) { http_response_code(404); exit; }

const DB_HOST = 'localhost';
const DB_PORT = 3306;
const DB_NAME = '';
const DB_USER = '';
const DB_PASS = '';
