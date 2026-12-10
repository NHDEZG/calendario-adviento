-- ============================================================================
-- Calendario de Adviento · tabla de visitas (estadísticas propias) · desarrollado por analize
--
-- El sitio intenta crear esta tabla solo la primera vez. Si tu usuario de MySQL no tiene permiso para crear
-- tablas, el panel lo avisa en "Visitas" y las visitas se guardan en archivos (data/stats).
-- Para pasarlas a la base de datos: phpMyAdmin → tu base → Importar → este archivo.
-- ============================================================================
CREATE TABLE IF NOT EXISTS `adv_events` (
  `id`   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `at`   DATETIME     NOT NULL                COMMENT 'UTC',
  `vid`  CHAR(16)     NOT NULL                COMMENT 'navegador (cookie adv_vid)',
  `sid`  VARCHAR(16)  NOT NULL DEFAULT ''     COMMENT 'visita',
  `uid`  VARCHAR(20)  NULL                    COMMENT 'cliente, si ya ingresó',
  `type` VARCHAR(12)  NOT NULL,
  `page` VARCHAR(12)  NOT NULL,
  `name` VARCHAR(40)  NOT NULL DEFAULT '',
  `data` VARCHAR(400) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_events_at` (`at`),
  KEY `ix_events_vid` (`vid`),
  KEY `ix_events_uid` (`uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
