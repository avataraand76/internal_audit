# KSNB: chuyển bộ phận / tiêu chí sang Hi-TimeSheet

Backend luôn chạy cấu trúc mới theo Hi-TimeSheet. Ngày 27/12/2026 các bảng của cấu trúc mới được bỏ đuôi
`_test` bằng `scripts/renameTables.js`. Các file migration, script và ghi chú bên dưới viết trước ngày đó nên vẫn
dùng tên cũ: `tb_phase_test` nay là `tb_phase`, `tb_daily_sheet_test` nay là `tb_daily_sheet`...

- `_old_tb_...` (7 bảng): bảng của web cũ trùng tên, backend không đọc tới.
- `_backup_tb_...`: bản sao lưu bảng web cũ trước khi chuyển.

**Không chạy lại** các script khởi tạo (`seedCriteriaScopeTest.js`, `assignSigpScopeTest.js`,
`seedDailyCriteriaVersionTest.js`, `backfillDailyDeductTest.js`): chúng chỉ dùng một lần, viết cho tên bảng cũ.

## Thứ tự migration

| File | Nội dung |
|---|---|
| `2026_12_17_ksnb_user_type_audit_columns.sql` | `tb_user.user_type` (VLH/CT), 6 trường theo dõi, xoá khoá ngoại (**bảng thật**, đã chạy) |
| `2026_12_17_ksnb_restore_foreign_keys.sql` | Tạo lại khoá ngoại nếu cần |
| `2026_12_17b_ksnb_hts_department_test.sql` | Các bảng `_test` cho đợt / kết quả chấm |
| `2026_12_17c_ksnb_hts_department_test_view.sql` | `tb_department_test` thành view đọc Hi-TimeSheet |
| `2026_12_18_ksnb_criteria_scope_version_test.sql` + `node scripts/seedCriteriaScopeTest.js` | GĐ1: tiêu chí có phạm vi + phiên bản |
| `node scripts/assignSigpScopeTest.js` | Gán phạm vi SIGP theo Hi-TimeSheet cho 116 tiêu chí (bảng ghép đã xác nhận 18/12/2026, ghi trong script), mỗi tiêu chí thêm 1 phiên bản |
| `2026_12_18b_ksnb_phase_snapshot_test.sql` | GĐ2: chốt tiêu chí / bộ phận theo đợt |
| `2026_12_18c_ksnb_user_unit_test.sql` | GĐ4: phạm vi khắc phục theo phòng ban / bộ phận |
| `2026_12_18d_ksnb_migrate_history_test.sql` | GĐ4: chép lịch sử chấm điểm sang cấu trúc mới |
| `2026_12_19_ksnb_user_unit_by_ma_nv_test.sql` | Phân công khắc phục theo mã NV. Phạm vi khắc phục = tự động (`phu_trach` trên `sync_phong_ban` / `sync_bo_phan`) + phân công tay |
| `2026_12_23_ksnb_daily_score_test.sql` | Chấm điểm cá nhân NLĐ hằng ngày: 5 bảng mới `tb_daily_*_test`, không sửa bảng nào |
| `2026_12_23b_ksnb_daily_criteria_version_test.sql` + `node scripts/seedDailyCriteriaVersionTest.js` | Phiên bản tiêu chí cá nhân: bảng mới `tb_daily_criteria_version_test`, tạo phiên bản 1 cho tiêu chí đã có |
| `2026_12_24_ksnb_daily_category_point_test.sql` + `node scripts/backfillDailyDeductTest.js` | Điểm trừ theo hạng mục khi chấm cá nhân: bảng mới `tb_daily_category_point_test`, ghi mức điểm vào phiếu đã có |
| `2026_12_24b_ksnb_daily_bonus_test.sql` | Tiền thưởng theo điểm cá nhân: bảng mới `tb_daily_bonus_band_test`, thêm cột `bonus_bands` vào `tb_daily_sheet_test` |
| `2026_12_26_ksnb_daily_effective_from_test.sql` | Ngày áp dụng của điểm trừ và mức thưởng: thêm cột `effective_from` vào 2 bảng cấu hình trên |
| `2026_12_26b_ksnb_daily_sheet_unlock_test.sql` | Lịch sử admin mở khoá phiếu đã xác nhận: bảng mới `tb_daily_sheet_unlock_test` |
| `2026_12_28_ksnb_daily_score_response.sql` | NLĐ đồng ý / không đồng ý điểm, gửi từ Tiện ích nội bộ: bảng mới `tb_daily_score_response` |
| `2026_12_28b_ksnb_daily_checklist.sql` | Checklist chấm cá nhân 3 cấp: checklist (phạm vi) > nhóm (điểm trừ) > tiêu chí. Bảng mới `tb_daily_checklist`, `tb_daily_group`, `tb_daily_group_point`, `tb_daily_checklist_version`; thêm `id_group`, `sort_order` vào `tb_daily_criteria`. Tiêu chí mẫu cũ đã xoá, không chuyển sang. Đã chạy ngày 28/12/2026 |
| `2026_12_28c_ksnb_daily_criteria_items.sql` | Mục con a, b, c của tiêu chí cá nhân: thêm cột `items` vào `tb_daily_criteria`, `failed_items` vào `tb_daily_violation`. Đã chạy ngày 28/12/2026 |
| `2026_12_28d_ksnb_daily_group_roles.sql` | Đối tượng áp dụng của nhóm tiêu chí cá nhân: thêm cột `roles` vào `tb_daily_group`, `role` vào `tb_daily_sheet_worker`. Đã chạy ngày 28/12/2026. Từ 29/12/2026 bỏ đối tượng áp dụng: cột `roles` không còn dùng, cột `role` vẫn dùng để hiện chức vụ. |
| `2026_12_29_ksnb_daily_checklist_schedule.sql` | Lịch chấm của checklist cá nhân: thêm cột `schedule` (`daily` hằng ngày, `session` theo đợt) vào `tb_daily_checklist`, bảng mới `tb_daily_checklist_day` (ngày chấm đã mở, từng phòng ban). Đã chạy ngày 29/12/2026 |
| `2026_12_29b_ksnb_daily_violation_from.sql` | Ghi lỗi cho người của bộ phận khác: thêm cột `from_bo_phan` (nơi ghi lỗi) vào `tb_daily_violation`. Đã chạy ngày 29/12/2026 |
| `2026_12_29c_ksnb_daily_answer.sql` | Trả lời Có / Không từng tiêu chí: thêm bảng `tb_daily_answer`, cột `side` (bên ghi lỗi) vào `tb_daily_violation`. Đã chạy ngày 29/12/2026 |
| `2026_12_29d_ksnb_daily_group_active.sql` | Ẩn / hiện nhóm tiêu chí cá nhân: thêm cột `is_active` vào `tb_daily_group`. Đã chạy ngày 29/12/2026 |
| `2026_12_29f_ksnb_daily_two_locks.sql` | Hai khoá riêng của phiếu: thêm cột `self_confirmed_*`, `audit_confirmed_*` vào `tb_daily_sheet`, `side` vào `tb_daily_sheet_unlock`. Đã chạy ngày 29/12/2026 |
| `2026_12_29g_ksnb_notification.sql` | Thông báo: bảng `tb_notification`, `tb_push_device`. Cần `VAPID_*` trong `backend/.env`, và web phải chạy https thì mới đẩy được. Đã chạy ngày 29/12/2026 |
| `2026_12_29h_ksnb_daily_review.sql` | Xem xét lại khi NLĐ không đồng ý điểm: thêm cột `*_reviewed_*`, `sent_at`, `send_error` vào `tb_daily_score_response`. Cần `TIEN_ICH_API_URL`, `TRAT_TU_INTEGRATION_KEY` trong `backend/.env`. Đã chạy ngày 29/12/2026 |
| `2026_12_29i_ksnb_daily_self_lock_only.sql` | Tạm bỏ khoá của KSNB: chốt điểm các phiếu mà tổ trưởng đã khoá, đang chờ KSNB. Đã chạy ngày 29/12/2026 (38 phiếu mẫu) |
| `2026_12_29e_ksnb_daily_guest_worker.sql` | Người chuyển tạm sang bộ phận khác: thêm cột `home_bo_phan` (bộ phận gốc) vào `tb_daily_sheet_worker`. Đã chạy ngày 29/12/2026 |
| `2026_12_30_ksnb_daily_audience.sql` | Nhóm áp dụng của checklist cá nhân: bảng mới `tb_daily_audience` (tên, các chức vụ), thêm cột `id_audience` vào `tb_daily_group`. Nhóm tiêu chí để trống cột này thuộc nhóm mặc định "Công nhân / nhân viên". Đã chạy ngày 30/12/2026 |
| `2026_12_30b_ksnb_daily_fail_text.sql` | Câu gửi sang Tiện ích khi không đạt: thêm cột `fail_text` vào `tb_daily_criteria`, trống = gửi tên tiêu chí. Không chốt vào phiếu, sửa là phiếu cũ cũng gửi câu mới. Đã chạy ngày 30/12/2026 |
| `2026_12_30c_ksnb_daily_item_fail_texts.sql` | Câu gửi sang Tiện ích của từng mục con: thêm cột `item_fail_texts` vào `tb_daily_criteria`, cùng thứ tự với `items`, trống = gửi nguyên văn mục con. Đã chạy ngày 30/12/2026 |

## Cấu trúc mới làm gì

- Bộ phận (`tb_department`) là view đọc thẳng Hi-TimeSheet, không phải bảng.
- Người phụ trách phòng ban / bộ phận trên Hi-TimeSheet (`phu_trach`) tự động có quyền khắc phục phần mình
  phụ trách và đăng nhập được dù chưa có tài khoản KSNB (mã tạm `1000000000 + mã NV`). Trang Phân quyền
  phân công thêm cho người khác theo mã NV và cảnh báo bộ phận có tiêu chí (bộ phận hoặc cá nhân) nhưng chưa có người còn làm.
- Các module mới xử lý trước API cũ cùng đường dẫn: `/v2/criteria` (GĐ1), đợt và chấm điểm (GĐ2),
  báo cáo (GĐ3), phạm vi khắc phục (GĐ4).
- Chấm điểm hằng ngày (`/daily`, trang `/daily-score`): bộ phận được chấm là
  bộ phận nằm trong phạm vi của checklist cá nhân đang dùng; bộ phận thuộc nhiều checklist thì phiếu gộp tiêu chí
  của các checklist đó. Mỗi tiêu chí trả lời Có / Không, một kết quả chung cho hai bên
  (`daily.answers.js`): người phụ trách cam kết đã thực hiện, kiểm soát viên (admin) chấm lại thì ghi đè và người phụ
  trách không đổi được nữa. Phải trả lời hết mới xác nhận được phiếu, Không thì phải chọn ít nhất một NLĐ không đạt, chỉ
  người được chọn bị trừ điểm (không tự trừ tổ trưởng như trước, `AUDIT_DEDUCTS_LEADERS`). Mỗi checklist chia
  thành các nhóm áp dụng (`tb_daily_audience`: tên và các chức vụ), mỗi nhóm áp dụng có các nhóm tiêu chí riêng; tiêu
  chí chỉ ghi lỗi được cho người có chức vụ đó. **Tạm thời nhóm áp dụng chỉ gồm tổ trưởng, quản đốc, quản lý thì mới cấu
  hình trước, chưa vào phiếu** (`isScored` ở `daily.checklist.js`). Chức vụ hiện cạnh tên: tổ trưởng, tổ phó theo mã `KH` của `Hr_NhanVien`, quản đốc
  theo `pm_xac_nhan_cong.pm_phan_quyen_cong_luong` của Tiện ích nội bộ (chỉ đọc), chốt vào phiếu; quy tắc ở
  `src/modules/daily/daily.roles.js`. Người phụ trách bộ phận chỉ chấm công nhân (gồm tổ phó); tổ trưởng, quản đốc, quản
  lý và chính người phụ trách thì chỉ kiểm soát viên và admin chấm.
  Người sang làm tạm ở bộ phận khác (Hi-TimeSheet không ghi): nơi đó dò được tên và ghi lỗi, miễn là bộ phận gốc
  cũng có tiêu chí đó trong ngày. Ghi lỗi thì người đó chuyển tạm sang phiếu của nơi ghi trong ngày đó
  (`tb_daily_sheet_worker.home_bo_phan`), bộ phận gốc không tính nữa; bỏ hết lỗi thì về lại bộ phận gốc. Người đã có lỗi
  ở phiếu khác trong ngày, và tổ trưởng, quản lý thì không chuyển: lỗi ghi vào phiếu đang có họ, chỉ nơi ghi và
  kiểm soát viên, admin sửa được. Mỗi người chỉ ở một phiếu nên chỉ có một điểm. Hi-TimeSheet đổi bộ phận giữa ngày thì người đã được tính ở phiếu cũ (phiếu đã xác
  nhận hoặc đã có lỗi) không vào thêm phiếu mới.
  Mỗi checklist chấm **hằng ngày** hoặc **theo đợt** (chọn ở trang Cấu hình tiêu chí). Checklist theo đợt chỉ có
  trong phiếu của những ngày và phòng ban được kiểm soát viên / admin mở (thẻ Lịch chấm, `daily.schedule.js`); bộ
  phận chỉ có checklist theo đợt thì ngày không mở không có phiếu, không có điểm và thưởng. Lỗi của đợt trừ vào điểm
  của chính ngày đó.
  Kiểm soát viên và admin chọn chỗ chấm theo danh sách checklist của từng xưởng
  (`frontend/src/components/daily/areas.js`).
  NLĐ đang làm việc lấy thẳng từ SQL Server Hi-TimeSheet
  (`Hr_NhanVien`, không qua `sync_nhan_vien` vì bản đồng bộ còn sót người đã xoá / nghỉ), bỏ người đã thôi việc
  (`staff_profile`). Vắng, nghỉ lấy từ SQL Server Hi-TimeSheet (biến `MSSQL_*` trong `.env`, chỉ đọc), cùng
  nguồn với trang Khai báo vắng trễ của Tiện ích nội bộ: không có giờ vào và có mã nghỉ thì không chấm, trừ
  KC, VT; chưa khai báo thì vẫn chấm. Mỗi người tối đa 10 điểm, nhóm có tiêu chí không đạt bị trừ một lần
  theo mức cấu hình, không xuống dưới 0; điểm quy ra tiền thưởng trong ngày theo
  mức thưởng cấu hình; mức trừ và mức thưởng có ngày áp dụng (sớm nhất là ngày mai), phiếu
  ngày nào dùng mức của ngày đó và chốt vào phiếu lúc mở phiếu. Xác nhận chia hai luồng riêng
  (`daily.locks.js`): người phụ trách và kiểm soát viên (admin) mỗi bên trả lời hết các câu rồi tự khoá phần của mình,
  trong ngày, bên nào trước cũng được; cả hai đã khoá thì điểm mới được chốt. Chỉ admin mở khoá được, từng bên hoặc
  cả hai (có lưu lịch sử), mở rồi bên đó phải khoá lại. **Tạm thời chỉ tổ trưởng chấm, KSNB và admin chỉ xem** (`SCORE_SIDES` ở
  `daily.answers.js` và `frontend/src/components/daily/answers.js`). **Tạm thời bỏ khoá của KSNB** (`LOCK_SIDES` ở
  `daily.locks.js` và `frontend/src/components/daily/answers.js`): người phụ trách khoá là chốt điểm, admin mở khoá thì mở cả phiếu. Ngày cũ vẫn hiện đủ bộ phận; phiếu ngày cũ khoá với mọi người, admin mở khoá
  thì admin và người phụ trách mới chấm bù và xác nhận được. NLĐ lấy theo
  bảng chấm công của đúng ngày đó. Ngày không làm việc thì không tạo phiếu: Chủ nhật và các ngày trong
  `dang_ky_nghi_phep.leave_holidays` (ngày lễ, phép tập trung, nghỉ bù, Nhân sự tải lên ở Tiện ích nội bộ, chỉ
  đọc). Bảng điểm tháng chỉ tính phiếu đã xác nhận. Ảnh lưu cùng thư mục Drive thật.
- Trang Phân quyền: Admin và Kiểm soát viên ghi vào các bảng quyền chung (`tb_user`, `tb_role`,
  `tb_user_supervisor`); phạm vi của Bộ phận khắc phục ghi vào `tb_user_unit`.
- **Tạm tắt đồng bộ Google Sheet (Power BI)** ở cả hai cấu trúc.

## Còn phải làm

1. **Đồng bộ Google Sheet / Power BI** (`updateGoogleSheetData`, `updateGoogleSheetDetails` trong
   `server.js`) vẫn đọc bảng cũ (`tb_department`, `tb_workshop`, `tb_criteria`...). Phải viết lại theo bản
   chốt theo đợt, nếu không sheet sẽ sai sau khi chuyển.
2. **Dọn code của web cũ**: các nhánh `htsMode = false` và API cũ trong `server.js` đã có module mới thay.
3. **Thử những phần chưa thử**: tải ảnh thật lên Drive, camera điện thoại, xuất Excel tháng / năm, xuất PDF,
   chế độ SIGP (cần gán phạm vi cho 115 tiêu chí SIGP), thao tác khắc phục và lưu phạm vi trên giao diện.
4. **Gán phạm vi còn thiếu**: 3 tiêu chí của "Phòng kế hoạch" (CT-PAT43, CT-PAT54, TTNV185) chưa có phạm vi;
   2 tiêu chí thử còn sót trong bảng thật (id 307, 308, trùng mã ATLĐ1); SIGP chưa có người khắc phục;
   các phòng ban chưa có người khắc phục (trang Phân quyền có cảnh báo).

## Đã chuyển chính thức ngày 27/12/2026

Không tạo đợt theo cấu trúc mới trong tháng 12/2026: lịch sử chép sang đổi mã bộ phận cũ sang mã Hi-TimeSheet theo
liên kết cũ, mà nhiều liên kết trỏ sai (Chuyền 2 → CHUYỀN 10.2, Chuyền 5 → CHUYỀN 10.3, Chuyền 9 → KIỂM HÓA X1,
Ngoài chuyền X1 → QUẢN LÝ XƯỞNG 1...), nên báo cáo một tháng trộn hai kiểu sẽ ghép nhầm điểm. Biểu đồ so sánh tháng
1/2027 với tháng 12/2026 có thể ghép nhầm các chuyền trên.
