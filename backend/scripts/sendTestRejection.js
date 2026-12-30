// backend/scripts/sendTestRejection.js
// Thử thông báo: thay một NLĐ gửi "không đồng ý điểm" rồi gửi thông báo (chuông và đẩy), chạy đúng code của
// backend như khi Tiện ích gọi. In ra ai nhận và máy nào đẩy được.
//
//   node scripts/sendTestRejection.js 00830                         ngày gần nhất đã chốt điểm của người này
//   node scripts/sendTestRejection.js 00830 2026-12-29              ngày chỉ định
//   node scripts/sendTestRejection.js 00830 --reason "Xem câu 4.2"  lý do tự nhập
//   node scripts/sendTestRejection.js --remove                      gỡ mọi lệnh từ chối và thông báo đã thử
//
// Chỉ gửi cho các tài khoản trong RECIPIENTS bên dưới, tránh gửi nhầm cho mọi tổ trưởng và KSNB.
// Mọi lý do đều bắt đầu bằng "Thử thông báo" để nhận ra và gỡ được.
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mysql = require("mysql2");
const moment = require("moment");
const webPush = require("web-push");
const env = require("../src/config/env");
const createDailyRepository = require("../src/modules/daily/daily.repository");
const createUserUnits = require("../src/modules/userUnits");
const createIntegrationService = require("../src/modules/integration/integration.service");
const createRejectionNotifier = require("../src/modules/integration/integration.rejection");
const createNotificationsRepository = require("../src/modules/notifications/notifications.repository");
const createNotificationsService = require("../src/modules/notifications/notifications.service");
const createPush = require("../src/modules/notifications/notifications.push");

const RECIPIENTS = ["VLH-09802", "VLH-00000"]; // tài khoản nhận thử
const MARK = "Thử thông báo";
const ACTOR = "THU"; // người gỡ, ghi vào deleted_by
const DAY = "YYYY-MM-DD";
const USAGE =
  'Cách dùng: node scripts/sendTestRejection.js <mã NV> [YYYY-MM-DD] [--reason "lý do"] | --remove';

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
const db = pool.promise();

const remove = async () => {
  const [responses] = await db.query(
    `UPDATE tb_daily_score_response SET deleted_at = NOW(), deleted_by = ?
     WHERE deleted_at IS NULL AND agreed = 0 AND reason LIKE ?`,
    [ACTOR, `${MARK}%`]
  );
  const [notifications] = await db.query(
    `UPDATE tb_notification SET deleted_at = NOW(), deleted_by = ?
     WHERE deleted_at IS NULL AND title LIKE 'Không đồng ý điểm%' AND body LIKE ?`,
    [ACTOR, `%Lý do: ${MARK}%`]
  );
  console.log(
    `Đã gỡ ${responses.affectedRows} lệnh từ chối và ${notifications.affectedRows} thông báo thử. Phiếu điểm giữ nguyên.`
  );
};

const nameOf = (user) => `${user.user_type}-${user.ma_nv}`;

// Module thông báo của backend, thêm phần in kết quả
const createNotifications = () => {
  const repository = createNotificationsRepository(pool);
  const owners = new Map(); // địa chỉ đẩy → tài khoản
  const client = {
    sendNotification: async (subscription, ...rest) => {
      const owner = owners.get(subscription.endpoint);
      try {
        const result = await webPush.sendNotification(subscription, ...rest);
        console.log(`  Đẩy tới máy của ${owner}: đã gửi`);
        return result;
      } catch (error) {
        const hint = [401, 403].includes(error.statusCode) ? " (đăng ký theo khoá cũ)" : "";
        console.log(`  Đẩy tới máy của ${owner}: lỗi ${error.statusCode || error.message}${hint}`);
        throw error;
      }
    },
  };
  const push = createPush(env.webPush, client);
  const service = createNotificationsService({
    repository: {
      ...repository,
      insert: async (users, ...rest) => {
        const saved = await repository.insert(users, ...rest);
        console.log(`  Chuông: ${saved.map(nameOf).join(", ")}`);
        return saved;
      },
      findDevices: async (users) => {
        const devices = await repository.findDevices(users);
        devices.forEach((device) => owners.set(device.endpoint, nameOf(device)));
        if (!devices.length) console.log("  Đẩy: chưa có máy nào bật thông báo");
        return devices;
      },
    },
    push,
  });
  return {
    ...service,
    notify: (users, ...rest) =>
      service.notify(users.filter((user) => RECIPIENTS.includes(nameOf(user))), ...rest),
  };
};

const findLastDay = async (maNv) => {
  const [[row]] = await db.query(
    `SELECT DATE_FORMAT(MAX(s.score_date), '%Y-%m-%d') AS day
     FROM tb_daily_sheet s
     JOIN tb_daily_sheet_worker w ON w.id_sheet = s.id_sheet
     WHERE s.deleted_at IS NULL AND s.confirmed_at IS NOT NULL
       AND w.ma_nv = ? AND w.status = 'present'`,
    [maNv]
  );
  if (!row.day) throw new Error(`${maNv} chưa có ngày nào đã chốt điểm.`);
  return row.day;
};

const parseArgs = (args) => {
  const rest = [...args];
  const at = rest.indexOf("--reason");
  const [, text] = at >= 0 ? rest.splice(at, 2) : [];
  const [maNv, day] = rest;
  if (
    !/^\d+$/.test(maNv || "") ||
    rest.length > 2 ||
    (day && !moment(day, DAY, true).isValid()) ||
    (at >= 0 && !text?.trim())
  ) {
    throw new Error(USAGE);
  }
  // Gửi lại y như lý do đang chờ thì backend không báo thêm, nên kèm giờ
  const time = moment().format("HH:mm:ss");
  return { maNv, day, reason: `${MARK} ${time}: ${text?.trim() || "nhờ xem lại điểm"}` };
};

const main = async () => {
  if (process.argv[2] === "--remove" && process.argv.length === 3) return remove();
  const { maNv, day, reason } = parseArgs(process.argv.slice(2));
  const date = day || (await findLastDay(maNv));
  const notify = createRejectionNotifier({
    notifications: createNotifications(),
    userUnits: createUserUnits(pool),
  });
  let sending = null; // backend không chờ gửi xong, script thì phải chờ
  const service = createIntegrationService(createDailyRepository(pool), {
    onRejected: (...args) => {
      sending = notify(...args);
      return sending;
    },
  });
  const item = await service.respond({ date, ma_nv: maNv, agreed: false, reason });
  console.log(
    `${maNv} - ${item.ten_nv} (${item.ten_bo_phan}) từ chối ${item.score} điểm ngày ${date}. ${reason}`
  );
  await sending;
  return undefined;
};

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
