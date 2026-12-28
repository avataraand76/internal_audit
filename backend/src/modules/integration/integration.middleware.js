// backend/src/modules/integration/integration.middleware.js
const crypto = require("crypto");
const { integrationApiKey } = require("../../config/env");

const sha256 = (value) => crypto.createHash("sha256").update(value).digest();

const deny = (res, status, message) =>
  res.status(status).json({ success: false, message, data: null });

if (!integrationApiKey) {
  console.warn("Chưa đặt INTEGRATION_API_KEY: ai biết đường dẫn /integration cũng xem được tiền thưởng.");
}

// Có đặt INTEGRATION_API_KEY thì bắt buộc header `x-api-key` đúng khoá đó; để trống thì cho qua (test).
const requireApiKey = (req, res, next) => {
  if (!integrationApiKey) return next();
  // So sánh bản băm để thời gian trả lời không lộ độ dài hay nội dung khoá
  if (!crypto.timingSafeEqual(sha256(req.get("x-api-key") || ""), sha256(integrationApiKey))) {
    return deny(res, 401, "API key không hợp lệ.");
  }
  next();
};

module.exports = { requireApiKey };
