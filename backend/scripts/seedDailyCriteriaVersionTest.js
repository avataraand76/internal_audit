// backend/scripts/seedDailyCriteriaVersionTest.js
// Chạy sau migrations/2026_12_23b_ksnb_daily_criteria_version_test.sql:
//   node scripts/seedDailyCriteriaVersionTest.js
// Tạo phiên bản 1 (nội dung hiện tại) cho tiêu chí cá nhân chưa có phiên bản nào.
// Chỉ ghi vào tb_daily_criteria_version_test. An toàn chạy lại.
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mysql = require("mysql2/promise");
const { hashOf } = require("../src/modules/criteria/criteria.scope");
const { toSnapshot } = require("../src/modules/daily/daily.service");

const main = async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  try {
    const [rows] = await conn.query(
      `SELECT c.* FROM tb_daily_criteria_test c
       WHERE NOT EXISTS (SELECT 1 FROM tb_daily_criteria_version_test v
                         WHERE v.id_daily_criteria = c.id_daily_criteria)`
    );
    for (const row of rows) {
      const snapshot = toSnapshot(row);
      await conn.query(
        `INSERT INTO tb_daily_criteria_version_test
           (id_daily_criteria, version_no, hash, data, created_at, created_by, updated_by)
         VALUES (?, 1, ?, ?, ?, ?, ?)`,
        [
          row.id_daily_criteria, hashOf(snapshot), JSON.stringify(snapshot),
          row.updated_at, row.updated_by, row.updated_by,
        ]
      );
    }
    console.log(`Đã tạo phiên bản 1 cho ${rows.length} tiêu chí cá nhân.`);
  } finally {
    await conn.end();
  }
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
