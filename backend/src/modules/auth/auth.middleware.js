// backend/src/modules/auth/auth.middleware.js
const { verifyToken } = require("./auth.token");
const { USER_TYPE } = require("./auth.repository");

// Người nghỉ việc còn phiên cũ bị chặn chậm nhất sau khoảng này
const WORKING_TTL_MS = 5 * 60 * 1000;

const deny = (res, status, message) =>
  res.status(status).json({ success: false, message, data: null });

// Còn làm việc trên Hi-TimeSheet không. Chỉ nhớ tạm kết quả "còn làm" để người được chuyển
// về làm lại vào được ngay. Người CT không có trên Hi-TimeSheet nên không xét.
const createWorkingCheck = (repository) => {
  const okUntil = new Map(); // ma_nv -> thời điểm hết nhớ
  return async (user) => {
    if (user.user_type === USER_TYPE.CT) return true;
    if (okUntil.get(user.ma_nv) > Date.now()) return true;
    okUntil.delete(user.ma_nv);
    const working = await repository.findWorkingStatus(user.ma_nv);
    if (working) okUntil.set(user.ma_nv, Date.now() + WORKING_TTL_MS);
    return working;
  };
};

// Bắt buộc header `Authorization: Bearer <token>`; hợp lệ và người đó còn làm việc thì gắn
// `req.user`.
const createAuthenticate = (repository) => {
  const checkWorking = createWorkingCheck(repository);
  return async (req, res, next) => {
    const [scheme, token] = (req.headers.authorization || "").split(" ");
    if (scheme !== "Bearer" || !token) {
      return deny(res, 401, "Vui lòng đăng nhập.");
    }
    let user;
    try {
      user = verifyToken(token);
    } catch {
      return deny(res, 401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }

    // Không kiểm tra được (lỗi DB, Hi-TimeSheet đang đồng bộ nên chưa có dòng): từ chối nhưng
    // không trả 401, để frontend không đăng xuất người đang làm việc.
    let working = null;
    try {
      working = await checkWorking(user);
    } catch (error) {
      console.error("Lỗi kiểm tra trạng thái làm việc:", error.message);
    }
    if (working === null) {
      return deny(res, 503, "Chưa kiểm tra được tài khoản trên Hi-TimeSheet. Vui lòng thử lại.");
    }
    if (!working) {
      return deny(res, 401, "Tài khoản đã ngưng hoạt động. Vui lòng liên hệ phòng Nhân sự.");
    }
    req.user = user;
    next();
  };
};

// Dùng với app.param("userId"): chỉ được xem dữ liệu của chính mình.
const requireOwnUserId = (req, res, next, userId) => {
  if (String(req.user.id_user) !== userId) {
    return deny(res, 403, "Bạn không có quyền xem dữ liệu của tài khoản khác.");
  }
  next();
};

module.exports = { createAuthenticate, requireOwnUserId };
