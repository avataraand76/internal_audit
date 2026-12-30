-- =====================================================================
-- Migration KSNB - 2026-12-30: NHÓM ÁP DỤNG CỦA CHECKLIST CÁ NHÂN
-- Chạy sau 2026_12_29i và TRƯỚC khi chạy code mới. Chỉ THÊM 1 bảng và 1 cột cho phép trống, không đổi dữ
-- liệu đang có. Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
-- Checklist thành 4 cấp: checklist (phạm vi) > nhóm áp dụng (chức vụ) > nhóm tiêu chí (điểm trừ) > tiêu chí
--   tb_daily_audience           nhóm áp dụng: tên và các chức vụ phải thực hiện, ["to_truong", "quan_doc"].
--                               Chức vụ: backend/src/modules/daily/daily.roles.js
--   tb_daily_group.id_audience  nhóm áp dụng của nhóm tiêu chí. Trống = nhóm mặc định "Công nhân / nhân viên",
--                               được tạo thật khi lưu checklist lần sau (daily.checklist.repository.js)
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_daily_audience` (
  `id_audience` BIGINT NOT NULL AUTO_INCREMENT,
  `id_checklist` BIGINT NOT NULL COMMENT 'tb_daily_checklist',
  `sort_order` INT NOT NULL DEFAULT 0 COMMENT 'Thu tu trong checklist, tu 0',
  `name_audience` VARCHAR(255) NOT NULL,
  `roles` JSON NOT NULL COMMENT 'Chuc vu ap dung: ["to_truong", "quan_doc"]',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_audience`),
  KEY `idx_checklist` (`id_checklist`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Nhom ap dung cua checklist cham diem ca nhan';

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_group'
            AND COLUMN_NAME = 'id_audience'),
  'DO 0',
  'ALTER TABLE `tb_daily_group`
     ADD COLUMN `id_audience` BIGINT NULL COMMENT ''tb_daily_audience; trong = cong nhan / nhan vien'' AFTER `id_checklist`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
