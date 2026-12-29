-- =====================================================================
-- Migration KSNB - 2026-12-29c: TRẢ LỜI YES / NO TỪNG TIÊU CHÍ
-- Chạy sau 2026_12_29b và TRƯỚC khi chạy code mới. Chỉ THÊM 1 bảng và 1 cột cho phép trống, không đổi dữ
-- liệu đang có. Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
--   tb_daily_answer          câu trả lời của một tiêu chí trong phiếu, mỗi bên một dòng:
--                              self  = người phụ trách bộ phận (tổ trưởng) cam kết đã thực hiện
--                              audit = kiểm soát viên / admin chấm. No thì tổ trưởng của bộ phận bị trừ điểm
--   tb_daily_violation.side  bên ghi lỗi (self | audit). Trống = ghi trước khi có Yes / No
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_daily_answer` (
  `id_answer` BIGINT NOT NULL AUTO_INCREMENT,
  `id_sheet` BIGINT NOT NULL COMMENT 'tb_daily_sheet',
  `id_daily_criteria` BIGINT NOT NULL COMMENT 'tb_daily_criteria',
  `side` VARCHAR(10) NOT NULL COMMENT 'self = nguoi phu trach | audit = kiem soat vien',
  `is_yes` TINYINT(1) NOT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_answer`),
  UNIQUE KEY `uq_sheet_criteria_side` (`id_sheet`, `id_daily_criteria`, `side`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Tra loi Yes / No tung tieu chi cua phieu cham hang ngay';

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_violation'
            AND COLUMN_NAME = 'side'),
  'DO 0',
  'ALTER TABLE `tb_daily_violation`
     ADD COLUMN `side` VARCHAR(10) NULL COMMENT ''self = nguoi phu trach ghi | audit = kiem soat vien ghi; trong = truoc khi co Yes/No'' AFTER `from_bo_phan`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
