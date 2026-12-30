-- =====================================================================
-- Migration KSNB - 2026-12-30c: CÂU GỬI SANG TIỆN ÍCH CỦA TỪNG MỤC CON
-- Chạy sau 2026_12_30b và TRƯỚC khi chạy code mới. Chỉ THÊM 1 cột cho phép trống, không đổi dữ liệu đang có.
-- Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
--   tb_daily_criteria.item_fail_texts  câu của từng mục con khi không đạt, cùng thứ tự với cột items:
--                                      ["Không đeo thẻ", ""]. Trống = gửi nguyên văn mục con
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_criteria'
            AND COLUMN_NAME = 'item_fail_texts'),
  'DO 0',
  'ALTER TABLE `tb_daily_criteria`
     ADD COLUMN `item_fail_texts` JSON NULL COMMENT ''Cau gui sang Tien ich cua tung muc con, cung thu tu voi items'' AFTER `items`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
