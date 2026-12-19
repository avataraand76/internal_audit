-- =====================================================================
-- Migration KSNB - 2026-12-17b: BẢNG TEST bộ phận lấy theo Hi-TimeSheet
--
-- KHÔNG sửa bảng hiện tại. Tạo bản `_test` cho bảng bộ phận và mọi bảng lưu dữ
-- liệu theo bộ phận / đợt, để chạy thử độc lập với dữ liệu thật:
--   tb_department_test           bộ phận = sync_bo_phan đang hoạt động thuộc các
--                                phòng ban đã gắn với tb_workshop.
--                                id_department = sync_bo_phan.id
--   tb_department_criteria_test  tiêu chí áp dụng (chép từ bộ phận cũ cùng liên kết)
--   tb_phase_test                đợt chấm điểm (trống)
--   tb_phase_details_test        kết quả chấm (trống)
--   tb_total_point_test          tổng điểm (trống)
--   tb_inactive_department_test  bộ phận tạm ngưng theo đợt (trống)
-- Dùng chung với dữ liệu thật: tb_workshop, tb_category, tb_criteria, tb_user, quyền.
--
-- Backend chỉ dùng các bảng này khi backend/.env có KSNB_DEPARTMENT_SOURCE=hts_test.
-- Sau đó chạy 2026_12_17c: tb_department_test được thay bằng VIEW đọc thẳng Hi-TimeSheet.
-- Xoá chế độ test: DROP 6 bảng `_test` (bảng thật không bị ảnh hưởng).
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_department_test` LIKE `tb_department`;
ALTER TABLE `tb_department_test`
  MODIFY `id_department` BIGINT NOT NULL,
  MODIFY `name_department` VARCHAR(255) DEFAULT NULL,
  ADD UNIQUE KEY `uq_id_sync_bo_phan` (`id_sync_bo_phan`),
  COMMENT = 'TEST: bo phan lay theo Hi-TimeSheet';

CREATE TABLE IF NOT EXISTS `tb_department_criteria_test` LIKE `tb_department_criteria`;
CREATE TABLE IF NOT EXISTS `tb_phase_test` LIKE `tb_phase`;
CREATE TABLE IF NOT EXISTS `tb_phase_details_test` LIKE `tb_phase_details`;
CREATE TABLE IF NOT EXISTS `tb_total_point_test` LIKE `tb_total_point`;
CREATE TABLE IF NOT EXISTS `tb_inactive_department_test` LIKE `tb_inactive_department`;

ALTER TABLE `tb_department_criteria_test` COMMENT = 'TEST: tieu chi ap dung cho tb_department_test';
ALTER TABLE `tb_phase_test` COMMENT = 'TEST: dot cham diem', AUTO_INCREMENT = 1;
ALTER TABLE `tb_phase_details_test` COMMENT = 'TEST: ket qua cham diem';
ALTER TABLE `tb_total_point_test` COMMENT = 'TEST: tong diem';
ALTER TABLE `tb_inactive_department_test` COMMENT = 'TEST: bo phan tam ngung theo dot';

-- Bộ phận từ Hi-TimeSheet (backend chạy lại câu này mỗi lần đồng bộ).
-- Bỏ dấu "+" đầu tên, vd "+ KHO NPL" -> "KHO NPL".
INSERT INTO `tb_department_test`
  (`id_department`, `id_workshop`, `id_sync_bo_phan`, `name_department`, `created_by`, `updated_by`)
SELECT b.`id`, w.`id_workshop`, b.`id`,
       TRIM(TRIM(LEADING '+' FROM TRIM(b.`ten_bo_phan`))), 'HTS', 'HTS'
FROM `sync_data_hi_time_sheet`.`sync_bo_phan` b
JOIN `tb_workshop` w ON w.`id_sync_phong_ban` = b.`id_phong_ban`
WHERE b.`isActived` = 1
ON DUPLICATE KEY UPDATE
  `id_workshop` = VALUES(`id_workshop`),
  `name_department` = VALUES(`name_department`);

-- Tiêu chí áp dụng: chép từ bộ phận KSNB cũ đang liên kết cùng bộ phận Hi-TimeSheet.
INSERT IGNORE INTO `tb_department_criteria_test`
  (`id_department`, `id_criteria`, `start_date`, `stop_date`, `created_by`, `updated_by`)
SELECT t.`id_department`, dc.`id_criteria`, dc.`start_date`, dc.`stop_date`, 'COPY', 'COPY'
FROM `tb_department_criteria` dc
JOIN `tb_department` d ON d.`id_department` = dc.`id_department`
JOIN `tb_department_test` t ON t.`id_sync_bo_phan` = d.`id_sync_bo_phan`;
