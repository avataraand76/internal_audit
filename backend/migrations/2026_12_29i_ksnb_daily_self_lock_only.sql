-- =====================================================================
-- Migration KSNB - 2026-12-29i: TẠM BỎ KHOÁ CỦA KSNB
-- Chạy sau khi chạy code mới. Chốt điểm các phiếu mà tổ trưởng đã khoá nhưng còn chờ KSNB khoá: code mới
-- không cho KSNB khoá nữa nên các phiếu này sẽ không bao giờ được chốt. Chạy lại không sao.
-- Không ghi khoá thay KSNB: audit_confirmed_at giữ nguyên trống.
-- =====================================================================

UPDATE `tb_daily_sheet`
SET `confirmed_at` = `self_confirmed_at`, `confirmed_by` = `self_confirmed_by`,
    `updated_at` = `updated_at`
WHERE `deleted_at` IS NULL AND `confirmed_at` IS NULL AND `self_confirmed_at` IS NOT NULL;
