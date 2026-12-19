// backend/src/modules/auth/auth.token.js
const jwt = require("jsonwebtoken");
const env = require("../../config/env");

const ALGORITHM = "HS256";

// Không đưa quyền vào token: quyền có thể bị thu hồi khi token còn hạn, nên luôn
// đọc lại từ DB.
// user_type phân biệt người VLH và CT trùng mã thẻ; token cũ không có thì là VLH.
const signToken = ({ id_user, ma_nv, user_type }) =>
  jwt.sign({ id_user, ma_nv, user_type }, env.jwt.secret, {
    algorithm: ALGORITHM,
    // JWT_EXPIRES_IN trống thì không đặt hạn: token dùng được đến khi đổi JWT_SECRET
    ...(env.jwt.expiresIn && { expiresIn: env.jwt.expiresIn }),
  });

const verifyToken = (token) =>
  jwt.verify(token, env.jwt.secret, { algorithms: [ALGORITHM] });

// Giá trị ghi vào created_by / updated_by / deleted_by: mã nhân viên người thao tác,
// thêm tiền tố "CT-" với người Công Tiến để không lẫn với người VLH cùng mã.
const actorCode = (user) =>
  user?.user_type === "CT" ? `CT-${user.ma_nv}` : String(user?.ma_nv ?? "0");

module.exports = { signToken, verifyToken, actorCode };
