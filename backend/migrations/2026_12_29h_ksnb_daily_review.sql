-- =====================================================================
-- Migration KSNB - 2026-12-29h: XEM XÉT LẠI KHI NLĐ KHÔNG ĐỒNG Ý ĐIỂM
-- Chạy sau 2026_12_29g và TRƯỚC khi chạy code mới. Chỉ THÊM cột cho phép trống vào tb_daily_score_response, không
-- đổi dữ liệu đang có. Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
--   self_reviewed_at / _by   người phụ trách bộ phận (tổ trưởng) đã xem xét và chốt
--   audit_reviewed_at / _by  kiểm soát viên / admin đã xem xét và chốt
--   reviewed_at              đủ các bên cần chốt
--   sent_at, send_error      đã báo sang Tiện ích nội bộ lúc nào, hoặc lỗi của lần gửi gần nhất
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_score_response'
            AND COLUMN_NAME = 'self_reviewed_at'),
  'DO 0',
  'ALTER TABLE `tb_daily_score_response` ADD COLUMN `self_reviewed_at` TIMESTAMP NULL DEFAULT NULL AFTER `reason`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_score_response'
            AND COLUMN_NAME = 'self_reviewed_by'),
  'DO 0',
  'ALTER TABLE `tb_daily_score_response` ADD COLUMN `self_reviewed_by` VARCHAR(20) DEFAULT NULL AFTER `self_reviewed_at`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_score_response'
            AND COLUMN_NAME = 'audit_reviewed_at'),
  'DO 0',
  'ALTER TABLE `tb_daily_score_response` ADD COLUMN `audit_reviewed_at` TIMESTAMP NULL DEFAULT NULL AFTER `self_reviewed_by`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_score_response'
            AND COLUMN_NAME = 'audit_reviewed_by'),
  'DO 0',
  'ALTER TABLE `tb_daily_score_response` ADD COLUMN `audit_reviewed_by` VARCHAR(20) DEFAULT NULL AFTER `audit_reviewed_at`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_score_response'
            AND COLUMN_NAME = 'reviewed_at'),
  'DO 0',
  'ALTER TABLE `tb_daily_score_response` ADD COLUMN `reviewed_at` TIMESTAMP NULL DEFAULT NULL COMMENT ''du cac ben da chot'' AFTER `audit_reviewed_by`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_score_response'
            AND COLUMN_NAME = 'sent_at'),
  'DO 0',
  'ALTER TABLE `tb_daily_score_response` ADD COLUMN `sent_at` TIMESTAMP NULL DEFAULT NULL COMMENT ''da bao sang Tien ich'' AFTER `reviewed_at`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_score_response'
            AND COLUMN_NAME = 'send_error'),
  'DO 0',
  'ALTER TABLE `tb_daily_score_response` ADD COLUMN `send_error` VARCHAR(500) DEFAULT NULL AFTER `sent_at`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
