// backend/src/modules/notifications/notifications.service.js
const ApiError = require("../../utils/ApiError");
const { keyOf } = require("../userUnits");
const { actorCode } = require("../auth/auth.token");
const { isPushEndpoint } = require("./notifications.push");

const MAX_PUSH_BODY = 200; // dịch vụ đẩy giới hạn khoảng 4KB, nội dung đủ nằm ở chuông

// onlyUsers: ["VLH-09802"] khi thử thì chỉ gửi cho những người này, rỗng = gửi cho mọi người nhận
const createNotificationsService = ({ repository, push, onlyUsers = [] }) => {
  if (onlyUsers.length) {
    console.warn(`NOTIFY_ONLY: chỉ gửi thông báo cho ${onlyUsers.join(", ")}.`);
  }
  const isAllowed = (user) =>
    !onlyUsers.length || onlyUsers.includes(`${user.user_type}-${user.ma_nv}`);

  // req.user hoặc { user_type, ma_nv }
  const toUser = (user) => {
    const { userType, maNv } = keyOf(user);
    return { user_type: userType, ma_nv: maNv };
  };

  const list = async (user) => {
    const [unread, items] = await Promise.all([
      repository.countUnread(toUser(user)),
      repository.find(toUser(user)),
    ]);
    return { unread, items, push_key: push.publicKey };
  };

  const markRead = async (user, id = null) => {
    if (id !== null && !(Number.isInteger(id) && id > 0)) {
      throw ApiError.badRequest("Thông báo không hợp lệ.");
    }
    await repository.markRead(toUser(user), id, actorCode(user));
  };

  const addDevice = async (user, subscription) => {
    const { endpoint, keys } = subscription || {};
    const isKey = (value) => typeof value === "string" && /^[\w-]{16,200}={0,2}$/.test(value);
    if (!isPushEndpoint(endpoint) || endpoint.length > 2000 || !isKey(keys?.p256dh) || !isKey(keys?.auth)) {
      throw ApiError.badRequest("Trình duyệt này chưa hỗ trợ thông báo đẩy.");
    }
    await repository.saveDevice(
      toUser(user),
      { endpoint, p256dh: keys.p256dh, auth: keys.auth },
      actorCode(user)
    );
  };

  const removeDevice = async (user, endpoint) => {
    if (typeof endpoint !== "string" || !endpoint) throw ApiError.badRequest("Thiếu thiết bị cần gỡ.");
    await repository.deleteDevice(toUser(user), endpoint);
  };

  const pushTo = async (saved, { title, body, url }) => {
    if (!push.isEnabled) return;
    const idOf = new Map(saved.map((row) => [`${row.user_type}|${row.ma_nv}`, row.id_notification]));
    const short = body.length > MAX_PUSH_BODY ? `${body.slice(0, MAX_PUSH_BODY)}…` : body;
    const devices = await repository.findDevices(saved);
    await Promise.all(
      devices.map(async (device) => {
        const result = await push.send(device, {
          id: idOf.get(`${device.user_type}|${device.ma_nv}`), title, body: short, url,
        });
        if (result === "gone") await repository.deleteDeviceById(device.id_device);
      })
    );
  };

  // Lưu thông báo cho từng người rồi đẩy tới máy của họ. users: [{ user_type, ma_nv }], trùng thì gửi một
  // lần. message: { title, body, url }, url bắt đầu bằng "/"
  const notify = async (users, message, actor) => {
    const unique = new Map(
      users
        .map(toUser)
        .filter((user) => user.ma_nv && isAllowed(user))
        .map((user) => [`${user.user_type}|${user.ma_nv}`, user])
    );
    if (!unique.size) return;
    await pushTo(await repository.insert([...unique.values()], message, actor), message);
  };

  return {
    list,
    markRead,
    addDevice,
    removeDevice,
    notify,
    findManagers: repository.findManagers,
  };
};

module.exports = createNotificationsService;
