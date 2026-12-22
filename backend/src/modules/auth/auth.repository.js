// backend/src/modules/auth/auth.repository.js
// Chỉ chứa SQL. `sync_data_hi_time_sheet` là DB nhân sự dùng chung, đồng bộ từ
// Hi-TimeSheet và nằm cùng máy chủ MySQL với DB KSNB: CHỈ ĐỌC.

// tb_user.user_type: 'VLH' đăng nhập bằng tài khoản Hi-TimeSheet, 'CT' (nhân viên
// Công Tiến) đăng nhập bằng mật khẩu riêng trong tb_user.password_user. Mã thẻ CT có
// thể trùng số với người VLH (vd 00026), nên mọi tra cứu theo mã thẻ phải kèm loại
// người dùng, nếu không người kia sẽ nhận nhầm quyền. Dùng với bí danh `u`.
const USER_TYPE = { VLH: "VLH", CT: "CT" };
const NOT_CONG_TIEN = "u.user_type = 'VLH'";

// Còn làm việc hay không. Người nghỉ việc thường vẫn có isActived = 1 trên
// Hi-TimeSheet, chỉ bị chuyển sang nơi khác, nên phải xét cả bộ phận và phòng ban (giống
// module khảo sát của repo tiện ích):
//   - bộ phận / phòng ban tên "NGHỈ ..." (nghỉ việc, nghỉ dài hạn);
//   - phòng ban tên rỗng: kho "9.NV" (6001) chứa người đã nghỉ, nhiều bộ phận ở đó cũng rỗng tên;
//   - không thuộc bộ phận nào.
// Phòng ban chưa gán công ty KHÔNG bị coi là nghỉ việc (người ở đó vẫn đang làm).
// Dùng với bí danh `nv` (sync_nhan_vien) và `bp` (sync_bo_phan).
const STILL_WORKING = `(
  COALESCE(nv.isActived, 0) = 1
  AND TRIM(COALESCE(bp.ten_bo_phan, '')) <> ''
  AND bp.ten_bo_phan NOT LIKE '%NGHỈ%'
  AND EXISTS (SELECT 1 FROM sync_data_hi_time_sheet.sync_phong_ban wpb
              WHERE wpb.id = bp.id_phong_ban
                AND TRIM(COALESCE(wpb.ten_phong_ban, '')) <> ''
                AND wpb.ten_phong_ban NOT LIKE '%NGHỈ%')
)`;

// testMode (giai đoạn 4): phạm vi khắc phục theo phòng ban/bộ phận (tb_user_unit_test),
// bộ phận xác định theo bản chốt của đợt (tb_phase_department_test)
const createAuthRepository = (pool, { testMode = false } = {}) => {
  const db = pool.promise();
  const userUnits = testMode ? require("../userUnits")(pool) : null;

  // Nhân viên theo mã số thẻ. Có kèm `mat_khau` đã băm, không được trả ra ngoài.
  const findEmployee = async (maNv) => {
    const [rows] = await db.query(
      `SELECT nv.ma_nv, nv.ten_nv, nv.mat_khau,
              ${STILL_WORKING} AS is_working, bp.ten_bo_phan
       FROM sync_data_hi_time_sheet.sync_nhan_vien nv
       LEFT JOIN sync_data_hi_time_sheet.sync_bo_phan bp ON bp.id = nv.id_bo_phan
       WHERE nv.ma_nv = ?
       LIMIT 1`,
      [maNv]
    );
    return rows[0] || null;
  };

  // true / false; null = không có mã này trên Hi-TimeSheet
  const findWorkingStatus = async (maNv) => {
    const [rows] = await db.query(
      `SELECT ${STILL_WORKING} AS is_working
       FROM sync_data_hi_time_sheet.sync_nhan_vien nv
       LEFT JOIN sync_data_hi_time_sheet.sync_bo_phan bp ON bp.id = nv.id_bo_phan
       WHERE nv.ma_nv = ?
       LIMIT 1`,
      [maNv]
    );
    return rows.length ? Number(rows[0].is_working) === 1 : null;
  };

  // Tài khoản KSNB gắn với mã thẻ: giữ `id_user` để tra quyền và lịch sử chấm điểm.
  const findKsnbUser = async (maNv) => {
    const [rows] = await db.query(
      `SELECT u.id_user, u.name_user
       FROM tb_user u
       WHERE u.ma_nv = ? AND ${NOT_CONG_TIEN}
       ORDER BY u.id_user
       LIMIT 1`,
      [maNv]
    );
    return rows[0] || null;
  };

  // Tài khoản Công Tiến. Có kèm `password_user` đã băm, không được trả ra ngoài.
  const findCtUser = async (maNv) => {
    const [rows] = await db.query(
      `SELECT u.id_user, u.name_user, u.ma_nv, u.ten_nv, u.password_user
       FROM tb_user u
       WHERE u.ma_nv = ? AND u.user_type = 'CT'
       ORDER BY u.id_user
       LIMIT 1`,
      [maNv]
    );
    return rows[0] || null;
  };

  // Danh sách id_permission: 1 = admin, 2 = supervisor, 3 = supervised
  const findRoles = async (idUser) => {
    const [rows] = await db.query(
      "SELECT id_permission FROM tb_role WHERE id_user = ?",
      [idUser]
    );
    return rows.map((row) => row.id_permission);
  };

  const exists = async (sql, params) => {
    const [rows] = await db.query(`${sql} LIMIT 1`, params);
    return rows.length > 0;
  };

  const supervisesAnyCategory = (idUser) =>
    exists("SELECT 1 FROM tb_user_supervisor WHERE id_user = ?", [idUser]);

  const supervisesCriterion = (idUser, idCriteria) =>
    exists(
      `SELECT 1 FROM tb_user_supervisor us
       JOIN tb_criteria c ON c.id_category = us.id_category
       WHERE us.id_user = ? AND c.id_criteria = ?`,
      [idUser, idCriteria]
    );

  // Chế độ test: phạm vi khắc phục (tự động từ Hi-TimeSheet + phân công tay), null nếu không có
  const findUnitFor = (user) => (testMode ? userUnits.findUnit(user) : null);

  // Vai trò hiệu lực. Chế độ test: ai có phạm vi khắc phục là "Bộ phận khắc phục" (3),
  // kể cả người phụ trách trên Hi-TimeSheet chưa có tài khoản KSNB. Admin (1) và Kiểm soát
  // viên (2) KHÔNG BAO GIỜ kiêm Bộ phận khắc phục, dù đang phụ trách trên Hi-TimeSheet.
  const findRolesFor = async (user) => {
    const roles = await findRoles(user.id_user);
    if (roles.includes(1) || roles.includes(2)) return roles.filter((id) => id !== 3);
    if (testMode && !roles.includes(3) && (await findUnitFor(user))) roles.push(3);
    return roles;
  };

  const belongsToDepartmentByUnit = async (user, idDepartment, idPhase) => {
    const [[dept]] = await db.query(
      "SELECT id_phong_ban FROM tb_phase_department_test WHERE id_phase = ? AND id_department = ?",
      [idPhase, idDepartment]
    );
    if (!dept) return false;
    return userUnits.contains(await userUnits.findUnit(user), dept.id_phong_ban, idDepartment);
  };

  // user: { id_user, ma_nv, user_type } (req.user)
  const belongsToDepartment = (user, idDepartment, idPhase) =>
    testMode
      ? belongsToDepartmentByUnit(user, idDepartment, idPhase)
      : exists(
      `SELECT 1 FROM tb_user_supervised us
       JOIN tb_department d ON d.id_workshop = us.id_workshop
       WHERE us.id_user = ? AND d.id_department = ?`,
      [user.id_user, idDepartment]
    );

  return {
    testMode,
    findUnitFor,
    findRolesFor,
    findEmployee,
    findWorkingStatus,
    findKsnbUser,
    findCtUser,
    findRoles,
    supervisesAnyCategory,
    supervisesCriterion,
    belongsToDepartment,
  };
};

module.exports = createAuthRepository;
module.exports.USER_TYPE = USER_TYPE;
module.exports.NOT_CONG_TIEN = NOT_CONG_TIEN;
module.exports.STILL_WORKING = STILL_WORKING;
