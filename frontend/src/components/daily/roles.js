// frontend/src/components/daily/roles.js
// Đối tượng áp dụng của nhóm tiêu chí. Máy chủ xác định chức vụ của từng NLĐ
// (backend/src/modules/daily/daily.roles.js), tên và thứ tự ở hai nơi phải giống nhau.
export const ROLE_LABELS = {
  quan_doc: "Quản đốc",
  to_truong: "Tổ trưởng, tổ phó",
  cong_nhan: "Công nhân",
};

export const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

// roles trống = mọi người
export const describeRoles = (roles) =>
  roles?.length ? roles.map((role) => ROLE_LABELS[role]).join("; ") : "Mọi người";

// Tổ phó tính chung với tổ trưởng
export const appliesTo = (roles, role) =>
  !roles?.length || roles.includes(role === "to_pho" ? "to_truong" : role);

// Chức vụ hiện cạnh tên. Công nhân và nhân viên khác thì không ghi, vì chiếm phần lớn
export const TITLES = {
  quan_doc: "Quản đốc",
  quan_ly: "Quản lý",
  to_truong: "Tổ trưởng",
  to_pho: "Tổ phó",
};

// Theo thứ tự chuẩn, để chọn khác thứ tự không bị tính là có thay đổi
export const sortRoles = (roles) =>
  Object.keys(ROLE_LABELS).filter((role) => roles.includes(role));
