// backend/src/modules/daily/daily.repository.js
// Chỉ chứa SQL. Ghi vào các bảng tb_daily_*; các DB nhân sự CHỈ ĐỌC.
const { STILL_WORKING } = require("../auth/auth.repository");
const createChecklistRepository = require("./daily.checklist.repository");
const { AUDIT_DEDUCTS_LEADERS } = require("./daily.answers");

const HR = "sync_data_hi_time_sheet";
// Quản đốc X1, X2, X3, X4, Cắt trong pm_phan_quyen_cong_luong_chuc_danh của Tiện ích nội bộ
const FOREMAN_TITLES = [3, 4, 5, 6, 14];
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

  // Mã NV các quản đốc, theo phân quyền Công/Lương của Tiện ích nội bộ
  const findForemen = async () =>
    (
      await db.query(
        `SELECT DISTINCT TRIM(ma_nv) AS ma_nv FROM pm_xac_nhan_cong.pm_phan_quyen_cong_luong
         WHERE id_chuc_danh IN (?)`,
        [FOREMAN_TITLES]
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

  // ---- mức thưởng ----
  // Các dòng cùng effective_from là một bộ mức đầy đủ, áp dụng từ ngày đó tới khi có bộ mới hơn.
  // Bộ bị thay / huỷ chỉ đánh dấu xoá, để còn xem lại ai đổi và đổi lúc nào.
  const removeBonusBands = (conn, date, actor) =>
    conn.query(
      `UPDATE tb_daily_bonus_band SET deleted_at = NOW(), deleted_by = ?
       WHERE effective_from = ? AND deleted_at IS NULL`,
      [actor, date]
    );
  const bonusBands = {
    // Bộ đang dùng ngày `date` và các bộ sau đó: [{ effective_from, values }], cũ trước
    findFrom: async (date) => {
      const [rows] = await db.query(
        `SELECT ${day("effective_from")} AS effective_from, min_score, amount
         FROM tb_daily_bonus_band
         WHERE deleted_at IS NULL AND effective_from >= COALESCE(
           (SELECT MAX(effective_from) FROM tb_daily_bonus_band
            WHERE deleted_at IS NULL AND effective_from <= ?), ?)
         ORDER BY effective_from, min_score DESC`,
        [date, date]
      );
      const sets = [];
      rows.forEach(({ effective_from, min_score, amount }) => {
        if (sets[sets.length - 1]?.effective_from !== effective_from) {
          sets.push({ effective_from, values: [] });
        }
        sets[sets.length - 1].values.push({
          min_score: Number(min_score),
          amount: Number(amount),
        });
      });
      return sets;
    },
    replace: (date, bands, actor) =>
      inTransaction(async (conn) => {
        // Khoá bảng cấu hình (vài dòng) để hai người lưu cùng lúc không ra hai bộ cùng ngày
        await conn.query("SELECT 1 FROM tb_daily_bonus_band FOR UPDATE");
        await removeBonusBands(conn, date, actor);
        await conn.query(
          `INSERT INTO tb_daily_bonus_band
             (effective_from, min_score, amount, created_by, updated_by) VALUES ?`,
          [bands.map((band) => [date, band.min_score, band.amount, actor, actor])]
        );
      }),
    // → số dòng đã huỷ
    cancel: async (date, actor) => (await removeBonusBands(db, date, actor))[0].affectedRows,
  };

  // ---- phiếu ----
  // Admin đã mở khoá SAU ngày chấm. Lần mở trong chính ngày chấm không tính: qua ngày là khoá lại.
  const unlockedLater = (sheet) => `EXISTS (
    SELECT 1 FROM tb_daily_sheet_unlock k
    WHERE k.id_sheet = ${sheet}.id_sheet
      AND k.created_at >= DATE_ADD(${sheet}.score_date, INTERVAL 1 DAY)) AS unlocked_later`;

  // Huỷ ngày chấm có thể làm phiếu hết tiêu chí: coi như chưa mở phiếu, ensureSheet sẽ dùng lại
  const SHEET_SELECT = `
    SELECT id_sheet, ${day("score_date")} AS score_date, id_bo_phan, id_phong_ban,
           ten_bo_phan, ten_phong_ban, criteria, bonus_bands, confirmed_at, confirmed_by,
           self_confirmed_at, self_confirmed_by, audit_confirmed_at, audit_confirmed_by,
           ${unlockedLater("tb_daily_sheet")}
    FROM tb_daily_sheet WHERE deleted_at IS NULL AND JSON_LENGTH(criteria) > 0`;

  const findSheet = async (conn, date, idBoPhan) =>
    (
      await conn.query(`${SHEET_SELECT} AND score_date = ? AND id_bo_phan = ?`, [date, idBoPhan])
    )[0][0] || null;

  const findDaySheets = async (date) =>
    (await db.query(`${SHEET_SELECT} AND score_date = ?`, [date]))[0];

  // Như findDaySheets, của một số phòng ban, và khoá lại để sửa tiêu chí của phiếu
  const lockDaySheets = async (conn, date, phongBanIds) =>
    (
      await conn.query(`${SHEET_SELECT} AND score_date = ? AND id_phong_ban IN (?) FOR UPDATE`, [
        date, phongBanIds,
      ])
    )[0];

  const updateSheetCriteria = (conn, idSheet, criteria, actor) =>
    conn.query("UPDATE tb_daily_sheet SET criteria = ?, updated_by = ? WHERE id_sheet = ?", [
      JSON.stringify(criteria), actor, idSheet,
    ]);

  // NLĐ của mọi phiếu trong ngày kèm số lỗi:
  // [{ id_sheet, ma_nv, ten_nv, role, home_bo_phan, status, violations }]
  const findDayWorkers = async (date) =>
    (
      await db.query(
        `SELECT w.id_sheet, w.ma_nv, w.ten_nv, w.role, w.home_bo_phan, w.status,
                COUNT(v.id_violation) AS violations
         FROM tb_daily_sheet s
         JOIN tb_daily_sheet_worker w ON w.id_sheet = s.id_sheet
         LEFT JOIN tb_daily_violation v
           ON v.id_sheet = w.id_sheet AND v.ma_nv = w.ma_nv AND v.deleted_at IS NULL
         WHERE s.deleted_at IS NULL AND s.score_date = ?
         GROUP BY w.id_sheet, w.ma_nv, w.ten_nv, w.role, w.home_bo_phan, w.status`,
        [date]
      )
    )[0].map((row) => ({ ...row, violations: Number(row.violations) }));

  // Ai đã được tính điểm ở phiếu nào trong ngày: phiếu đã xác nhận, hoặc đã có lỗi trong phiếu.
  // Người chuyển bộ phận giữa ngày thì giữ ở phiếu đó, không vào thêm phiếu khác.
  // → [{ ma_nv, id_bo_phan, ten_bo_phan, confirmed }]
  const findHeldWorkers = async (date, conn = db) =>
    (
      await conn.query(
        `SELECT w.ma_nv, s.id_bo_phan, s.ten_bo_phan, s.confirmed_at IS NOT NULL AS confirmed
         FROM tb_daily_sheet s
         JOIN tb_daily_sheet_worker w ON w.id_sheet = s.id_sheet AND w.status = 'present'
         WHERE s.deleted_at IS NULL AND s.score_date = ?
           AND (s.confirmed_at IS NOT NULL OR EXISTS (
             SELECT 1 FROM tb_daily_violation v
             WHERE v.id_sheet = w.id_sheet AND v.ma_nv = w.ma_nv AND v.deleted_at IS NULL))`,
        [date]
      )
    )[0];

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
      `SELECT id_sheet, ma_nv, ten_nv, role, status, leave_label FROM tb_daily_sheet_worker
       WHERE id_sheet IN (?)`,
      sheetIds
    );

  // Câu gửi sang Tiện ích đang cấu hình của các tiêu chí, kể cả tiêu chí đã bỏ khỏi checklist:
  // [{ id_daily_criteria, fail_text, items, item_fail_texts }]
  const findFailTexts = async (criteriaIds) =>
    criteriaIds.length
      ? (
          await db.query(
            `SELECT id_daily_criteria, fail_text, items, item_fail_texts FROM tb_daily_criteria
             WHERE (fail_text IS NOT NULL OR item_fail_texts IS NOT NULL)
               AND id_daily_criteria IN (?)`,
            [criteriaIds]
          )
        )[0]
      : [];

  // Lỗi đã ghi; thêm tiêu chí kiểm soát viên chấm Không tính cho tổ trưởng có mặt nếu có dùng
  // AUDIT_DEDUCTS_LEADERS (daily.answers.js)
  const findFailures = async (sheetIds) =>
    (
      await Promise.all([
        findBySheets(
          `SELECT id_sheet, ma_nv, id_daily_criteria, failed_items FROM tb_daily_violation
           WHERE deleted_at IS NULL AND id_sheet IN (?)`,
          sheetIds
        ),
        AUDIT_DEDUCTS_LEADERS ? findBySheets(
          `SELECT a.id_sheet, w.ma_nv, a.id_daily_criteria, NULL AS failed_items
           FROM tb_daily_answer a
           JOIN tb_daily_sheet_worker w
             ON w.id_sheet = a.id_sheet AND w.role = 'to_truong' AND w.status = 'present'
           WHERE a.deleted_at IS NULL AND a.side = 'audit' AND a.is_yes = 0 AND a.id_sheet IN (?)
             AND NOT EXISTS (
               SELECT 1 FROM tb_daily_violation v
               WHERE v.id_sheet = a.id_sheet AND v.ma_nv = w.ma_nv
                 AND v.id_daily_criteria = a.id_daily_criteria AND v.deleted_at IS NULL)`,
          sheetIds
        ) : [],
      ])
    ).flat();

  // ---- trả lời Có / Không ----
  // → [{ id_daily_criteria, side, is_yes }]
  const findAnswers = async (conn, idSheet) =>
    (
      await conn.query(
        `SELECT id_daily_criteria, side, is_yes FROM tb_daily_answer
         WHERE id_sheet = ? AND deleted_at IS NULL`,
        [idSheet]
      )
    )[0];

  // answers: [{ idCriteria, isYes }]
  const saveAnswers = (conn, idSheet, side, answers, actor) =>
    conn.query(
      `INSERT INTO tb_daily_answer
         (id_sheet, id_daily_criteria, side, is_yes, created_by, updated_by) VALUES ?
       ON DUPLICATE KEY UPDATE is_yes = VALUES(is_yes), updated_by = VALUES(updated_by),
         deleted_at = NULL, deleted_by = NULL`,
      [
        answers.map(({ idCriteria, isYes }) => [
          idSheet, idCriteria, side, isYes ? 1 : 0, actor, actor,
        ]),
      ]
    );

  const removeAnswers = (conn, idSheet, criteriaIds, actor) =>
    conn.query(
      `UPDATE tb_daily_answer SET deleted_at = NOW(), deleted_by = ?
       WHERE id_sheet = ? AND id_daily_criteria IN (?) AND deleted_at IS NULL`,
      [actor, idSheet, criteriaIds]
    );

  // Vừa bỏ một lỗi: Không phải có ít nhất một người (unpickedAnswers ở daily.answers.js), nên
  // - phiếu chưa khoá: câu Không của người phụ trách mà không còn ai không đạt thì về chưa trả lời; câu
  //   Không của kiểm soát viên mà không còn lỗi nào họ ghi thì bỏ, trở lại câu trả lời của người phụ trách
  // - phiếu đã khoá (đang xem xét lại): không trả lời lại được, nên không còn ai không đạt thì thành Có
  // boPhanIds: bộ phận của người bị ghi và bộ phận nơi ghi
  const refreshNoAnswers = async (conn, { scoreDate, boPhanIds, idCriteria }, actor) => {
    const update = (set, isLocked, violationFilter) =>
      conn.query(
        `UPDATE tb_daily_answer a JOIN tb_daily_sheet s ON s.id_sheet = a.id_sheet
         SET ${set}
         WHERE s.deleted_at IS NULL AND s.score_date = ? AND s.id_bo_phan IN (?)
           AND COALESCE(s.confirmed_at, IF(a.side = 'audit', s.audit_confirmed_at, s.self_confirmed_at))
             IS ${isLocked ? "NOT NULL" : "NULL"}
           AND a.deleted_at IS NULL AND a.is_yes = 0 AND a.id_daily_criteria = ?
           AND NOT EXISTS (
             SELECT 1 FROM tb_daily_violation v
             JOIN tb_daily_sheet vs ON vs.id_sheet = v.id_sheet AND vs.deleted_at IS NULL
             WHERE v.deleted_at IS NULL AND v.id_daily_criteria = a.id_daily_criteria
               AND vs.score_date = s.score_date ${violationFilter}
               AND (vs.id_sheet = s.id_sheet OR v.from_bo_phan = s.id_bo_phan))`,
        [actor, scoreDate, boPhanIds, idCriteria]
      );
    await update(
      "a.deleted_at = NOW(), a.deleted_by = ?", false, "AND (a.side = 'self' OR v.side = 'audit')"
    );
    await update("a.is_yes = 1, a.updated_by = ?", true, "");
  };

  // ---- NLĐ phản hồi điểm ----
  // Phản hồi mới nhất của một người ở một phiếu
  const LATEST_RESPONSE = (idSheet, maNv) => `(
    SELECT MAX(x.id_response) FROM tb_daily_score_response x
    WHERE x.id_sheet = ${idSheet} AND x.ma_nv = ${maNv} AND x.deleted_at IS NULL)`;

  // Các lượt không đồng ý chưa xem xét xong, hoặc xong mà chưa báo được sang Tiện ích (daily.review.js)
  const findReviews = async (conn, idSheet) =>
    (
      await conn.query(
        `SELECT r.id_response, r.ma_nv, r.reason, r.self_reviewed_at, r.audit_reviewed_at,
                r.reviewed_at, DATE_FORMAT(r.created_at, '%Y-%m-%d %H:%i:%s') AS at
         FROM tb_daily_score_response r
         WHERE r.id_sheet = ? AND r.agreed = 0 AND r.sent_at IS NULL
           AND r.id_response = ${LATEST_RESPONSE("r.id_sheet", "r.ma_nv")}
         ORDER BY r.id_response`,
        [idSheet]
      )
    )[0];

  const closeReview = (conn, idResponse, side, isDone, actor) =>
    conn.query(
      `UPDATE tb_daily_score_response
       SET ${side}_reviewed_at = NOW(), ${side}_reviewed_by = ?, updated_by = ?
           ${isDone ? ", reviewed_at = NOW()" : ""}
       WHERE id_response = ?`,
      [actor, actor, idResponse]
    );

  // error: null = Tiện ích đã nhận
  const markReviewSent = (idResponse, error) =>
    db.query(
      `UPDATE tb_daily_score_response SET sent_at = ${error === null ? "NOW()" : "NULL"}, send_error = ?
       WHERE id_response = ?`,
      [error, idResponse]
    );

  // Phản hồi cho lần xác nhận hiện tại của phiếu, cũ trước:
  // [{ id_sheet, ma_nv, agreed, reason, at, reviewed_at }]
  // Phiếu mở khoá rồi xác nhận lại: lần không đồng ý mới nhất vẫn tính nếu còn đang xem xét, hoặc
  // xem xét xong sau lần xác nhận lại đó, để Tiện ích và phiếu (findReviews) hiện giống nhau
  const findResponses = (sheetIds) =>
    findBySheets(
      `SELECT r.id_sheet, r.ma_nv, r.agreed, r.reason,
              DATE_FORMAT(r.created_at, '%Y-%m-%d %H:%i:%s') AS at,
              DATE_FORMAT(r.reviewed_at, '%Y-%m-%d %H:%i:%s') AS reviewed_at
       FROM tb_daily_score_response r
       JOIN tb_daily_sheet s ON s.id_sheet = r.id_sheet AND s.confirmed_at IS NOT NULL
       WHERE r.deleted_at IS NULL AND r.id_sheet IN (?)
         AND (r.confirmed_at = s.confirmed_at
           OR (r.agreed = 0 AND (r.reviewed_at IS NULL OR r.reviewed_at >= s.confirmed_at)
             AND r.id_response = ${LATEST_RESPONSE("r.id_sheet", "r.ma_nv")}))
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

  // Hai người mở cùng lúc: người sau dùng lại phiếu của người trước. Phiếu đã hết tiêu chí thì chốt
  // lại từ đầu (criteria phải gán sau cùng vì các cột trước còn xét giá trị cũ của nó).
  const ensureSheet = async (conn, sheet, actor) => {
    const [result] = await conn.query(
      `INSERT INTO tb_daily_sheet
         (score_date, id_bo_phan, id_phong_ban, ten_bo_phan, ten_phong_ban, criteria,
          bonus_bands, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE id_sheet = LAST_INSERT_ID(id_sheet),
         bonus_bands = IF(JSON_LENGTH(criteria) = 0, VALUES(bonus_bands), bonus_bands),
         criteria = IF(JSON_LENGTH(criteria) = 0, VALUES(criteria), criteria)`,
      [
        sheet.score_date, sheet.id_bo_phan, sheet.id_phong_ban, sheet.ten_bo_phan,
        sheet.ten_phong_ban, JSON.stringify(sheet.criteria),
        JSON.stringify(sheet.bonus_bands), actor, actor,
      ]
    );
    // Bảng phiếu bị xoá trắng bằng tay thì mã phiếu chạy lại từ đầu: bỏ câu trả lời còn sót của phiếu
    // cũ trùng mã (có trước khi phiếu này được tạo)
    await conn.query(
      `UPDATE tb_daily_answer a JOIN tb_daily_sheet s ON s.id_sheet = a.id_sheet
       SET a.deleted_at = NOW(), a.deleted_by = ?
       WHERE a.id_sheet = ? AND a.deleted_at IS NULL AND a.updated_at < s.created_at`,
      [actor, result.insertId]
    );
    return result.insertId;
  };

  // Khoá phần của một bên (self | audit). isLast: không còn bên nào phải khoá nên chốt điểm luôn
  const confirmSheet = (conn, idSheet, side, isLast, actor) =>
    conn.query(
      `UPDATE tb_daily_sheet
       SET ${side}_confirmed_at = NOW(), ${side}_confirmed_by = ?, updated_by = ?
           ${isLast ? ", confirmed_at = NOW(), confirmed_by = ?" : ""}
       WHERE id_sheet = ?`,
      [actor, actor, ...(isLast ? [actor] : []), idSheet]
    );

  // Bỏ khoá của một bên, hoặc cả hai (side = null): điểm không còn được chốt. Ghi lại ai mở khoá và lần
  // khoá bị huỷ. → false nếu phần đó không còn khoá
  const unlockSheet = (idSheet, side, actor) =>
    inTransaction(async (conn) => {
      await lockSheet(conn, idSheet);
      const lockedAt = side
        ? `COALESCE(${side}_confirmed_at, confirmed_at)`
        : "COALESCE(confirmed_at, self_confirmed_at, audit_confirmed_at)";
      const [log] = await conn.query(
        `INSERT INTO tb_daily_sheet_unlock
           (id_sheet, side, confirmed_at, confirmed_by, created_by, updated_by)
         SELECT id_sheet, ?, ${lockedAt}, ${lockedAt.replaceAll("_at", "_by")}, ?, ?
         FROM tb_daily_sheet WHERE id_sheet = ? AND ${lockedAt} IS NOT NULL`,
        [side, actor, actor, idSheet]
      );
      if (!log.affectedRows) return false;
      await conn.query(
        `UPDATE tb_daily_sheet
         SET confirmed_at = NULL, confirmed_by = NULL, updated_by = ?
             ${(side ? [side] : ["self", "audit"])
               .map((s) => `, ${s}_confirmed_at = NULL, ${s}_confirmed_by = NULL`)
               .join("")}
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
        `SELECT w.ma_nv, w.ten_nv, w.role, w.status, w.leave_label, w.home_bo_phan,
                TRIM(hb.ten_bo_phan) AS home_ten_bo_phan
         FROM tb_daily_sheet_worker w
         LEFT JOIN ${HR}.sync_bo_phan hb ON hb.id = w.home_bo_phan
         WHERE w.id_sheet = ? ORDER BY w.ma_nv`,
        [idSheet]
      )
    )[0];

  const replaceSheetWorkers = async (conn, idSheet, workers, actor) => {
    await conn.query("DELETE FROM tb_daily_sheet_worker WHERE id_sheet = ?", [idSheet]);
    if (!workers.length) return;
    await conn.query(
      `INSERT INTO tb_daily_sheet_worker
         (id_sheet, ma_nv, ten_nv, role, home_bo_phan, status, leave_label, created_by, updated_by)
       VALUES ?`,
      [
        workers.map((w) => [
          idSheet, w.ma_nv, w.ten_nv, w.role ?? null, w.home_bo_phan ?? null, w.status,
          w.leave_label, actor, actor,
        ]),
      ]
    );
  };

  // ---- lỗi không đạt ----
  const VIOLATION_SELECT = `
    SELECT v.id_violation, v.id_sheet, v.ma_nv, v.id_daily_criteria, v.failed_items, v.note, v.remediated_at,
           v.remediated_by, v.created_at, ${day("s.score_date")} AS score_date, s.id_bo_phan,
           s.id_phong_ban, s.ten_bo_phan, s.ten_phong_ban, s.criteria, s.confirmed_at,
           s.self_confirmed_at, s.audit_confirmed_at, w.ten_nv, w.role,
           w.home_bo_phan, TRIM(hb.ten_bo_phan) AS home_ten_bo_phan,
           rv.id_response AS id_review, rv.self_reviewed_at, rv.audit_reviewed_at, rv.reviewed_at,
           v.from_bo_phan, v.side, fb.id_phong_ban AS from_phong_ban, TRIM(fb.ten_bo_phan) AS from_ten_bo_phan,
           COALESCE(cn.ten_nv, cu.ten_nv) AS created_by_name,
           ${unlockedLater("s")}
    FROM tb_daily_violation v
    JOIN tb_daily_sheet s ON s.id_sheet = v.id_sheet AND s.deleted_at IS NULL
    LEFT JOIN tb_daily_sheet_worker w ON w.id_sheet = v.id_sheet AND w.ma_nv = v.ma_nv
    LEFT JOIN ${HR}.sync_bo_phan fb ON fb.id = v.from_bo_phan
    LEFT JOIN ${HR}.sync_bo_phan hb ON hb.id = w.home_bo_phan
    LEFT JOIN tb_daily_score_response rv
      ON rv.agreed = 0 AND rv.id_response = ${LATEST_RESPONSE("v.id_sheet", "v.ma_nv")}
    LEFT JOIN ${HR}.sync_nhan_vien cn ON cn.ma_nv = v.created_by
    LEFT JOIN tb_user cu ON cu.user_type = 'CT' AND CONCAT('CT-', cu.ma_nv) = v.created_by
    WHERE v.deleted_at IS NULL`;

  const findSheetViolations = async (conn, idSheet) =>
    (await conn.query(`${VIOLATION_SELECT} AND v.id_sheet = ?`, [idSheet]))[0];

  // Lỗi ghi từ một bộ phận cho người của bộ phận khác, nằm trong phiếu của các bộ phận đó
  const findOutsideViolations = async (idBoPhan, date) =>
    (
      await db.query(
        `${VIOLATION_SELECT} AND v.from_bo_phan = ? AND s.id_bo_phan <> ? AND s.score_date = ?
         ORDER BY v.id_violation`,
        [idBoPhan, idBoPhan, date]
      )
    )[0];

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
  // fromBoPhan: bộ phận nơi ghi lỗi nếu khác bộ phận của phiếu; side: bên ghi lỗi (daily.answers.js).
  // Sửa lỗi đang có thì giữ nguyên cả hai
  const saveViolation = async (
    conn,
    { idSheet, maNv, idCriteria, failedItems, note, fromBoPhan = null, side = null },
    actor
  ) => {
    const [result] = await conn.query(
      `INSERT INTO tb_daily_violation
         (id_sheet, ma_nv, id_daily_criteria, failed_items, note, from_bo_phan, side,
          created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         id_violation = LAST_INSERT_ID(id_violation), failed_items = VALUES(failed_items),
         note = VALUES(note),
         from_bo_phan = IF(deleted_at IS NULL, from_bo_phan, VALUES(from_bo_phan)),
         side = IF(deleted_at IS NULL, side, VALUES(side)),
         created_at = IF(deleted_at IS NULL, created_at, NOW()),
         created_by = IF(deleted_at IS NULL, created_by, VALUES(created_by)),
         remediated_at = IF(deleted_at IS NULL, remediated_at, NULL),
         remediated_by = IF(deleted_at IS NULL, remediated_by, NULL),
         updated_by = VALUES(updated_by), deleted_at = NULL, deleted_by = NULL`,
      [
        idSheet, maNv, idCriteria, failedItems && JSON.stringify(failedItems), note, fromBoPhan,
        side, actor, actor,
      ]
    );
    return result.insertId;
  };

  // isLocked(phiếu): người bỏ lỗi còn sửa được phiếu không. → false nếu phiếu vừa bị khoá
  const deleteViolation = async (id, isLocked, actor) =>
    inTransaction(async (conn) => {
      const [[sheet]] = await conn.query(
        `SELECT s.confirmed_at, s.self_confirmed_at, s.audit_confirmed_at, s.id_bo_phan,
                ${day("s.score_date")} AS score_date, v.from_bo_phan, v.id_daily_criteria
         FROM tb_daily_sheet s
         JOIN tb_daily_violation v ON v.id_sheet = s.id_sheet
         WHERE v.id_violation = ? FOR UPDATE`,
        [id]
      );
      if (isLocked(sheet)) return false;
      await conn.query(
        "UPDATE tb_daily_image SET deleted_at = NOW(), deleted_by = ? WHERE id_violation = ? AND deleted_at IS NULL",
        [actor, id]
      );
      await conn.query(
        "UPDATE tb_daily_violation SET deleted_at = NOW(), deleted_by = ? WHERE id_violation = ?",
        [actor, id]
      );
      await refreshNoAnswers(
        conn,
        {
          scoreDate: sheet.score_date,
          boPhanIds: [sheet.id_bo_phan, sheet.from_bo_phan].filter(Boolean),
          idCriteria: sheet.id_daily_criteria,
        },
        actor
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
    findForemen,
    findHoliday,
    checklists: createChecklistRepository({ db, inTransaction }),
    bonusBands,
    findSheet,
    findDaySheets,
    lockDaySheets,
    updateSheetCriteria,
    findDayWorkers,
    findHeldWorkers,
    findConfirmedSheets,
    countPresent,
    findWorkersOfSheets,
    findFailTexts,
    findFailures,
    findAnswers,
    saveAnswers,
    removeAnswers,
    findResponses,
    findReviews,
    closeReview,
    markReviewSent,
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
    findOutsideViolations,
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
