// backend/src/modules/daily/daily.attendance.js
// Chấm công trong ngày trên SQL Server Hi-TimeSheet, cùng bảng với trang "Khai báo vắng trễ"
// của Tiện ích nội bộ (getDataTodayInSqlServerTest). CHỈ ĐỌC.
const createDailyAttendance = (hiTimeSheet) => {
  // Người KHÔNG có giờ vào và đã được khai báo mã nghỉ: [{ ma_nv, leave_code }]
  const findLeaveCodes = async (date) => {
    // Mỗi tháng một bảng, vd Hr_NhanVien_ChamCongHangNgay_122026 (tháng không có số 0 đứng đầu)
    const [year, month] = date.split("-").map(Number);
    const table = `HiTimeSheet.dbo.Hr_NhanVien_ChamCongHangNgay_${month}${year}`;
    return hiTimeSheet.query(
      `IF OBJECT_ID('${table}') IS NOT NULL
         SELECT LTRIM(RTRIM(SoThe)) AS ma_nv, UPPER(LTRIM(RTRIM(LeaveCode))) AS leave_code
         FROM ${table}
         WHERE NgayThang = @date AND GioVao IS NULL AND LeaveCode <> ''
       ELSE
         SELECT TOP 0 '' AS ma_nv, '' AS leave_code`,
      { date }
    );
  };

  return { findLeaveCodes };
};

module.exports = createDailyAttendance;
