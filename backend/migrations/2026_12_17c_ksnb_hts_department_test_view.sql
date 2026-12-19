-- =====================================================================
-- Migration KSNB - 2026-12-17c: tb_department_test thành VIEW đọc thẳng Hi-TimeSheet
-- (chạy sau 2026_12_17b_ksnb_hts_department_test.sql).
--
-- Không còn bản sao bộ phận, không cần đồng bộ: Hi-TimeSheet đổi gì KSNB thấy ngay.
-- Bộ phận = sync_bo_phan thuộc phòng ban đã gắn với một xưởng (tb_workshop.id_sync_phong_ban),
-- gồm bộ phận đang hoạt động, và bộ phận đã ngừng nhưng còn dữ liệu test (để lịch sử
-- vẫn hiển thị; deleted_at = lúc Hi-TimeSheet sửa lần cuối).
-- Tên luôn là tên HIỆN TẠI trên Hi-TimeSheet, kể cả khi xem đợt cũ.
--
-- Chỉ đụng tới tb_department_test (bảng test chỉ chứa bản sao từ Hi-TimeSheet).
-- Bảng thật không bị ảnh hưởng.
-- =====================================================================

DROP TABLE IF EXISTS `tb_department_test`;

CREATE OR REPLACE
  SQL SECURITY INVOKER
  VIEW `tb_department_test` AS
SELECT
  b.`id` AS `id_department`,
  w.`id_workshop` AS `id_workshop`,
  b.`id` AS `id_sync_bo_phan`,
  CAST(TRIM(TRIM(LEADING '+' FROM TRIM(b.`ten_bo_phan`))) AS CHAR(255)) AS `name_department`,
  CASE WHEN b.`isActived` = 1 THEN NULL ELSE b.`last_modified` END AS `deleted_at`
FROM `sync_data_hi_time_sheet`.`sync_bo_phan` b
JOIN `tb_workshop` w ON w.`id_sync_phong_ban` = b.`id_phong_ban`
WHERE b.`isActived` = 1
   OR EXISTS (SELECT 1 FROM `tb_department_criteria_test` x WHERE x.`id_department` = b.`id`)
   OR EXISTS (SELECT 1 FROM `tb_phase_details_test` x WHERE x.`id_department` = b.`id`)
   OR EXISTS (SELECT 1 FROM `tb_total_point_test` x WHERE x.`id_department` = b.`id`)
   OR EXISTS (SELECT 1 FROM `tb_inactive_department_test` x WHERE x.`id_department` = b.`id`);
