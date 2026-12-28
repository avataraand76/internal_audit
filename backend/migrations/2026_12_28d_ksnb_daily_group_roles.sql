-- =====================================================================
-- Migration KSNB - 2026-12-28d: ĐỐI TƯỢNG ÁP DỤNG CỦA NHÓM TIÊU CHÍ CÁ NHÂN
-- Chạy sau 2026_12_28c và TRƯỚC khi chạy code mới. Chỉ THÊM 2 cột cho phép trống, không đổi dữ liệu
-- đang có. Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
--   tb_daily_group.roles        đối tượng áp dụng: ["to_truong", "cong_nhan"]. Trống = mọi người
--   tb_daily_sheet_worker.role  chức vụ của NLĐ chốt trong phiếu: quan_doc | to_truong | to_pho |
--                               quan_ly | cong_nhan | khac. Trống = phiếu có trước file này
--
-- Cách xác định chức vụ: backend/src/modules/daily/daily.roles.js
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_group'
            AND COLUMN_NAME = 'roles'),
  'DO 0',
  'ALTER TABLE `tb_daily_group`
     ADD COLUMN `roles` JSON NULL COMMENT ''Doi tuong ap dung: ["to_truong"]; trong = moi nguoi'' AFTER `name_group`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_sheet_worker'
            AND COLUMN_NAME = 'role'),
  'DO 0',
  'ALTER TABLE `tb_daily_sheet_worker`
     ADD COLUMN `role` VARCHAR(20) NULL COMMENT ''quan_doc | to_truong | to_pho | quan_ly | cong_nhan | khac'' AFTER `ten_nv`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
