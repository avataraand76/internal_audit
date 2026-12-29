// backend/src/config/env.js
// Cấu hình của các module trong src/. Thiếu biến bắt buộc thì dừng ngay lúc khởi động.
const required = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name} trong file .env`);
  return value;
};

module.exports = {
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
  // Khoá cho hệ thống khác (Tiện ích nội bộ) gọi /integration. Để trống = gọi không cần khoá.
  integrationApiKey: process.env.INTEGRATION_API_KEY?.trim() || null,
  // Gọi sang Tiện ích nội bộ khi đã xem xét xong điểm NLĐ không đồng ý. Khoá do bên Tiện ích cấp
  tienIch: {
    apiUrl: process.env.TIEN_ICH_API_URL?.trim().replace(/\/+$/, "") || null,
    apiKey: process.env.TRAT_TU_INTEGRATION_KEY?.trim() || null,
  },
  // Thông báo đẩy. Tạo khoá bằng: node scripts/createVapidKeys.js. Để trống = không đẩy. Mỗi máy chủ
  // một cặp khoá; đổi khoá thì mọi người phải bật lại thông báo.
  webPush: {
    publicKey: process.env.VAPID_PUBLIC_KEY?.trim() || null,
    privateKey: process.env.VAPID_PRIVATE_KEY?.trim() || null,
    subject: process.env.VAPID_SUBJECT?.trim() || "mailto:no-reply@example.com",
  },
  // Khi thử: chỉ gửi thông báo (chuông và đẩy) cho các tài khoản này, vd "VLH-09802,VLH-00000".
  // Để trống = gửi cho mọi người liên quan
  notifyOnly: (process.env.NOTIFY_ONLY || "")
    .split(",")
    .map((user) => user.trim())
    .filter(Boolean),
};
