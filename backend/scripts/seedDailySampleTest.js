// backend/scripts/seedDailySampleTest.js
// Dữ liệu MẪU cho chấm điểm hằng ngày (chỉ bảng tb_daily_*): 1 checklist 10 tiêu chí cho 4 xưởng
// và phiếu đã chấm của mọi bộ phận trong các ngày chỉ định. Lỗi được chọn NGẪU NHIÊN trên NLĐ
// thật nên mỗi lỗi đều ghi chú "Dữ liệu mẫu". Mọi dòng có created_by = 'MAU'.
//
//   node scripts/seedDailySampleTest.js 2026-12-21 2026-12-23   tạo (bỏ qua phiếu đã có)
//   node scripts/seedDailySampleTest.js --remove                xoá phiếu mẫu và checklist mẫu
//                                                               (giữ checklist đã có người sửa)
//   node scripts/seedDailySampleTest.js --clear                 xoá MỌI phiếu, kể cả phiếu chấm
//                                                               tay; giữ checklist và cấu hình
//
// NLĐ và vắng nghỉ lấy từ bảng chấm công của đúng từng ngày. Bỏ qua Chủ nhật. Một số bộ phận
// được để chưa chấm hoặc chưa xác nhận.
require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mysql = require("mysql2");
const moment = require("moment");
const createDailyRepository = require("../src/modules/daily/daily.repository");
const createCriteriaRepository = require("../src/modules/criteria/criteria.repository");
const { toUnitTree } = require("../src/modules/criteria/criteria.service");
const createChecklistService = require("../src/modules/daily/daily.checklist.service");
const createHiTimeSheet = require("../src/database/hiTimeSheet");
const { hiTimeSheet } = require("../src/config/env");
const createDailyAttendance = require("../src/modules/daily/daily.attendance");
const { indexAbsences, buildRoster } = require("../src/modules/daily/daily.roster");

const ACTOR = "MAU";
const NOTE = "Dữ liệu mẫu";
const XUONG = [10, 30, 24, 31]; // XƯỞNG 1, 2, 3, 4
const NOT_SCORED = 0.04; // tỉ lệ bộ phận chưa có phiếu
const NOT_CONFIRMED = 0.07; // tỉ lệ phiếu đã chấm nhưng chưa xác nhận

const CHECKLIST = "Checklist mẫu 4 xưởng";
// [nhóm, điểm trừ, [tên, mô tả, tỉ lệ không đạt]...]
const SAMPLES = [
  ["An toàn lao động", 6, [
    ["Mang đầy đủ bảo hộ lao động", "Khẩu trang, găng tay, bao tay thép... theo đúng vị trí làm việc.", 0.012],
    ["Không đeo tai nghe khi làm việc", "Trừ trường hợp đeo máy trợ thính.", 0.006],
    ["Tắt máy khi rời vị trí", "Tắt nguồn máy may, bàn ủi khi nghỉ giữa giờ và khi ra về.", 0.008],
  ]],
  ["CT-PAT", 2, [
    ["Đeo thẻ nhân viên đúng quy định", "Thẻ đeo ở vị trí dễ thấy trong suốt giờ làm việc.", 0.015],
  ]],
  ["LEAN", 2, [
    ["Giữ vị trí làm việc gọn gàng (5S)", "Không để vải vụn, chỉ thừa, vật dụng cá nhân trên bàn máy.", 0.018],
  ]],
  ["Phòng ngừa kim loại", 2, [
    ["Quản lý kim, kéo cá nhân", "Kéo có dây buộc, kim gãy được đổi và ghi sổ ngay.", 0.007],
  ]],
  ["QMS", 2, [
    ["Làm đúng quy trình công đoạn", "Đúng rập mẫu, đúng mật độ mũi chỉ theo tài liệu kỹ thuật.", 0.01],
    ["Tự kiểm tra hàng trước khi chuyển", "Không chuyển hàng lỗi sang công đoạn sau.", 0.012],
  ]],
  ["Trật tự nội vụ", 2, [
    ["Đi làm đúng giờ", "Có mặt tại vị trí khi bắt đầu ca và sau giờ nghỉ trưa.", 0.01],
    ["Không dùng điện thoại trong giờ làm", "Trừ trường hợp được quản lý cho phép.", 0.014],
  ]],
];
const FAIL_RATES = new Map(
  SAMPLES.flatMap(([, , criteria]) => criteria.map(([name, , rate]) => [name, rate]))
);

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
const repository = createDailyRepository(pool);
const attendance = createDailyAttendance(createHiTimeSheet(hiTimeSheet));
const criteriaRepository = createCriteriaRepository(pool);
const loadUnits = async () => toUnitTree(await criteriaRepository.findUnits());
const checklistService = createChecklistService({
  repository: repository.checklists,
  criteriaRepository,
  loadUnits,
  inTransaction: repository.inTransaction,
  db: repository.db,
});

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
    const [checklists] = await conn.query(
      `SELECT c.id_checklist FROM tb_daily_checklist c
       WHERE c.created_by = ?
         AND NOT EXISTS (SELECT 1 FROM tb_daily_checklist_version v
                         WHERE v.id_checklist = c.id_checklist AND v.created_by <> ?)`,
      [ACTOR, ACTOR]
    );
    const checklistIds = checklists.map((row) => row.id_checklist);
    if (checklistIds.length) {
      await conn.query(
        `DELETE c FROM tb_daily_criteria c
         JOIN tb_daily_group g ON g.id_group = c.id_group WHERE g.id_checklist IN (?)`,
        [checklistIds]
      );
      await conn.query(
        `DELETE p FROM tb_daily_group_point p
         JOIN tb_daily_group g ON g.id_group = p.id_group WHERE g.id_checklist IN (?)`,
        [checklistIds]
      );
      for (const table of [
        "tb_daily_group",
        "tb_daily_checklist_version",
        "tb_daily_checklist",
      ]) {
        await conn.query(`DELETE FROM ${table} WHERE id_checklist IN (?)`, [checklistIds]);
      }
    }
    console.log(`Đã xoá ${ids.length} phiếu, ${checklistIds.length} checklist mẫu.`);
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

// Checklist mẫu phải có từ ngày đầu tiên thì các ngày cũ mới hiện đủ bộ phận
const backdateChecklist = async (date) => {
  const db = pool.promise();
  await db.query(
    `UPDATE tb_daily_checklist_version v
     JOIN tb_daily_checklist c ON c.id_checklist = v.id_checklist
     SET v.updated_at = v.updated_at, v.created_at = ?
     WHERE c.created_by = ? AND v.version_no = 1 AND v.created_at > ?`,
    [date, ACTOR, date]
  );
  await db.query(
    `UPDATE tb_daily_group_point p
     JOIN tb_daily_group g ON g.id_group = p.id_group
     JOIN tb_daily_checklist c ON c.id_checklist = g.id_checklist
     JOIN (SELECT id_group, MIN(effective_from) AS first_day FROM tb_daily_group_point
           WHERE deleted_at IS NULL GROUP BY id_group) f
       ON f.id_group = p.id_group AND f.first_day = p.effective_from
     SET p.updated_at = p.updated_at, p.effective_from = ?
     WHERE c.created_by = ? AND p.deleted_at IS NULL AND p.effective_from > ?`,
    [date, ACTOR, date]
  );
  await db.query(
    `UPDATE tb_daily_checklist SET updated_at = updated_at, created_at = ?
     WHERE created_by = ? AND created_at > ?`,
    [date, ACTOR, date]
  );
};

// Bỏ qua nếu đã có checklist mẫu
const seedChecklist = async () => {
  const [existing] = await repository.db.query(
    "SELECT 1 FROM tb_daily_checklist WHERE created_by = ? AND deleted_at IS NULL LIMIT 1",
    [ACTOR]
  );
  if (existing.length) {
    console.log("Đã có checklist mẫu.");
    return;
  }
  await checklistService.create(
    {
      name_checklist: CHECKLIST,
      phong_ban_ids: XUONG,
      bo_phan_ids: [],
      groups: SAMPLES.map(([name, points, criteria]) => ({
        name_group: name,
        deduct_points: points,
        criteria: criteria.map(([nameCriteria, description]) => ({
          name_criteria: nameCriteria,
          description,
        })),
      })),
    },
    ACTOR
  );
};

const seedDay = async (date, units, unitOfSql) => {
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

  const bonusBands = (await repository.bonusBands.findFrom(date))[0]?.values || [];

  await repository.inTransaction(async (conn) => {
    for (const pb of units.phongBan.filter((unit) => XUONG.includes(unit.id))) {
      for (const bp of pb.boPhan) {
        const roster = buildRoster(workersByUnit.get(bp.id) || [], absences);
        const applied = await checklistService.criteriaOn(date, units, bp.id);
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
            criteria: applied,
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
              const rate = FAIL_RATES.get(c.name) ?? 0;
              if (Math.random() >= rate) return;
              // Lỗi của ngày cũ: khoảng một nửa đã khắc phục (không có ảnh)
              const done = !isToday && Math.random() < 0.5;
              violations.push([
                idSheet, worker.ma_nv, c.id, NOTE,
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
  await seedChecklist();
  await backdateChecklist(from.format("YYYY-MM-DD"));
  const units = await loadUnits();
  const boPhanIds = units.phongBan
    .filter((unit) => XUONG.includes(unit.id))
    .flatMap((unit) => unit.boPhan.map((bp) => bp.id));
  const unitOfSql = new Map(
    (await repository.findSourceIds(boPhanIds)).map((row) => [Number(row.id_sql), row.id])
  );
  const rows = [];
  for (const day = from.clone(); !day.isAfter(to); day.add(1, "day")) {
    if (day.day() === 0) continue;
    rows.push(await seedDay(day.format("YYYY-MM-DD"), units, unitOfSql));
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
