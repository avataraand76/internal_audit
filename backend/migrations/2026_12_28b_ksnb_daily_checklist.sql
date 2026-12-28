-- =====================================================================
-- Migration KSNB - 2026-12-28b: CHECKLIST CHẤM ĐIỂM CÁ NHÂN
-- Chạy sau 2026_12_28 và TRƯỚC khi chạy code mới. Chạy lại không sao. Code cũ vẫn chạy được sau
-- khi chạy file này.
--
-- Tiêu chí cá nhân đổi từ "hạng mục + phạm vi riêng từng tiêu chí" sang 3 cấp:
--   tb_daily_checklist          checklist, có phạm vi áp dụng (quy ước như tb_criteria)
--   tb_daily_group              nhóm tiêu chí của checklist. Không đạt một tiêu chí bất kỳ thì bị
--                               trừ điểm của cả nhóm, một lần
--   tb_daily_criteria           (bảng đang có) tiêu chí, nay thuộc một nhóm: thêm id_group, sort_order
--   tb_daily_group_point        điểm trừ của nhóm theo ngày áp dụng
--   tb_daily_checklist_version  ảnh chụp cả checklist mỗi lần lưu có thay đổi
--
-- Không còn dùng, giữ lại dữ liệu cũ: tb_daily_criteria_version, tb_daily_category_point, các cột
-- id_category, phong_ban_ids, bo_phan_ids, is_active của tb_daily_criteria.
--
-- Tiêu chí cá nhân có trước file này là dữ liệu mẫu (created_by = 'MAU'), đã xoá ngày 28/12/2026,
-- không chuyển vào checklist.
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_daily_checklist` (
  `id_checklist` BIGINT NOT NULL AUTO_INCREMENT,
  `name_checklist` VARCHAR(255) NOT NULL,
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
  PRIMARY KEY (`id_checklist`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Checklist cham diem ca nhan hang ngay';

CREATE TABLE IF NOT EXISTS `tb_daily_group` (
  `id_group` BIGINT NOT NULL AUTO_INCREMENT,
  `id_checklist` BIGINT NOT NULL COMMENT 'tb_daily_checklist',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT 'Thu tu trong checklist, tu 0',
  `name_group` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_group`),
  KEY `idx_checklist` (`id_checklist`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Nhom tieu chi cua checklist cham diem ca nhan';

CREATE TABLE IF NOT EXISTS `tb_daily_group_point` (
  `id_point` BIGINT NOT NULL AUTO_INCREMENT,
  `id_group` BIGINT NOT NULL COMMENT 'tb_daily_group',
  `effective_from` DATE NOT NULL COMMENT 'Ap dung tu ngay, toi khi co muc moi hon',
  `deduct_points` DECIMAL(3,1) NOT NULL COMMENT 'Diem tru cua ca nhom (0 den 10)',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_point`),
  KEY `idx_group_effective_from` (`id_group`, `effective_from`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Diem tru cua nhom tieu chi theo ngay ap dung';

CREATE TABLE IF NOT EXISTS `tb_daily_checklist_version` (
  `id_version` BIGINT NOT NULL AUTO_INCREMENT,
  `id_checklist` BIGINT NOT NULL COMMENT 'tb_daily_checklist',
  `version_no` INT NOT NULL COMMENT 'So thu tu phien ban cua checklist: 1, 2, 3...',
  `hash` CHAR(40) NOT NULL COMMENT 'sha1 cua data de biet noi dung co doi khong',
  `data` JSON NOT NULL COMMENT 'Anh chup: name_checklist, description, phong_ban_ids, bo_phan_ids, groups[criteria]',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_version`),
  UNIQUE KEY `uq_checklist_version_no` (`id_checklist`, `version_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Phien ban checklist cham diem ca nhan';

-- tb_daily_criteria: thêm nhóm; hạng mục và phạm vi riêng không còn bắt buộc
SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_criteria'
            AND COLUMN_NAME = 'id_group'),
  'DO 0',
  'ALTER TABLE `tb_daily_criteria`
     ADD COLUMN `id_group` BIGINT NULL COMMENT ''tb_daily_group'' AFTER `id_daily_criteria`,
     ADD COLUMN `sort_order` INT NOT NULL DEFAULT 0 COMMENT ''Thu tu trong nhom, tu 0'' AFTER `id_group`,
     ADD KEY `idx_group` (`id_group`),
     MODIFY COLUMN `id_category` INT NULL COMMENT ''Khong con dung'',
     MODIFY COLUMN `phong_ban_ids` JSON NULL COMMENT ''Khong con dung: pham vi theo checklist'',
     MODIFY COLUMN `bo_phan_ids` JSON NULL COMMENT ''Khong con dung: pham vi theo checklist'''
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- codename nay là số thứ tự trong checklist ("1.1", "2.3"), code tự đánh khi lưu nên checklist nào
-- cũng có 1.1
SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.STATISTICS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_criteria'
            AND INDEX_NAME = 'uq_daily_criteria_codename'),
  'ALTER TABLE `tb_daily_criteria` DROP INDEX `uq_daily_criteria_codename`',
  'DO 0'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
