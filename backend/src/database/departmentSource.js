// backend/src/database/departmentSource.js
// Chế độ TEST "bộ phận lấy theo Hi-TimeSheet" (KSNB_DEPARTMENT_SOURCE=hts_test).
//
// Không sửa câu SQL nào trong server.js: khi bật, mọi câu chạy qua pool được đổi
// tên bảng sang bản `_test` (migrations 2026_12_17b và 2026_12_17c).
// tb_department_test là VIEW đọc thẳng Hi-TimeSheet nên không cần đồng bộ.
// Tắt công tắc là quay về bảng thật, dữ liệu thật không bị đụng tới.
//
// \b sau tên bảng đảm bảo "tb_phase" không ăn vào "tb_phase_details" hay
// "tb_phase_test" (dấu _ là ký tự chữ nên không có ranh giới từ ở đó).
const TEST_TABLES = [
  "tb_criteria",
  "tb_department",
  "tb_department_criteria",
  "tb_phase",
  "tb_phase_details",
  "tb_total_point",
  "tb_inactive_department",
];
const TABLE_PATTERN = new RegExp(`\\b(${TEST_TABLES.join("|")})\\b`, "g");

const toTestSql = (sql) => sql.replace(TABLE_PATTERN, "$1_test");

// query(sql, ...) với sql là chuỗi, { sql, ... }, hoặc đối tượng lệnh nội bộ mà
// pool.query của mysql2 chuyển xuống kết nối. Đối tượng thì sửa tại chỗ, không chép,
// để giữ nguyên lệnh nội bộ. Đổi tên nhiều lần vẫn cho cùng kết quả.
const rewriteFirstArg = (args) => {
  const [first, ...rest] = args;
  if (typeof first === "string") return [toTestSql(first), ...rest];
  if (first && typeof first.sql === "string") first.sql = toTestSql(first.sql);
  return args;
};

const wrapQueries = (target) => {
  ["query", "execute"].forEach((name) => {
    const original = target[name].bind(target);
    target[name] = (...args) => original(...rewriteFirstArg(args));
  });
};

// Kết nối lấy ra cho transaction cũng phải đổi tên bảng. Mỗi kết nối chỉ bọc một lần
// vì pool tái sử dụng kết nối.
const WRAPPED = Symbol("ksnbTestTables");
const wrapConnection = (connection) => {
  if (connection && !connection[WRAPPED]) {
    wrapQueries(connection);
    connection[WRAPPED] = true;
  }
  return connection;
};

// Gọi một lần ngay sau mysql.createPool (pool kiểu callback của mysql2).
const applyDepartmentSource = (pool, source) => {
  if (!source) return { testMode: false };
  if (source !== "hts_test") {
    throw new Error(
      `KSNB_DEPARTMENT_SOURCE="${source}" không hợp lệ (chỉ nhận "hts_test" hoặc để trống)`
    );
  }

  const originalGetConnection = pool.getConnection.bind(pool);
  wrapQueries(pool);
  pool.getConnection = (callback) =>
    originalGetConnection((err, connection) =>
      callback(err, err ? connection : wrapConnection(connection))
    );

  console.warn(
    "[KSNB TEST] Đang dùng các bảng *_test (bộ phận theo Hi-TimeSheet). Dữ liệu chấm điểm thật không hiển thị."
  );
  return { testMode: true };
};

module.exports = { applyDepartmentSource, toTestSql, TEST_TABLES };
