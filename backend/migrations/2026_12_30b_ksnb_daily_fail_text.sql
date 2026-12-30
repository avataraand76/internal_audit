-- =====================================================================
-- Migration KSNB - 2026-12-30b: CÂU GỬI SANG TIỆN ÍCH KHI KHÔNG ĐẠT
-- Chạy sau 2026_12_30 và TRƯỚC khi chạy code mới. Chỉ THÊM 1 cột cho phép trống, không đổi dữ liệu đang có.
-- Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
--   tb_daily_criteria.fail_text  câu NLĐ thấy ở Tiện ích khi bị trừ điểm vì tiêu chí này, thay cho câu hỏi.
--                                Trống = gửi tên tiêu chí
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_criteria'
            AND COLUMN_NAME = 'fail_text'),
  'DO 0',
  'ALTER TABLE `tb_daily_criteria`
     ADD COLUMN `fail_text` VARCHAR(500) NULL COMMENT ''Cau gui sang Tien ich khi khong dat; trong = name_criteria'' AFTER `name_criteria`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
