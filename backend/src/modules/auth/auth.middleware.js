// backend/src/modules/auth/auth.middleware.js
const { verifyToken } = require("./auth.token");

const deny = (res, status, message) =>
  res.status(status).json({ success: false, message, data: null });

// Bắt buộc header `Authorization: Bearer <token>`; hợp lệ thì gắn `req.user`.
const authenticate = (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    return deny(res, 401, "Vui lòng đăng nhập.");
  }
  try {
    req.user = verifyToken(token);
  } catch {
    return deny(res, 401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  }
  next();
};

// Dùng với app.param("userId"): chỉ được xem dữ liệu của chính mình.
const requireOwnUserId = (req, res, next, userId) => {
  if (String(req.user.id_user) !== userId) {
    return deny(res, 403, "Bạn không có quyền xem dữ liệu của tài khoản khác.");
  }
  next();
};

module.exports = { authenticate, requireOwnUserId };
