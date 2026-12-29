// backend/src/modules/notifications/notifications.repository.js
// Chỉ chứa SQL. Người nhận xác định theo (user_type, ma_nv) vì mã thẻ CT có thể trùng số với người VLH,
// và người phụ trách trên Hi-TimeSheet có thể không có dòng trong tb_user.
const crypto = require("crypto");

const LIST_LIMIT = 50;
const hashOf = (endpoint) => crypto.createHash("sha256").update(endpoint).digest("hex");

const createNotificationsRepository = (pool) => {
  const db = pool.promise();

  // ---- thông báo ----
  // users: [{ user_type, ma_nv }] → [{ user_type, ma_nv, id_notification }]
  const insert = async (users, { title, body, url }, actor) => {
    const saved = [];
    for (const { user_type: type, ma_nv: maNv } of users) {
      const [result] = await db.query(
        `INSERT INTO tb_notification (user_type, ma_nv, title, body, url, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [type, maNv, title, body, url, actor, actor]
      );
      saved.push({ user_type: type, ma_nv: maNv, id_notification: result.insertId });
    }
    return saved;
  };

  const find = async ({ user_type: type, ma_nv: maNv }) =>
    (
      await db.query(
        `SELECT id_notification, title, body, url, read_at IS NOT NULL AS is_read,
                DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
         FROM tb_notification
         WHERE user_type = ? AND ma_nv = ? AND deleted_at IS NULL
         ORDER BY id_notification DESC LIMIT ${LIST_LIMIT}`,
        [type, maNv]
      )
    )[0].map((row) => ({ ...row, is_read: Number(row.is_read) === 1 }));

  const countUnread = async ({ user_type: type, ma_nv: maNv }) =>
    Number(
      (
        await db.query(
          `SELECT COUNT(*) AS total FROM tb_notification
           WHERE user_type = ? AND ma_nv = ? AND read_at IS NULL AND deleted_at IS NULL`,
          [type, maNv]
        )
      )[0][0].total
    );

  // id = null: mọi thông báo của người đó
  const markRead = ({ user_type: type, ma_nv: maNv }, id, actor) =>
    db.query(
      `UPDATE tb_notification SET read_at = NOW(), updated_by = ?
       WHERE user_type = ? AND ma_nv = ? AND read_at IS NULL ${id ? "AND id_notification = ?" : ""}`,
      [actor, type, maNv, ...(id ? [id] : [])]
    );

  // ---- trình duyệt đã bật thông báo đẩy ----
  // Trình duyệt đã đăng ký cho người khác thì chuyển sang người này
  const saveDevice = ({ user_type: type, ma_nv: maNv }, { endpoint, p256dh, auth }, actor) =>
    db.query(
      `INSERT INTO tb_push_device
         (endpoint_hash, endpoint, p256dh, auth, user_type, ma_nv, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE p256dh = VALUES(p256dh), auth = VALUES(auth),
         user_type = VALUES(user_type), ma_nv = VALUES(ma_nv), updated_by = VALUES(updated_by)`,
      [hashOf(endpoint), endpoint, p256dh, auth, type, maNv, actor, actor]
    );

  const deleteDevice = ({ user_type: type, ma_nv: maNv }, endpoint) =>
    db.query("DELETE FROM tb_push_device WHERE endpoint_hash = ? AND user_type = ? AND ma_nv = ?", [
      hashOf(endpoint), type, maNv,
    ]);

  // Trình duyệt đã gỡ quyền hoặc xoá dữ liệu: dịch vụ đẩy báo không còn nữa
  const deleteDeviceById = (id) =>
    db.query("DELETE FROM tb_push_device WHERE id_device = ?", [id]);

  const findDevices = async (users) =>
    users.length
      ? (
          await db.query(
            `SELECT id_device, endpoint, p256dh, auth, user_type, ma_nv FROM tb_push_device
             WHERE (user_type, ma_nv) IN (?)`,
            [users.map((user) => [user.user_type, user.ma_nv])]
          )
        )[0]
      : [];

  // ---- người nhận ----
  // Admin và kiểm soát viên
  const findManagers = async () =>
    (
      await db.query(
        `SELECT DISTINCT u.user_type, TRIM(u.ma_nv) AS ma_nv
         FROM tb_user u JOIN tb_role r ON r.id_user = u.id_user
         WHERE r.id_permission IN (1, 2) AND TRIM(COALESCE(u.ma_nv, '')) <> ''`
      )
    )[0];

  return {
    insert,
    find,
    countUnread,
    markRead,
    saveDevice,
    deleteDevice,
    deleteDeviceById,
    findDevices,
    findManagers,
  };
};

module.exports = createNotificationsRepository;
