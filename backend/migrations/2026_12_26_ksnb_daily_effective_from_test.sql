-- =====================================================================
-- Migration KSNB - 2026-12-26: NGÀY ÁP DỤNG CỦA ĐIỂM TRỪ VÀ MỨC THƯỞNG (BẢNG TEST)
-- Chạy sau 2026_12_24b. Chỉ đụng 2 bảng cấu hình test, không đổi phiếu đã chấm. Chạy lại an toàn.
--
--   effective_from  các dòng cùng ngày là MỘT bộ mức đầy đủ. Ngày chấm nào thì dùng bộ có
--                   effective_from gần nhất không sau ngày đó.
--
-- Mức đang có được tính là áp dụng từ 01/12/2026 (trước ngày chấm đầu tiên 21/12/2026).
-- tb_daily_category_point_test đổi khoá chính sang id_point vì một hạng mục giờ có nhiều dòng.
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_category_point_test'
            AND COLUMN_NAME = 'effective_from'),
  'DO 0',
  'ALTER TABLE `tb_daily_category_point_test`
     DROP PRIMARY KEY,
     ADD COLUMN `id_point` BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY FIRST,
     ADD COLUMN `effective_from` DATE NOT NULL DEFAULT ''2026-12-01'' COMMENT ''Ap dung tu ngay'' AFTER `id_point`,
     ADD KEY `idx_effective_from` (`effective_from`)'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_bonus_band_test'
            AND COLUMN_NAME = 'effective_from'),
  'DO 0',
  'ALTER TABLE `tb_daily_bonus_band_test`
     ADD COLUMN `effective_from` DATE NOT NULL DEFAULT ''2026-12-01'' COMMENT ''Ap dung tu ngay'' AFTER `id_band`,
     ADD KEY `idx_effective_from` (`effective_from`)'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
