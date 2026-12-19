// frontend/src/utils/session.js
// Phiên đăng nhập lưu ở localStorage["user"], gồm thông tin người dùng và token.
// Phiên lưu trước khi có token bị coi là chưa đăng nhập.
const KEY = "user";

export const saveSession = ({ user, token }) => {
  localStorage.setItem(KEY, JSON.stringify({ ...user, token }));
};

export const getSession = () => {
  try {
    const user = JSON.parse(localStorage.getItem(KEY));
    return user?.token ? user : null;
  } catch {
    return null;
  }
};

export const clearSession = () => {
  localStorage.removeItem(KEY);
};
