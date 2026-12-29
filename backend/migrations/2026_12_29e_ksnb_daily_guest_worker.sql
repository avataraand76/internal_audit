-- =====================================================================
-- Migration KSNB - 2026-12-29e: NGƯỜI CHUYỂN TẠM SANG BỘ PHẬN KHÁC
-- Chạy sau 2026_12_29d và TRƯỚC khi chạy code mới. Chỉ THÊM 1 cột cho phép trống, không đổi dữ liệu đang
-- có. Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
--   tb_daily_sheet_worker.home_bo_phan  người của bộ phận khác được chuyển tạm sang phiếu này vì bị ghi
--                                       lỗi ở đây: bộ phận gốc. Trống = người của chính bộ phận
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_sheet_worker'
            AND COLUMN_NAME = 'home_bo_phan'),
  'DO 0',
  'ALTER TABLE `tb_daily_sheet_worker`
     ADD COLUMN `home_bo_phan` BIGINT NULL COMMENT ''id sync_bo_phan goc cua nguoi chuyen tam sang; trong = nguoi cua bo phan'' AFTER `role`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
