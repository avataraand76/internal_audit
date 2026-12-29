// backend/scripts/createVapidKeys.js
// Tạo cặp khoá thông báo đẩy và ghi thẳng vào backend/.env của máy đang chạy, không in khoá ra màn hình.
// Mỗi máy chủ chạy một lần: node scripts/createVapidKeys.js. Xong thì khởi động lại backend.
// Đã có khoá thì dừng, vì đổi khoá thì mọi người phải đăng ký nhận thông báo lại.
const fs = require("fs");
const path = require("path");
const webPush = require("web-push");

const file = path.join(__dirname, "../.env");
const env = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
if (/^[ \t]*VAPID_(PUBLIC|PRIVATE)_KEY[ \t]*=[ \t]*[^\s]/m.test(env)) {
  console.log("File .env đã có khoá VAPID, không tạo lại.");
} else {
  const eol = env.includes("\r\n") ? "\r\n" : "\n";
  const { publicKey, privateKey } = webPush.generateVAPIDKeys();
  // Dòng để trống chép từ .env.example thì bỏ
  const rest = env.replace(/^[ \t]*VAPID_(PUBLIC|PRIVATE)_KEY[ \t]*=[ \t]*(\r?\n|$)/gm, "");
  const lines = [
    "# Thông báo đẩy, tạo bằng scripts/createVapidKeys.js",
    `VAPID_PUBLIC_KEY=${publicKey}`,
    `VAPID_PRIVATE_KEY=${privateKey}`,
  ];
  fs.writeFileSync(file, [rest.trimEnd(), "", ...lines, ""].join(eol));
  console.log("Đã ghi khoá VAPID vào .env. Khởi động lại backend để dùng.");
}
