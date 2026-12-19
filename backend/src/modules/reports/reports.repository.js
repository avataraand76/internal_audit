// backend/src/modules/reports/reports.repository.js
// Chỉ chứa SQL. GIAI ĐOẠN 3 (BẢNG TEST): báo cáo đọc bản chốt theo đợt
// (tb_phase_department_test, tb_phase_criteria_test, tb_phase_department_criteria_test)
// và kết quả chấm tb_phase_details_test. Không đọc bảng tiêu chí / bộ phận hiện tại,
// nên sửa tiêu chí hay Hi-TimeSheet đổi tên không làm đổi báo cáo các đợt cũ.

const createReportsRepository = (pool) => {
  const db = pool.promise();

  const findPhasesInMonth = async (month, year) =>
    (
      await db.query(
        `SELECT id_phase, name_phase FROM tb_phase_test
         WHERE MONTH(date_recorded) = ? AND YEAR(date_recorded) = ?
         ORDER BY date_recorded ASC, id_phase ASC`,
        [month, year]
      )
    )[0];

  const findPhaseDepartments = async (phaseIds) =>
    (
      await db.query(
        `SELECT id_phase, id_department, id_phong_ban, name_department, name_phong_ban,
                name_company, is_inactive
         FROM tb_phase_department_test WHERE id_phase IN (?)`,
        [phaseIds]
      )
    )[0];

  // Tiêu chí áp dụng theo (đợt, bộ phận), nội dung lấy từ bản chốt
  const findApplicable = async (phaseIds) =>
    (
      await db.query(
        `SELECT pdc.id_phase, pdc.id_department, pc.id_criteria, pc.id_category,
                pc.failing_point_type, pc.red_star
         FROM tb_phase_department_criteria_test pdc
         JOIN tb_phase_criteria_test pc
           ON pc.id_phase = pdc.id_phase AND pc.id_criteria = pdc.id_criteria
         WHERE pdc.id_phase IN (?)`,
        [phaseIds]
      )
    )[0];

  const findFailed = async (phaseIds) =>
    (
      await db.query(
        `SELECT d.id_phase, d.id_department, d.id_criteria, pc.id_category, cat.name_category,
                pc.failing_point_type
         FROM tb_phase_details_test d
         LEFT JOIN tb_phase_criteria_test pc
           ON pc.id_phase = d.id_phase AND pc.id_criteria = d.id_criteria
         LEFT JOIN tb_category cat ON cat.id_category = pc.id_category
         WHERE d.id_phase IN (?) AND d.is_fail = 1`,
        [phaseIds]
      )
    )[0];

  const findStoredPoints = async (phaseIds) =>
    (
      await db.query(
        "SELECT id_phase, id_department, total_point FROM tb_total_point_test WHERE id_phase IN (?)",
        [phaseIds]
      )
    )[0];

  const findImages = async (month, year) =>
    (
      await db.query(
        `SELECT p.id_phase, p.name_phase, pd.id_department, pd.name_department,
                pd.name_phong_ban, pd.name_company, d.id_criteria,
                d.imgURL_before, d.imgURL_after, d.note_before, d.note_after,
                pc.name_criteria, pc.codename
         FROM tb_phase_details_test d
         JOIN tb_phase_test p ON p.id_phase = d.id_phase
         JOIN tb_phase_department_test pd
           ON pd.id_phase = d.id_phase AND pd.id_department = d.id_department
         LEFT JOIN tb_phase_criteria_test pc
           ON pc.id_phase = d.id_phase AND pc.id_criteria = d.id_criteria
         WHERE MONTH(p.date_recorded) = ? AND YEAR(p.date_recorded) = ?
           AND (d.imgURL_before IS NOT NULL OR d.imgURL_after IS NOT NULL)
         ORDER BY p.date_recorded ASC`,
        [month, year]
      )
    )[0];

  const findCategories = async () =>
    (
      await db.query(
        "SELECT id_category, name_category FROM tb_category WHERE id_category IN (1, 2, 3, 4, 5, 6) ORDER BY id_category"
      )
    )[0];

  const countFailedByCategory = async (idPhase, idDepartment) =>
    (
      await db.query(
        `SELECT pc.id_category, COUNT(*) AS error_count
         FROM tb_phase_details_test d
         JOIN tb_phase_criteria_test pc ON pc.id_phase = d.id_phase AND pc.id_criteria = d.id_criteria
         WHERE d.id_phase = ? AND d.id_department = ? AND d.is_fail = 1
         GROUP BY pc.id_category`,
        [idPhase, idDepartment]
      )
    )[0];

  // company: 'SIGP' chỉ SIGP, 'VLH' mọi công ty trừ SIGP, null tất cả (giống workshopType cũ)
  const findFailedInMonth = async (month, year, { idPhase, company }) => {
    const where = ["MONTH(p.date_recorded) = ?", "YEAR(p.date_recorded) = ?", "d.is_fail = 1"];
    const params = [month, year];
    if (idPhase) {
      where.push("d.id_phase = ?");
      params.push(idPhase);
    }
    if (company === "SIGP") where.push("pd.name_company = 'SIGP'");
    if (company === "VLH") where.push("COALESCE(pd.name_company, '') <> 'SIGP'");
    return (
      await db.query(
        `SELECT d.id_criteria, pc.codename, pc.name_criteria, cat.name_category,
                pd.name_department, p.date_recorded
         FROM tb_phase_details_test d
         JOIN tb_phase_test p ON p.id_phase = d.id_phase
         JOIN tb_phase_department_test pd
           ON pd.id_phase = d.id_phase AND pd.id_department = d.id_department
         JOIN tb_phase_criteria_test pc ON pc.id_phase = d.id_phase AND pc.id_criteria = d.id_criteria
         JOIN tb_category cat ON cat.id_category = pc.id_category
         WHERE ${where.join(" AND ")}
         ORDER BY p.date_recorded DESC`,
        params
      )
    )[0];
  };

  return {
    findPhasesInMonth,
    findPhaseDepartments,
    findApplicable,
    findFailed,
    findStoredPoints,
    findImages,
    findCategories,
    countFailedByCategory,
    findFailedInMonth,
  };
};

module.exports = createReportsRepository;
