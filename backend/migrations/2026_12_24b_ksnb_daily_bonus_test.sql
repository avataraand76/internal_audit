-- =====================================================================
-- Migration KSNB - 2026-12-24b: TIỀN THƯỞNG THEO ĐIỂM CÁ NHÂN TRONG NGÀY (BẢNG TEST)
-- Chạy sau 2026_12_24. Chỉ đụng bảng test. Chạy lại không ghi đè mức thưởng đã cấu hình.
--
--   tb_daily_bonus_band_test         mức thưởng: đạt từ min_score điểm trở lên thì được amount đồng
--                                    (lấy mức cao nhất đạt được, dưới mọi mức thì không thưởng)
--   tb_daily_sheet_test.bonus_bands  mức thưởng chốt vào phiếu lúc mở phiếu
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_daily_bonus_band_test` (
  `id_band` BIGINT NOT NULL AUTO_INCREMENT,
  `min_score` DECIMAL(3,1) NOT NULL COMMENT 'Tu bao nhieu diem',
  `amount` INT NOT NULL COMMENT 'Tien thuong 1 ngay (VND)',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_band`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: muc thuong theo diem cham ca nhan trong ngay';

-- Mức ban đầu: từ 8 điểm 8.000đ, từ 5 điểm 6.000đ, dưới 5 điểm không thưởng
INSERT INTO `tb_daily_bonus_band_test` (`min_score`, `amount`)
SELECT * FROM (SELECT 8 AS min_score, 8000 AS amount UNION ALL SELECT 5, 6000) AS initial
WHERE NOT EXISTS (SELECT 1 FROM `tb_daily_bonus_band_test`);

-- ADD COLUMN nếu chưa có
SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_sheet_test'
            AND COLUMN_NAME = 'bonus_bands'),
  'DO 0',
  'ALTER TABLE `tb_daily_sheet_test` ADD COLUMN `bonus_bands` JSON NULL COMMENT ''Muc thuong chot luc mo phieu: [{min_score, amount}]'' AFTER `criteria`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Phiếu đã có: ghi mức thưởng hiện tại
UPDATE `tb_daily_sheet_test`
SET `updated_at` = `updated_at`,
    `bonus_bands` = (
      SELECT JSON_ARRAYAGG(JSON_OBJECT('min_score', b.`min_score`, 'amount', b.`amount`))
      FROM `tb_daily_bonus_band_test` b WHERE b.`deleted_at` IS NULL)
WHERE `bonus_bands` IS NULL;
