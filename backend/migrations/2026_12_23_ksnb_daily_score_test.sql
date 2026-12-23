-- =====================================================================
-- Migration KSNB - 2026-12-23: CHẤM ĐIỂM CÁ NHÂN NLĐ HẰNG NGÀY (BẢNG TEST)
-- Chỉ TẠO bảng mới, không sửa bảng nào đang có. Chạy lại nhiều lần không sao.
--
--   tb_daily_criteria_test      tiêu chí dành cho cá nhân, thuộc hạng mục tb_category;
--                               phạm vi theo quy ước của tb_criteria_test
--   tb_daily_sheet_test         phiếu của một bộ phận trong một ngày; `criteria` chốt nội dung
--                               tiêu chí lúc mở phiếu nên sửa tiêu chí không đổi ngày cũ
--   tb_daily_sheet_worker_test  NLĐ của phiếu: present (được chấm) / leave (đã khai báo
--                               vắng, nghỉ ở Tiện ích nội bộ, không chấm). absent, leave_hours: không
--                               còn dùng
--   tb_daily_violation_test     tiêu chí KHÔNG ĐẠT của một NLĐ (không có dòng = đạt)
--   tb_daily_image_test         ảnh trên Google Drive: before = vi phạm, after = khắc phục
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_daily_criteria_test` (
  `id_daily_criteria` BIGINT NOT NULL AUTO_INCREMENT,
  `id_category` INT NOT NULL,
  `codename` VARCHAR(20) NOT NULL,
  `name_criteria` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `phong_ban_ids` JSON NOT NULL COMMENT 'id sync_phong_ban ap dung',
  `bo_phan_ids` JSON NOT NULL COMMENT 'id sync_bo_phan thu hep trong phong ban; rong = ca phong ban',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_daily_criteria`),
  UNIQUE KEY `uq_daily_criteria_codename` (`codename`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: tieu chi cham diem ca nhan hang ngay';

CREATE TABLE IF NOT EXISTS `tb_daily_sheet_test` (
  `id_sheet` BIGINT NOT NULL AUTO_INCREMENT,
  `score_date` DATE NOT NULL,
  `id_bo_phan` BIGINT NOT NULL,
  `id_phong_ban` BIGINT NOT NULL,
  `ten_bo_phan` VARCHAR(255) NOT NULL,
  `ten_phong_ban` VARCHAR(255) NOT NULL,
  `criteria` JSON NOT NULL COMMENT 'Ban chot tieu chi: id, codename, name, description, id_category, name_category',
  `confirmed_at` TIMESTAMP NULL DEFAULT NULL COMMENT 'Da xac nhan cham xong; NULL = dang cham',
  `confirmed_by` VARCHAR(20) DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_sheet`),
  UNIQUE KEY `uq_daily_sheet` (`score_date`, `id_bo_phan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: phieu cham diem hang ngay cua mot bo phan';

CREATE TABLE IF NOT EXISTS `tb_daily_sheet_worker_test` (
  `id_sheet` BIGINT NOT NULL,
  `ma_nv` VARCHAR(20) NOT NULL,
  `ten_nv` VARCHAR(255) NOT NULL,
  `status` VARCHAR(10) NOT NULL DEFAULT 'present' COMMENT 'present | leave | absent',
  `leave_label` VARCHAR(50) DEFAULT NULL,
  `leave_hours` DECIMAL(5,2) DEFAULT NULL COMMENT 'Gio nghi trong ngay (nghi vai gio van cham)',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_sheet`, `ma_nv`),
  KEY `idx_daily_worker_ma_nv` (`ma_nv`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: NLD trong phieu cham diem hang ngay';

CREATE TABLE IF NOT EXISTS `tb_daily_violation_test` (
  `id_violation` BIGINT NOT NULL AUTO_INCREMENT,
  `id_sheet` BIGINT NOT NULL,
  `ma_nv` VARCHAR(20) NOT NULL,
  `id_daily_criteria` BIGINT NOT NULL,
  `note` VARCHAR(1000) DEFAULT NULL,
  `remediated_at` TIMESTAMP NULL DEFAULT NULL COMMENT 'NULL = chua khac phuc',
  `remediated_by` VARCHAR(20) DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_violation`),
  UNIQUE KEY `uq_daily_violation` (`id_sheet`, `ma_nv`, `id_daily_criteria`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: tieu chi khong dat cua NLD trong ngay';

CREATE TABLE IF NOT EXISTS `tb_daily_image_test` (
  `id_image` BIGINT NOT NULL AUTO_INCREMENT,
  `id_violation` BIGINT NOT NULL,
  `kind` VARCHAR(10) NOT NULL COMMENT 'before | after',
  `file_id` VARCHAR(100) NOT NULL COMMENT 'Google Drive file id',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_image`),
  KEY `idx_daily_image_violation` (`id_violation`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: anh vi pham / khac phuc cua cham diem hang ngay';
