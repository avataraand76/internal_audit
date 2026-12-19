-- =====================================================================
-- Migration KSNB - 2026-12-18d: GIAI ĐOẠN 4 - chép LỊCH SỬ chấm điểm sang cấu trúc mới (BẢNG TEST)
-- Chạy sau 2026_12_18c. CHỈ ĐỌC bảng thật, chỉ GHI bảng *_test.
--
-- Mỗi đợt cũ chưa có trong tb_phase_test được chép sang, giữ nguyên id_phase:
--   tb_phase_test                     đợt (created_by = 'MIGRATE')
--   tb_phase_department_test          mọi bộ phận KSNB cũ, TÊN GIỮ NGUYÊN như lúc chấm;
--                                     "phòng ban" = xưởng cũ (tên cũ), công ty SIGP nếu xưởng SIGP
--   tb_phase_criteria_test            tiêu chí áp dụng lúc đó; nội dung lấy từ bảng tiêu chí
--                                     hiện tại (trước đây không lưu lịch sử sửa tiêu chí),
--                                     gắn phiên bản 1 của tb_criteria_version_test
--   tb_phase_department_criteria_test tiêu chí áp dụng cho bộ phận, tính tại NGÀY CUỐI THÁNG
--                                     của đợt (giống báo cáo tháng cũ)
--   tb_phase_details_test, tb_total_point_test, tb_inactive_department_test: chép nguyên
--
-- Mã bộ phận: bộ phận cũ đã liên kết Hi-TimeSheet dùng id sync_bo_phan (khớp với đợt mới);
-- chưa liên kết (SIGP, chuyền kiểm hoá...) dùng 900000000 + id cũ để không trùng.
-- Mã phòng ban: id sync_phong_ban của xưởng cũ, xưởng chưa liên kết dùng 900000000 + id xưởng.
--
-- An toàn chạy lại: chỉ chép đợt chưa có trong tb_phase_test. Hai bảng tạm tmp_mig_*_test
-- (bảng thường vì MySQL không cho dùng bảng TEMPORARY 2 lần trong một câu) bị xoá ở cuối.
-- =====================================================================

DROP TABLE IF EXISTS `tmp_mig_phase_test`;
CREATE TABLE `tmp_mig_phase_test` (
  `id_phase` BIGINT PRIMARY KEY,
  `eval_date` DATE NOT NULL
);
INSERT INTO `tmp_mig_phase_test`
SELECT p.`id_phase`, LAST_DAY(p.`date_recorded`)
FROM `tb_phase` p
WHERE p.`id_phase` NOT IN (SELECT `id_phase` FROM `tb_phase_test`);

DROP TABLE IF EXISTS `tmp_mig_dept_test`;
CREATE TABLE `tmp_mig_dept_test` (
  `old_id` BIGINT PRIMARY KEY,
  `new_id` BIGINT NOT NULL,
  `id_phong_ban` BIGINT NOT NULL,
  `name_department` VARCHAR(255),
  `name_phong_ban` VARCHAR(255),
  `name_company` VARCHAR(50)
);
INSERT INTO `tmp_mig_dept_test`
SELECT d.`id_department`,
       COALESCE(d.`id_sync_bo_phan`, 900000000 + d.`id_department`),
       COALESCE(w.`id_sync_phong_ban`, 900000000 + w.`id_workshop`),
       d.`name_department`, w.`name_workshop`,
       CASE WHEN w.`name_workshop` = 'SIGP' THEN 'SIGP' ELSE 'VLH' END
FROM `tb_department` d
JOIN `tb_workshop` w ON w.`id_workshop` = d.`id_workshop`;

INSERT INTO `tb_phase_test`
  (`id_phase`, `date_recorded`, `name_phase`, `time_limit_start`, `time_limit_end`, `created_by`, `updated_by`)
SELECT p.`id_phase`, p.`date_recorded`, p.`name_phase`, p.`time_limit_start`, p.`time_limit_end`, 'MIGRATE', 'MIGRATE'
FROM `tb_phase` p JOIN `tmp_mig_phase_test` m ON m.`id_phase` = p.`id_phase`;

INSERT INTO `tb_phase_department_test`
  (`id_phase`, `id_department`, `id_phong_ban`, `name_department`, `name_phong_ban`, `name_company`,
   `is_inactive`, `created_by`, `updated_by`)
SELECT m.`id_phase`, md.`new_id`, md.`id_phong_ban`, md.`name_department`, md.`name_phong_ban`, md.`name_company`,
       COALESCE((SELECT MAX(CAST(i.`is_inactive` AS UNSIGNED)) FROM `tb_inactive_department` i
                 WHERE i.`id_phase` = m.`id_phase` AND i.`id_department` = md.`old_id`), 0),
       'MIGRATE', 'MIGRATE'
FROM `tmp_mig_phase_test` m CROSS JOIN `tmp_mig_dept_test` md;

INSERT INTO `tb_phase_department_criteria_test`
  (`id_phase`, `id_department`, `id_criteria`, `created_by`, `updated_by`)
SELECT DISTINCT m.`id_phase`, md.`new_id`, dc.`id_criteria`, 'MIGRATE', 'MIGRATE'
FROM `tmp_mig_phase_test` m
JOIN `tb_department_criteria` dc
  ON dc.`start_date` <= m.`eval_date` AND (dc.`stop_date` IS NULL OR dc.`stop_date` >= m.`eval_date`)
JOIN `tmp_mig_dept_test` md ON md.`old_id` = dc.`id_department`;

-- Tiêu chí của đợt = tiêu chí áp dụng cho ít nhất một bộ phận, cộng tiêu chí đã được chấm
INSERT INTO `tb_phase_criteria_test`
  (`id_phase`, `id_criteria`, `id_version`, `version_no`, `id_category`, `codename`, `name_criteria`,
   `description`, `failing_point_type`, `red_star`, `created_by`, `updated_by`)
SELECT x.`id_phase`, c.`id_criteria`, COALESCE(v.`id_version`, 0), 1, c.`id_category`, c.`codename`,
       c.`name_criteria`, c.`description`, COALESCE(c.`failing_point_type`, 0),
       COALESCE(CAST(c.`red_star` AS UNSIGNED), 0), 'MIGRATE', 'MIGRATE'
FROM (
  SELECT `id_phase`, `id_criteria` FROM `tb_phase_department_criteria_test`
  WHERE `id_phase` IN (SELECT `id_phase` FROM `tmp_mig_phase_test`)
  UNION
  SELECT pd.`id_phase`, pd.`id_criteria` FROM `tb_phase_details` pd
  WHERE pd.`id_phase` IN (SELECT `id_phase` FROM `tmp_mig_phase_test`)
) x
JOIN `tb_criteria` c ON c.`id_criteria` = x.`id_criteria`
LEFT JOIN `tb_criteria_version_test` v ON v.`id_criteria` = c.`id_criteria` AND v.`version_no` = 1;

INSERT INTO `tb_phase_details_test`
  (`id_department`, `id_criteria`, `id_phase`, `id_user`, `is_fail`, `status_phase_details`, `date_updated`,
   `imgURL_before`, `description_before`, `note_before`, `imgURL_after`, `description_after`, `note_after`,
   `created_by`, `updated_by`)
SELECT md.`new_id`, pd.`id_criteria`, pd.`id_phase`, pd.`id_user`, pd.`is_fail`, pd.`status_phase_details`,
       pd.`date_updated`, pd.`imgURL_before`, pd.`description_before`, pd.`note_before`, pd.`imgURL_after`,
       pd.`description_after`, pd.`note_after`, 'MIGRATE', 'MIGRATE'
FROM `tb_phase_details` pd
JOIN `tmp_mig_phase_test` m ON m.`id_phase` = pd.`id_phase`
JOIN `tmp_mig_dept_test` md ON md.`old_id` = pd.`id_department`;

INSERT INTO `tb_total_point_test` (`id_department`, `id_phase`, `total_point`, `created_by`, `updated_by`)
SELECT md.`new_id`, tp.`id_phase`, tp.`total_point`, 'MIGRATE', 'MIGRATE'
FROM `tb_total_point` tp
JOIN `tmp_mig_phase_test` m ON m.`id_phase` = tp.`id_phase`
JOIN `tmp_mig_dept_test` md ON md.`old_id` = tp.`id_department`;

INSERT INTO `tb_inactive_department_test` (`id_department`, `id_phase`, `is_inactive`, `created_by`, `updated_by`)
SELECT md.`new_id`, i.`id_phase`, i.`is_inactive`, 'MIGRATE', 'MIGRATE'
FROM `tb_inactive_department` i
JOIN `tmp_mig_phase_test` m ON m.`id_phase` = i.`id_phase`
JOIN `tmp_mig_dept_test` md ON md.`old_id` = i.`id_department`;

DROP TABLE IF EXISTS `tmp_mig_phase_test`;
DROP TABLE IF EXISTS `tmp_mig_dept_test`;
