// backend/src/modules/daily/daily.roster.js
// Hàm thuần (không SQL): NLĐ của một bộ phận trong ngày.
// Vắng / nghỉ lấy theo trang "Khai báo vắng trễ" của Tiện ích nội bộ: không có giờ vào và đã
// khai báo mã nghỉ thì không chấm. Chưa khai báo thì vẫn chấm.

// Mã vẫn chấm điểm: không chấm công, vào trễ, và các chế độ về sớm (vẫn đi làm)
const WORKING_CODES = ["KC", "VT", "CB", "TT7", "CT"];

const LABELS = {
  F: "Nghỉ phép",
  R: "Việc riêng có lương",
  RO: "Việc riêng không lương",
  OM: "Nghỉ ốm",
  CO: "Nghỉ con ốm",
  O: "Nghỉ không lý do",
  CTAC: "Công tác",
  KH: "Nghỉ khác",
  L: "Nghỉ lễ",
  DD: "Nghỉ phép đi đường",
  NGV: "Ngừng việc",
  DS: "Nghỉ dưỡng sức",
  NB: "Nghỉ bù",
  KT: "Khám thai",
  TS: "Thai sản",
  BVTUAN: "Nghỉ tuần",
};

// leaveCodes: [{ ma_nv, leave_code }], quit: [ma_nv]
const indexAbsences = ({ leaveCodes, quit }) => ({
  quit: new Set(quit),
  leaves: new Map(
    leaveCodes
      .filter((row) => !WORKING_CODES.includes(row.leave_code))
      .map((row) => [row.ma_nv, `${row.leave_code} - ${LABELS[row.leave_code] || "Nghỉ"}`])
  ),
});

// Gắn trạng thái theo khai báo mới nhất. Người đã có lỗi mà sau đó được khai báo nghỉ: giữ
// "present" kèm declared_leave, phiếu chưa xác nhận được tới khi lỗi được bỏ (hoặc sửa khai báo).
const applyAbsences = (workers, index, failedCodes = new Set()) =>
  workers.map((worker) => {
    const declared = index.leaves.get(worker.ma_nv) || null;
    const isFailed = failedCodes.has(worker.ma_nv);
    const label = isFailed ? null : declared;
    return {
      ma_nv: worker.ma_nv,
      ten_nv: worker.ten_nv,
      role: worker.role ?? null,
      // Người chuyển tạm từ bộ phận khác sang: bộ phận gốc
      home_bo_phan: worker.home_bo_phan ?? null,
      home_ten_bo_phan: worker.home_ten_bo_phan ?? null,
      status: label ? "leave" : "present",
      leave_label: label,
      declared_leave: isFailed ? declared : null,
    };
  });

// Danh sách trong ngày: NLĐ hiện tại của bộ phận, bỏ người đã thôi việc; giữ lại người đã có
// lỗi dù không (còn) thuộc bộ phận, và người trong stored mà keeps(row) trả về true.
const buildRoster = (
  workers,
  index,
  stored = [],
  failedCodes = new Set(),
  keeps = () => false
) => {
  const live = workers.filter((worker) => !index.quit.has(worker.ma_nv));
  const liveCodes = new Set(live.map((worker) => worker.ma_nv));
  const kept = stored.filter(
    (row) => !liveCodes.has(row.ma_nv) && (failedCodes.has(row.ma_nv) || keeps(row))
  );
  return applyAbsences([...live, ...kept], index, failedCodes).sort((a, b) =>
    a.ma_nv.localeCompare(b.ma_nv)
  );
};

module.exports = { indexAbsences, applyAbsences, buildRoster };
