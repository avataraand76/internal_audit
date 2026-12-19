-- =====================================================================
-- Migration KSNB - 2026-12-18c: GIAI ĐOẠN 4 - phạm vi khắc phục theo phòng ban/bộ phận (BẢNG TEST)
-- Chạy sau 2026_12_18b. KHÔNG sửa bảng thật (tb_user_supervised giữ nguyên).
--
--   tb_user_unit_test   phạm vi khắc phục của người có vai trò "Bộ phận khắc phục",
--                       giống tb_user_unit của module khảo sát:
--     phong_ban_ids JSON  id sync_phong_ban
--     bo_phan_ids   JSON  id sync_bo_phan thu hẹp trong phòng ban đã chọn
--                         (phòng ban không có bộ phận nào trong danh sách = cả phòng ban)
--
-- Dữ liệu ban đầu: xưởng đang gán (tb_user_supervised) đổi sang phòng ban Hi-TimeSheet qua
-- tb_workshop.id_sync_phong_ban. Xưởng chưa liên kết (SIGP) bị bỏ, cần chọn lại trên trang
-- Phân quyền. Chạy lại không ghi đè người đã có dòng.
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_user_unit_test` (
  `id_user` BIGINT NOT NULL,
  `phong_ban_ids` JSON NULL,
  `bo_phan_ids` JSON NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_user`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: pham vi khac phuc theo phong ban/bo phan Hi-TimeSheet';

INSERT IGNORE INTO `tb_user_unit_test` (`id_user`, `phong_ban_ids`, `bo_phan_ids`, `created_by`, `updated_by`)
SELECT us.`id_user`,
       JSON_ARRAYAGG(w.`id_sync_phong_ban`),
       JSON_ARRAY(),
       'SEED', 'SEED'
FROM `tb_user_supervised` us
JOIN `tb_workshop` w ON w.`id_workshop` = us.`id_workshop`
WHERE w.`id_sync_phong_ban` IS NOT NULL
GROUP BY us.`id_user`;
