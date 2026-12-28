// backend/src/modules/daily/daily.attendance.js
// NLĐ và chấm công trong ngày trên SQL Server Hi-TimeSheet, cùng nguồn với trang "Khai báo vắng
// trễ" của Tiện ích nội bộ (getActiveEmployeesForDeclare, getDataTodayInSqlServerTest). CHỈ ĐỌC.
// Mỗi tháng một bảng, vd Hr_NhanVien_ChamCongHangNgay_122026 (tháng không có số 0 đứng đầu)
const attendanceTable = (date) => {
  const [year, month] = date.split("-").map(Number);
  return `HiTimeSheet.dbo.Hr_NhanVien_ChamCongHangNgay_${month}${year}`;
};

const NOT_EXCLUDED = `nv.SoThe <> ''
         AND NOT EXISTS (SELECT 1 FROM IT_VLH.dbo.tbl_HiTimeSheet_NV_Khong_Bao_Cao_LaoDong x
                         WHERE x.MaNV = nv.SoThe)`;

const createDailyAttendance = (hiTimeSheet) => {
  // Người KHÔNG có giờ vào và đã được khai báo mã nghỉ: [{ ma_nv, leave_code }]
  const findLeaveCodes = async (date) => {
    const table = attendanceTable(date);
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

  // NLĐ đang làm việc của các bộ phận (Hr_PhongBan.Id): [{ ma_nv, ten_nv, id_sql, kh }]
  // kh: mã công việc, dùng để biết chức vụ (daily.roles.js)
  // Không lấy từ sync_nhan_vien: người bị xoá hoặc đã chuyển sang "nghỉ việc" trên Hi-TimeSheet
  // có thể vẫn còn ở bộ phận cũ trong bản đồng bộ.
  const findWorkers = async (sqlIds) => {
    const ids = sqlIds.map(Number).filter(Number.isInteger);
    if (!ids.length) return [];
    return hiTimeSheet.query(
      `SELECT LTRIM(RTRIM(nv.SoThe)) AS ma_nv, LTRIM(RTRIM(nv.HoTen)) AS ten_nv,
              nv.PhongBanId AS id_sql, LTRIM(RTRIM(nv.KH)) AS kh
       FROM HiTimeSheet.dbo.Hr_NhanVien nv
       WHERE nv.PhongBanId IN (${ids.join(",")})
         AND nv.TrangThai = 'Active' AND nv.NgayNghiViec IS NULL AND ${NOT_EXCLUDED}
       ORDER BY nv.SoThe`
    );
  };

  // Như findWorkers nhưng của một ngày đã qua: bảng chấm công giữ bộ phận của từng người đúng
  // ngày đó, nên vẫn đúng khi sau này họ chuyển bộ phận hoặc nghỉ việc. Riêng mã KH chỉ có mã
  // hiện tại.
  const findWorkersOn = async (date, sqlIds) => {
    const ids = sqlIds.map(Number).filter(Number.isInteger);
    if (!ids.length) return [];
    const table = attendanceTable(date);
    return hiTimeSheet.query(
      `IF OBJECT_ID('${table}') IS NOT NULL
         SELECT DISTINCT LTRIM(RTRIM(nv.SoThe)) AS ma_nv, LTRIM(RTRIM(nv.HoTen)) AS ten_nv,
                cc.PhongBanId AS id_sql, LTRIM(RTRIM(nv.KH)) AS kh
         FROM ${table} cc
         JOIN HiTimeSheet.dbo.Hr_NhanVien nv ON nv.SoThe = cc.SoThe
         WHERE cc.NgayThang = @date AND cc.PhongBanId IN (${ids.join(",")})
           AND (nv.NgayNghiViec > @date OR (nv.NgayNghiViec IS NULL AND nv.TrangThai = 'Active'))
           AND ${NOT_EXCLUDED}
         ORDER BY ma_nv
       ELSE
         SELECT TOP 0 '' AS ma_nv, '' AS ten_nv, 0 AS id_sql, '' AS kh`,
      { date }
    );
  };

  return { findLeaveCodes, findWorkers, findWorkersOn };
};

module.exports = createDailyAttendance;
