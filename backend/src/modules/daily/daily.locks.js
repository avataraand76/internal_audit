// backend/src/modules/daily/daily.locks.js
// Hàm thuần (không SQL): khoá của một phiếu. Mỗi bên trong LOCK_SIDES (daily.answers.js) tự khoá phần của
// mình; điểm được chốt (confirmed_at) khi mọi bên đó đã khoá. Đã chốt thì cả hai bên không sửa được nữa.
const { SELF, AUDIT, sideOf } = require("./daily.answers");

const SIDES = [SELF, AUDIT];

// Các bên phải khoá phiếu thì điểm mới được chốt và gửi sang Tiện ích. Chỉ gồm các bên được chấm
// (SCORE_SIDES ở daily.answers.js).
// TẠM BỎ KHOÁ CỦA KSNB: chỉ cần tổ trưởng khoá. Dùng lại hai khoá thì bỏ comment dòng dưới, xoá dòng sau
// nó, và làm tương tự ở frontend/src/components/daily/answers.js
// const LOCK_SIDES = [SELF, AUDIT];
const LOCK_SIDES = [SELF];

// row: phiếu, hoặc lỗi kèm các cột khoá của phiếu; null nếu chưa có phiếu
const isFinal = (row) => Boolean(row?.confirmed_at);
const isSideLocked = (row, side) => isFinal(row) || Boolean(row?.[`${side}_confirmed_at`]);
const isLockedFor = (row, access) => isSideLocked(row, sideOf(access));
const isAnyLocked = (row) => SIDES.some((side) => isSideLocked(row, side));
// Bên này khoá là điểm được chốt luôn: các bên phải khoá còn lại đều đã khoá
const isLastLock = (row, side) =>
  LOCK_SIDES.every((other) => other === side || isSideLocked(row, other));
// Lúc một bên khoá, null = chưa khoá. Phiếu chốt mà không cần bên này khoá thì vẫn là chưa khoá
const lockedAtOf = (row, side) =>
  row?.[`${side}_confirmed_at`] || (LOCK_SIDES.includes(side) && row?.confirmed_at) || null;

module.exports = {
  SIDES,
  LOCK_SIDES,
  isFinal,
  isSideLocked,
  isLockedFor,
  isAnyLocked,
  isLastLock,
  lockedAtOf,
};
