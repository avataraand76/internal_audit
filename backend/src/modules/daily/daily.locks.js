// backend/src/modules/daily/daily.locks.js
// Hàm thuần (không SQL): khoá của một phiếu. Mỗi bên (daily.answers.js) tự khoá phần của mình, không phụ
// thuộc bên kia; điểm chỉ được chốt (confirmed_at) khi cả hai bên đã khoá.
const { SELF, AUDIT, sideOf } = require("./daily.answers");

const SIDES = [SELF, AUDIT];

// row: phiếu, hoặc lỗi kèm các cột khoá của phiếu; null nếu chưa có phiếu
const isFinal = (row) => Boolean(row?.confirmed_at);
const isSideLocked = (row, side) => isFinal(row) || Boolean(row?.[`${side}_confirmed_at`]);
const isLockedFor = (row, access) => isSideLocked(row, sideOf(access));
const isAnyLocked = (row) => SIDES.some((side) => isSideLocked(row, side));

module.exports = { SIDES, isFinal, isSideLocked, isLockedFor, isAnyLocked };
