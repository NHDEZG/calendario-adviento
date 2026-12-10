-- ============================================================================
--  Calendario de Adviento · base de datos completa (MySQL 5.7+ / MariaDB 10.3+)
--  Desarrollado por analize
--
--  CÓMO USARLA (una sola vez, base de datos nueva):
--   1. cPanel → phpMyAdmin → elige la base de datos tucuenta_adviento (panel izquierdo).
--   2. Pestaña "Importar" → elige este archivo → "Importar". Debe decir que terminó sin errores.
--   3. Sube el sitio (dist/). En la primera visita, el sitio copia solo a la base de datos
--      las cuentas, pedidos, calendarios y códigos que ya existían en data/ (no se borra nada).
--
--  SEGURIDAD:
--   - Este archivo NO crea usuarios ni da permisos: eso se hace en cPanel → "Bases de datos MySQL".
--     Al usuario tucuenta_adviento dale SOLO: SELECT, INSERT, UPDATE, DELETE
--     (no necesita CREATE, DROP, ALTER, GRANT ni "ALL PRIVILEGES").
--   - Las claves de clientes y del administrador se guardan cifradas con bcrypt; los códigos de
--     verificación y de recuperación, solo como huella (hash). Nunca hay claves en texto plano.
--   - El sitio usa consultas preparadas (PDO) en todas las operaciones: no hay inyección SQL.
--   - Todo en utf8mb4 (tildes, ñ y emojis) y fechas en hora UTC.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ----------------------------------------------------------------------------
-- Configuración interna (clave secreta del sitio, acceso del administrador)
-- y ajustes del negocio (precios, formas de pago, correos). Valores en JSON.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `adv_config` (
  `name`       VARCHAR(64)  NOT NULL,
  `value`      MEDIUMTEXT   NOT NULL,
  `updated_at` DATETIME     NOT NULL,
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Clientes
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `adv_users` (
  `id`              VARCHAR(20)  NOT NULL,
  `name`            VARCHAR(60)  NOT NULL,
  `email`           VARCHAR(120) NOT NULL,
  `pass_hash`       VARCHAR(255) NOT NULL                COMMENT 'bcrypt',
  `session_version` VARCHAR(32)  NOT NULL DEFAULT ''     COMMENT 'cambia al cerrar sesión: invalida sesiones abiertas',
  `lang`            CHAR(2)      NOT NULL DEFAULT 'es',
  `verified`        TINYINT(1)   NOT NULL DEFAULT 1,
  `verify_hash`     CHAR(64)     NULL                    COMMENT 'huella del código de 6 números',
  `verify_expires`  INT UNSIGNED NULL,
  `verify_tries`    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `verify_sent`     INT UNSIGNED NULL,
  `extra`           MEDIUMTEXT   NULL,
  `created_at`      DATETIME     NOT NULL,
  `last_login_at`   DATETIME     NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Calendarios (user_id es el id del cliente, o 'admin' para los de cortesía del administrador)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `adv_calendars` (
  `id`           CHAR(12)          NOT NULL,
  `user_id`      VARCHAR(20)       NOT NULL,
  `slug`         VARCHAR(40)       NOT NULL                COMMENT 'enlace: para/<slug>',
  `plan`         TINYINT UNSIGNED  NOT NULL                COMMENT '7, 14 o 24 días',
  `season`       SMALLINT UNSIGNED NOT NULL,
  `status`       VARCHAR(16)       NOT NULL DEFAULT 'pending' COMMENT 'pending, active, cancelled',
  `recipient`    VARCHAR(40)       NOT NULL DEFAULT '',
  `privacy`      VARCHAR(8)        NOT NULL DEFAULT 'public' COMMENT 'public o private',
  `key_hash`     VARCHAR(255)      NULL                    COMMENT 'bcrypt de la clave del calendario privado',
  `key_version`  VARCHAR(32)       NULL,
  `order_id`     VARCHAR(16)       NOT NULL,
  `filled`       TINYINT UNSIGNED  NOT NULL DEFAULT 0,
  `opened`       TINYINT UNSIGNED  NOT NULL DEFAULT 0,
  `views`        INT UNSIGNED      NOT NULL DEFAULT 0,
  `last_view_at` DATETIME          NULL,
  `extra`        MEDIUMTEXT        NULL,
  `created_at`   DATETIME          NOT NULL,
  `activated_at` DATETIME          NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_calendars_slug` (`slug`),
  KEY `ix_calendars_user` (`user_id`),
  KEY `ix_calendars_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Portada y paleta de cada calendario
CREATE TABLE IF NOT EXISTS `adv_calendar_content` (
  `cal_id`       CHAR(12)     NOT NULL,
  `kicker`       VARCHAR(40)  NOT NULL DEFAULT '',
  `subtitle`     VARCHAR(80)  NOT NULL DEFAULT '',
  `from_name`    VARCHAR(60)  NOT NULL DEFAULT '',
  `theme`        VARCHAR(16)  NOT NULL DEFAULT 'rosa',
  `views`        INT UNSIGNED NOT NULL DEFAULT 0,
  `last_view_at` DATETIME     NULL,
  PRIMARY KEY (`cal_id`),
  CONSTRAINT `fk_content_calendar` FOREIGN KEY (`cal_id`) REFERENCES `adv_calendars` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ventanas: regalo, mensaje, pista y foto de cada día
CREATE TABLE IF NOT EXISTS `adv_calendar_days` (
  `cal_id`     CHAR(12)         NOT NULL,
  `day`        TINYINT UNSIGNED NOT NULL,
  `title`      VARCHAR(120)     NOT NULL DEFAULT '',
  `message`    TEXT             NOT NULL,
  `hint`       VARCHAR(200)     NOT NULL DEFAULT '',
  `photo`      VARCHAR(255)     NOT NULL DEFAULT ''   COMMENT 'ruta dentro de uploads/',
  `opened_at`  DATETIME         NULL,
  `updated_at` DATETIME         NULL,
  PRIMARY KEY (`cal_id`, `day`),
  CONSTRAINT `fk_days_calendar` FOREIGN KEY (`cal_id`) REFERENCES `adv_calendars` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Pedidos y pagos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `adv_orders` (
  `id`            VARCHAR(16)      NOT NULL                COMMENT 'AV-XXXXXX',
  `user_id`       VARCHAR(20)      NOT NULL,
  `cal_id`        CHAR(12)         NULL,
  `plan`          TINYINT UNSIGNED NOT NULL,
  `base`          INT UNSIGNED     NULL                    COMMENT 'precio del plan antes del descuento',
  `discount`      INT UNSIGNED     NOT NULL DEFAULT 0,
  `amount`        INT UNSIGNED     NOT NULL DEFAULT 0      COMMENT 'total a pagar, en pesos',
  `method`        VARCHAR(16)      NOT NULL DEFAULT ''     COMMENT 'mp, tbk, transfer, codigo, cortesia, prueba',
  `status`        VARCHAR(16)      NOT NULL DEFAULT 'pending' COMMENT 'pending, review, paid, rejected, refunded',
  `code`          VARCHAR(24)      NULL,
  `code_label`    VARCHAR(60)      NULL,
  `code_counted`  TINYINT(1)       NOT NULL DEFAULT 0,
  `rut`           VARCHAR(12)      NULL                    COMMENT 'RUT de quien transfiere',
  `payer_email`   VARCHAR(120)     NULL,
  `note`          VARCHAR(200)     NULL,
  `mp_pref_id`    VARCHAR(100)     NULL,
  `mp_payment_id` VARCHAR(40)      NULL,
  `mp_status`     VARCHAR(16)      NULL,
  `tbk_status`    VARCHAR(16)      NULL,
  `tbk_auth`      VARCHAR(20)      NULL,
  `tbk_card`      VARCHAR(8)       NULL,
  `extra`         MEDIUMTEXT       NULL,
  `created_at`    DATETIME         NOT NULL,
  `updated_at`    DATETIME         NOT NULL,
  `paid_at`       DATETIME         NULL,
  `review_at`     DATETIME         NULL,
  PRIMARY KEY (`id`),
  KEY `ix_orders_user` (`user_id`),
  KEY `ix_orders_calendar` (`cal_id`),
  KEY `ix_orders_status` (`status`),
  KEY `ix_orders_rut` (`rut`),
  CONSTRAINT `fk_orders_calendar` FOREIGN KEY (`cal_id`) REFERENCES `adv_calendars` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Códigos de descuento y cortesía
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `adv_codes` (
  `code`       VARCHAR(24)  NOT NULL,
  `type`       VARCHAR(8)   NOT NULL                COMMENT 'percent, amount o free',
  `value`      INT UNSIGNED NOT NULL DEFAULT 0,
  `plans`      VARCHAR(16)  NOT NULL DEFAULT ''     COMMENT 'vacío = todos; si no, ej: 7,14',
  `max_uses`   INT UNSIGNED NOT NULL DEFAULT 0      COMMENT '0 = sin límite',
  `uses`       INT UNSIGNED NOT NULL DEFAULT 0,
  `expires`    DATE         NULL,
  `active`     TINYINT(1)   NOT NULL DEFAULT 1,
  `note`       VARCHAR(80)  NOT NULL DEFAULT '',
  `created_at` DATETIME     NOT NULL,
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Enlaces para crear una clave nueva (solo la huella del enlace; vencen solos)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `adv_password_resets` (
  `token_hash` CHAR(64)     NOT NULL,
  `user_id`    VARCHAR(20)  NOT NULL,
  `expires_at` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`token_hash`),
  KEY `ix_resets_user` (`user_id`),
  CONSTRAINT `fk_resets_user` FOREIGN KEY (`user_id`) REFERENCES `adv_users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Límite de intentos (claves incorrectas, códigos, registros) y bloqueos temporales
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `adv_rate_limits` (
  `k`            VARCHAR(40)  NOT NULL,
  `hits`         INT UNSIGNED NOT NULL DEFAULT 0,
  `reset_at`     INT UNSIGNED NOT NULL,
  `locked_until` INT UNSIGNED NULL,
  PRIMARY KEY (`k`),
  KEY `ix_limits_reset` (`reset_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Visitas (estadísticas propias): solo de quienes aceptan las cookies. Se borran a los 13 meses.
-- ----------------------------------------------------------------------------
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

-- Versión de la estructura (el sitio la revisa al conectarse)
INSERT INTO `adv_config` (`name`, `value`, `updated_at`) VALUES ('schema', '1', UTC_TIMESTAMP())
  ON DUPLICATE KEY UPDATE `value` = '1', `updated_at` = UTC_TIMESTAMP();
