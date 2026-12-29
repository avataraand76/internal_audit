// backend/src/modules/notifications/notifications.push.js
// Gửi Web Push chuẩn (VAPID) thẳng tới dịch vụ đẩy của trình duyệt; nội dung được mã hoá, chỉ trình duyệt
// nhận mới đọc được.
const webPush = require("web-push");

const TIMEOUT = 10000;
const TTL = 24 * 60 * 60; // máy đang tắt thì giữ tối đa một ngày
// Địa chỉ gửi do trình duyệt đưa lên, nên chỉ nhận dịch vụ đẩy của các trình duyệt đã biết
const HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge trên Android
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/, // Edge trên Windows
  /\.push\.apple\.com$/,
];

const isPushEndpoint = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
};

// config: { publicKey, privateKey, subject }. Thiếu khoá thì không đẩy, chuông vẫn dùng bình thường
const createPush = ({ publicKey, privateKey, subject }, client = webPush) => {
  const isEnabled = Boolean(publicKey && privateKey);
  if (!isEnabled) console.warn("Chưa đặt VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY: không gửi được thông báo đẩy.");

  // → "sent" | "gone" (trình duyệt không còn nhận, cần xoá) | "failed"
  const send = async (device, payload) => {
    try {
      await client.sendNotification(
        { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
        JSON.stringify(payload),
        { vapidDetails: { subject, publicKey, privateKey }, TTL, urgency: "high", timeout: TIMEOUT }
      );
      return "sent";
    } catch (error) {
      if ([404, 410].includes(error.statusCode)) return "gone";
      console.error("Lỗi gửi thông báo đẩy:", error.statusCode || "", error.message);
      return "failed";
    }
  };

  return { publicKey: isEnabled ? publicKey : null, isEnabled, send };
};

module.exports = createPush;
module.exports.isPushEndpoint = isPushEndpoint;
