-- =====================================================================
-- Migration KSNB - 2026-12-18b: GIAI ĐOẠN 2 - chốt tiêu chí và bộ phận theo đợt (BẢNG TEST)
-- Chạy sau 2026_12_18. KHÔNG sửa bảng thật.
--
-- Khi tạo đợt (chế độ test), backend chụp lại:
--   tb_phase_criteria_test             tiêu chí đang dùng + phiên bản lúc tạo đợt; nội dung
--                                      (mã, tên, mô tả, loại điểm liệt, sao đỏ, hạng mục)
--                                      chép từ phiên bản để báo cáo không phụ thuộc bảng tiêu chí
--   tb_phase_department_test           bộ phận được chấm = gộp phạm vi các tiêu chí trên,
--                                      kèm tên bộ phận / phòng ban / công ty lúc tạo đợt;
--                                      is_inactive = tạm ngưng trong đợt
--   tb_phase_department_criteria_test  tiêu chí nào áp dụng cho bộ phận nào trong đợt
-- Sửa tiêu chí / Hi-TimeSheet đổi tên sau đó không ảnh hưởng đợt đã tạo.
-- Kết quả chấm vẫn ghi vào tb_phase_details_test / tb_total_point_test như trước.
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_phase_criteria_test` (
  `id_phase` BIGINT NOT NULL,
  `id_criteria` BIGINT NOT NULL,
  `id_version` BIGINT NOT NULL,
  `version_no` INT NOT NULL,
  `id_category` BIGINT NOT NULL,
  `codename` CHAR(20) DEFAULT NULL,
  `name_criteria` TEXT,
  `description` TEXT,
  `failing_point_type` INT NOT NULL DEFAULT 0,
  `red_star` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_phase`, `id_criteria`),
  KEY `idx_phase_criteria_version` (`id_version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: tieu chi + phien ban chot theo dot';

CREATE TABLE IF NOT EXISTS `tb_phase_department_test` (
  `id_phase` BIGINT NOT NULL,
  `id_department` BIGINT NOT NULL COMMENT 'id sync_bo_phan',
  `id_phong_ban` BIGINT NOT NULL COMMENT 'id sync_phong_ban',
  `name_department` VARCHAR(255) DEFAULT NULL,
  `name_phong_ban` VARCHAR(255) DEFAULT NULL,
  `name_company` VARCHAR(50) DEFAULT NULL,
  `is_inactive` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_phase`, `id_department`),
  KEY `idx_phase_department_pb` (`id_phase`, `id_phong_ban`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: bo phan duoc cham, chot theo dot';

CREATE TABLE IF NOT EXISTS `tb_phase_department_criteria_test` (
  `id_phase` BIGINT NOT NULL,
  `id_department` BIGINT NOT NULL,
  `id_criteria` BIGINT NOT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_phase`, `id_department`, `id_criteria`),
  KEY `idx_pdc_criteria` (`id_phase`, `id_criteria`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: tieu chi ap dung cho bo phan trong dot';
