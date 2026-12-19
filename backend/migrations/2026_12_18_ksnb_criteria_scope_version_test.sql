-- =====================================================================
-- Migration KSNB - 2026-12-18: GIAI ĐOẠN 1 - tiêu chí có phạm vi + phiên bản (BẢNG TEST)
-- Chạy sau 2026_12_17c. KHÔNG sửa bảng thật: tb_criteria, tb_department_criteria... giữ nguyên.
--
--   tb_criteria_test          bản sao tb_criteria + phạm vi áp dụng theo Hi-TimeSheet
--     phong_ban_ids JSON      mảng id sync_phong_ban áp dụng
--     bo_phan_ids   JSON      mảng id sync_bo_phan thu hẹp trong phòng ban đã chọn:
--                             phòng ban có bộ phận trong danh sách -> chỉ các bộ phận đó,
--                             không có -> cả phòng ban (giống tb_survey của module khảo sát)
--     is_active               0 = ngưng, không đưa vào đợt chấm điểm mới
--     id_version              phiên bản hiện tại (tb_criteria_version_test)
--   tb_criteria_version_test  ảnh chụp tiêu chí mỗi lần nội dung đổi (so hash),
--                             để đợt chấm điểm gắn đúng phiên bản lúc tạo đợt (giai đoạn 2)
--
-- Dữ liệu ban đầu: chép tiêu chí từ tb_criteria; phạm vi và version 1 do
-- scripts/seedCriteriaScopeTest.js tính từ tb_department_criteria_test (chạy ngay sau file này).
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_criteria_test` LIKE `tb_criteria`;
ALTER TABLE `tb_criteria_test`
  ADD COLUMN `phong_ban_ids` JSON NULL COMMENT 'Pham vi: id sync_phong_ban' AFTER `red_star`,
  ADD COLUMN `bo_phan_ids` JSON NULL COMMENT 'Pham vi: id sync_bo_phan thu hep trong phong ban' AFTER `phong_ban_ids`,
  ADD COLUMN `is_active` TINYINT(1) NOT NULL DEFAULT 1 AFTER `bo_phan_ids`,
  ADD COLUMN `id_version` BIGINT NULL COMMENT 'Phien ban hien tai' AFTER `is_active`,
  COMMENT = 'TEST: tieu chi co pham vi va phien ban';

INSERT INTO `tb_criteria_test`
  (`id_criteria`, `id_category`, `codename`, `name_criteria`, `description`,
   `failing_point_type`, `red_star`, `created_by`, `updated_by`)
SELECT `id_criteria`, `id_category`, `codename`, `name_criteria`, `description`,
       `failing_point_type`, `red_star`, 'COPY', 'COPY'
FROM `tb_criteria`;

CREATE TABLE IF NOT EXISTS `tb_criteria_version_test` (
  `id_version` BIGINT NOT NULL AUTO_INCREMENT,
  `id_criteria` BIGINT NOT NULL,
  `version_no` INT NOT NULL COMMENT 'So thu tu phien ban cua tieu chi: 1, 2, 3...',
  `hash` CHAR(40) NOT NULL COMMENT 'sha1 cua data de biet noi dung co doi khong',
  `data` JSON NOT NULL COMMENT 'Anh chup: codename, name_criteria, description, failing_point_type, red_star, id_category, phong_ban_ids, bo_phan_ids',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_version`),
  UNIQUE KEY `uq_criteria_version_no` (`id_criteria`, `version_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: phien ban tieu chi';
