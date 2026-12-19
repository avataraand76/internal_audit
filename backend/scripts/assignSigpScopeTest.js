// backend/scripts/assignSigpScopeTest.js
// Gán phạm vi SIGP theo Hi-TimeSheet cho tiêu chí (BẢNG TEST). Chạy sau seedCriteriaScopeTest.js:
//   node scripts/assignSigpScopeTest.js
//
// Bộ phận SIGP cũ của KSNB chưa từng liên kết Hi-TimeSheet nên 115 tiêu chí SIGP chưa có phạm vi.
// Bảng ghép dưới đây đã được người dùng xác nhận ngày 18/12/2026. Với mỗi tiêu chí đang áp dụng
// (bảng THẬT tb_department_criteria, CHỈ ĐỌC) cho bộ phận SIGP cũ: thêm bộ phận Hi-TimeSheet tương
// ứng vào phạm vi hiện có, lưu PHIÊN BẢN MỚI (created_by = SIGP-MAP) và bật lại tiêu chí.
// Chỉ ghi bảng *_test. Chạy lại không tạo thêm phiên bản (nội dung không đổi thì bỏ qua).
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

const ACTOR = "SIGP-MAP";

// id bộ phận KSNB cũ (tb_department) -> phòng ban / bộ phận Hi-TimeSheet
// phongBan: cả phòng ban; boPhan: chỉ các bộ phận này
const SIGP_MAP = {
  64: { name: "SAMPLE", phongBan: 49 }, // SIGP - PHÒNG MẪU
  65: { name: "QC", phongBan: 9 }, // SIGP - CHẤT LƯỢNG
  66: { name: "IN TAY", phongBan: 11715 }, // IN TAY
  67: { name: "IN MÁY", phongBan: 46 }, // SIGP - IN MÁY (In máy 1-6)
  68: { name: "LASER-PADPRINT", phongBan: 12 }, // INPAD
  69: { name: "PHÒNG MÀU", phongBan: 50 }, // SIGP - PHÒNG MÀU
  70: { name: "PHÒNG KHUNG", phongBan: 17 }, // SIGP - KHUNG FILM
  71: { name: "RỬA KHUNG", phongBan: 17 }, // SIGP - KHUNG FILM
  72: { name: "KHO", phongBan: 6 }, // SIGP - KẾ HOẠCH SX
  73: { name: "CƠ ĐIỆN", phongBan: 43 }, // SIGP - QUẢN LÝ SX
};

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
  const unitById = new Map(phongBan.map((pb) => [pb.id, pb]));

  // Bộ phận Hi-TimeSheet của từng bộ phận SIGP cũ
  const mapped = {};
  Object.entries(SIGP_MAP).forEach(([oldId, target]) => {
    const pb = unitById.get(target.phongBan);
    if (!pb) throw new Error(`Không tìm thấy phòng ban Hi-TimeSheet ${target.phongBan} (${target.name})`);
    mapped[oldId] = pb.boPhan.map((bp) => bp.id);
  });
  const parentOf = new Map(phongBan.flatMap((pb) => pb.boPhan.map((bp) => [bp.id, pb.id])));

  const [links] = await repo.db.query(
    `SELECT id_criteria, id_department FROM tb_department_criteria
     WHERE id_department IN (?)
       AND start_date <= CURDATE() AND (stop_date IS NULL OR stop_date >= CURDATE())`,
    [Object.keys(SIGP_MAP).map(Number)]
  );
  const byCriteria = new Map();
  links.forEach(({ id_criteria, id_department }) => {
    if (!byCriteria.has(id_criteria)) byCriteria.set(id_criteria, new Set());
    mapped[id_department].forEach((bp) => byCriteria.get(id_criteria).add(bp));
  });

  const stats = { checked: byCriteria.size, updated: 0, reactivated: 0, unchanged: 0 };
  await repo.inTransaction(async (conn) => {
    for (const [idCriteria, sigpBoPhan] of byCriteria) {
      const current = await repo.findById(conn, idCriteria);
      if (!current) continue;
      const currentSnap = toSnapshot(current);
      const boPhan = [...new Set([...resolveBoPhan(currentSnap, phongBan), ...sigpBoPhan])];
      const scope = normalizeScope(
        { phong_ban_ids: boPhan.map((id) => parentOf.get(id)), bo_phan_ids: boPhan },
        phongBan
      );
      const snapshot = toSnapshot({ ...currentSnap, ...scope });
      const hash = hashOf(snapshot);
      const latest = await repo.findLatestVersion(conn, idCriteria);
      if (latest && latest.hash === hash) {
        stats.unchanged += 1;
        continue;
      }
      await repo.updateCriteria(conn, idCriteria, snapshot, ACTOR);
      await repo.insertVersion(conn, idCriteria, (latest?.version_no || 0) + 1, hash, snapshot, ACTOR);
      if (Number(current.is_active) !== 1) {
        await repo.setActive(conn, idCriteria, true, ACTOR);
        stats.reactivated += 1;
      }
      await repo.replaceDepartmentLinks(conn, idCriteria, resolveBoPhan(snapshot, phongBan), ACTOR);
      stats.updated += 1;
    }
  });

  console.log(
    `Tiêu chí có áp dụng cho SIGP cũ: ${stats.checked}; thêm phạm vi SIGP: ${stats.updated} ` +
      `(bật lại ${stats.reactivated}); đã có sẵn: ${stats.unchanged}`
  );
  pool.end();
})().catch((error) => {
  console.error("Lỗi:", error.message);
  process.exit(1);
});
