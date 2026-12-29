-- =====================================================================
-- Migration KSNB - 2026-12-29: LỊCH CHẤM CỦA CHECKLIST CÁ NHÂN
-- Chạy sau 2026_12_28d và TRƯỚC khi chạy code mới. Chỉ THÊM 1 cột có giá trị mặc định và 1 bảng, không
-- đổi dữ liệu đang có. Code cũ vẫn chạy được sau khi chạy file này. Chạy lại không sao.
--
--   tb_daily_checklist.schedule  daily   = ngày làm việc nào cũng chấm (mặc định)
--                                session = theo đợt, chỉ chấm những ngày được mở
--   tb_daily_checklist_day       ngày chấm đã mở của checklist theo đợt, từng phòng ban. Huỷ chỉ đánh
--                                dấu xoá; mở lại thì dùng lại dòng cũ
-- =====================================================================

SET @ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tb_daily_checklist'
            AND COLUMN_NAME = 'schedule'),
  'DO 0',
  'ALTER TABLE `tb_daily_checklist`
     ADD COLUMN `schedule` VARCHAR(10) NOT NULL DEFAULT ''daily'' COMMENT ''daily = hang ngay | session = theo dot'' AFTER `bo_phan_ids`'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS `tb_daily_checklist_day` (
  `id_day` BIGINT NOT NULL AUTO_INCREMENT,
  `score_date` DATE NOT NULL,
  `id_checklist` BIGINT NOT NULL COMMENT 'tb_daily_checklist',
  `id_phong_ban` BIGINT NOT NULL COMMENT 'id sync_phong_ban',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_day`),
  UNIQUE KEY `uq_day_checklist_phong_ban` (`score_date`, `id_checklist`, `id_phong_ban`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Ngay cham da mo cua checklist theo dot';
