// backend/src/modules/daily/daily.repository.js
// Chỉ chứa SQL. Ghi vào các bảng tb_daily_*_test; các DB nhân sự CHỈ ĐỌC.
const { STILL_WORKING } = require("../auth/auth.repository");

const HR = "sync_data_hi_time_sheet";
const day = (column) => `DATE_FORMAT(${column}, '%Y-%m-%d')`;

const createDailyRepository = (pool) => {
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

  // ---- NLĐ trong ngày ----
  const findWorkers = async (boPhanIds) => {
    if (!boPhanIds.length) return [];
    const [rows] = await db.query(
      `SELECT TRIM(nv.ma_nv) AS ma_nv, TRIM(nv.ten_nv) AS ten_nv, bp.id AS id_bo_phan
       FROM ${HR}.sync_nhan_vien nv
       JOIN ${HR}.sync_bo_phan bp ON bp.id = nv.id_bo_phan
       WHERE bp.id IN (?) AND ${STILL_WORKING}
       ORDER BY nv.ma_nv`,
      [boPhanIds]
    );
    return rows;
  };

  // Hồ sơ thôi việc đã đến ngày hiệu lực
  const findQuit = async (date) =>
    (
      await db.query(
        `SELECT DISTINCT TRIM(ma_nv) AS ma_nv FROM staff_profile.labor_cut_cases
         WHERE status <> 'CANCELLED'
           AND COALESCE(ngay_hieu_luc, ngay_nghi_thuc_te, ngay_o_dau) <= ?`,
        [date]
      )
    )[0].map((row) => row.ma_nv);

  // ---- tiêu chí cá nhân ----
  const CRITERIA_SELECT = `
    SELECT c.*, cat.name_category,
           (SELECT MAX(v.version_no) FROM tb_daily_criteria_version_test v
            WHERE v.id_daily_criteria = c.id_daily_criteria) AS version_no
    FROM tb_daily_criteria_test c
    LEFT JOIN tb_category cat ON cat.id_category = c.id_category
    WHERE c.deleted_at IS NULL`;

  const findCriteria = async () =>
    (await db.query(`${CRITERIA_SELECT} ORDER BY c.id_category, c.id_daily_criteria`))[0];

  const findCriterion = async (id) =>
    (await db.query(`${CRITERIA_SELECT} AND c.id_daily_criteria = ?`, [id]))[0][0] || null;

  const codenameTaken = async (codename, exceptId) =>
    (
      await db.query(
        "SELECT 1 FROM tb_daily_criteria_test WHERE codename = ? AND id_daily_criteria <> ? LIMIT 1",
        [codename, exceptId]
      )
    )[0].length > 0;

  const criteriaValues = (c) => [
    c.id_category, c.codename, c.name_criteria, c.description,
    JSON.stringify(c.phong_ban_ids), JSON.stringify(c.bo_phan_ids),
  ];

  const insertCriterion = async (conn, c, actor) =>
    (
      await conn.query(
        `INSERT INTO tb_daily_criteria_test
           (id_category, codename, name_criteria, description, phong_ban_ids, bo_phan_ids,
            created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [...criteriaValues(c), actor, actor]
      )
    )[0].insertId;

  const updateCriterion = (conn, id, c, actor) =>
    conn.query(
      `UPDATE tb_daily_criteria_test
       SET id_category = ?, codename = ?, name_criteria = ?, description = ?,
           phong_ban_ids = ?, bo_phan_ids = ?, updated_by = ?
       WHERE id_daily_criteria = ?`,
      [...criteriaValues(c), actor, id]
    );

  // Khoá tiêu chí để hai người lưu cùng lúc không trùng số phiên bản
  const lockCriterion = (conn, id) =>
    conn.query(
      "SELECT id_daily_criteria FROM tb_daily_criteria_test WHERE id_daily_criteria = ? FOR UPDATE",
      [id]
    );

  const findLatestVersion = async (conn, id) =>
    (
      await conn.query(
        `SELECT version_no, hash FROM tb_daily_criteria_version_test
         WHERE id_daily_criteria = ? ORDER BY version_no DESC LIMIT 1`,
        [id]
      )
    )[0][0] || null;

  const insertVersion = (conn, id, versionNo, hash, snapshot, actor) =>
    conn.query(
      `INSERT INTO tb_daily_criteria_version_test
         (id_daily_criteria, version_no, hash, data, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, versionNo, hash, JSON.stringify(snapshot), actor, actor]
    );

  const findVersions = async (id) =>
    (
      await db.query(
        `SELECT v.id_version, v.version_no, v.data, v.created_at, v.created_by,
                COALESCE(nv.ten_nv, u.ten_nv) AS created_by_name
         FROM tb_daily_criteria_version_test v
         LEFT JOIN tb_user u ON u.user_type = 'CT' AND CONCAT('CT-', u.ma_nv) = v.created_by
         LEFT JOIN ${HR}.sync_nhan_vien nv ON nv.ma_nv = v.created_by
         WHERE v.id_daily_criteria = ?
         ORDER BY v.version_no DESC`,
        [id]
      )
    )[0];

  const setCriterionActive = (id, isActive, actor) =>
    db.query(
      "UPDATE tb_daily_criteria_test SET is_active = ?, updated_by = ? WHERE id_daily_criteria = ?",
      [isActive ? 1 : 0, actor, id]
    );

  // ---- phiếu ----
  const SHEET_SELECT = `
    SELECT id_sheet, ${day("score_date")} AS score_date, id_bo_phan, id_phong_ban,
           ten_bo_phan, ten_phong_ban, criteria, confirmed_at, confirmed_by
    FROM tb_daily_sheet_test WHERE deleted_at IS NULL`;

  const findSheet = async (conn, date, idBoPhan) =>
    (
      await conn.query(`${SHEET_SELECT} AND score_date = ? AND id_bo_phan = ?`, [date, idBoPhan])
    )[0][0] || null;

  const findDaySheets = async (date) =>
    (await db.query(`${SHEET_SELECT} AND score_date = ?`, [date]))[0];

  // NLĐ của mọi phiếu trong ngày kèm số lỗi: [{ id_sheet, ma_nv, ten_nv, violations }]
  const findDayWorkers = async (date) =>
    (
      await db.query(
        `SELECT w.id_sheet, w.ma_nv, w.ten_nv, COUNT(v.id_violation) AS violations
         FROM tb_daily_sheet_test s
         JOIN tb_daily_sheet_worker_test w ON w.id_sheet = s.id_sheet
         LEFT JOIN tb_daily_violation_test v
           ON v.id_sheet = w.id_sheet AND v.ma_nv = w.ma_nv AND v.deleted_at IS NULL
         WHERE s.deleted_at IS NULL AND s.score_date = ?
         GROUP BY w.id_sheet, w.ma_nv, w.ten_nv`,
        [date]
      )
    )[0].map((row) => ({ ...row, violations: Number(row.violations) }));

  // Hai người mở cùng lúc: người sau dùng lại phiếu của người trước
  const ensureSheet = async (conn, sheet, actor) => {
    const [result] = await conn.query(
      `INSERT INTO tb_daily_sheet_test
         (score_date, id_bo_phan, id_phong_ban, ten_bo_phan, ten_phong_ban, criteria,
          created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE id_sheet = LAST_INSERT_ID(id_sheet)`,
      [
        sheet.score_date, sheet.id_bo_phan, sheet.id_phong_ban, sheet.ten_bo_phan,
        sheet.ten_phong_ban, JSON.stringify(sheet.criteria), actor, actor,
      ]
    );
    return result.insertId;
  };

  const confirmSheet = (conn, idSheet, actor) =>
    conn.query(
      `UPDATE tb_daily_sheet_test SET confirmed_at = NOW(), confirmed_by = ?, updated_by = ?
       WHERE id_sheet = ?`,
      [actor, actor, idSheet]
    );

  // Khoá phiếu để các thao tác ghi trên cùng một phiếu chạy lần lượt
  const lockSheet = (conn, idSheet) =>
    conn.query("SELECT id_sheet FROM tb_daily_sheet_test WHERE id_sheet = ? FOR UPDATE", [idSheet]);

  const findSheetWorkers = async (conn, idSheet) =>
    (
      await conn.query(
        `SELECT ma_nv, ten_nv, status, leave_label
         FROM tb_daily_sheet_worker_test WHERE id_sheet = ? ORDER BY ma_nv`,
        [idSheet]
      )
    )[0];

  const replaceSheetWorkers = async (conn, idSheet, workers, actor) => {
    await conn.query("DELETE FROM tb_daily_sheet_worker_test WHERE id_sheet = ?", [idSheet]);
    if (!workers.length) return;
    await conn.query(
      `INSERT INTO tb_daily_sheet_worker_test
         (id_sheet, ma_nv, ten_nv, status, leave_label, created_by, updated_by)
       VALUES ?`,
      [
        workers.map((w) => [
          idSheet, w.ma_nv, w.ten_nv, w.status, w.leave_label, actor, actor,
        ]),
      ]
    );
  };

  // ---- lỗi không đạt ----
  const VIOLATION_SELECT = `
    SELECT v.id_violation, v.id_sheet, v.ma_nv, v.id_daily_criteria, v.note, v.remediated_at,
           v.remediated_by, v.created_at, ${day("s.score_date")} AS score_date, s.id_bo_phan,
           s.id_phong_ban, s.ten_bo_phan, s.ten_phong_ban, s.criteria, w.ten_nv
    FROM tb_daily_violation_test v
    JOIN tb_daily_sheet_test s ON s.id_sheet = v.id_sheet AND s.deleted_at IS NULL
    LEFT JOIN tb_daily_sheet_worker_test w ON w.id_sheet = v.id_sheet AND w.ma_nv = v.ma_nv
    WHERE v.deleted_at IS NULL`;

  const findSheetViolations = async (conn, idSheet) =>
    (await conn.query(`${VIOLATION_SELECT} AND v.id_sheet = ?`, [idSheet]))[0];

  const findViolation = async (id) =>
    (await db.query(`${VIOLATION_SELECT} AND v.id_violation = ?`, [id]))[0][0] || null;

  const findPendingViolations = async (fromDate) =>
    (
      await db.query(
        `${VIOLATION_SELECT} AND v.remediated_at IS NULL AND s.score_date >= ?
         ORDER BY s.score_date DESC, s.ten_phong_ban, s.ten_bo_phan, v.ma_nv`,
        [fromDate]
      )
    )[0];

  // Lỗi đã bỏ rồi chấm lại: dùng lại dòng cũ, bắt đầu như lỗi mới
  const saveViolation = async (conn, { idSheet, maNv, idCriteria, note }, actor) => {
    const [result] = await conn.query(
      `INSERT INTO tb_daily_violation_test
         (id_sheet, ma_nv, id_daily_criteria, note, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         id_violation = LAST_INSERT_ID(id_violation), note = VALUES(note),
         remediated_at = IF(deleted_at IS NULL, remediated_at, NULL),
         remediated_by = IF(deleted_at IS NULL, remediated_by, NULL),
         updated_by = VALUES(updated_by), deleted_at = NULL, deleted_by = NULL`,
      [idSheet, maNv, idCriteria, note, actor, actor]
    );
    return result.insertId;
  };

  const deleteViolation = async (id, actor) =>
    inTransaction(async (conn) => {
      await conn.query(
        "UPDATE tb_daily_image_test SET deleted_at = NOW(), deleted_by = ? WHERE id_violation = ? AND deleted_at IS NULL",
        [actor, id]
      );
      await conn.query(
        "UPDATE tb_daily_violation_test SET deleted_at = NOW(), deleted_by = ? WHERE id_violation = ?",
        [actor, id]
      );
    });

  // ---- ảnh ----
  const findImages = async (violationIds) => {
    if (!violationIds.length) return [];
    return (
      await db.query(
        `SELECT id_image, id_violation, kind, file_id FROM tb_daily_image_test
         WHERE deleted_at IS NULL AND id_violation IN (?) ORDER BY id_image`,
        [violationIds]
      )
    )[0];
  };

  const findImage = async (id) =>
    (
      await db.query(
        `SELECT id_image, id_violation, kind, file_id FROM tb_daily_image_test
         WHERE deleted_at IS NULL AND id_image = ?`,
        [id]
      )
    )[0][0] || null;

  const insertImages = (idViolation, kind, fileIds, actor) =>
    db.query(
      "INSERT INTO tb_daily_image_test (id_violation, kind, file_id, created_by, updated_by) VALUES ?",
      [fileIds.map((fileId) => [idViolation, kind, fileId, actor, actor])]
    );

  const deleteImage = (id, actor) =>
    db.query(
      "UPDATE tb_daily_image_test SET deleted_at = NOW(), deleted_by = ? WHERE id_image = ?",
      [actor, id]
    );

  // Đã khắc phục = còn ít nhất một ảnh khắc phục
  const refreshRemediated = (idViolation, actor) =>
    db.query(
      `UPDATE tb_daily_violation_test v
       SET v.remediated_by = IF(EXISTS (SELECT 1 FROM tb_daily_image_test i
             WHERE i.id_violation = v.id_violation AND i.kind = 'after' AND i.deleted_at IS NULL), ?, NULL),
           v.remediated_at = IF(v.remediated_by IS NULL, NULL, COALESCE(v.remediated_at, NOW())),
           v.updated_by = ?
       WHERE v.id_violation = ?`,
      [actor, actor, idViolation]
    );

  return {
    db,
    inTransaction,
    findWorkers,
    findQuit,
    findCriteria,
    findCriterion,
    codenameTaken,
    insertCriterion,
    updateCriterion,
    lockCriterion,
    findLatestVersion,
    insertVersion,
    findVersions,
    setCriterionActive,
    findSheet,
    findDaySheets,
    findDayWorkers,
    ensureSheet,
    confirmSheet,
    lockSheet,
    findSheetWorkers,
    replaceSheetWorkers,
    findSheetViolations,
    findViolation,
    findPendingViolations,
    saveViolation,
    deleteViolation,
    findImages,
    findImage,
    insertImages,
    deleteImage,
    refreshRemediated,
  };
};

module.exports = createDailyRepository;
