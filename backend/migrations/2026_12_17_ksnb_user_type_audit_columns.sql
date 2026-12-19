-- =====================================================================
-- Migration KSNB - 2026-12-17
--   1. tb_user.user_type: 'VLH' đăng nhập bằng tài khoản Hi-TimeSheet,
--      'CT' (Công Tiến) đăng nhập bằng mã + mật khẩu cũ trong tb_user.password_user.
--   2. Thêm 6 trường created_at/by, updated_at/by, deleted_at/by vào mọi bảng
--      (giống module khảo sát của repo tiện ích). *_by lưu mã nhân viên người thao tác.
--   3. Xoá toàn bộ khoá ngoại. Chỉ xoá ràng buộc, GIỮ chỉ mục (KEY) để truy vấn vẫn nhanh.
--      Tạo lại khoá ngoại: 2026_12_17_ksnb_restore_foreign_keys.sql
--
-- Chạy MỘT lần trên DB kiemsoatnoibo. Lệnh ALTER tự commit, không rollback được.
-- =====================================================================

-- 1. Loại người dùng
ALTER TABLE `tb_user`
  ADD COLUMN `user_type` VARCHAR(10) NOT NULL DEFAULT 'VLH' AFTER `ten_nv`;

UPDATE `tb_user` SET `user_type` = 'CT' WHERE `ten_nv` LIKE '% CT';

-- 2. Xoá khoá ngoại
ALTER TABLE `tb_criteria` DROP FOREIGN KEY `tb_criteria_ibfk_1`;
ALTER TABLE `tb_department` DROP FOREIGN KEY `tb_department_ibfk_1`, DROP FOREIGN KEY `tb_department_ibfk_2`;
ALTER TABLE `tb_department_criteria` DROP FOREIGN KEY `tb_department_criteria_ibfk_1`, DROP FOREIGN KEY `tb_department_criteria_ibfk_2`;
ALTER TABLE `tb_inactive_department` DROP FOREIGN KEY `tb_inactive_department_ibfk_1`, DROP FOREIGN KEY `tb_inactive_department_ibfk_2`;
ALTER TABLE `tb_phase_details` DROP FOREIGN KEY `tb_phase_details_ibfk_1`, DROP FOREIGN KEY `tb_phase_details_ibfk_2`, DROP FOREIGN KEY `tb_phase_details_ibfk_3`, DROP FOREIGN KEY `tb_phase_details_ibfk_4`;
ALTER TABLE `tb_role` DROP FOREIGN KEY `tb_role_ibfk_1`, DROP FOREIGN KEY `tb_role_ibfk_2`;
ALTER TABLE `tb_total_point` DROP FOREIGN KEY `tb_total_point_ibfk_1`, DROP FOREIGN KEY `tb_total_point_ibfk_2`;
ALTER TABLE `tb_user_supervised` DROP FOREIGN KEY `tb_user_supervised_ibfk_1`, DROP FOREIGN KEY `tb_user_supervised_ibfk_2`;
ALTER TABLE `tb_user_supervisor` DROP FOREIGN KEY `tb_user_supervisor_ibfk_1`, DROP FOREIGN KEY `tb_user_supervisor_ibfk_2`;
ALTER TABLE `tb_workshop` DROP FOREIGN KEY `tb_workshop_ibfk_1`;

-- 3. Sáu trường theo dõi
ALTER TABLE `tb_category`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_criteria`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_department`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_department_criteria`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_inactive_department`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_permission`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_phase`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_phase_details`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_role`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_total_point`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_user`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_user_supervised`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_user_supervisor`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
ALTER TABLE `tb_workshop`
  ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN `created_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ADD COLUMN `updated_by` VARCHAR(20) DEFAULT '0',
  ADD COLUMN `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN `deleted_by` VARCHAR(20) DEFAULT NULL;
