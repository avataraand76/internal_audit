-- =====================================================================
-- Migration KSNB - 2026-12-29g: THÔNG BÁO
-- Chạy sau 2026_12_29f và TRƯỚC khi chạy code mới. Chỉ TẠO 2 bảng mới, không sửa bảng nào đang có. Chạy lại
-- không sao.
--
--   tb_notification   thông báo của từng người (chuông trên thanh đầu trang). read_at trống = chưa đọc
--   tb_push_device    trình duyệt đã bật thông báo đẩy. Mỗi trình duyệt (endpoint) chỉ thuộc một người: ai
--                     đăng nhập sau thì chuyển sang người đó
-- =====================================================================

CREATE TABLE IF NOT EXISTS `tb_notification` (
  `id_notification` BIGINT NOT NULL AUTO_INCREMENT,
  `user_type` VARCHAR(10) NOT NULL DEFAULT 'VLH' COMMENT 'VLH | CT, nhu tb_user',
  `ma_nv` VARCHAR(20) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `body` TEXT NOT NULL,
  `url` VARCHAR(255) NOT NULL COMMENT 'duong dan trong web KSNB, bat dau bang /',
  `read_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_notification`),
  KEY `idx_user` (`user_type`, `ma_nv`, `id_notification`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Thong bao cua tung nguoi dung KSNB';

CREATE TABLE IF NOT EXISTS `tb_push_device` (
  `id_device` BIGINT NOT NULL AUTO_INCREMENT,
  `endpoint_hash` CHAR(64) NOT NULL COMMENT 'sha256 cua endpoint, vi endpoint qua dai de danh chi muc',
  `endpoint` TEXT NOT NULL,
  `p256dh` VARCHAR(255) NOT NULL,
  `auth` VARCHAR(255) NOT NULL,
  `user_type` VARCHAR(10) NOT NULL DEFAULT 'VLH',
  `ma_nv` VARCHAR(20) NOT NULL,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `created_by` VARCHAR(20) DEFAULT '0',
  `updated_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_by` VARCHAR(20) DEFAULT '0',
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  `deleted_by` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id_device`),
  UNIQUE KEY `uq_endpoint` (`endpoint_hash`),
  KEY `idx_user` (`user_type`, `ma_nv`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
  COMMENT='Trinh duyet da bat thong bao day';
