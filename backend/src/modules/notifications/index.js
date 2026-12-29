// backend/src/modules/notifications/index.js
// Thông báo cho người dùng KSNB: danh sách ở chuông trên thanh đầu trang, và đẩy tới các trình duyệt đã
// bật thông báo (Web Push). Nơi khác gửi bằng service.notify().
const express = require("express");
const env = require("../../config/env");
const handleErrors = require("../../utils/handleErrors");
const createRepository = require("./notifications.repository");
const createService = require("./notifications.service");
const createPush = require("./notifications.push");

// → { router, service }
const createNotifications = (pool) => {
  const service = createService({
    repository: createRepository(pool),
    push: createPush(env.webPush),
    onlyUsers: env.notifyOnly,
  });
  const send = (res, data = null) => res.json({ success: true, message: "", data });

  const router = express.Router();
  router.get(
    "/",
    handleErrors(async (req, res) => send(res, await service.list(req.user)))
  );
  // body: { id_notification }, bỏ trống = đánh dấu đã đọc hết
  router.post(
    "/read",
    handleErrors(async (req, res) => {
      await service.markRead(req.user, req.body?.id_notification);
      send(res);
    })
  );
  // body: PushSubscription của trình duyệt
  router.post(
    "/devices",
    handleErrors(async (req, res) => {
      await service.addDevice(req.user, req.body);
      send(res);
    })
  );
  router.delete(
    "/devices",
    handleErrors(async (req, res) => {
      await service.removeDevice(req.user, req.body?.endpoint);
      send(res);
    })
  );
  return { router, service };
};

module.exports = createNotifications;
