// backend/src/modules/daily/daily.answers.js
// Hàm thuần (không SQL): câu trả lời Có / Không của từng tiêu chí trong phiếu.
// - Mỗi câu có một kết quả chung cho hai bên: self = người phụ trách bộ phận (tổ trưởng) trả lời, audit =
//   kiểm soát viên, admin chấm lại, có thì ghi đè self và người phụ trách không đổi được nữa.
// - Không thì phải chọn ít nhất một NLĐ không đạt, chỉ những người được chọn bị trừ điểm.
const SELF = "self";
const AUDIT = "audit";

// KHÔNG DÙNG NỮA: kiểm soát viên chấm Không thì mọi tổ trưởng có mặt của bộ phận tự bị trừ điểm nhóm đó.
// Tiêu chí hiện tại chấm cho công nhân nên không trừ tổ trưởng
const AUDIT_DEDUCTS_LEADERS = false;

// Các bên được chấm điểm: trả lời Có / Không, ghi, sửa, bỏ lỗi, xem xét lại. Bên không có ở đây chỉ xem.
// TẠM BỎ PHẦN CHẤM CỦA KSNB: chỉ tổ trưởng chấm, kiểm soát viên và admin chỉ xem (admin vẫn mở khoá được).
// Cho KSNB chấm lại thì bỏ comment dòng dưới, xoá dòng sau nó, và làm tương tự ở
// frontend/src/components/daily/answers.js. LOCK_SIDES (daily.locks.js) chỉ được gồm các bên có ở đây
// const SCORE_SIDES = [SELF, AUDIT];
const SCORE_SIDES = [SELF];

const sideOf = (access) => (access.isManager ? AUDIT : SELF);
const canScore = (access) => SCORE_SIDES.includes(sideOf(access));

// rows: [{ id_daily_criteria, side, is_yes }] → { [mã tiêu chí]: { self, audit } }, chưa trả lời: null
const indexAnswers = (rows) => {
  const answers = {};
  rows.forEach(({ id_daily_criteria: id, side, is_yes }) => {
    answers[id] = answers[id] || { [SELF]: null, [AUDIT]: null };
    answers[id][side] = Boolean(is_yes);
  });
  return answers;
};

// Kết quả của một câu: true (Có) | false (Không) | null (chưa trả lời)
const answerOf = (answers, id) => answers[id]?.[AUDIT] ?? answers[id]?.[SELF] ?? null;

// Các tiêu chí chưa trả lời: phải đủ mới khoá được phiếu
const missingAnswers = (criteria, answers) =>
  criteria.filter(({ id }) => answerOf(answers, id) === null);

// Các tiêu chí đang là Không mà chưa ai bị ghi không đạt. violations: các lỗi của bộ phận, kể
// cả lỗi kiểm soát viên ghi và lỗi ghi cho người của bộ phận khác
const unpickedAnswers = (criteria, answers, violations) => {
  const picked = new Set(violations.map((v) => v.id_daily_criteria));
  return criteria.filter(({ id }) => answerOf(answers, id) === false && !picked.has(id));
};

// Tiêu chí kiểm soát viên chấm Không làm người này bị trừ điểm. worker: { role, status }
const auditFailedOf = (worker, answers) =>
  AUDIT_DEDUCTS_LEADERS && worker.role === "to_truong" && worker.status === "present"
    ? Object.keys(answers)
        .filter((id) => answers[id][AUDIT] === false)
        .map(Number)
    : [];

module.exports = {
  SELF,
  AUDIT,
  AUDIT_DEDUCTS_LEADERS,
  SCORE_SIDES,
  sideOf,
  canScore,
  indexAnswers,
  missingAnswers,
  unpickedAnswers,
  auditFailedOf,
};
