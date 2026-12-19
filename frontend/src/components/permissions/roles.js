// frontend/src/components/permissions/roles.js
export const ROLES = {
  admin: {
    label: "Admin",
    color: "red",
    description: "Toàn quyền, gồm xóa đợt và khai báo phân quyền.",
  },
  supervisor: {
    label: "Kiểm soát viên",
    color: "blue",
    description:
      "Tạo đợt, cấu hình tiêu chí và chấm điểm trong các hạng mục được giao.",
  },
  supervised: {
    label: "Bộ phận khắc phục",
    color: "green",
    description: "Xem điểm và tải ảnh khắc phục của xưởng/phòng phụ trách.",
  },
};

// tb_user.user_type: VLH đăng nhập bằng tài khoản Hi-TimeSheet,
// CT (Công Tiến) đăng nhập bằng mã và mật khẩu riêng khai báo ở KSNB.
export const USER_TYPES = {
  VLH: {
    label: "VLH",
    color: "geekblue",
    description: "Đăng nhập bằng tài khoản Hi-TimeSheet",
  },
  CT: {
    label: "Công Tiến",
    color: "purple",
    description: "Đăng nhập bằng mã và mật khẩu khai báo tại đây",
  },
};

// Mã thẻ CT có thể trùng người VLH, nên một người xác định bằng loại + mã
export const userKey = (user) => `${user.user_type || "VLH"}-${user.ma_nv}`;

export const userPath = (user) =>
  `/permissions/users/${user.user_type || "VLH"}/${encodeURIComponent(
    user.ma_nv
  )}`;

export const isSameUser = (a, b) => Boolean(a && b) && userKey(a) === userKey(b);

export const apiErrorMessage = (error) =>
  error.response?.data?.message || "Không kết nối được máy chủ.";
