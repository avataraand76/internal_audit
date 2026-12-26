// backend/scripts/backfillDailyDeductTest.js
// Chạy sau migrations/2026_12_24_ksnb_daily_category_point_test.sql:
//   node scripts/backfillDailyDeductTest.js
// Ghi điểm trừ hiện tại của hạng mục vào tiêu chí đã chốt trong các phiếu chưa có mức điểm.
// Chỉ ghi vào tb_daily_sheet_test, không đổi phiếu đã có mức điểm. An toàn chạy lại.
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mysql = require("mysql2/promise");
const { DEFAULT_DEDUCT } = require("../src/modules/daily/daily.score");

const main = async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  try {
    await conn.beginTransaction();
    const [points] = await conn.query(
      "SELECT id_category, deduct_points FROM tb_daily_category_point_test"
    );
    const pointOf = new Map(points.map((row) => [row.id_category, Number(row.deduct_points)]));
    const [sheets] = await conn.query(
      "SELECT id_sheet, criteria FROM tb_daily_sheet_test FOR UPDATE"
    );
    let updated = 0;
    for (const sheet of sheets) {
      const criteria =
        typeof sheet.criteria === "string" ? JSON.parse(sheet.criteria) : sheet.criteria;
      if (criteria.every((c) => c.deduct_points !== undefined)) continue;
      const next = criteria.map((c) => ({
        ...c,
        deduct_points: c.deduct_points ?? pointOf.get(c.id_category) ?? DEFAULT_DEDUCT,
      }));
      await conn.query(
        "UPDATE tb_daily_sheet_test SET criteria = ?, updated_at = updated_at WHERE id_sheet = ?",
        [JSON.stringify(next), sheet.id_sheet]
      );
      updated += 1;
    }
    await conn.commit();
    console.log(`Đã ghi điểm trừ cho ${updated}/${sheets.length} phiếu.`);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    await conn.end();
  }
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
