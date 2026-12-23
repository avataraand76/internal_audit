// backend/src/database/hiTimeSheet.js
// Kết nối SQL Server của Hi-TimeSheet, CHỈ ĐỌC. Kết nối khi cần lần đầu, dùng lại về sau.
// MSSQL_SERVER có thể gồm nhiều máy cách nhau bằng dấu phẩy: máy trước lỗi thì thử máy sau.
const sql = require("mssql");

const createHiTimeSheet = ({ servers, port, database, user, password }) => {
  let connecting = null;

  const connect = async () => {
    let lastError = new Error("Chưa cấu hình MSSQL_SERVER trong file .env");
    for (const server of servers) {
      const pool = new sql.ConnectionPool({
        server,
        port,
        database,
        user,
        password,
        connectionTimeout: 8000,
        requestTimeout: 15000,
        options: { encrypt: false, trustServerCertificate: true },
      });
      try {
        await pool.connect();
        // Mất kết nối thì lần gọi sau kết nối lại
        pool.on("error", (error) => {
          console.error("SQL Server Hi-TimeSheet:", error.message);
          connecting = null;
        });
        return pool;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  };

  const query = async (text, inputs = {}) => {
    if (!connecting) connecting = connect();
    const current = connecting;
    try {
      const request = (await current).request();
      Object.entries(inputs).forEach(([name, value]) => request.input(name, value));
      return (await request.query(text)).recordset;
    } catch (error) {
      if (connecting === current) {
        connecting = null;
        current.then((pool) => pool.close()).catch(() => {});
      }
      throw error;
    }
  };

  return { query };
};

module.exports = createHiTimeSheet;
