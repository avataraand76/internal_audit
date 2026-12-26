-- =====================================================================
-- Migration KSNB - 2026-12-26b: LỊCH SỬ MỞ KHOÁ PHIẾU CHẤM CÁ NHÂN (BẢNG TEST)
-- Chạy sau 2026_12_26. Chỉ TẠO bảng mới, không sửa bảng nào đang có. Chạy lại không sao.
--
--   tb_daily_sheet_unlock_test  mỗi lần admin mở khoá một phiếu là một dòng:
--                               created_by / created_at = ai mở, lúc nào;
--                               confirmed_by / confirmed_at = lần xác nhận bị huỷ, trống nếu là
--                               phiếu ngày cũ chưa xác nhận
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_daily_sheet_unlock_test` (
  `id_unlock` BIGINT NOT NULL AUTO_INCREMENT,
  `id_sheet` BIGINT NOT NULL COMMENT 'tb_daily_sheet_test',
  `confirmed_at` TIMESTAMP NULL DEFAULT NULL COMMENT 'Lan xac nhan bi huy',
  `confirmed_by` VARCHAR(20) DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_unlock`),
  KEY `idx_sheet` (`id_sheet`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='TEST: lich su mo khoa phieu cham diem ca nhan';
