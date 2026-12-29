-- =====================================================================
-- Migration KSNB - 2026-12-29f: HAI KHOÁ RIÊNG CỦA PHIẾU CHẤM HẰNG NGÀY
-- Chạy sau 2026_12_29e và TRƯỚC khi chạy code mới. Chỉ THÊM cột cho phép trống; phiếu đã xác nhận từ trước
-- được ghi là cả hai bên đã khoá, điểm không đổi. Chạy lại không sao.
--
--   tb_daily_sheet.self_confirmed_at / _by    người phụ trách bộ phận (tổ trưởng) đã khoá phần của mình
--   tb_daily_sheet.audit_confirmed_at / _by   kiểm soát viên / admin đã khoá phần của mình
--   tb_daily_sheet.confirmed_at / _by         như cũ: điểm đã chốt. Nay chỉ có khi CẢ HAI bên đã khoá
--   tb_daily_sheet_unlock.side                phần được mở khoá (self | audit). Trống = cả phiếu
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_sheet'
            AND COLUMN_NAME = 'self_confirmed_at'),
  'DO 0',
  'ALTER TABLE `tb_daily_sheet` ADD COLUMN `self_confirmed_at` TIMESTAMP NULL DEFAULT NULL COMMENT ''nguoi phu trach da khoa'' AFTER `confirmed_by`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_sheet'
            AND COLUMN_NAME = 'self_confirmed_by'),
  'DO 0',
  'ALTER TABLE `tb_daily_sheet` ADD COLUMN `self_confirmed_by` VARCHAR(20) DEFAULT NULL AFTER `self_confirmed_at`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_sheet'
            AND COLUMN_NAME = 'audit_confirmed_at'),
  'DO 0',
  'ALTER TABLE `tb_daily_sheet` ADD COLUMN `audit_confirmed_at` TIMESTAMP NULL DEFAULT NULL COMMENT ''kiem soat vien da khoa'' AFTER `self_confirmed_by`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_sheet'
            AND COLUMN_NAME = 'audit_confirmed_by'),
  'DO 0',
  'ALTER TABLE `tb_daily_sheet` ADD COLUMN `audit_confirmed_by` VARCHAR(20) DEFAULT NULL AFTER `audit_confirmed_at`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_sheet_unlock'
            AND COLUMN_NAME = 'side'),
  'DO 0',
  'ALTER TABLE `tb_daily_sheet_unlock` ADD COLUMN `side` VARCHAR(10) NULL COMMENT ''self | audit; trong = ca phieu'' AFTER `id_sheet`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

UPDATE `tb_daily_sheet`
SET `self_confirmed_at` = `confirmed_at`, `self_confirmed_by` = `confirmed_by`,
    `audit_confirmed_at` = `confirmed_at`, `audit_confirmed_by` = `confirmed_by`,
    `updated_at` = `updated_at`
WHERE `confirmed_at` IS NOT NULL AND `self_confirmed_at` IS NULL AND `audit_confirmed_at` IS NULL;
