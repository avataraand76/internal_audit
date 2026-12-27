// backend/scripts/renameTables.js
// Đổi tên bảng của web mới: bỏ đuôi `_test`. Bảng web cũ trùng tên được đổi thành _old_[bảng].
//
//   node scripts/renameTables.js apply    đổi tên; để lại view tên `_test` trỏ sang bảng mới, nên
//                                         backend cũ (còn dùng tên `_test`) vẫn chạy trong lúc chờ deploy
//   node scripts/renameTables.js finish   sau khi backend mới đã chạy: bỏ các view `_test`
//   node scripts/renameTables.js revert   đổi ngược lại như trước khi apply
//
// Không xoá bảng hay dòng dữ liệu nào.
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env"), quiet: true });
const mysql = require("mysql2/promise");

// Tên bảng sau khi đổi
const TABLES = [
  "tb_criteria",
  "tb_criteria_version",
  "tb_daily_bonus_band",
  "tb_daily_category_point",
  "tb_daily_criteria",
  "tb_daily_criteria_version",
  "tb_daily_image",
  "tb_daily_sheet",
  "tb_daily_sheet_unlock",
  "tb_daily_sheet_worker",
  "tb_daily_violation",
  "tb_department_criteria",
  "tb_inactive_department",
  "tb_phase",
  "tb_phase_criteria",
  "tb_phase_department",
  "tb_phase_department_criteria",
  "tb_phase_details",
  "tb_total_point",
  "tb_user_unit",
];
// Bảng web cũ trùng tên. tb_department của web mới là view đọc thẳng Hi-TimeSheet
const OLD_TABLES = [
  "tb_criteria",
  "tb_department",
  "tb_department_criteria",
  "tb_inactive_department",
  "tb_phase",
  "tb_phase_details",
  "tb_total_point",
];

// Bộ phận thuộc phòng ban đã gắn với một xưởng: đang hoạt động, hoặc đã ngừng nhưng còn dữ liệu.
// Giống migrations/2026_12_17c_ksnb_hts_department_test_view.sql
const departmentView = (suffix) => `
  CREATE SQL SECURITY INVOKER VIEW tb_department${suffix} AS
  SELECT b.id AS id_department, w.id_workshop AS id_workshop, b.id AS id_sync_bo_phan,
         CAST(TRIM(TRIM(LEADING '+' FROM TRIM(b.ten_bo_phan))) AS CHAR(255)) AS name_department,
         CASE WHEN b.isActived = 1 THEN NULL ELSE b.last_modified END AS deleted_at
  FROM sync_data_hi_time_sheet.sync_bo_phan b
  JOIN tb_workshop w ON w.id_sync_phong_ban = b.id_phong_ban
  WHERE b.isActived = 1
     OR EXISTS (SELECT 1 FROM tb_department_criteria${suffix} x WHERE x.id_department = b.id)
     OR EXISTS (SELECT 1 FROM tb_phase_details${suffix} x WHERE x.id_department = b.id)
     OR EXISTS (SELECT 1 FROM tb_total_point${suffix} x WHERE x.id_department = b.id)
     OR EXISTS (SELECT 1 FROM tb_inactive_department${suffix} x WHERE x.id_department = b.id)`;

const APPLY = [
  `RENAME TABLE ${[
    ...OLD_TABLES.map((t) => `${t} TO _old_${t}`),
    ...TABLES.map((t) => `${t}_test TO ${t}`),
  ].join(", ")}`,
  "DROP VIEW tb_department_test",
  departmentView(""),
  ...[...TABLES, "tb_department"].map(
    (t) => `CREATE SQL SECURITY INVOKER VIEW ${t}_test AS SELECT * FROM ${t}`
  ),
];
const DROP_COMPAT = `DROP VIEW IF EXISTS ${[...TABLES, "tb_department"].map((t) => `${t}_test`).join(", ")}`;
const REVERT = [
  DROP_COMPAT,
  "DROP VIEW IF EXISTS tb_department",
  `RENAME TABLE ${[
    ...TABLES.map((t) => `${t} TO ${t}_test`),
    ...OLD_TABLES.map((t) => `_old_${t} TO ${t}`),
  ].join(", ")}`,
  departmentView("_test"),
];

const COMMANDS = {
  apply: async ({ kinds, run, checksum }) => {
    const missing = [
      ...TABLES.map((t) => `${t}_test`),
      ...OLD_TABLES,
      ...OLD_TABLES.map((t) => `_backup_${t}`),
    ].filter((t) => kinds.get(t) !== "BASE TABLE");
    if (missing.length || kinds.get("tb_department_test") !== "VIEW") {
      throw new Error(`Không đúng trạng thái để đổi tên (thiếu: ${missing.join(", ") || "tb_department_test"}).`);
    }
    for (const t of OLD_TABLES) {
      if ((await checksum(t)) !== (await checksum(`_backup_${t}`))) {
        throw new Error(`${t} khác bản sao lưu _backup_${t}. Dừng, chưa đổi gì.`);
      }
    }
    await run(APPLY);
    console.log(`Đã đổi tên ${TABLES.length} bảng và 1 view, bảng cũ thành _old_...`);
  },
  finish: async ({ kinds, run }) => {
    const wrong = TABLES.filter((t) => kinds.get(t) !== "BASE TABLE" || kinds.get(`${t}_test`) === "BASE TABLE");
    if (wrong.length) throw new Error(`Chưa đổi tên xong: ${wrong.join(", ")}.`);
    await run([DROP_COMPAT]);
    console.log("Đã bỏ các view _test.");
  },
  revert: async ({ kinds, run }) => {
    const missing = [...TABLES, ...OLD_TABLES.map((t) => `_old_${t}`)].filter(
      (t) => kinds.get(t) !== "BASE TABLE"
    );
    if (missing.length) throw new Error(`Không đổi ngược được, thiếu: ${missing.join(", ")}.`);
    await run(REVERT);
    console.log("Đã đổi ngược về tên cũ.");
  },
};

(async () => {
  const command = COMMANDS[process.argv[2]];
  if (!command) throw new Error("Cách dùng: node scripts/renameTables.js apply | finish | revert");
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    multipleStatements: true,
  });
  try {
    // Có transaction đang mở quá lâu thì báo lỗi thay vì treo cả web
    await conn.query("SET SESSION lock_wait_timeout = 15");
    const [rows] = await conn.query(
      "SELECT table_name AS name, table_type AS type FROM information_schema.tables WHERE table_schema = DATABASE()"
    );
    await command({
      kinds: new Map(rows.map((row) => [row.name, row.type])),
      // Gửi một lượt để khoảng thời gian thiếu tên bảng ngắn nhất
      run: (statements) => conn.query(statements.join(";\n")),
      checksum: async (table) => (await conn.query(`CHECKSUM TABLE ${table}`))[0][0].Checksum,
    });
  } finally {
    await conn.end();
  }
})().catch((error) => {
  console.error("Lỗi:", error.message);
  process.exit(1);
});
