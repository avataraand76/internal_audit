-- =====================================================================
-- Migration KSNB - 2026-12-24: ĐIỂM TRỪ THEO HẠNG MỤC, CHẤM ĐIỂM CÁ NHÂN (BẢNG TEST)
-- Chạy sau 2026_12_23b. Chỉ TẠO bảng mới, không sửa bảng nào đang có. Chạy lại không ghi đè
-- mức điểm đã cấu hình.
--
--   tb_daily_category_point_test  mỗi hạng mục trừ bao nhiêu điểm khi NLĐ có tiêu chí không đạt
--                                 (một hay nhiều tiêu chí cùng hạng mục cũng chỉ trừ một lần)
--
-- Chạy tiếp: node scripts/backfillDailyDeductTest.js
-- (ghi mức điểm vào các phiếu đã chấm trước khi có cách tính này).
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_daily_category_point_test` (
  `id_category` BIGINT NOT NULL COMMENT 'tb_category',
  `deduct_points` DECIMAL(3,1) NOT NULL COMMENT 'Diem tru (0 den 10)',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: diem tru theo hang muc khi cham diem ca nhan';

-- Mức ban đầu: An toàn lao động 6, các hạng mục còn lại 2. Sửa trên trang Tiêu chí cá nhân.
INSERT INTO `tb_daily_category_point_test` (`id_category`, `deduct_points`)
SELECT `id_category`, IF(`id_category` = 1, 6, 2) FROM `tb_category`
WHERE `deleted_at` IS NULL AND NOT EXISTS (SELECT 1 FROM `tb_daily_category_point_test`);
