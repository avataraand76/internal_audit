-- =====================================================================
-- Migration KSNB - 2026-12-28: NLĐ PHẢN HỒI ĐIỂM CHẤM HẰNG NGÀY
-- Chỉ TẠO bảng mới, không sửa bảng nào đang có. Chạy lại không sao.
--
--   tb_daily_score_response  mỗi lần NLĐ đồng ý / không đồng ý điểm (gửi từ Tiện ích nội bộ) là một
--                            dòng; dòng mới nhất là phản hồi hiện tại, dòng cũ giữ làm lịch sử.
--     confirmed_at           lần xác nhận phiếu mà NLĐ phản hồi. Phiếu mở khoá rồi xác nhận lại thì
--                            phản hồi cũ không còn hiệu lực, NLĐ xem và phản hồi lại
--     score, bonus           điểm và tiền thưởng lúc phản hồi
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_daily_score_response` (
  `id_response` BIGINT NOT NULL AUTO_INCREMENT,
  `id_sheet` BIGINT NOT NULL COMMENT 'tb_daily_sheet',
  `ma_nv` VARCHAR(20) NOT NULL,
  `confirmed_at` TIMESTAMP NOT NULL COMMENT 'Lan xac nhan phieu duoc phan hoi',
  `score` DECIMAL(3,1) NOT NULL COMMENT 'Diem luc phan hoi',
  `bonus` INT NOT NULL COMMENT 'Tien thuong luc phan hoi (VND)',
  `agreed` TINYINT(1) NOT NULL COMMENT '1 = dong y, 0 = khong dong y',
  `reason` VARCHAR(1000) DEFAULT NULL COMMENT 'Ly do khong dong y',
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_response`),
  KEY `idx_sheet_ma_nv` (`id_sheet`, `ma_nv`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='NLD dong y / khong dong y diem cham hang ngay';
