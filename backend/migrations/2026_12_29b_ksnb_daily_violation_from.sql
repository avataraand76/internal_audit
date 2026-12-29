-- =====================================================================
-- Migration KSNB - 2026-12-29b: GHI LỖI CHO NGƯỜI CỦA BỘ PHẬN KHÁC
-- Chạy sau 2026_12_29 và TRƯỚC khi chạy code mới. Chỉ THÊM 1 cột cho phép trống, không đổi dữ liệu đang
-- có. Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
--   tb_daily_violation.from_bo_phan  người bị ghi lỗi đang làm tạm ở bộ phận khác: bộ phận nơi ghi lỗi.
--                                    Lỗi vẫn nằm trong phiếu của bộ phận gốc. Trống = ghi tại bộ phận gốc
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_violation'
            AND COLUMN_NAME = 'from_bo_phan'),
  'DO 0',
  'ALTER TABLE `tb_daily_violation`
     ADD COLUMN `from_bo_phan` BIGINT NULL COMMENT ''id sync_bo_phan noi ghi loi, khac bo phan goc; trong = ghi tai bo phan goc'' AFTER `note`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
