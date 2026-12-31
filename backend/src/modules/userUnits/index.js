// backend/src/modules/userUnits/index.js
// Phạm vi khắc phục (cấu trúc mới) theo phòng ban / bộ phận Hi-TimeSheet. Của một người gồm:
//   - TỰ ĐỘNG: người phụ trách trên Hi-TimeSheet (sync_phong_ban.phu_trach -> cả phòng ban,
//     sync_bo_phan.phu_trach -> bộ phận đó). Chỉ người VLH (nhân viên Hi-TimeSheet).
//   - PHÂN CÔNG TAY: tb_user_unit theo (user_type, ma_nv); quy ước giống tiêu chí:
//     phòng ban có bộ phận trong bo_phan_ids thì chỉ các bộ phận đó, không có thì cả phòng ban.
// Phạm vi hiệu lực = hợp của hai phần.
const { idList } = require("../criteria/criteria.scope");

const HR = "sync_data_hi_time_sheet";
const HAS_PHU_TRACH = "TRIM(COALESCE(x.phu_trach, '')) <> ''";
const VALID_PHONG_BAN = (alias) => `${alias}.isActived = 1
  AND TRIM(COALESCE(${alias}.ten_phong_ban, '')) <> ''
  AND ${alias}.ten_phong_ban NOT LIKE '%NGHỈ%'
  AND EXISTS (SELECT 1 FROM ${HR}.sync_company co
              WHERE co.id_company = ${alias}.id_company AND co.isActived = 1)`;

const keyOf = (user) => ({
  userType: user?.user_type || "VLH",
  maNv: String(user?.ma_nv ?? "").trim(),
});

const createUserUnits = (pool) => {
  const db = pool.promise();

  // ---- phân công tay ----
  const findManual = async (userType, maNv) => {
    const [[row]] = await db.query(
      `SELECT phong_ban_ids, bo_phan_ids FROM tb_user_unit
       WHERE user_type = ? AND ma_nv = ? AND deleted_at IS NULL`,
      [userType, maNv]
    );
    const phongBan = idList(row?.phong_ban_ids);
    return phongBan.length ? { phong_ban_ids: phongBan, bo_phan_ids: idList(row.bo_phan_ids) } : null;
  };

  const findAllManual = async () =>
    (
      await db.query(
        `SELECT user_type, ma_nv, phong_ban_ids, bo_phan_ids, updated_by, updated_at
         FROM tb_user_unit WHERE deleted_at IS NULL`
      )
    )[0].map((row) => ({
      ...row,
      phong_ban_ids: idList(row.phong_ban_ids),
      bo_phan_ids: idList(row.bo_phan_ids),
    }));

  // conn: kết nối đang mở transaction
  const saveManual = (userType, maNv, scope, actor, conn) =>
    conn.query(
      `INSERT INTO tb_user_unit (user_type, ma_nv, phong_ban_ids, bo_phan_ids, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE phong_ban_ids = VALUES(phong_ban_ids),
         bo_phan_ids = VALUES(bo_phan_ids), updated_by = VALUES(updated_by),
         deleted_at = NULL, deleted_by = NULL`,
      [userType, maNv, JSON.stringify(scope.phong_ban_ids), JSON.stringify(scope.bo_phan_ids), actor, actor]
    );

  const deleteManual = async (userType, maNv, conn) =>
    (
      await conn.query("DELETE FROM tb_user_unit WHERE user_type = ? AND ma_nv = ?", [
        userType,
        maNv,
      ])
    )[0].affectedRows > 0;

  // ---- tự động từ Hi-TimeSheet ----
  // [{ ma_nv, kind: 'pb' | 'bp', id, id_phong_ban }]. Chỉ phòng ban / bộ phận hợp lệ, cùng điều
  // kiện với danh sách chọn phạm vi (đang hoạt động, có tên, thuộc công ty đang hoạt động, không
  // phải phòng "Nghỉ ..."), vì đơn vị khác không bao giờ được chấm điểm.
  const findAllAuto = async (maNv = null) => {
    const filter = maNv ? "AND TRIM(x.phu_trach) = ?" : "";
    const params = maNv ? [maNv, maNv] : [];
    const [rows] = await db.query(
      `SELECT TRIM(x.phu_trach) AS ma_nv, 'pb' AS kind, x.id, x.id AS id_phong_ban
       FROM ${HR}.sync_phong_ban x
       WHERE ${VALID_PHONG_BAN("x")} AND ${HAS_PHU_TRACH} ${filter}
       UNION ALL
       SELECT TRIM(x.phu_trach), 'bp', x.id, x.id_phong_ban
       FROM ${HR}.sync_bo_phan x
       JOIN ${HR}.sync_phong_ban pb ON pb.id = x.id_phong_ban
       WHERE x.isActived = 1 AND TRIM(COALESCE(x.ten_bo_phan, '')) <> '' AND x.ten_bo_phan NOT LIKE '%NGHỈ%'
         AND ${VALID_PHONG_BAN("pb")} AND ${HAS_PHU_TRACH} ${filter}`,
      params
    );
    return rows;
  };

  // Phần tự động dạng phạm vi chuẩn { phong_ban_ids, bo_phan_ids } để hiển thị
  const toAutoScope = (rows) => {
    const full = new Set(rows.filter((r) => r.kind === "pb").map((r) => r.id));
    const parts = rows.filter((r) => r.kind === "bp" && !full.has(r.id_phong_ban));
    return {
      phong_ban_ids: idList([...full, ...parts.map((r) => r.id_phong_ban)]),
      bo_phan_ids: idList(parts.map((r) => r.id)),
    };
  };

  // Phòng ban của các bộ phận: Map id bộ phận → id phòng ban
  const findParents = async (boPhanIds) => {
    if (!boPhanIds.length) return new Map();
    const [rows] = await db.query(
      `SELECT id, id_phong_ban FROM ${HR}.sync_bo_phan WHERE id IN (?)`,
      [boPhanIds]
    );
    return new Map(rows.map((r) => [r.id, r.id_phong_ban]));
  };

  // ---- phạm vi hiệu lực ----
  // → { full: Set<phòng ban>, boPhan: Set<bộ phận> } hoặc null nếu không phụ trách gì
  const findUnit = async (user) => {
    const { userType, maNv } = keyOf(user);
    if (!maNv) return null;
    const [manual, auto] = await Promise.all([
      findManual(userType, maNv),
      userType === "VLH" ? findAllAuto(maNv) : [],
    ]);
    const full = new Set(auto.filter((r) => r.kind === "pb").map((r) => r.id));
    const boPhan = new Set(auto.filter((r) => r.kind === "bp").map((r) => r.id));
    if (manual) {
      const parents = await findParents(manual.bo_phan_ids);
      const narrowedPb = new Set(parents.values());
      [...parents.keys()].forEach((id) => boPhan.add(id));
      manual.phong_ban_ids.filter((id) => !narrowedPb.has(id)).forEach((id) => full.add(id));
    }
    return full.size || boPhan.size ? { full, boPhan } : null;
  };

  // Người trực tiếp phụ trách một bộ phận (tổ trưởng); không có ai thì người phụ trách cả phòng ban.
  // → [{ user_type, ma_nv }]
  const findLeadersOf = async (idPhongBan, idBoPhan) => {
    const [auto, manual] = await Promise.all([findAllAuto(), findAllManual()]);
    const toUser = ({ user_type: type = "VLH", ma_nv: maNv }) => ({ user_type: type, ma_nv: maNv });
    const direct = [
      ...auto.filter((r) => r.kind === "bp" && r.id === idBoPhan),
      ...manual.filter((r) => r.bo_phan_ids.includes(idBoPhan)),
    ];
    if (direct.length) return direct.map(toUser);
    // Phân công cả phòng ban này: không thu hẹp vào bộ phận nào của nó, dù có thu hẹp ở phòng ban khác
    const assigned = manual.filter((r) => r.phong_ban_ids.includes(idPhongBan));
    const parents = await findParents(assigned.flatMap((r) => r.bo_phan_ids));
    return [
      ...auto.filter((r) => r.kind === "pb" && r.id === idPhongBan),
      ...assigned.filter((r) => !r.bo_phan_ids.some((id) => parents.get(id) === idPhongBan)),
    ].map(toUser);
  };

  // Bộ phận (idPhongBan, idBoPhan) có thuộc phạm vi không
  const contains = (unit, idPhongBan, idBoPhan) =>
    Boolean(unit) && (unit.full.has(Number(idPhongBan)) || unit.boPhan.has(Number(idBoPhan)));

  return {
    keyOf,
    findManual,
    findAllManual,
    saveManual,
    deleteManual,
    findAllAuto,
    toAutoScope,
    findUnit,
    findLeadersOf,
    contains,
  };
};

module.exports = createUserUnits;
module.exports.keyOf = keyOf;
