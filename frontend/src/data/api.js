// frontend/src/data/api.js
// Địa chỉ backend lấy từ REACT_APP_API_URL trong file frontend/.env, không sửa ở đây.
// Create React App chỉ đọc biến bắt đầu bằng REACT_APP_, và chỉ đọc lúc start / build:
// đổi .env xong phải chạy lại lệnh.
const API_URL = (process.env.REACT_APP_API_URL || "")
  .trim()
  .replace(/\/+$/, "");

if (!API_URL) {
  console.error("Thiếu REACT_APP_API_URL trong file frontend/.env");
}

export default API_URL;
