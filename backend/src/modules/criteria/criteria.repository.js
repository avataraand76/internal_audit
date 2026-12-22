// backend/src/modules/criteria/criteria.repository.js
// Chỉ chứa SQL. Giai đoạn 1 làm việc trên BẢNG TEST: tb_criteria_test,
// tb_criteria_version_test (và cầu nối tb_department_criteria_test cho trang chấm
// điểm cũ). Bảng thật không bị đụng tới. Đơn vị đọc thẳng Hi-TimeSheet (CHỈ ĐỌC).
const HR = "sync_data_hi_time_sheet";

// Tên đơn vị trên Hi-TimeSheet hay có dấu "+" ở đầu và khoảng trắng thừa ("SIGP -  IN MÁY")
const cleanName = (column) =>
  `REGEXP_REPLACE(TRIM(TRIM(LEADING '+' FROM TRIM(${column}))), '[[:space:]]+', ' ')`;

const CRITERIA_SELECT = `
  SELECT c.id_criteria, c.id_category, cat.name_category, c.codename, c.name_criteria,
         c.description, c.failing_point_type, CAST(c.red_star AS UNSIGNED) AS red_star,
         c.phong_ban_ids, c.bo_phan_ids, c.is_active, c.id_version,
         v.version_no, c.updated_at, c.updated_by
  FROM tb_criteria_test c
  LEFT JOIN tb_category cat ON cat.id_category = c.id_category
  LEFT JOIN tb_criteria_version_test v ON v.id_version = c.id_version`;

const createCriteriaRepository = (pool) => {
  const db = pool.promise();

  // Đơn vị được chọn làm phạm vi: phòng ban đang hoạt động, có tên, thuộc công ty
  // đang hoạt động, không phải phòng "Nghỉ ..."; kèm bộ phận (bp_active = 0: đã ngưng,
  // chỉ để nhận ra phạm vi cũ, không chọn được).
  const findUnits = async () => {
    const [rows] = await db.query(
      `SELECT co.id_company, co.ten_viet_tat AS company,
              pb.id AS phong_ban_id, ${cleanName("pb.ten_phong_ban")} AS ten_phong_ban,
              bp.id AS bo_phan_id, ${cleanName("bp.ten_bo_phan")} AS ten_bo_phan,
              (bp.isActived = 1 AND TRIM(COALESCE(bp.ten_bo_phan, '')) <> ''
               AND bp.ten_bo_phan NOT LIKE '%NGHỈ%') AS bp_active
       FROM ${HR}.sync_phong_ban pb
       JOIN ${HR}.sync_company co ON co.id_company = pb.id_company AND co.isActived = 1
       JOIN ${HR}.sync_bo_phan bp ON bp.id_phong_ban = pb.id
       WHERE pb.isActived = 1
         AND TRIM(COALESCE(pb.ten_phong_ban, '')) <> ''
         AND pb.ten_phong_ban NOT LIKE '%NGHỈ%'
       ORDER BY co.id_company, ten_phong_ban, ten_bo_phan`
    );
    return rows;
  };

  // Tên mọi đơn vị (kể cả đã ngừng) để hiển thị phạm vi/phiên bản cũ
  const findUnitNames = async (phongBanIds, boPhanIds) => {
    const [pb] = phongBanIds.length
      ? await db.query(
          `SELECT id, ${cleanName("ten_phong_ban")} AS name FROM ${HR}.sync_phong_ban WHERE id IN (?)`,
          [phongBanIds]
        )
      : [[]];
    const [bp] = boPhanIds.length
      ? await db.query(
          `SELECT id, id_phong_ban, ${cleanName("ten_bo_phan")} AS name FROM ${HR}.sync_bo_phan WHERE id IN (?)`,
          [boPhanIds]
        )
      : [[]];
    return { phongBan: pb, boPhan: bp };
  };

  const findCategories = async () =>
    (
      await db.query(
        "SELECT id_category AS id, name_category AS name FROM tb_category ORDER BY id_category"
      )
    )[0];

  const findAll = async () =>
    (await db.query(`${CRITERIA_SELECT} ORDER BY c.id_category, c.id_criteria`))[0];

  const findById = async (conn, id) => {
    const [rows] = await conn.query(`${CRITERIA_SELECT} WHERE c.id_criteria = ?`, [id]);
    return rows[0] || null;
  };

  const codenameTaken = async (conn, codename, exceptId) => {
    const [rows] = await conn.query(
      "SELECT 1 FROM tb_criteria_test WHERE codename = ? AND id_criteria <> ? LIMIT 1",
      [codename, exceptId || 0]
    );
    return rows.length > 0;
  };

  const findVersions = async (id) =>
    (
      await db.query(
        `SELECT v.id_version, v.version_no, v.data, v.created_at, v.created_by,
                COALESCE(nv.ten_nv, u.ten_nv) AS created_by_name
         FROM tb_criteria_version_test v
         LEFT JOIN tb_user u ON u.user_type = 'CT' AND CONCAT('CT-', u.ma_nv) = v.created_by
         LEFT JOIN ${HR}.sync_nhan_vien nv ON nv.ma_nv = v.created_by
         WHERE v.id_criteria = ?
         ORDER BY v.version_no DESC`,
        [id]
      )
    )[0];

  const findLatestVersion = async (conn, id) => {
    const [rows] = await conn.query(
      `SELECT id_version, version_no, hash, data FROM tb_criteria_version_test
       WHERE id_criteria = ? ORDER BY version_no DESC LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  };

  const inTransaction = async (work) => {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const result = await work(conn);
      await conn.commit();
      return result;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  };

  const insertCriteria = async (conn, snapshot, actor) => {
    const [result] = await conn.query(
      `INSERT INTO tb_criteria_test
         (id_category, codename, name_criteria, description, failing_point_type, red_star,
          phong_ban_ids, bo_phan_ids, is_active, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        snapshot.id_category,
        snapshot.codename,
        snapshot.name_criteria,
        snapshot.description,
        snapshot.failing_point_type,
        snapshot.red_star,
        JSON.stringify(snapshot.phong_ban_ids),
        JSON.stringify(snapshot.bo_phan_ids),
        actor,
        actor,
      ]
    );
    return result.insertId;
  };

  const updateCriteria = async (conn, id, snapshot, actor) => {
    await conn.query(
      `UPDATE tb_criteria_test
       SET id_category = ?, codename = ?, name_criteria = ?, description = ?,
           failing_point_type = ?, red_star = ?, phong_ban_ids = ?, bo_phan_ids = ?,
           updated_by = ?
       WHERE id_criteria = ?`,
      [
        snapshot.id_category,
        snapshot.codename,
        snapshot.name_criteria,
        snapshot.description,
        snapshot.failing_point_type,
        snapshot.red_star,
        JSON.stringify(snapshot.phong_ban_ids),
        JSON.stringify(snapshot.bo_phan_ids),
        actor,
        id,
      ]
    );
  };

  const insertVersion = async (conn, id, versionNo, hash, snapshot, actor) => {
    const [result] = await conn.query(
      `INSERT INTO tb_criteria_version_test
         (id_criteria, version_no, hash, data, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, versionNo, hash, JSON.stringify(snapshot), actor, actor]
    );
    await conn.query(
      "UPDATE tb_criteria_test SET id_version = ? WHERE id_criteria = ?",
      [result.insertId, id]
    );
    return result.insertId;
  };

  const setActive = async (conn, id, isActive, actor) => {
    await conn.query(
      "UPDATE tb_criteria_test SET is_active = ?, updated_by = ? WHERE id_criteria = ?",
      [isActive ? 1 : 0, actor, id]
    );
  };

  // CẦU NỐI tạm cho trang chấm điểm cũ (đọc tb_department_criteria_test) đến khi
  // giai đoạn 2 thay bằng phiên bản gắn theo đợt. Ghi lại danh sách bộ phận áp dụng.
  const replaceDepartmentLinks = async (conn, id, boPhanIds, actor) => {
    await conn.query("DELETE FROM tb_department_criteria_test WHERE id_criteria = ?", [id]);
    if (!boPhanIds.length) return;
    await conn.query(
      `INSERT INTO tb_department_criteria_test
         (id_department, id_criteria, start_date, stop_date, created_by, updated_by)
       VALUES ?`,
      [boPhanIds.map((bp) => [bp, id, "2000-01-01", null, actor, actor])]
    );
  };

  return {
    findUnits,
    findUnitNames,
    findCategories,
    findAll,
    findById,
    codenameTaken,
    findVersions,
    findLatestVersion,
    inTransaction,
    insertCriteria,
    updateCriteria,
    insertVersion,
    setActive,
    replaceDepartmentLinks,
    db,
  };
};

module.exports = createCriteriaRepository;
