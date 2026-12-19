-- =====================================================================
-- Migration KSNB - 2026-12-19: phân công khắc phục theo MÃ NHÂN VIÊN (BẢNG TEST)
-- Chạy sau 2026_12_18d. Chỉ sửa tb_user_unit_test.
--
-- Phạm vi khắc phục của một người = TỰ ĐỘNG + PHÂN CÔNG TAY:
--   - tự động: người phụ trách trên Hi-TimeSheet (sync_phong_ban.phu_trach -> cả phòng ban,
--     sync_bo_phan.phu_trach -> bộ phận đó); đọc trực tiếp, không lưu;
--   - phân công tay: tb_user_unit_test, nay khoá theo (user_type, ma_nv) thay cho id_user, để
--     phân công cho bất kỳ nhân viên nào mà không phải tạo tài khoản trong tb_user (bảng thật).
-- Dòng cũ của tài khoản dùng chung (không có mã NV, không đăng nhập được) bị bỏ.
-- =====================================================================

ALTER TABLE `tb_user_unit_test`
  ADD COLUMN `user_type` VARCHAR(10) NOT NULL DEFAULT 'VLH' FIRST,
  ADD COLUMN `ma_nv` CHAR(5) NULL AFTER `user_type`;

UPDATE `tb_user_unit_test` x
JOIN `tb_user` u ON u.`id_user` = x.`id_user`
SET x.`user_type` = u.`user_type`, x.`ma_nv` = u.`ma_nv`;

DELETE FROM `tb_user_unit_test` WHERE `ma_nv` IS NULL;

ALTER TABLE `tb_user_unit_test`
  DROP PRIMARY KEY,
  DROP COLUMN `id_user`,
  MODIFY `ma_nv` CHAR(5) NOT NULL,
  ADD PRIMARY KEY (`user_type`, `ma_nv`),
  COMMENT = 'TEST: phan cong khac phuc (tay) theo ma NV; tu dong lay tu phu_trach Hi-TimeSheet';
