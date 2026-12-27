// backend/src/modules/auth/auth.service.js
// Đăng nhập bằng mã số thẻ + mật khẩu, theo loại người dùng (tb_user.user_type):
//   CT  : nhân viên Công Tiến, không có trên Hi-TimeSheet → so với mật khẩu cũ
//         trong tb_user.password_user.
//   VLH : 1. là nhân viên đang làm việc trong DB nhân sự, đúng mật khẩu Hi-TimeSheet;
//         2. mã số thẻ đó đã được cấp quyền trong KSNB.
// Mã thẻ CT có thể trùng với người VLH: thử CT trước, sai mật khẩu thì thử VLH.
// Khớp mật khẩu của người nào thì là người đó.
const bcrypt = require("bcryptjs");
const ApiError = require("../../utils/ApiError");
const { signToken } = require("./auth.token");
const { USER_TYPE } = require("./auth.repository");

const WRONG_CREDENTIALS = "Mã nhân viên hoặc mật khẩu không đúng.";
const NO_ACCESS =
  "Tài khoản của bạn chưa được cấp quyền sử dụng trang Kiểm soát nội bộ.";

// Người phụ trách lấy từ Hi-TimeSheet (cấu trúc mới) có thể chưa có dòng trong tb_user:
// dùng mã tạm (không trùng id thật) để token và các API theo id_user vẫn chạy.
const VIRTUAL_ID_BASE = 1000000000;
const virtualUserId = (maNv) => VIRTUAL_ID_BASE + Number(maNv);

const matches = async (password, hash) =>
  typeof hash === "string" && hash.length > 0 && bcrypt.compare(password, hash);

const createAuthService = (repository) => {
  // Thu hồi quyền chỉ xoá vai trò, dòng tb_user vẫn còn để giữ lịch sử.
  // Cấu trúc mới: người có phạm vi khắc phục (tự động / phân công) được vào dù chưa có vai trò.
  const assertHasRoles = async (user) => {
    const roles = user.id_user ? await repository.findRoles(user.id_user) : [];
    if (roles.length) return;
    if (await repository.findUnitFor(user)) return;
    throw ApiError.forbidden(NO_ACCESS);
  };

  const issue = (user) => ({ token: signToken(user), user });

  const loginCongTien = async (ctUser) => {
    await assertHasRoles({ ...ctUser, user_type: USER_TYPE.CT });
    return issue({
      id_user: ctUser.id_user,
      name_user: ctUser.name_user,
      ma_nv: ctUser.ma_nv,
      ten_nv: ctUser.ten_nv,
      ten_bo_phan: "Công Tiến",
      user_type: USER_TYPE.CT,
    });
  };

  const loginVlh = async (maNv, password) => {
    // Sai mã và sai mật khẩu dùng chung một thông báo để không dò được mã thẻ.
    const employee = await repository.findEmployee(maNv);
    if (!(await matches(password, employee?.mat_khau))) {
      throw ApiError.unauthorized(WRONG_CREDENTIALS);
    }

    if (Number(employee.is_working) !== 1) {
      throw ApiError.forbidden(
        "Tài khoản đã ngưng hoạt động. Vui lòng liên hệ phòng Nhân sự."
      );
    }

    const ksnbUser = await repository.findKsnbUser(employee.ma_nv);
    await assertHasRoles({
      id_user: ksnbUser?.id_user,
      ma_nv: employee.ma_nv,
      user_type: USER_TYPE.VLH,
    });

    return issue({
      id_user: ksnbUser?.id_user ?? virtualUserId(employee.ma_nv),
      name_user: ksnbUser?.name_user ?? employee.ma_nv,
      ma_nv: employee.ma_nv,
      ten_nv: employee.ten_nv,
      ten_bo_phan: employee.ten_bo_phan,
      user_type: USER_TYPE.VLH,
    });
  };

  const login = async (username, password) => {
    if (typeof username !== "string" || typeof password !== "string") {
      throw ApiError.badRequest("Vui lòng nhập mã nhân viên và mật khẩu.");
    }
    const maNv = username.trim();
    if (!maNv || !password) {
      throw ApiError.badRequest("Vui lòng nhập mã nhân viên và mật khẩu.");
    }

    const ctUser = await repository.findCtUser(maNv);
    if (ctUser && (await matches(password, ctUser.password_user))) {
      return loginCongTien(ctUser);
    }
    return loginVlh(maNv, password);
  };

  return { login };
};

module.exports = createAuthService;
