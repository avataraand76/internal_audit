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

const sideOf = (access) => (access.isManager ? AUDIT : SELF);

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
  sideOf,
  indexAnswers,
  missingAnswers,
  unpickedAnswers,
  auditFailedOf,
};
