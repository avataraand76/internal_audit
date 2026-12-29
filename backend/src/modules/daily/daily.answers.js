// backend/src/modules/daily/daily.answers.js
// Hàm thuần (không SQL): câu trả lời Có / Không của từng tiêu chí trong phiếu.
// - self: người phụ trách bộ phận (tổ trưởng) cam kết đã thực hiện. Không không trừ điểm ai, muốn trừ
//   thì chọn NLĐ không đạt.
// - audit: kiểm soát viên, admin chấm. Không thì mọi tổ trưởng có mặt của bộ phận bị trừ điểm nhóm đó;
//   chọn thêm NLĐ không đạt được.
const SELF = "self";
const AUDIT = "audit";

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

// Các tiêu chí một bên chưa trả lời: phải trả lời hết mới khoá được phần của mình
const missingAnswers = (criteria, answers, side) =>
  criteria.filter(({ id }) => (answers[id]?.[side] ?? null) === null);

// Tiêu chí kiểm soát viên chấm Không làm người này bị trừ điểm. worker: { role, status }
const auditFailedOf = (worker, answers) =>
  worker.role === "to_truong" && worker.status === "present"
    ? Object.keys(answers)
        .filter((id) => answers[id][AUDIT] === false)
        .map(Number)
    : [];

module.exports = { SELF, AUDIT, sideOf, indexAnswers, missingAnswers, auditFailedOf };
