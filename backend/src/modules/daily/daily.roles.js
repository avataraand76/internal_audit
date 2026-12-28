// backend/src/modules/daily/daily.roles.js
// Hàm thuần (không SQL): chức vụ của NLĐ và đối tượng áp dụng của nhóm tiêu chí.
// Nguồn giống Tiện ích nội bộ:
// - quản đốc: bảng phân quyền Công/Lương (daily.repository.js), vì mã KH 01 gồm cả giám đốc xưởng;
// - còn lại: mã KH của Hr_NhanVien, theo danh mục báo cáo lao động của Nhân sự
//   (service/baoCaoLaoDong/tinhBaoCao.js): 14, 15, 16 là tổ trưởng cắt, may, ủi; thêm ".1" là tổ
//   phó; 00 đến 02 là cán bộ quản lý; 03 đến 09 là nhân viên văn phòng, phục vụ; từ 10 trở đi là
//   công nhân.
// Chức vụ: quan_doc | to_truong | to_pho | quan_ly | cong_nhan | khac
const ApiError = require("../../utils/ApiError");

// Chọn được làm đối tượng áp dụng, theo thứ tự hiển thị. Tổ phó tính chung với tổ trưởng; chức vụ
// không có ở đây (quan_ly, khac) chỉ được chấm ở nhóm áp dụng cho mọi người. Tên đồng bộ với frontend/src/components/daily/roles.js
const ROLE_LABELS = {
  quan_doc: "Quản đốc",
  to_truong: "Tổ trưởng, tổ phó",
  cong_nhan: "Công nhân",
};
const LEADER_CODES = [14, 15, 16];

// kh: mã KH, vd "15.1". Chưa có mã thì coi là công nhân
const roleOf = (kh, isForeman) => {
  if (isForeman) return "quan_doc";
  const code = parseInt(kh, 10);
  if (LEADER_CODES.includes(code)) return /\.1$/.test(kh) ? "to_pho" : "to_truong";
  if (code <= 2) return "quan_ly";
  return code < 10 ? "khac" : "cong_nhan";
};

// roles trống = mọi người
const appliesTo = (roles, role) =>
  !roles?.length || roles.includes(role === "to_pho" ? "to_truong" : role);

const describeRoles = (roles) =>
  roles?.length ? roles.map((role) => ROLE_LABELS[role]).join("; ") : "Mọi người";

// Nhóm chỉ dành cho quản đốc, tổ trưởng (không có công nhân) thì chỉ kiểm soát viên và admin chấm:
// người phụ trách bộ phận thường chính là họ nên sẽ tự chấm mình.
const isManagerOnly = (roles) =>
  Boolean(roles?.length) && !roles.includes("cong_nhan");

// → mảng theo thứ tự chuẩn (để hash phiên bản ổn định), [] = mọi người
const normalizeRoles = (value) => {
  const roles = value ?? [];
  if (!Array.isArray(roles) || roles.some((role) => !Object.hasOwn(ROLE_LABELS, role))) {
    throw ApiError.badRequest("Đối tượng áp dụng không hợp lệ.");
  }
  return Object.keys(ROLE_LABELS).filter((role) => roles.includes(role));
};

module.exports = { roleOf, appliesTo, describeRoles, isManagerOnly, normalizeRoles };
