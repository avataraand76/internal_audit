// backend/scripts/seedCriteriaScopeTest.js
// Chạy MỘT lần sau migrations/2026_12_18_ksnb_criteria_scope_version_test.sql:
//   node scripts/seedCriteriaScopeTest.js
// Với mỗi tiêu chí trong tb_criteria_test chưa có phiên bản:
//   - phạm vi = các bộ phận đang áp dụng trong bảng THẬT tb_department_criteria (CHỈ ĐỌC),
//     đổi sang id Hi-TimeSheet qua tb_department.id_sync_bo_phan, gom theo phòng ban;
//     phòng ban đủ mọi bộ phận -> lưu cả phòng ban. Bộ phận cũ chưa liên kết (SIGP...) bị bỏ;
//   - không còn bộ phận nào áp dụng -> is_active = 0;
//   - tạo phiên bản 1 và ghi lại cầu nối tb_department_criteria_test theo phạm vi.
// Chỉ ghi vào bảng *_test. An toàn chạy lại (bỏ qua tiêu chí đã có phiên bản).
require("dotenv").config({ path: require("path").join(__dirname, "..", ".env"), quiet: true });
const mysql = require("mysql2");
const createCriteriaRepository = require("../src/modules/criteria/criteria.repository");
const { toUnitTree } = require("../src/modules/criteria/criteria.service");
const {
  normalizeScope,
  resolveBoPhan,
  toSnapshot,
  hashOf,
} = require("../src/modules/criteria/criteria.scope");

const ACTOR = "SEED";

(async () => {
  const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionLimit: 2,
  });
  const repo = createCriteriaRepository(pool);
  const { phongBan } = toUnitTree(await repo.findUnits());
  const parentOf = new Map(
    phongBan.flatMap((pb) => pb.boPhan.map((bp) => [bp.id, pb.id]))
  );

  const [links] = await repo.db.query(
    `SELECT dc.id_criteria, d.id_sync_bo_phan AS id_department
     FROM tb_department_criteria dc
     JOIN tb_department d ON d.id_department = dc.id_department
     WHERE d.id_sync_bo_phan IS NOT NULL
       AND dc.start_date <= CURDATE() AND (dc.stop_date IS NULL OR dc.stop_date >= CURDATE())`
  );
  const byCriteria = new Map();
  links.forEach(({ id_criteria, id_department }) => {
    if (!byCriteria.has(id_criteria)) byCriteria.set(id_criteria, []);
    byCriteria.get(id_criteria).push(id_department);
  });

  const [criteria] = await repo.db.query(
    `SELECT id_criteria, id_category, codename, name_criteria, description,
            failing_point_type, CAST(red_star AS UNSIGNED) AS red_star
     FROM tb_criteria_test WHERE id_version IS NULL ORDER BY id_criteria`
  );

  const stats = { total: criteria.length, active: 0, inactive: 0, droppedBoPhan: new Set() };
  await repo.inTransaction(async (conn) => {
    for (const row of criteria) {
      const boPhan = byCriteria.get(row.id_criteria) || [];
      boPhan.filter((id) => !parentOf.has(id)).forEach((id) => stats.droppedBoPhan.add(id));
      const kept = boPhan.filter((id) => parentOf.has(id));
      const scope = normalizeScope(
        { phong_ban_ids: kept.map((id) => parentOf.get(id)), bo_phan_ids: kept },
        phongBan
      );
      const snapshot = toSnapshot({ ...row, ...scope });
      const isActive = snapshot.phong_ban_ids.length > 0;
      stats[isActive ? "active" : "inactive"] += 1;

      await conn.query(
        `UPDATE tb_criteria_test
         SET phong_ban_ids = ?, bo_phan_ids = ?, is_active = ?, updated_by = ?
         WHERE id_criteria = ?`,
        [
          JSON.stringify(snapshot.phong_ban_ids),
          JSON.stringify(snapshot.bo_phan_ids),
          isActive ? 1 : 0,
          ACTOR,
          row.id_criteria,
        ]
      );
      await repo.insertVersion(conn, row.id_criteria, 1, hashOf(snapshot), snapshot, ACTOR);
      await repo.replaceDepartmentLinks(
        conn,
        row.id_criteria,
        isActive ? resolveBoPhan(snapshot, phongBan) : [],
        ACTOR
      );
    }
  });

  console.log(
    `Tiêu chí: ${stats.total} (đang dùng ${stats.active}, ngưng vì không còn phạm vi ${stats.inactive})`
  );
  if (stats.droppedBoPhan.size) {
    console.log(
      `Bỏ qua bộ phận không còn hợp lệ trên Hi-TimeSheet: ${[...stats.droppedBoPhan].join(", ")}`
    );
  }
  pool.end();
})().catch((error) => {
  console.error("Lỗi:", error.message);
  process.exit(1);
});
