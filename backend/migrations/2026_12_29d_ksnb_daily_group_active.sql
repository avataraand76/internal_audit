-- =====================================================================
-- Migration KSNB - 2026-12-29d: ẨN / HIỆN NHÓM TIÊU CHÍ CÁ NHÂN
-- Chạy sau 2026_12_29c và TRƯỚC khi chạy code mới. Chỉ THÊM 1 cột có giá trị mặc định (đang dùng), không
-- đổi dữ liệu đang có. Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
--   tb_daily_group.is_active  0 = đang ẩn: không vào phiếu mở sau, nội dung vẫn giữ để bật lại
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_group'
            AND COLUMN_NAME = 'is_active'),
  'DO 0',
  'ALTER TABLE `tb_daily_group`
     ADD COLUMN `is_active` TINYINT(1) NOT NULL DEFAULT 1 COMMENT ''0 = dang an, khong vao phieu'' AFTER `name_group`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
