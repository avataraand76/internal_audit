# KSNB: chuyển bộ phận / tiêu chí sang Hi-TimeSheet

Đang chạy ở **chế độ test**: `KSNB_DEPARTMENT_SOURCE=hts_test` trong `backend/.env`.
Bảng thật không bị sửa. Mọi dữ liệu mới nằm trong các bảng `*_test`.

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

## Chế độ test làm gì

- Đổi tên bảng ngay tại pool (`src/database/departmentSource.js`): tiêu chí, bộ phận, đợt, kết quả chấm,
  tổng điểm, bộ phận tạm ngưng → bản `_test`.
- Người phụ trách phòng ban / bộ phận trên Hi-TimeSheet (`phu_trach`) tự động có quyền khắc phục phần mình
  phụ trách và đăng nhập được dù chưa có tài khoản KSNB (mã tạm `1000000000 + mã NV`). Trang Phân quyền
  phân công thêm cho người khác theo mã NV và cảnh báo bộ phận có tiêu chí (bộ phận hoặc cá nhân) nhưng chưa có người còn làm.
- Các module mới xử lý trước API cũ cùng đường dẫn: `/v2/criteria` (GĐ1), đợt và chấm điểm (GĐ2),
  báo cáo (GĐ3), phạm vi khắc phục (GĐ4).
- Chấm điểm hằng ngày (`/daily`, trang `/daily-score`): bộ phận được chấm là
  bộ phận nằm trong phạm vi của tiêu chí cá nhân đang dùng. NLĐ đang làm việc lấy thẳng từ SQL Server Hi-TimeSheet
  (`Hr_NhanVien`, không qua `sync_nhan_vien` vì bản đồng bộ còn sót người đã xoá / nghỉ), bỏ người đã thôi việc
  (`staff_profile`). Vắng, nghỉ lấy từ SQL Server Hi-TimeSheet (biến `MSSQL_*` trong `.env`, chỉ đọc), cùng
  nguồn với trang Khai báo vắng trễ của Tiện ích nội bộ: không có giờ vào và có mã nghỉ thì không chấm, trừ
  KC, VT; chưa khai báo thì vẫn chấm. Mỗi người tối đa 10 điểm, hạng mục có tiêu chí không đạt bị trừ một lần
  theo mức cấu hình, không xuống dưới 0; điểm quy ra tiền thưởng trong ngày theo
  mức thưởng cấu hình; mức trừ và mức thưởng có ngày áp dụng (sớm nhất là ngày mai), phiếu
  ngày nào dùng mức của ngày đó và chốt vào phiếu lúc mở phiếu. Bấm "Xác nhận đã chấm xong"
  thì điểm mới được ghi nhận và phiếu bị khoá với mọi người. Chỉ admin mở khoá được (có lưu lịch sử), mở rồi phải
  xác nhận lại. Ngày cũ vẫn hiện đủ bộ phận; phiếu ngày cũ khoá với mọi người, admin mở khoá
  thì admin và người phụ trách mới chấm bù và xác nhận được. NLĐ lấy theo
  bảng chấm công của đúng ngày đó. Bảng điểm tháng chỉ tính phiếu đã xác nhận. Ảnh lưu cùng thư mục Drive thật.
- **Không đồng bộ Google Sheet (Power BI)** và **không cho sửa vai trò / thêm / thu hồi người** trên trang
  Phân quyền, vì hai việc này ghi ra dữ liệu thật.

## Còn phải làm trước khi bỏ chế độ test

1. **Đồng bộ Google Sheet / Power BI** (`updateGoogleSheetData`, `updateGoogleSheetDetails` trong
   `server.js`) vẫn đọc bảng cũ (`tb_department`, `tb_workshop`, `tb_criteria`...). Phải viết lại theo bản
   chốt theo đợt, nếu không sheet sẽ sai sau khi chuyển.
2. **Tách "cấu trúc mới" khỏi "chế độ test"**: hiện một công tắc làm cả hai. Khi chạy chính thức cần cấu trúc
   mới nhưng vẫn cho sửa vai trò, và trang Phân quyền phải ghi phạm vi khắc phục vào bảng mới khi thêm người.
3. **Thử những phần chưa thử**: tải ảnh thật lên Drive, camera điện thoại, xuất Excel tháng / năm, xuất PDF,
   chế độ SIGP (cần gán phạm vi cho 115 tiêu chí SIGP), thao tác khắc phục và lưu phạm vi trên giao diện.
4. **Gán phạm vi còn thiếu**: 3 tiêu chí của "Phòng kế hoạch" (CT-PAT43, CT-PAT54, TTNV185) chưa có phạm vi;
   2 tiêu chí thử còn sót trong bảng thật (id 307, 308, trùng mã ATLĐ1); SIGP chưa có người khắc phục;
   các phòng ban chưa có người khắc phục (trang Phân quyền có cảnh báo).

## Trình tự chuyển chính thức (khi các mục trên xong)

**Quyết định (18/12/2026): chỉ chuyển vào ĐẦU MỘT THÁNG, trước đợt 1 của tháng đó.** Không tạo đợt
theo cấu trúc mới giữa tháng đang có đợt cũ: lịch sử chép sang đổi mã bộ phận cũ sang mã Hi-TimeSheet
theo liên kết cũ, mà nhiều liên kết trỏ sai (Chuyền 2 → CHUYỀN 10.2, Chuyền 5 → CHUYỀN 10.3,
Chuyền 9 → KIỂM HÓA X1, Ngoài chuyền X1 → QUẢN LÝ XƯỞNG 1...), nên báo cáo một tháng trộn hai kiểu
sẽ ghép nhầm điểm. Tháng chuyển đổi: biểu đồ so sánh với tháng trước có thể ghép nhầm các chuyền trên.

1. Báo người dùng tạm ngưng chấm điểm, dừng backend production.
2. Sao lưu DB `kiemsoatnoibo`.
3. Lấy lại dữ liệu mới nhất từ bảng thật (lịch sử đã chép ngày 18/12/2026 sẽ thiếu những gì chấm sau đó):
   - xoá TOÀN BỘ đợt trong bảng test (cả đợt chép từ lịch sử lẫn đợt tạo thử), rồi chạy lại `2026_12_18d`.
     Đợt tạo thử có mã từ 100000 trở lên (`tb_phase_test` AUTO_INCREMENT = 100000, đặt ngày 18/12/2026) để
     không trùng mã đợt thật; đợt thật vẫn đánh số tiếp từ 107. Không xoá tay riêng dòng trong
     `tb_phase_test`: phần chốt của đợt sẽ thành dòng mồ côi và làm `2026_12_18d` lỗi trùng khoá.
     ```sql
     DELETE FROM tb_phase_department_criteria_test;
     DELETE FROM tb_phase_department_test;
     DELETE FROM tb_phase_criteria_test;
     DELETE FROM tb_phase_details_test;
     DELETE FROM tb_total_point_test;
     DELETE FROM tb_inactive_department_test;
     DELETE FROM tb_phase_test;
     ALTER TABLE tb_phase_test AUTO_INCREMENT = 1; -- sau khi chạy lại 18d, MySQL tự đặt theo mã lớn nhất
     ```
   - so `tb_criteria` với `tb_criteria_test` (tiêu chí sửa trên hệ thống cũ sau 17/12 cần cập nhật tay);
   - kiểm tra người khắc phục mới gán theo xưởng sau 18/12 (`2026_12_18c` không ghi đè người đã có).
4. Triển khai backend + frontend mới, đặt công tắc, khởi động lại.
5. Giữ nguyên các bảng cũ một thời gian để đối chiếu; không xoá ngay.
