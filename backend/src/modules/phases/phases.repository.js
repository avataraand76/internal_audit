// backend/src/modules/phases/phases.repository.js
// Chỉ chứa SQL. Giai đoạn 2, chỉ BẢNG TEST: đợt (tb_phase_test), bản chốt theo đợt
// (tb_phase_criteria_test, tb_phase_department_test, tb_phase_department_criteria_test),
// kết quả chấm (tb_phase_details_test, tb_total_point_test).
// tb_inactive_department_test được ghi song song để các trang báo cáo cũ (giai đoạn 3)
// vẫn đọc được bộ phận tạm ngưng.

const createPhasesRepository = (pool) => {
  const db = pool.promise();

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

  const insertPhase = async (conn, phase) => {
    const [result] = await conn.query(
      `INSERT INTO tb_phase_test
         (name_phase, date_recorded, time_limit_start, time_limit_end, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        phase.name_phase,
        phase.date_recorded,
        phase.time_limit_start,
        phase.time_limit_end,
        phase.actor,
        phase.actor,
      ]
    );
    return result.insertId;
  };

  // Tiêu chí đang dùng kèm nội dung phiên bản hiện tại
  const findActiveCriteriaVersions = async (conn) =>
    (
      await conn.query(
        `SELECT c.id_criteria, v.id_version, v.version_no, v.data
         FROM tb_criteria_test c
         JOIN tb_criteria_version_test v ON v.id_version = c.id_version
         WHERE c.is_active = 1`
      )
    )[0];

  const bulkInsert = async (conn, sql, rows) => {
    const CHUNK = 1000;
    for (let i = 0; i < rows.length; i += CHUNK) {
      await conn.query(sql, [rows.slice(i, i + CHUNK)]);
    }
  };

  const insertSnapshot = async (conn, { criteria, departments, links }) => {
    await bulkInsert(
      conn,
      `INSERT INTO tb_phase_criteria_test
         (id_phase, id_criteria, id_version, version_no, id_category, codename, name_criteria,
          description, failing_point_type, red_star, created_by, updated_by)
       VALUES ?`,
      criteria
    );
    await bulkInsert(
      conn,
      `INSERT INTO tb_phase_department_test
         (id_phase, id_department, id_phong_ban, name_department, name_phong_ban, name_company,
          is_inactive, created_by, updated_by)
       VALUES ?`,
      departments
    );
    await bulkInsert(
      conn,
      `INSERT INTO tb_phase_department_criteria_test
         (id_phase, id_department, id_criteria, created_by, updated_by)
       VALUES ?`,
      links
    );
  };

  const deletePhase = async (conn, idPhase) => {
    for (const table of [
      "tb_phase_department_criteria_test",
      "tb_phase_department_test",
      "tb_phase_criteria_test",
      "tb_inactive_department_test",
      "tb_phase_details_test",
      "tb_total_point_test",
    ]) {
      await conn.query(`DELETE FROM ${table} WHERE id_phase = ?`, [idPhase]);
    }
    const [result] = await conn.query("DELETE FROM tb_phase_test WHERE id_phase = ?", [
      idPhase,
    ]);
    return result.affectedRows;
  };

  // ---- vai trò / phạm vi người dùng ----
  const isCategorySupervisor = async (idUser) =>
    (
      await db.query("SELECT 1 FROM tb_user_supervisor WHERE id_user = ? LIMIT 1", [idUser])
    )[0].length > 0;

  const hasRole = async (idUser, idPermission) =>
    (
      await db.query(
        "SELECT 1 FROM tb_role WHERE id_user = ? AND id_permission = ? LIMIT 1",
        [idUser, idPermission]
      )
    )[0].length > 0;

  // ---- bộ phận của đợt ----
  // includeInactive: kể cả bộ phận tạm ngưng
  const findPhaseDepartments = async (idPhase, { includeInactive = false } = {}) => {
    const where = ["pd.id_phase = ?"];
    const params = [idPhase];
    if (!includeInactive) where.push("pd.is_inactive = 0");
    return (
      await db.query(
        `SELECT pd.id_department, pd.name_department, pd.id_phong_ban, pd.name_phong_ban,
                pd.name_company, pd.is_inactive
         FROM tb_phase_department_test pd
         WHERE ${where.join(" AND ")}
         ORDER BY pd.name_company = 'VLH' DESC, pd.name_company, pd.name_phong_ban, pd.name_department`,
        params
      )
    )[0];
  };

  const findPhaseDepartment = async (idPhase, idDepartment) =>
    (
      await db.query(
        `SELECT id_department, id_phong_ban, name_department, name_phong_ban, is_inactive
         FROM tb_phase_department_test WHERE id_phase = ? AND id_department = ?`,
        [idPhase, idDepartment]
      )
    )[0][0] || null;

  const setInactiveDepartments = async (conn, idPhase, ids, actor) => {
    await conn.query(
      "UPDATE tb_phase_department_test SET is_inactive = 0, updated_by = ? WHERE id_phase = ? AND is_inactive = 1",
      [actor, idPhase]
    );
    await conn.query("DELETE FROM tb_inactive_department_test WHERE id_phase = ?", [idPhase]);
    if (!ids.length) return;
    await conn.query(
      "UPDATE tb_phase_department_test SET is_inactive = 1, updated_by = ? WHERE id_phase = ? AND id_department IN (?)",
      [actor, idPhase, ids]
    );
    await conn.query(
      `INSERT INTO tb_inactive_department_test
         (id_phase, id_department, is_inactive, created_by, updated_by) VALUES ?`,
      [ids.map((id) => [idPhase, id, 1, actor, actor])]
    );
  };

  // ---- tiêu chí áp dụng ----
  const findApplicableCriteria = async (idPhase, idDepartment, { categoryUserId = null } = {}) => {
    const params = [idPhase, idDepartment];
    let categoryJoin = "";
    if (categoryUserId) {
      categoryJoin =
        "JOIN tb_user_supervisor us ON us.id_category = pc.id_category AND us.id_user = ?";
      params.unshift(categoryUserId);
    }
    return (
      await db.query(
        `SELECT pc.id_criteria, pc.id_category, cat.name_category, pc.codename,
                pc.name_criteria, pc.description, pc.failing_point_type, pc.red_star,
                pc.version_no
         FROM tb_phase_department_criteria_test pdc
         JOIN tb_phase_criteria_test pc
           ON pc.id_phase = pdc.id_phase AND pc.id_criteria = pdc.id_criteria
         JOIN tb_category cat ON cat.id_category = pc.id_category
         ${categoryJoin}
         WHERE pdc.id_phase = ? AND pdc.id_department = ?
         ORDER BY pc.id_category, pc.id_criteria`,
        params
      )
    )[0];
  };

  const isApplicable = async (idPhase, idDepartment, idCriteria) =>
    (
      await db.query(
        `SELECT 1 FROM tb_phase_department_criteria_test
         WHERE id_phase = ? AND id_department = ? AND id_criteria = ? LIMIT 1`,
        [idPhase, idDepartment, idCriteria]
      )
    )[0].length > 0;

  const findFailedCriteriaIds = async (idPhase, idDepartment) =>
    (
      await db.query(
        "SELECT id_criteria FROM tb_phase_details_test WHERE id_phase = ? AND id_department = ? AND is_fail = 1",
        [idPhase, idDepartment]
      )
    )[0].map((row) => row.id_criteria);

  // Đợt chép từ lịch sử (migration 2026_12_18d): điểm đã lưu là điểm mọi người đã thấy
  const isMigratedPhase = async (idPhase) =>
    (
      await db.query(
        "SELECT 1 FROM tb_phase_test WHERE id_phase = ? AND created_by = 'MIGRATE' LIMIT 1",
        [idPhase]
      )
    )[0].length > 0;

  const findStoredPoint = async (idPhase, idDepartment) =>
    (
      await db.query(
        "SELECT total_point FROM tb_total_point_test WHERE id_phase = ? AND id_department = ?",
        [idPhase, idDepartment]
      )
    )[0][0]?.total_point ?? null;

  const saveTotalPoint = (idPhase, idDepartment, totalPoint, actor) =>
    db.query(
      `INSERT INTO tb_total_point_test (id_department, id_phase, total_point, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE total_point = VALUES(total_point), updated_by = VALUES(updated_by)`,
      [idDepartment, idPhase, totalPoint, actor, actor]
    );

  // Ghi kết quả chấm, giữ nguyên 3 kiểu ghi của POST /phase-details cũ
  const savePhaseDetail = async (d, actor) => {
    const base = [d.id_department, d.id_criteria, d.id_phase, d.id_user, d.is_fail, d.date_updated, d.status_phase_details];
    if (d.clearBefore) {
      return db.query(
        `INSERT INTO tb_phase_details_test
           (id_department, id_criteria, id_phase, id_user, is_fail, date_updated, status_phase_details,
            imgURL_before, description_before, note_before, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           is_fail = VALUES(is_fail), date_updated = VALUES(date_updated),
           status_phase_details = VALUES(status_phase_details),
           imgURL_before = NULL, description_before = NULL, note_before = NULL,
           updated_by = VALUES(updated_by)`,
        [...base, d.note_before ?? null, actor, actor]
      );
    }
    if (d.imgURL_after) {
      return db.query(
        `INSERT INTO tb_phase_details_test
           (id_department, id_criteria, id_phase, id_user, is_fail, date_updated, status_phase_details,
            imgURL_after, note_before, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           date_updated = VALUES(date_updated), status_phase_details = VALUES(status_phase_details),
           imgURL_after = VALUES(imgURL_after), note_before = VALUES(note_before),
           updated_by = VALUES(updated_by)`,
        [...base, d.imgURL_after, d.note_before ?? null, actor, actor]
      );
    }
    return db.query(
      `INSERT INTO tb_phase_details_test
         (id_department, id_criteria, id_phase, id_user, is_fail, date_updated, status_phase_details,
          note_before, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         is_fail = VALUES(is_fail), date_updated = VALUES(date_updated),
         status_phase_details = VALUES(status_phase_details), note_before = VALUES(note_before),
         updated_by = VALUES(updated_by)`,
      [...base, d.note_before ?? null, actor, actor]
    );
  };

  const findFailedKnockouts = async (idPhase, idDepartment) =>
    (
      await db.query(
        `SELECT pc.id_criteria, pc.codename, pc.name_criteria, pc.failing_point_type, pc.id_category
         FROM tb_phase_details_test d
         JOIN tb_phase_criteria_test pc ON pc.id_phase = d.id_phase AND pc.id_criteria = d.id_criteria
         WHERE d.id_phase = ? AND d.id_department = ? AND d.is_fail = 1
           AND pc.failing_point_type IN (1, 2, 3)
         ORDER BY pc.failing_point_type, pc.id_criteria`,
        [idPhase, idDepartment]
      )
    )[0];

  const findPhaseDetailsLog = async (idPhase) =>
    (
      await db.query(
        `SELECT p.name_phase AS phase_name, pd.name_department AS department_name,
                pc.codename AS criterion_codename, pc.name_criteria AS criterion_name,
                u.name_user AS user_name, CAST(d.is_fail AS UNSIGNED) AS is_fail, d.date_updated
         FROM tb_phase_details_test d
         JOIN tb_phase_test p ON p.id_phase = d.id_phase
         JOIN tb_phase_department_test pd ON pd.id_phase = d.id_phase AND pd.id_department = d.id_department
         JOIN tb_phase_criteria_test pc ON pc.id_phase = d.id_phase AND pc.id_criteria = d.id_criteria
         JOIN tb_user u ON u.id_user = d.id_user
         WHERE d.id_phase = ?
         ORDER BY d.date_updated DESC`,
        [idPhase]
      )
    )[0];

  // Lỗi chưa khắc phục ở mọi đợt (tham số phaseId của URL cũ không dùng để lọc, giữ
  // đúng hành vi cũ). Lọc theo phạm vi người dùng làm ở service.
  const findPendingRemediation = async () =>
    (
      await db.query(
        `SELECT DISTINCT
           p.id_phase, p.name_phase, p.date_recorded,
           DATE_FORMAT(p.date_recorded, '%Y-%m-%d %H:%i:%s') AS formatted_date,
           MONTH(p.date_recorded) AS phase_month, YEAR(p.date_recorded) AS phase_year,
           pd.id_phong_ban AS id_workshop, pd.name_phong_ban AS name_workshop,
           pd.id_department, pd.name_department, pc.codename, pc.name_criteria,
           d.status_phase_details, d.date_updated,
           (SELECT COUNT(*) FROM tb_phase_details_test x
             WHERE x.id_phase = p.id_phase AND x.id_department = d.id_department AND x.is_fail = 1
           ) AS total_failed_criteria_for_department,
           (SELECT COUNT(*) FROM tb_phase_details_test x
             JOIN tb_phase_department_test y ON y.id_phase = x.id_phase AND y.id_department = x.id_department
             WHERE x.id_phase = p.id_phase AND y.id_phong_ban = pd.id_phong_ban AND x.is_fail = 1
           ) AS total_failed_criteria_for_workshop,
           (SELECT COUNT(*) FROM tb_phase_details_test x
             WHERE x.id_phase = p.id_phase AND x.is_fail = 1
           ) AS total_failed_criteria_for_phase
         FROM tb_phase_details_test d
         JOIN tb_phase_test p ON p.id_phase = d.id_phase
         JOIN tb_phase_department_test pd ON pd.id_phase = d.id_phase AND pd.id_department = d.id_department
         JOIN tb_phase_criteria_test pc ON pc.id_phase = d.id_phase AND pc.id_criteria = d.id_criteria
         WHERE d.is_fail = 1 AND d.imgURL_after IS NULL
           AND d.status_phase_details = 'CHƯA KHẮC PHỤC'
           AND pd.is_inactive = 0
         ORDER BY p.date_recorded DESC, pd.name_phong_ban, pd.name_department, pc.codename`
      )
    )[0];

  return {
    db,
    inTransaction,
    insertPhase,
    findActiveCriteriaVersions,
    insertSnapshot,
    deletePhase,
    isCategorySupervisor,
    hasRole,
    findPhaseDepartments,
    findPhaseDepartment,
    setInactiveDepartments,
    findApplicableCriteria,
    isApplicable,
    findFailedCriteriaIds,
    saveTotalPoint,
    isMigratedPhase,
    findStoredPoint,
    savePhaseDetail,
    findFailedKnockouts,
    findPhaseDetailsLog,
    findPendingRemediation,
  };
};

module.exports = createPhasesRepository;
