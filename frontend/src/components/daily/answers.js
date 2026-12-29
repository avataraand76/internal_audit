// frontend/src/components/daily/answers.js
// Câu trả lời Có / Không của từng tiêu chí, mỗi bên một câu trả lời (backend: daily.answers.js):
// self = người phụ trách bộ phận cam kết đã thực hiện, audit = kiểm soát viên chấm.
export const OTHER_SIDE = { self: "audit", audit: "self" };
export const SIDE_LABELS = { self: "Tổ trưởng", audit: "KSNB" };

// → true (Có) | false (Không) | null (chưa trả lời)
export const answerOf = (sheet, idCriteria, side = sheet.side) =>
  sheet.answers[idCriteria]?.[side] ?? null;

// Các câu bên mình chưa trả lời: phải trả lời hết mới khoá được phần của mình
export const missingAnswers = (sheet) =>
  sheet.criteria.filter((c) => answerOf(sheet, c.id) === null);

// Lỗi của người đã khai báo nghỉ, phải bỏ thì bên mình mới khoá được. Lỗi KSNB ghi thì để KSNB bỏ, trừ
// khi KSNB đã khoá: lần khoá này chốt điểm luôn
export const leaveConflicts = (sheet) =>
  sheet.violations.filter(
    (v) =>
      v.declared_leave &&
      (sheet.side === "audit" || v.side !== "audit" || Boolean(sheet.locks.audit))
  );

// Tổ trưởng có mặt: bị trừ điểm khi kiểm soát viên chấm Không
export const presentLeaders = (workers) =>
  workers.filter((w) => w.role === "to_truong" && w.status === "present");
