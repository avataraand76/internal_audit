-- =====================================================================
-- Migration KSNB - 2026-12-28c: MỤC CON CỦA TIÊU CHÍ CÁ NHÂN
-- Chạy sau 2026_12_28b và TRƯỚC khi chạy code mới. Chỉ THÊM 2 cột cho phép trống, không đổi dữ liệu
-- đang có. Chạy lại không sao.
--
--   tb_daily_criteria.items          mục con của tiêu chí, theo thứ tự: ["Đeo thẻ", "Mặc đồng phục"].
--                                    Chữ a, b, c đánh theo vị trí. Trống = tiêu chí không có mục con
--   tb_daily_violation.failed_items  các mục không đạt: ["a", "d"], theo mục con đã chốt trong phiếu
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_criteria'
            AND COLUMN_NAME = 'items'),
  'DO 0',
  'ALTER TABLE `tb_daily_criteria`
     ADD COLUMN `items` JSON NULL COMMENT ''Muc con theo thu tu: ["...", "..."]'' AFTER `description`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_violation'
            AND COLUMN_NAME = 'failed_items'),
  'DO 0',
  'ALTER TABLE `tb_daily_violation`
     ADD COLUMN `failed_items` JSON NULL COMMENT ''Muc con khong dat: ["a", "d"]'' AFTER `id_daily_criteria`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
