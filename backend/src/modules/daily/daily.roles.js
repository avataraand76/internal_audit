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

module.exports = { roleOf, isLeader };
