// backend/scripts/seedDailySampleTest.js
// Dữ liệu MẪU cho chấm điểm hằng ngày (chỉ bảng tb_daily_*): 10 tiêu chí cá nhân cho 4 xưởng
// và phiếu đã chấm của mọi bộ phận trong các ngày chỉ định. Lỗi được chọn NGẪU NHIÊN trên NLĐ
// thật nên mỗi lỗi đều ghi chú "Dữ liệu mẫu". Mọi dòng có created_by = 'MAU'.
//
//   node scripts/seedDailySampleTest.js 2026-12-21 2026-12-23   tạo (bỏ qua phiếu đã có)
//   node scripts/seedDailySampleTest.js --remove                xoá phiếu mẫu và tiêu chí mẫu
//   node scripts/seedDailySampleTest.js --clear                 xoá MỌI phiếu, kể cả phiếu chấm
//                                                               tay; giữ tiêu chí và cấu hình
//
// NLĐ và vắng nghỉ lấy từ bảng chấm công của đúng từng ngày. Bỏ qua Chủ nhật. Một số bộ phận
// được để chưa chấm hoặc chưa xác nhận.
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mysql = require("mysql2");
const moment = require("moment");
const createDailyRepository = require("../src/modules/daily/daily.repository");
const createCriteriaRepository = require("../src/modules/criteria/criteria.repository");
const { toUnitTree } = require("../src/modules/criteria/criteria.service");
const { idList, resolveBoPhan, hashOf } = require("../src/modules/criteria/criteria.scope");
const { toSnapshot } = require("../src/modules/daily/daily.service");
const createHiTimeSheet = require("../src/database/hiTimeSheet");
const { hiTimeSheet } = require("../src/config/env");
const createDailyAttendance = require("../src/modules/daily/daily.attendance");
const { indexAbsences, buildRoster } = require("../src/modules/daily/daily.roster");
const { DEFAULT_DEDUCT } = require("../src/modules/daily/daily.score");

const ACTOR = "MAU";
const NOTE = "Dữ liệu mẫu";
const XUONG = [10, 30, 24, 31]; // XƯỞNG 1, 2, 3, 4
const NOT_SCORED = 0.04; // tỉ lệ bộ phận chưa có phiếu
const NOT_CONFIRMED = 0.07; // tỉ lệ phiếu đã chấm nhưng chưa xác nhận

// [mã, id_category, tên, mô tả, tỉ lệ không đạt]
const SAMPLES = [
  ["CN01", 1, "Mang đầy đủ bảo hộ lao động", "Khẩu trang, găng tay, bao tay thép... theo đúng vị trí làm việc.", 0.012],
  ["CN02", 1, "Không đeo tai nghe khi làm việc", "Trừ trường hợp đeo máy trợ thính.", 0.006],
  ["CN03", 1, "Tắt máy khi rời vị trí", "Tắt nguồn máy may, bàn ủi khi nghỉ giữa giờ và khi ra về.", 0.008],
  ["CN04", 2, "Đeo thẻ nhân viên đúng quy định", "Thẻ đeo ở vị trí dễ thấy trong suốt giờ làm việc.", 0.015],
  ["CN05", 3, "Giữ vị trí làm việc gọn gàng (5S)", "Không để vải vụn, chỉ thừa, vật dụng cá nhân trên bàn máy.", 0.018],
  ["CN06", 4, "Quản lý kim, kéo cá nhân", "Kéo có dây buộc, kim gãy được đổi và ghi sổ ngay.", 0.007],
  ["CN07", 5, "Làm đúng quy trình công đoạn", "Đúng rập mẫu, đúng mật độ mũi chỉ theo tài liệu kỹ thuật.", 0.01],
  ["CN08", 5, "Tự kiểm tra hàng trước khi chuyển", "Không chuyển hàng lỗi sang công đoạn sau.", 0.012],
  ["CN09", 6, "Đi làm đúng giờ", "Có mặt tại vị trí khi bắt đầu ca và sau giờ nghỉ trưa.", 0.01],
  ["CN10", 6, "Không dùng điện thoại trong giờ làm", "Trừ trường hợp được quản lý cho phép.", 0.014],
];

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
const repository = createDailyRepository(pool);
const attendance = createDailyAttendance(createHiTimeSheet(hiTimeSheet));

const remove = () =>
  repository.inTransaction(async (conn) => {
    const [sheets] = await conn.query(
      "SELECT id_sheet FROM tb_daily_sheet WHERE created_by = ?",
      [ACTOR]
    );
    const ids = sheets.map((row) => row.id_sheet);
    if (ids.length) {
      await conn.query(
        `DELETE i FROM tb_daily_image i
         JOIN tb_daily_violation v ON v.id_violation = i.id_violation WHERE v.id_sheet IN (?)`,
        [ids]
      );
      await conn.query("DELETE FROM tb_daily_violation WHERE id_sheet IN (?)", [ids]);
      await conn.query("DELETE FROM tb_daily_sheet_worker WHERE id_sheet IN (?)", [ids]);
      await conn.query("DELETE FROM tb_daily_sheet_unlock WHERE id_sheet IN (?)", [ids]);
      await conn.query("DELETE FROM tb_daily_score_response WHERE id_sheet IN (?)", [ids]);
      await conn.query("DELETE FROM tb_daily_sheet WHERE id_sheet IN (?)", [ids]);
    }
    await conn.query(
      `DELETE v FROM tb_daily_criteria_version v
       JOIN tb_daily_criteria c ON c.id_daily_criteria = v.id_daily_criteria
       WHERE c.created_by = ?`,
      [ACTOR]
    );
    const [criteria] = await conn.query("DELETE FROM tb_daily_criteria WHERE created_by = ?", [
      ACTOR,
    ]);
    console.log(`Đã xoá ${ids.length} phiếu, ${criteria.affectedRows} tiêu chí mẫu.`);
  });

const clear = async () => {
  for (const table of [
    "tb_daily_image",
    "tb_daily_violation",
    "tb_daily_sheet_worker",
    "tb_daily_sheet_unlock",
    "tb_daily_score_response",
    "tb_daily_sheet",
  ]) {
    await pool.promise().query(`TRUNCATE TABLE ${table}`);
    console.log(`Đã xoá ${table}`);
  }
};

// Tiêu chí mẫu phải có từ ngày đầu tiên thì các ngày cũ mới hiện đủ bộ phận
const backdateCriteria = async (date) => {
  const db = pool.promise();
  await db.query(
    `UPDATE tb_daily_criteria_version v
     JOIN tb_daily_criteria c ON c.id_daily_criteria = v.id_daily_criteria
     SET v.updated_at = v.updated_at, v.created_at = ?
     WHERE c.created_by = ? AND v.version_no = 1 AND v.created_at > ?`,
    [date, ACTOR, date]
  );
  await db.query(
    `UPDATE tb_daily_criteria SET updated_at = updated_at, created_at = ?
     WHERE created_by = ? AND created_at > ?`,
    [date, ACTOR, date]
  );
};

const seedCriteria = async () => {
  for (const [codename, idCategory, name, description] of SAMPLES) {
    if (await repository.codenameTaken(codename, 0)) {
      console.log(`Bỏ qua ${codename}: mã đã có.`);
      continue;
    }
    const snapshot = toSnapshot({
      id_category: idCategory,
      codename,
      name_criteria: name,
      description,
      phong_ban_ids: XUONG,
      bo_phan_ids: [],
    });
    await repository.inTransaction(async (conn) => {
      const id = await repository.insertCriterion(conn, snapshot, ACTOR);
      await repository.insertVersion(conn, id, 1, hashOf(snapshot), snapshot, ACTOR);
    });
  }
};

// Nội dung và phạm vi tiêu chí theo phiên bản của ngày đó
const criteriaOn = async (date, current) => {
  const versions = new Map(
    (await repository.findVersionsOn(date)).map((row) => [row.id_daily_criteria, row])
  );
  return current
    .filter((c) => versions.has(c.id_daily_criteria))
    .map((c) => {
      const { version_no, data } = versions.get(c.id_daily_criteria);
      return { ...c, ...(typeof data === "string" ? JSON.parse(data) : data), version_no };
    });
};

const seedDay = async (date, units, currentCriteria, unitOfSql) => {
  const criteria = await criteriaOn(date, currentCriteria);
  const workersByUnit = new Map();
  (await attendance.findWorkersOn(date, [...unitOfSql.keys()])).forEach((worker) => {
    const id = unitOfSql.get(Number(worker.id_sql));
    if (!workersByUnit.has(id)) workersByUnit.set(id, []);
    workersByUnit.get(id).push(worker);
  });
  const absences = indexAbsences({
    leaveCodes: await attendance.findLeaveCodes(date),
    quit: await repository.findQuit(date),
  });
  const stats = { date, phieu: 0, chua_cham: 0, chua_xac_nhan: 0, nld: 0, nghi: 0, loi: 0, da_khac_phuc: 0 };
  const scoredAt = moment.min(moment(`${date} 09:30`), moment()).format("YYYY-MM-DD HH:mm:ss");
  const isToday = date === moment().format("YYYY-MM-DD");

  const valuesOf = async (store) => (await store.findFrom(date))[0]?.values || [];
  const bonusBands = await valuesOf(repository.bonusBands);
  const pointOf = new Map(
    (await valuesOf(repository.categoryPoints)).map((row) => [row.id_category, row.deduct_points])
  );

  await repository.inTransaction(async (conn) => {
    for (const pb of units.filter((unit) => XUONG.includes(unit.id))) {
      for (const bp of pb.boPhan) {
        const roster = buildRoster(workersByUnit.get(bp.id) || [], absences);
        const applied = criteria.filter((c) => resolveBoPhan(c, units).includes(bp.id));
        if (!roster.some((w) => w.status === "present") || !applied.length) continue;
        if (await repository.findSheet(conn, date, bp.id)) continue;
        if (Math.random() < NOT_SCORED) {
          stats.chua_cham += 1;
          continue;
        }
        const confirmed = Math.random() >= NOT_CONFIRMED;

        const idSheet = await repository.ensureSheet(
          conn,
          {
            score_date: date,
            id_bo_phan: bp.id,
            id_phong_ban: pb.id,
            ten_bo_phan: bp.name,
            ten_phong_ban: pb.name,
            criteria: applied.map((c) => ({
              id: c.id_daily_criteria,
              version_no: c.version_no,
              codename: c.codename,
              name: c.name_criteria,
              description: c.description || "",
              id_category: c.id_category,
              name_category: c.name_category,
              deduct_points: pointOf.get(c.id_category) ?? DEFAULT_DEDUCT,
            })),
            bonus_bands: bonusBands,
          },
          ACTOR
        );
        await repository.replaceSheetWorkers(conn, idSheet, roster, ACTOR);
        const violations = [];
        roster
          .filter((worker) => worker.status === "present")
          .forEach((worker) =>
            applied.forEach((c) => {
              const rate = SAMPLES.find(([codename]) => codename === c.codename)?.[4] ?? 0;
              if (Math.random() >= rate) return;
              // Lỗi của ngày cũ: khoảng một nửa đã khắc phục (không có ảnh)
              const done = !isToday && Math.random() < 0.5;
              violations.push([
                idSheet, worker.ma_nv, c.id_daily_criteria, NOTE,
                done ? moment(scoredAt).add(5, "hours").format("YYYY-MM-DD HH:mm:ss") : null,
                done ? ACTOR : null, scoredAt, ACTOR, ACTOR,
              ]);
            })
          );
        if (violations.length) {
          await conn.query(
            `INSERT INTO tb_daily_violation
               (id_sheet, ma_nv, id_daily_criteria, note, remediated_at, remediated_by,
                created_at, created_by, updated_by) VALUES ?`,
            [violations]
          );
        }
        await conn.query(
          `UPDATE tb_daily_sheet SET confirmed_at = ?, confirmed_by = ?, created_at = ?
           WHERE id_sheet = ?`,
          [confirmed ? scoredAt : null, confirmed ? ACTOR : null, scoredAt, idSheet]
        );
        stats.phieu += 1;
        if (!confirmed) stats.chua_xac_nhan += 1;
        stats.nld += roster.length;
        stats.nghi += roster.filter((worker) => worker.status === "leave").length;
        stats.loi += violations.length;
        stats.da_khac_phuc += violations.filter((row) => row[4]).length;
      }
    }
  });
  return stats;
};

const main = async () => {
  if (process.argv[2] === "--remove") return remove();
  if (process.argv[2] === "--clear") return clear();

  const from = moment(process.argv[2], "YYYY-MM-DD", true);
  const to = moment(process.argv[3], "YYYY-MM-DD", true);
  if (!from.isValid() || !to.isValid() || to.isBefore(from) || to.isAfter(moment(), "day")) {
    throw new Error("Cách dùng: node scripts/seedDailySampleTest.js <từ ngày> <đến ngày> | --remove | --clear");
  }
  await seedCriteria();
  await backdateCriteria(from.format("YYYY-MM-DD"));
  const units = toUnitTree(await createCriteriaRepository(pool).findUnits()).phongBan;
  const criteria = (await repository.findCriteria())
    .filter((c) => Number(c.is_active) === 1)
    .map((c) => ({
      ...c,
      phong_ban_ids: idList(c.phong_ban_ids),
      bo_phan_ids: idList(c.bo_phan_ids),
    }));
  const boPhanIds = units
    .filter((unit) => XUONG.includes(unit.id))
    .flatMap((unit) => unit.boPhan.map((bp) => bp.id));
  const unitOfSql = new Map(
    (await repository.findSourceIds(boPhanIds)).map((row) => [Number(row.id_sql), row.id])
  );
  const rows = [];
  for (const day = from.clone(); !day.isAfter(to); day.add(1, "day")) {
    if (day.day() === 0) continue;
    rows.push(await seedDay(day.format("YYYY-MM-DD"), units, criteria, unitOfSql));
  }
  console.table(rows);
};

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => {
    pool.end();
    // Kết nối SQL Server còn mở sẽ giữ tiến trình lại
    setTimeout(() => process.exit(), 500);
  });
