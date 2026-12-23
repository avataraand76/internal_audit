-- =====================================================================
-- Migration KSNB - 2026-12-23b: PHIÊN BẢN TIÊU CHÍ CÁ NHÂN (BẢNG TEST)
-- Chạy sau 2026_12_23. Chỉ TẠO bảng mới, không sửa bảng nào đang có. Chạy lại không sao.
--
--   tb_daily_criteria_version_test  ảnh chụp tiêu chí cá nhân mỗi lần nội dung hoặc phạm vi
--                                   đổi (so hash), giống tb_criteria_version_test
--
-- Chạy tiếp: node scripts/seedDailyCriteriaVersionTest.js
-- (tạo phiên bản 1 cho các tiêu chí đã có).
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_daily_criteria_version_test` (
  `id_version` BIGINT NOT NULL AUTO_INCREMENT,
  `id_daily_criteria` BIGINT NOT NULL,
  `version_no` INT NOT NULL COMMENT 'So thu tu phien ban cua tieu chi: 1, 2, 3...',
  `hash` CHAR(40) NOT NULL COMMENT 'sha1 cua data de biet noi dung co doi khong',
  `data` JSON NOT NULL COMMENT 'Anh chup: codename, name_criteria, description, id_category, phong_ban_ids, bo_phan_ids',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_version`),
  UNIQUE KEY `uq_daily_criteria_version_no` (`id_daily_criteria`, `version_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: phien ban tieu chi cham diem ca nhan';
