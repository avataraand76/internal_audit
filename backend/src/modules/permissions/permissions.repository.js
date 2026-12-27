// backend/src/modules/permissions/permissions.repository.js
// Chỉ chứa SQL. DB nhân sự `sync_data_hi_time_sheet` CHỈ ĐỌC; ghi vào các bảng
// quyền của KSNB: tb_user, tb_role, tb_user_supervisor, tb_user_supervised.
// Người VLH lấy tên, bộ phận từ Hi-TimeSheet; người CT chỉ có trong tb_user.
const { STILL_WORKING } = require("../auth/auth.repository");

const EMPLOYEE_JOINS = `
  LEFT JOIN sync_data_hi_time_sheet.sync_bo_phan bp ON bp.id = nv.id_bo_phan
  LEFT JOIN sync_data_hi_time_sheet.sync_phong_ban pb ON pb.id = bp.id_phong_ban
`;

const createPermissionsRepository = (pool) => {
  const db = pool.promise();

  const findUsers = async () => {
    const [rows] = await db.query(
      `SELECT u.id_user, u.ma_nv, u.user_type, u.ten_nv AS ksnb_name,
              nv.ten_nv, ${STILL_WORKING} AS is_working,
              bp.ten_bo_phan, pb.ten_phong_ban
       FROM tb_user u
       LEFT JOIN sync_data_hi_time_sheet.sync_nhan_vien nv
         ON nv.ma_nv = u.ma_nv AND u.user_type = 'VLH'
       ${EMPLOYEE_JOINS}
       WHERE u.ma_nv IS NOT NULL
         AND EXISTS (SELECT 1 FROM tb_role r WHERE r.id_user = u.id_user)
       ORDER BY u.user_type DESC, u.ma_nv`
    );
    return rows;
  };

  const findRoles = async () =>
    (await db.query("SELECT id_user, id_permission FROM tb_role"))[0];

  const findUserCategories = async () =>
    (await db.query("SELECT id_user, id_category FROM tb_user_supervisor"))[0];

  const findUserWorkshops = async () =>
    (await db.query("SELECT id_user, id_workshop FROM tb_user_supervised"))[0];

  const findCategories = async () =>
    (
      await db.query(
        "SELECT id_category AS id, name_category AS name FROM tb_category ORDER BY id_category"
      )
    )[0];

  const findWorkshops = async () =>
    (
      await db.query(
        "SELECT id_workshop AS id, name_workshop AS name FROM tb_workshop ORDER BY id_workshop"
      )
    )[0];

  // Nhân viên đang hoạt động, tìm theo mã thẻ hoặc tên
  const searchEmployees = async (keyword) => {
    const escaped = keyword.replace(/[\\%_]/g, "\\$&");
    const [rows] = await db.query(
      `SELECT nv.ma_nv, nv.ten_nv, bp.ten_bo_phan, pb.ten_phong_ban
       FROM sync_data_hi_time_sheet.sync_nhan_vien nv
       ${EMPLOYEE_JOINS}
       WHERE ${STILL_WORKING} AND (nv.ma_nv LIKE ? OR nv.ten_nv LIKE ?)
       ORDER BY nv.ma_nv
       LIMIT 20`,
      [`${escaped}%`, `%${escaped}%`]
    );
    return rows;
  };

  // Thông tin nhân viên Hi-TimeSheet theo danh sách mã (kể cả đã nghỉ, có cờ is_working)
  const findEmployeesInfo = async (maNvs) => {
    if (!maNvs.length) return [];
    const [rows] = await db.query(
      `SELECT nv.ma_nv, nv.ten_nv, ${STILL_WORKING} AS is_working, bp.ten_bo_phan, pb.ten_phong_ban
       FROM sync_data_hi_time_sheet.sync_nhan_vien nv
       ${EMPLOYEE_JOINS}
       WHERE nv.ma_nv IN (?)`,
      [maNvs]
    );
    return rows;
  };

  // Người có vai trò Admin / Kiểm soát viên -> tập "loại-mã" (không kiêm Bộ phận khắc phục)
  const findManagerKeys = async () =>
    new Set(
      (
        await db.query(
          `SELECT DISTINCT u.user_type, u.ma_nv FROM tb_user u
           JOIN tb_role r ON r.id_user = u.id_user
           WHERE r.id_permission IN (1, 2) AND u.ma_nv IS NOT NULL`
        )
      )[0].map((row) => `${row.user_type}-${row.ma_nv}`)
    );

  // Tài khoản Công Tiến theo danh sách mã
  const findCtUsers = async (maNvs) => {
    if (!maNvs.length) return [];
    const [rows] = await db.query(
      "SELECT id_user, ma_nv, ten_nv FROM tb_user WHERE user_type = 'CT' AND ma_nv IN (?)",
      [maNvs]
    );
    return rows;
  };

  const findActiveEmployee = async (maNv) => {
    const [rows] = await db.query(
      `SELECT nv.ma_nv, nv.ten_nv
       FROM sync_data_hi_time_sheet.sync_nhan_vien nv
       ${EMPLOYEE_JOINS}
       WHERE nv.ma_nv = ? AND ${STILL_WORKING}
       LIMIT 1`,
      [maNv]
    );
    return rows[0] || null;
  };

  const findUserId = async (conn, userType, maNv) => {
    const [rows] = await conn.query(
      `SELECT u.id_user FROM tb_user u
       WHERE u.ma_nv = ? AND u.user_type = ?
       ORDER BY u.id_user LIMIT 1`,
      [maNv, userType]
    );
    return rows[0]?.id_user ?? null;
  };

  // Tài khoản CT đã có hay chưa (để biết có bắt buộc nhập mật khẩu không)
  const ctUserExists = async (maNv) =>
    (await findUserId(db, "CT", maNv)) !== null;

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

  const clearAccess = async (conn, idUser) => {
    await conn.query("DELETE FROM tb_role WHERE id_user = ?", [idUser]);
    await conn.query("DELETE FROM tb_user_supervisor WHERE id_user = ?", [
      idUser,
    ]);
    await conn.query("DELETE FROM tb_user_supervised WHERE id_user = ?", [
      idUser,
    ]);
  };

  // Ghi đè toàn bộ quyền của một người; chưa có tài khoản KSNB thì tạo mới.
  // account: { user_type, ma_nv, ten_nv, passwordHash } - passwordHash chỉ có với CT,
  // null nghĩa là giữ mật khẩu cũ. actor: mã người thao tác (created_by/updated_by).
  // alsoSave(conn): việc ghi thêm trong cùng transaction.
  const saveAccess = (account, { roleId, categoryIds, workshopIds }, actor, alsoSave) =>
    inTransaction(async (conn) => {
      let idUser = await findUserId(conn, account.user_type, account.ma_nv);
      if (idUser === null) {
        // Người VLH: password_user để trống, mật khẩu kiểm tra bên Hi-TimeSheet
        const [result] = await conn.query(
          `INSERT INTO tb_user
             (name_user, ma_nv, ten_nv, user_type, password_user, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            account.ma_nv,
            account.ma_nv,
            account.ten_nv,
            account.user_type,
            account.passwordHash || "",
            actor,
            actor,
          ]
        );
        idUser = result.insertId;
      } else {
        await conn.query(
          `UPDATE tb_user
           SET ten_nv = ?, updated_by = ?,
               password_user = COALESCE(?, password_user)
           WHERE id_user = ?`,
          [account.ten_nv, actor, account.passwordHash || null, idUser]
        );
        await clearAccess(conn, idUser);
      }

      await conn.query(
        "INSERT INTO tb_role (id_user, id_permission, created_by, updated_by) VALUES (?, ?, ?, ?)",
        [idUser, roleId, actor, actor]
      );
      if (categoryIds.length) {
        await conn.query(
          "INSERT INTO tb_user_supervisor (id_category, id_user, created_by, updated_by) VALUES ?",
          [categoryIds.map((id) => [id, idUser, actor, actor])]
        );
      }
      if (workshopIds.length) {
        await conn.query(
          "INSERT INTO tb_user_supervised (id_workshop, id_user, created_by, updated_by) VALUES ?",
          [workshopIds.map((id) => [id, idUser, actor, actor])]
        );
      }
      await alsoSave?.(conn);
    });

  // Giữ lại dòng tb_user vì lịch sử chấm điểm còn tham chiếu tới. alsoRemove(conn): xoá thêm
  // trong cùng transaction, trả về true nếu có gì để xoá. → false nếu không có quyền nào.
  const revokeAccess = (userType, maNv, alsoRemove) =>
    inTransaction(async (conn) => {
      const removed = Boolean(await alsoRemove?.(conn));
      const idUser = await findUserId(conn, userType, maNv);
      if (idUser === null) return removed;
      await clearAccess(conn, idUser);
      return true;
    });

  return {
    findUsers,
    findRoles,
    findUserCategories,
    findUserWorkshops,
    findCategories,
    findWorkshops,
    searchEmployees,
    findActiveEmployee,
    findEmployeesInfo,
    findManagerKeys,
    findCtUsers,
    ctUserExists,
    saveAccess,
    revokeAccess,
  };
};

module.exports = createPermissionsRepository;
