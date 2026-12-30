// frontend/src/components/daily/answers.js
// Câu trả lời Có / Không của từng tiêu chí, một kết quả chung cho hai bên (backend: daily.answers.js):
// self = người phụ trách bộ phận trả lời, audit = kiểm soát viên chấm lại, có thì ghi đè self.
export const OTHER_SIDE = { self: "audit", audit: "self" };
export const SIDE_LABELS = { self: "Tổ trưởng", audit: "KSNB" };

// Các bên được chấm điểm, bên còn lại chỉ xem (backend: daily.answers.js).
// TẠM BỎ PHẦN CHẤM CỦA KSNB: chỉ tổ trưởng chấm. Cho KSNB chấm lại thì bỏ comment dòng dưới, xoá dòng sau nó,
// và làm tương tự ở backend
// export const SCORE_SIDES = ["self", "audit"];
export const SCORE_SIDES = ["self"];

// Các bên phải khoá phiếu thì điểm mới được chốt (backend: daily.locks.js).
// TẠM BỎ KHOÁ CỦA KSNB: chỉ cần tổ trưởng khoá. Dùng lại hai khoá thì bỏ comment dòng dưới, xoá dòng sau
// nó, và làm tương tự ở backend
// export const LOCK_SIDES = ["self", "audit"];
export const LOCK_SIDES = ["self"];

// Bên đang xem khoá là điểm được chốt luôn: các bên phải khoá còn lại đều đã khoá
export const isLastLock = (sheet) =>
  LOCK_SIDES.every((side) => side === sheet.side || Boolean(sheet.locks[side]));

// → true (Có) | false (Không) | null (chưa trả lời)
export const answerOf = (sheet, idCriteria) =>
  sheet.answers[idCriteria]?.audit ?? sheet.answers[idCriteria]?.self ?? null;

// KSNB đã chấm câu này nên tổ trưởng không đổi được
export const isAudited = (sheet, idCriteria) =>
  sheet.side === "self" && typeof sheet.answers[idCriteria]?.audit === "boolean";

// Các câu chưa trả lời: phải trả lời hết mới khoá được phiếu
export const missingAnswers = (sheet) =>
  sheet.criteria.filter((c) => answerOf(sheet, c.id) === null);

// Chọn Không thì phải chọn ít nhất một người không đạt, trừ khi bộ phận không có ai đang làm mà người đang
// xem chấm được
export const mustPick = (sheet) =>
  sheet.workers.some((w) => w.can_score && w.status === "present");

// Các câu đã chọn Không mà chưa có người không đạt: phải chọn người, hoặc đổi thành Có, mới khoá được
export const unpickedAnswers = (sheet) => {
  if (!mustPick(sheet)) return [];
  const picked = new Set(
    [...sheet.violations, ...sheet.outside_violations].map((v) => v.id_daily_criteria)
  );
  return sheet.criteria.filter((c) => answerOf(sheet, c.id) === false && !picked.has(c.id));
};

// Lỗi của người đã khai báo nghỉ, phải bỏ thì bên mình mới khoá được. Lỗi KSNB ghi thì để KSNB bỏ, trừ
// khi lần khoá này chốt điểm luôn
export const leaveConflicts = (sheet) =>
  sheet.violations.filter(
    (v) =>
      v.declared_leave &&
      (sheet.side === "audit" || v.side !== "audit" || isLastLock(sheet))
  );
