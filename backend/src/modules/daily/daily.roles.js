// backend/src/modules/daily/daily.roles.js
// Hàm thuần (không SQL): chức vụ của NLĐ, để hiện cạnh tên và biết ai do kiểm soát viên chấm.
// Nguồn giống Tiện ích nội bộ:
// - quản đốc: bảng phân quyền Công/Lương (daily.repository.js), vì mã KH 01 gồm cả giám đốc xưởng;
// - còn lại: mã KH của Hr_NhanVien, theo danh mục báo cáo lao động của Nhân sự
//   (service/baoCaoLaoDong/tinhBaoCao.js): 14, 15, 16 là tổ trưởng cắt, may, ủi; thêm ".1" là tổ
//   phó; 00 đến 02 là cán bộ quản lý; 03 đến 09 là nhân viên văn phòng, phục vụ; từ 10 trở đi là
//   công nhân.
// Chức vụ: quan_doc | to_truong | to_pho | quan_ly | cong_nhan | khac
const LEADER_CODES = [14, 15, 16];

// kh: mã KH, vd "15.1". Chưa có mã thì coi là công nhân
const roleOf = (kh, isForeman) => {
  if (isForeman) return "quan_doc";
  const code = parseInt(kh, 10);
  if (LEADER_CODES.includes(code)) return /\.1$/.test(kh) ? "to_pho" : "to_truong";
  if (code <= 2) return "quan_ly";
  return code < 10 ? "khac" : "cong_nhan";
};

// Tổ trưởng, quản đốc, quản lý: chỉ kiểm soát viên và admin chấm. Người phụ trách bộ phận (thường
// là tổ trưởng) chỉ chấm công nhân, kể cả khi bộ phận có hai tổ trưởng. Tổ phó tính như công nhân.
const LEADERS = ["quan_doc", "quan_ly", "to_truong"];
const isLeader = (role) => LEADERS.includes(role);

// Các chức vụ chọn được cho một nhóm áp dụng của checklist, theo thứ tự hiển thị. Tên đồng bộ với
// frontend/src/components/daily/audiences.js
const ROLE_LABELS = {
  to_truong: "Tổ trưởng",
  quan_doc: "Quản đốc",
  quan_ly: "Quản lý",
  to_pho: "Tổ phó",
  cong_nhan: "Công nhân",
  khac: "Nhân viên",
};
const ROLES = Object.keys(ROLE_LABELS);
const WORKER_ROLES = ROLES.filter((role) => !isLeader(role));
const describeRoles = (roles) => roles.map((role) => ROLE_LABELS[role] || role).join(", ");

// Tiêu chí trong phiếu có áp dụng cho người này không. Phiếu cũ có thể chưa ghi chức vụ của NLĐ
const appliesTo = (criterion, worker) =>
  !criterion.roles || !worker.role || criterion.roles.includes(worker.role);

module.exports = { roleOf, isLeader, ROLES, WORKER_ROLES, describeRoles, appliesTo };
