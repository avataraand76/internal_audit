// backend/src/config/env.js
// Cấu hình của các module trong src/. Thiếu biến bắt buộc thì dừng ngay lúc khởi động.
const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name} trong file .env`);
  return value;
};

module.exports = {
  ksnb: {
    // "hts_test": dùng các bảng *_test với bộ phận lấy theo Hi-TimeSheet
    // (xem migrations/2026_12_17b_ksnb_hts_department_test.sql). Trống = bảng thật.
    departmentSource: process.env.KSNB_DEPARTMENT_SOURCE?.trim() || "",
  },
  // SQL Server Hi-TimeSheet, CHỈ ĐỌC: giờ vào và mã nghỉ cho chấm điểm hằng ngày
  hiTimeSheet: {
    servers: (process.env.MSSQL_SERVER || "")
      .split(",")
      .map((server) => server.trim())
      .filter(Boolean),
    port: Number(process.env.MSSQL_PORT) || undefined,
    database: process.env.MSSQL_DATABASE,
    user: process.env.MSSQL_USER,
    password: process.env.MSSQL_PASSWORD,
  },
  jwt: {
    secret: required("JWT_SECRET"),
    // Hạn token, vd "7d", "12h". Để trống = token không hết hạn.
    expiresIn: process.env.JWT_EXPIRES_IN?.trim() || null,
  },
};
