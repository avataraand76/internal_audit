// backend/src/modules/daily/daily.repository.js
// Chỉ chứa SQL. Ghi vào các bảng tb_daily_*; các DB nhân sự CHỈ ĐỌC.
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
  // Mã bộ phận trên SQL Server Hi-TimeSheet: [{ id, id_sql }]
  const findSourceIds = async (boPhanIds) => {
    if (!boPhanIds.length) return [];
    return (
      await db.query(`SELECT id, id_SQL AS id_sql FROM ${HR}.sync_bo_phan WHERE id IN (?)`, [
        boPhanIds,
      ])
    )[0];
  };

  // Theo bản đồng bộ, chỉ để biết bộ phận nào có NLĐ (cảnh báo ở trang Phân quyền). Danh sách
  // chấm điểm lấy ở daily.attendance.js.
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

  // Ngày nghỉ khai trên Tiện ích nội bộ (ngày lễ, ngày phép tập trung, ngày nghỉ bù), không gồm
  // Chủ nhật: { name, is_holiday } hoặc undefined. is_holiday = 0: phép tập trung / nghỉ bù.
  const findHoliday = async (date) =>
    (
      await db.query(
        `SELECT TRIM(ten_ngay_nghi) AS name, COALESCE(ngay_nghi = ?, 0) AS is_holiday
         FROM dang_ky_nghi_phep.leave_holidays
         WHERE ? IN (ngay_nghi, ngay_phep_tap_trung, ngay_nghi_bu)
         ORDER BY is_holiday DESC LIMIT 1`,
        [date, date]
      )
    )[0][0];

  // ---- tiêu chí cá nhân ----
  const CRITERIA_SELECT = `
    SELECT c.*, cat.name_category,
           (SELECT MAX(v.version_no) FROM tb_daily_criteria_version v
            WHERE v.id_daily_criteria = c.id_daily_criteria) AS version_no
    FROM tb_daily_criteria c
    LEFT JOIN tb_category cat ON cat.id_category = c.id_category
    WHERE c.deleted_at IS NULL`;

  const findCriteria = async () =>
    (await db.query(`${CRITERIA_SELECT} ORDER BY c.id_category, c.id_daily_criteria`))[0];

  const findCriterion = async (id) =>
    (await db.query(`${CRITERIA_SELECT} AND c.id_daily_criteria = ?`, [id]))[0][0] || null;

  const codenameTaken = async (codename, exceptId) =>
    (
      await db.query(
        "SELECT 1 FROM tb_daily_criteria WHERE codename = ? AND id_daily_criteria <> ? LIMIT 1",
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
        `INSERT INTO tb_daily_criteria
           (id_category, codename, name_criteria, description, phong_ban_ids, bo_phan_ids,
            created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [...criteriaValues(c), actor, actor]
      )
    )[0].insertId;

  const updateCriterion = (conn, id, c, actor) =>
    conn.query(
      `UPDATE tb_daily_criteria
       SET id_category = ?, codename = ?, name_criteria = ?, description = ?,
           phong_ban_ids = ?, bo_phan_ids = ?, updated_by = ?
       WHERE id_daily_criteria = ?`,
      [...criteriaValues(c), actor, id]
    );

  // Khoá tiêu chí để hai người lưu cùng lúc không trùng số phiên bản
  const lockCriterion = (conn, id) =>
    conn.query(
      "SELECT id_daily_criteria FROM tb_daily_criteria WHERE id_daily_criteria = ? FOR UPDATE",
      [id]
    );

  const findLatestVersion = async (conn, id) =>
    (
      await conn.query(
        `SELECT version_no, hash FROM tb_daily_criteria_version
         WHERE id_daily_criteria = ? ORDER BY version_no DESC LIMIT 1`,
        [id]
      )
    )[0][0] || null;

  const insertVersion = (conn, id, versionNo, hash, snapshot, actor) =>
    conn.query(
      `INSERT INTO tb_daily_criteria_version
         (id_daily_criteria, version_no, hash, data, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, versionNo, hash, JSON.stringify(snapshot), actor, actor]
    );

  const findVersions = async (id) =>
    (
      await db.query(
        `SELECT v.id_version, v.version_no, v.data, v.created_at, v.created_by,
                COALESCE(nv.ten_nv, u.ten_nv) AS created_by_name
         FROM tb_daily_criteria_version v
         LEFT JOIN tb_user u ON u.user_type = 'CT' AND CONCAT('CT-', u.ma_nv) = v.created_by
         LEFT JOIN ${HR}.sync_nhan_vien nv ON nv.ma_nv = v.created_by
         WHERE v.id_daily_criteria = ?
         ORDER BY v.version_no DESC`,
        [id]
      )
    )[0];

  // Phiên bản dùng trong ngày `date` của mỗi tiêu chí: [{ id_daily_criteria, version_no, data }].
  // Tiêu chí tạo sau ngày đó thì không có.
  const findVersionsOn = async (date) =>
    (
      await db.query(
        `SELECT v.id_daily_criteria, v.version_no, v.data
         FROM tb_daily_criteria_version v
         JOIN (SELECT id_daily_criteria, MAX(version_no) AS version_no
               FROM tb_daily_criteria_version
               WHERE created_at < DATE_ADD(?, INTERVAL 1 DAY)
               GROUP BY id_daily_criteria) latest USING (id_daily_criteria, version_no)`,
        [date]
      )
    )[0];

  const setCriterionActive = (id, isActive, actor) =>
    db.query(
      "UPDATE tb_daily_criteria SET is_active = ?, updated_by = ? WHERE id_daily_criteria = ?",
      [isActive ? 1 : 0, actor, id]
    );

  // ---- điểm trừ theo hạng mục, mức thưởng ----
  // Hai bảng cùng cách lưu: các dòng cùng effective_from là một bộ mức đầy đủ, áp dụng từ ngày đó
  // tới khi có bộ mới hơn. Bộ bị thay / huỷ chỉ đánh dấu xoá, để còn xem lại ai đổi và đổi lúc nào.
  const createRateStore = (table, columns) => {
    const softDelete = (conn, date, actor) =>
      conn.query(
        `UPDATE ${table} SET deleted_at = NOW(), deleted_by = ?
         WHERE effective_from = ? AND deleted_at IS NULL`,
        [actor, date]
      );
    return {
      // Bộ đang dùng ngày `date` và các bộ sau đó: [{ effective_from, values }], cũ trước
      findFrom: async (date) => {
        const [rows] = await db.query(
          `SELECT ${day("effective_from")} AS effective_from, ${columns.join(", ")}
           FROM ${table}
           WHERE deleted_at IS NULL AND effective_from >= COALESCE(
             (SELECT MAX(effective_from) FROM ${table}
              WHERE deleted_at IS NULL AND effective_from <= ?), ?)
           ORDER BY effective_from, ${columns[0]} DESC`,
          [date, date]
        );
        const sets = [];
        rows.forEach(({ effective_from, ...row }) => {
          if (sets[sets.length - 1]?.effective_from !== effective_from) {
            sets.push({ effective_from, values: [] });
          }
          sets[sets.length - 1].values.push(
            Object.fromEntries(columns.map((column) => [column, Number(row[column])]))
          );
        });
        return sets;
      },
      replace: (date, values, actor) =>
        inTransaction(async (conn) => {
          // Khoá bảng cấu hình (vài dòng) để hai người lưu cùng lúc không ra hai bộ cùng ngày
          await conn.query(`SELECT 1 FROM ${table} FOR UPDATE`);
          await softDelete(conn, date, actor);
          await conn.query(
            `INSERT INTO ${table} (effective_from, ${columns.join(", ")}, created_by, updated_by)
             VALUES ?`,
            [values.map((row) => [date, ...columns.map((column) => row[column]), actor, actor])]
          );
        }),
      // → số dòng đã huỷ
      cancel: async (date, actor) => (await softDelete(db, date, actor))[0].affectedRows,
    };
  };
  const categoryPoints = createRateStore("tb_daily_category_point", [
    "id_category", "deduct_points",
  ]);
  const bonusBands = createRateStore("tb_daily_bonus_band", ["min_score", "amount"]);

  // ---- phiếu ----
  // Admin đã mở khoá SAU ngày chấm. Lần mở trong chính ngày chấm không tính: qua ngày là khoá lại.
  const unlockedLater = (sheet) => `EXISTS (
    SELECT 1 FROM tb_daily_sheet_unlock k
    WHERE k.id_sheet = ${sheet}.id_sheet
      AND k.created_at >= DATE_ADD(${sheet}.score_date, INTERVAL 1 DAY)) AS unlocked_later`;

  const SHEET_SELECT = `
    SELECT id_sheet, ${day("score_date")} AS score_date, id_bo_phan, id_phong_ban,
           ten_bo_phan, ten_phong_ban, criteria, bonus_bands, confirmed_at, confirmed_by,
           ${unlockedLater("tb_daily_sheet")}
    FROM tb_daily_sheet WHERE deleted_at IS NULL`;

  const findSheet = async (conn, date, idBoPhan) =>
    (
      await conn.query(`${SHEET_SELECT} AND score_date = ? AND id_bo_phan = ?`, [date, idBoPhan])
    )[0][0] || null;

  const findDaySheets = async (date) =>
    (await db.query(`${SHEET_SELECT} AND score_date = ?`, [date]))[0];

  // NLĐ của mọi phiếu trong ngày kèm số lỗi: [{ id_sheet, ma_nv, ten_nv, status, violations }]
  const findDayWorkers = async (date) =>
    (
      await db.query(
        `SELECT w.id_sheet, w.ma_nv, w.ten_nv, w.status, COUNT(v.id_violation) AS violations
         FROM tb_daily_sheet s
         JOIN tb_daily_sheet_worker w ON w.id_sheet = s.id_sheet
         LEFT JOIN tb_daily_violation v
           ON v.id_sheet = w.id_sheet AND v.ma_nv = w.ma_nv AND v.deleted_at IS NULL
         WHERE s.deleted_at IS NULL AND s.score_date = ?
         GROUP BY w.id_sheet, w.ma_nv, w.ten_nv, w.status`,
        [date]
      )
    )[0].map((row) => ({ ...row, violations: Number(row.violations) }));

  // ---- bảng điểm theo tháng ----
  // Phiếu đã xác nhận trong khoảng ngày, cũ trước. Lọc thêm (nếu có): idBoPhan = của một bộ phận,
  // maNv = có tên một NLĐ
  const findConfirmedSheets = async (from, to, { idBoPhan, maNv } = {}) =>
    (
      await db.query(
        `${SHEET_SELECT} AND confirmed_at IS NOT NULL AND score_date BETWEEN ? AND ?
           ${idBoPhan ? "AND id_bo_phan = ?" : ""}
           ${maNv ? "AND id_sheet IN (SELECT id_sheet FROM tb_daily_sheet_worker WHERE ma_nv = ?)" : ""}
         ORDER BY score_date`,
        [from, to, ...(idBoPhan ? [idBoPhan] : []), ...(maNv ? [maNv] : [])]
      )
    )[0];

  const findBySheets = async (sql, sheetIds) =>
    sheetIds.length ? (await db.query(sql, [sheetIds]))[0] : [];

  const countPresent = (sheetIds) =>
    findBySheets(
      `SELECT id_sheet, COUNT(*) AS present FROM tb_daily_sheet_worker
       WHERE status = 'present' AND id_sheet IN (?) GROUP BY id_sheet`,
      sheetIds
    );

  const findWorkersOfSheets = (sheetIds) =>
    findBySheets(
      `SELECT id_sheet, ma_nv, ten_nv, status, leave_label FROM tb_daily_sheet_worker
       WHERE id_sheet IN (?)`,
      sheetIds
    );

  const findFailures = (sheetIds) =>
    findBySheets(
      `SELECT id_sheet, ma_nv, id_daily_criteria FROM tb_daily_violation
       WHERE deleted_at IS NULL AND id_sheet IN (?)`,
      sheetIds
    );

  // ---- NLĐ phản hồi điểm ----
  // Phản hồi cho lần xác nhận hiện tại của phiếu, cũ trước: [{ id_sheet, ma_nv, agreed, reason, at }]
  const findResponses = (sheetIds) =>
    findBySheets(
      `SELECT r.id_sheet, r.ma_nv, r.agreed, r.reason,
              DATE_FORMAT(r.created_at, '%Y-%m-%d %H:%i:%s') AS at
       FROM tb_daily_score_response r
       JOIN tb_daily_sheet s ON s.id_sheet = r.id_sheet AND s.confirmed_at = r.confirmed_at
       WHERE r.deleted_at IS NULL AND r.id_sheet IN (?)
       ORDER BY r.id_response`,
      sheetIds
    );

  // → false nếu phiếu vừa bị mở khoá hoặc xác nhận lại, tức là điểm đã xem không còn đúng
  const insertResponse = async (sheet, { maNv, score, bonus, agreed, reason }) =>
    (
      await db.query(
        `INSERT INTO tb_daily_score_response
           (id_sheet, ma_nv, confirmed_at, score, bonus, agreed, reason, created_by, updated_by)
         SELECT id_sheet, ?, confirmed_at, ?, ?, ?, ?, ?, ? FROM tb_daily_sheet
         WHERE id_sheet = ? AND confirmed_at = ?`,
        [
          maNv, score, bonus, agreed ? 1 : 0, reason, maNv, maNv,
          sheet.id_sheet, sheet.confirmed_at,
        ]
      )
    )[0].affectedRows > 0;

  // Hai người mở cùng lúc: người sau dùng lại phiếu của người trước
  const ensureSheet = async (conn, sheet, actor) => {
    const [result] = await conn.query(
      `INSERT INTO tb_daily_sheet
         (score_date, id_bo_phan, id_phong_ban, ten_bo_phan, ten_phong_ban, criteria,
          bonus_bands, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE id_sheet = LAST_INSERT_ID(id_sheet)`,
      [
        sheet.score_date, sheet.id_bo_phan, sheet.id_phong_ban, sheet.ten_bo_phan,
        sheet.ten_phong_ban, JSON.stringify(sheet.criteria),
        JSON.stringify(sheet.bonus_bands), actor, actor,
      ]
    );
    return result.insertId;
  };

  const confirmSheet = (conn, idSheet, actor) =>
    conn.query(
      `UPDATE tb_daily_sheet SET confirmed_at = NOW(), confirmed_by = ?, updated_by = ?
       WHERE id_sheet = ?`,
      [actor, actor, idSheet]
    );

  // Bỏ xác nhận, ghi lại ai mở khoá và lần xác nhận bị huỷ. → false nếu phiếu không còn khoá
  const unlockSheet = (idSheet, actor) =>
    inTransaction(async (conn) => {
      await lockSheet(conn, idSheet);
      const [log] = await conn.query(
        `INSERT INTO tb_daily_sheet_unlock
           (id_sheet, confirmed_at, confirmed_by, created_by, updated_by)
         SELECT id_sheet, confirmed_at, confirmed_by, ?, ? FROM tb_daily_sheet
         WHERE id_sheet = ? AND confirmed_at IS NOT NULL`,
        [actor, actor, idSheet]
      );
      if (!log.affectedRows) return false;
      await conn.query(
        `UPDATE tb_daily_sheet SET confirmed_at = NULL, confirmed_by = NULL, updated_by = ?
         WHERE id_sheet = ?`,
        [actor, idSheet]
      );
      return true;
    });

  // Mở khoá phiếu ngày cũ chưa xác nhận: chỉ ghi lại ai mở
  const logUnlock = (conn, idSheet, actor) =>
    conn.query(
      "INSERT INTO tb_daily_sheet_unlock (id_sheet, created_by, updated_by) VALUES (?, ?, ?)",
      [idSheet, actor, actor]
    );

  // Lần mở khoá gần nhất: { at, by, by_name } | null
  const findLastUnlock = async (idSheet) =>
    (
      await db.query(
        `SELECT k.created_at AS at, k.created_by AS \`by\`,
                COALESCE(nv.ten_nv, u.ten_nv) AS by_name
         FROM tb_daily_sheet_unlock k
         LEFT JOIN tb_user u ON u.user_type = 'CT' AND CONCAT('CT-', u.ma_nv) = k.created_by
         LEFT JOIN ${HR}.sync_nhan_vien nv ON nv.ma_nv = k.created_by
         WHERE k.id_sheet = ? ORDER BY k.id_unlock DESC LIMIT 1`,
        [idSheet]
      )
    )[0][0] || null;

  // Khoá phiếu để các thao tác ghi trên cùng một phiếu chạy lần lượt
  const lockSheet = (conn, idSheet) =>
    conn.query("SELECT id_sheet FROM tb_daily_sheet WHERE id_sheet = ? FOR UPDATE", [idSheet]);

  const findSheetWorkers = async (conn, idSheet) =>
    (
      await conn.query(
        `SELECT ma_nv, ten_nv, status, leave_label
         FROM tb_daily_sheet_worker WHERE id_sheet = ? ORDER BY ma_nv`,
        [idSheet]
      )
    )[0];

  const replaceSheetWorkers = async (conn, idSheet, workers, actor) => {
    await conn.query("DELETE FROM tb_daily_sheet_worker WHERE id_sheet = ?", [idSheet]);
    if (!workers.length) return;
    await conn.query(
      `INSERT INTO tb_daily_sheet_worker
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
           s.id_phong_ban, s.ten_bo_phan, s.ten_phong_ban, s.criteria, s.confirmed_at, w.ten_nv,
           ${unlockedLater("s")}
    FROM tb_daily_violation v
    JOIN tb_daily_sheet s ON s.id_sheet = v.id_sheet AND s.deleted_at IS NULL
    LEFT JOIN tb_daily_sheet_worker w ON w.id_sheet = v.id_sheet AND w.ma_nv = v.ma_nv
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
      `INSERT INTO tb_daily_violation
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

  // → false nếu phiếu vừa được xác nhận (đã khoá)
  const deleteViolation = async (id, actor) =>
    inTransaction(async (conn) => {
      const [[sheet]] = await conn.query(
        `SELECT s.confirmed_at FROM tb_daily_sheet s
         JOIN tb_daily_violation v ON v.id_sheet = s.id_sheet
         WHERE v.id_violation = ? FOR UPDATE`,
        [id]
      );
      if (sheet.confirmed_at) return false;
      await conn.query(
        "UPDATE tb_daily_image SET deleted_at = NOW(), deleted_by = ? WHERE id_violation = ? AND deleted_at IS NULL",
        [actor, id]
      );
      await conn.query(
        "UPDATE tb_daily_violation SET deleted_at = NOW(), deleted_by = ? WHERE id_violation = ?",
        [actor, id]
      );
      return true;
    });

  // ---- ảnh ----
  const findImages = async (violationIds) => {
    if (!violationIds.length) return [];
    return (
      await db.query(
        `SELECT id_image, id_violation, kind, file_id FROM tb_daily_image
         WHERE deleted_at IS NULL AND id_violation IN (?) ORDER BY id_image`,
        [violationIds]
      )
    )[0];
  };

  const findImage = async (id) =>
    (
      await db.query(
        `SELECT id_image, id_violation, kind, file_id FROM tb_daily_image
         WHERE deleted_at IS NULL AND id_image = ?`,
        [id]
      )
    )[0][0] || null;

  const insertImages = (idViolation, kind, fileIds, actor) =>
    db.query(
      "INSERT INTO tb_daily_image (id_violation, kind, file_id, created_by, updated_by) VALUES ?",
      [fileIds.map((fileId) => [idViolation, kind, fileId, actor, actor])]
    );

  const deleteImage = (id, actor) =>
    db.query(
      "UPDATE tb_daily_image SET deleted_at = NOW(), deleted_by = ? WHERE id_image = ?",
      [actor, id]
    );

  // Đã khắc phục = còn ít nhất một ảnh khắc phục
  const refreshRemediated = (idViolation, actor) =>
    db.query(
      `UPDATE tb_daily_violation v
       SET v.remediated_by = IF(EXISTS (SELECT 1 FROM tb_daily_image i
             WHERE i.id_violation = v.id_violation AND i.kind = 'after' AND i.deleted_at IS NULL), ?, NULL),
           v.remediated_at = IF(v.remediated_by IS NULL, NULL, COALESCE(v.remediated_at, NOW())),
           v.updated_by = ?
       WHERE v.id_violation = ?`,
      [actor, actor, idViolation]
    );

  return {
    db,
    inTransaction,
    findSourceIds,
    findWorkers,
    findQuit,
    findHoliday,
    findCriteria,
    findCriterion,
    codenameTaken,
    insertCriterion,
    updateCriterion,
    lockCriterion,
    findLatestVersion,
    insertVersion,
    findVersions,
    findVersionsOn,
    setCriterionActive,
    categoryPoints,
    bonusBands,
    findSheet,
    findDaySheets,
    findDayWorkers,
    findConfirmedSheets,
    countPresent,
    findWorkersOfSheets,
    findFailures,
    findResponses,
    insertResponse,
    ensureSheet,
    confirmSheet,
    unlockSheet,
    logUnlock,
    findLastUnlock,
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
