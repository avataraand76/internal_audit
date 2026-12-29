// backend/scripts/seedDailySampleTest.js
// Dữ liệu MẪU cho chấm điểm hằng ngày (chỉ bảng tb_daily_*): phiếu của mọi bộ phận trong các ngày chỉ
// định, theo ĐÚNG checklist, điểm trừ đang dùng hôm nay (không tạo, không sửa checklist). Câu trả lời,
// lỗi và người chuyển tạm chọn NGẪU NHIÊN trên NLĐ thật nên mỗi lỗi đều ghi chú "Dữ liệu mẫu". Mọi phiếu
// có created_by = 'MAU'.
//
//   node scripts/seedDailySampleTest.js 2026-12-01 2026-12-29 --dry   chạy thử, không lưu gì
//   node scripts/seedDailySampleTest.js 2026-12-01 2026-12-29         tạo (bỏ qua phiếu đã có)
//   node scripts/seedDailySampleTest.js --remove                      xoá phiếu mẫu, giữ phiếu chấm tay
//   node scripts/seedDailySampleTest.js --clear                       xoá MỌI phiếu, kể cả phiếu chấm tay;
//                                                                     giữ checklist và cấu hình
//
// NLĐ và vắng nghỉ lấy từ Hi-TimeSheet của đúng từng ngày. Bỏ qua Chủ nhật và ngày nghỉ. Một số phiếu để
// thiếu khoá của một hoặc cả hai bên nên điểm chưa chốt.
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
const { SELF, AUDIT } = require("../src/modules/daily/daily.answers");
const { roleOf, isLeader } = require("../src/modules/daily/daily.roles");
const { indexAbsences, buildRoster } = require("../src/modules/daily/daily.roster");
const { itemLetter } = require("../src/modules/daily/daily.score");

const ACTOR = "MAU";
const NOTE = "Dữ liệu mẫu";
const DAY = "YYYY-MM-DD";
const TIME = "YYYY-MM-DD HH:mm:ss";

const NOT_SCORED = { past: 0.03, today: 0.15 }; // tỉ lệ bộ phận chưa có phiếu
// Tỉ lệ các bên đã khoá: cả hai, chỉ tổ trưởng, chỉ KSNB, còn lại là chưa bên nào
const LOCKS = { past: [0.9, 0.05, 0.03], today: [0.4, 0.3, 0.1] };
const WORKER_FAIL = 0.004; // mỗi NLĐ, mỗi tiêu chí: tổ trưởng ghi không đạt
const SELF_NO = 0.02; // tổ trưởng trả lời No mà không chọn ai
const AUDIT_NO = 0.02; // KSNB chấm No (tổ trưởng bị trừ)
const GUESTS_PER_DAY = 3; // người chuyển tạm sang bộ phận khác

const TABLES = [
  "tb_daily_image",
  "tb_daily_violation",
  "tb_daily_answer",
  "tb_daily_sheet_worker",
  "tb_daily_sheet_unlock",
  "tb_daily_score_response",
  "tb_daily_sheet",
];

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

const chance = (rate) => Math.random() < rate;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const remove = () =>
  repository.inTransaction(async (conn) => {
    const [sheets] = await conn.query("SELECT id_sheet FROM tb_daily_sheet WHERE created_by = ?", [
      ACTOR,
    ]);
    const ids = sheets.map((row) => row.id_sheet);
    if (ids.length) {
      await conn.query(
        `DELETE i FROM tb_daily_image i
         JOIN tb_daily_violation v ON v.id_violation = i.id_violation WHERE v.id_sheet IN (?)`,
        [ids]
      );
      for (const table of TABLES.slice(1)) {
        await conn.query(`DELETE FROM ${table} WHERE id_sheet IN (?)`, [ids]);
      }
    }
    console.log(`Đã xoá ${ids.length} phiếu mẫu.`);
  });

const clear = async () => {
  for (const table of TABLES) {
    await repository.db.query(`TRUNCATE TABLE ${table}`);
    console.log(`Đã xoá ${table}`);
  }
};

// Các bộ phận có phiếu mẫu trong ngày: [{ pb, bp, criteria, roster }], roster đã chuyển tạm vài người
const planDay = async (date, isToday, { units, unitOfSql, criteriaOf, foremen }) => {
  const sqlIds = [...unitOfSql.keys()];
  const [workers, leaveCodes, quit, heldRows] = await Promise.all([
    isToday ? attendance.findWorkers(sqlIds) : attendance.findWorkersOn(date, sqlIds),
    attendance.findLeaveCodes(date),
    repository.findQuit(date),
    repository.findHeldWorkers(date), // người đã được tính ở phiếu có sẵn
  ]);
  const held = new Set(heldRows.map((row) => row.ma_nv));
  const workersByUnit = new Map();
  workers
    .filter((worker) => !held.has(worker.ma_nv))
    .forEach(({ id_sql: idSql, ...worker }) => {
      const id = unitOfSql.get(Number(idSql));
      if (!workersByUnit.has(id)) workersByUnit.set(id, []);
      workersByUnit
        .get(id)
        .push({ ...worker, role: roleOf(worker.kh, foremen.has(worker.ma_nv)) });
    });
  const absences = indexAbsences({ leaveCodes, quit });

  const plan = [];
  for (const pb of units.phongBan) {
    for (const bp of pb.boPhan) {
      const criteria = criteriaOf(bp.id);
      const roster = buildRoster(workersByUnit.get(bp.id) || [], absences);
      if (!criteria.length || !roster.some((w) => w.status === "present")) continue;
      if (await repository.findSheet(repository.db, date, bp.id)) continue;
      if (chance(isToday ? NOT_SCORED.today : NOT_SCORED.past)) continue;
      plan.push({ pb, bp, criteria, roster, guests: [] });
    }
  }
  const lines = plan.filter(({ bp }) => /^CHUYỀN\b/i.test(bp.name.trim()));
  for (let i = 0; i < GUESTS_PER_DAY && lines.length > 1; i += 1) {
    const [from, to] = [pick(lines), pick(lines)];
    const worker = pick(
      from.roster.filter((w) => w.status === "present" && !isLeader(w.role) && !w.home_bo_phan)
    );
    if (from === to || !worker) continue;
    from.roster = from.roster.filter((w) => w !== worker);
    to.roster = [...to.roster, { ...worker, home_bo_phan: from.bp.id }];
    to.guests.push(worker.ma_nv);
  }
  return plan;
};

// Câu trả lời và lỗi của một phiếu → { answers: [[id, side, isYes]], violations: [[mã NV, tiêu chí, side]] }
const scoreSheet = ({ criteria, roster, guests }, isPartial) => {
  const present = roster.filter((w) => w.status === "present" && !isLeader(w.role));
  const violations = new Map();
  const fail = (maNv, criterion, side) =>
    violations.set(`${maNv}|${criterion.id}`, [maNv, criterion, side]);
  // Người chuyển tạm phải có lỗi ở nơi chuyển tới
  guests.forEach((maNv) => fail(maNv, pick(criteria), SELF));

  const answers = [];
  criteria.forEach((c) => {
    present.forEach((w) => chance(WORKER_FAIL) && fail(w.ma_nv, c, SELF));
    const isFailed = [...violations.values()].some(([, x]) => x === c);
    // Phiếu đang chấm dở: còn vài câu chưa trả lời
    if (isFailed || !isPartial || chance(0.5)) {
      answers.push([c.id, SELF, !isFailed && !chance(SELF_NO)]);
    }
    if (isPartial && chance(0.6)) return;
    const isAuditNo = chance(AUDIT_NO);
    answers.push([c.id, AUDIT, !isAuditNo]);
    const worker = isAuditNo && chance(0.5) && present.length ? pick(present) : null;
    if (worker && !violations.has(`${worker.ma_nv}|${c.id}`)) fail(worker.ma_nv, c, AUDIT);
  });
  return { answers, violations: [...violations.values()] };
};

const failedItemsOf = ({ items }) => {
  if (!items?.length) return null;
  const letters = items.map((_, i) => itemLetter(i));
  return JSON.stringify([...new Set([pick(letters), pick(letters)])].sort());
};

const ROLLBACK = new Error("Chạy thử");

const seedDay = async (date, context, isDry) => {
  const isToday = date === moment().format(DAY);
  const at = (time) => moment.min(moment(`${date} ${time}`), moment()).format(TIME);
  const [scoredAt, selfAt, auditAt] = [at("09:30"), at("16:00"), at("16:30")];
  const plan = await planDay(date, isToday, context);
  const bonusBands = (await repository.bonusBands.findFrom(date))[0]?.values || [];
  const stats = {
    date, phieu: 0, chot: 0, thieu_khoa: 0, nld: 0, nghi: 0, loi: 0, loi_ksnb: 0, ksnb_no: 0, chuyen_tam: 0,
  };

  const work = async (conn) => {
    for (const item of plan) {
      const { pb, bp, criteria, roster, guests } = item;
      const [both, onlySelf, onlyAudit] = isToday ? LOCKS.today : LOCKS.past;
      const dice = Math.random();
      const selfLocked = dice < both + onlySelf;
      const auditLocked = dice < both || (dice >= both + onlySelf && dice < both + onlySelf + onlyAudit);
      const isFinal = selfLocked && auditLocked;
      const { answers, violations } = scoreSheet(item, !selfLocked && !auditLocked);

      const idSheet = await repository.ensureSheet(
        conn,
        {
          score_date: date,
          id_bo_phan: bp.id,
          id_phong_ban: pb.id,
          ten_bo_phan: bp.name,
          ten_phong_ban: pb.name,
          criteria,
          bonus_bands: bonusBands,
        },
        ACTOR
      );
      await repository.replaceSheetWorkers(conn, idSheet, roster, ACTOR);
      if (answers.length) {
        await conn.query(
          `INSERT INTO tb_daily_answer
             (id_sheet, id_daily_criteria, side, is_yes, created_at, created_by, updated_by) VALUES ?`,
          [answers.map(([id, side, isYes]) => [idSheet, id, side, isYes ? 1 : 0, scoredAt, ACTOR, ACTOR])]
        );
      }
      if (violations.length) {
        await conn.query(
          `INSERT INTO tb_daily_violation
             (id_sheet, ma_nv, id_daily_criteria, failed_items, note, side, created_at, created_by,
              updated_by) VALUES ?`,
          [
            violations.map(([maNv, c, side]) => [
              idSheet, maNv, c.id, failedItemsOf(c), NOTE, side, scoredAt, ACTOR, ACTOR,
            ]),
          ]
        );
      }
      await conn.query(
        `UPDATE tb_daily_sheet
         SET self_confirmed_at = ?, self_confirmed_by = ?, audit_confirmed_at = ?,
             audit_confirmed_by = ?, confirmed_at = ?, confirmed_by = ?, created_at = ?
         WHERE id_sheet = ?`,
        [
          selfLocked ? selfAt : null, selfLocked ? ACTOR : null,
          auditLocked ? auditAt : null, auditLocked ? ACTOR : null,
          isFinal ? auditAt : null, isFinal ? ACTOR : null,
          scoredAt, idSheet,
        ]
      );
      stats.phieu += 1;
      stats[isFinal ? "chot" : "thieu_khoa"] += 1;
      stats.nld += roster.length;
      stats.nghi += roster.filter((worker) => worker.status === "leave").length;
      stats.loi += violations.length;
      stats.loi_ksnb += violations.filter(([, , side]) => side === AUDIT).length;
      stats.ksnb_no += answers.filter(([, side, isYes]) => side === AUDIT && !isYes).length;
      stats.chuyen_tam += guests.length;
    }
    if (isDry) throw ROLLBACK;
  };
  await repository.inTransaction(work).catch((error) => {
    if (error !== ROLLBACK) throw error;
  });
  return stats;
};

const main = async () => {
  if (process.argv[2] === "--remove") return remove();
  if (process.argv[2] === "--clear") return clear();

  const from = moment(process.argv[2], DAY, true);
  const to = moment(process.argv[3], DAY, true);
  const isDry = process.argv[4] === "--dry";
  if (
    !from.isValid() || !to.isValid() || to.isBefore(from) || to.isAfter(moment(), "day") ||
    (process.argv[4] && !isDry)
  ) {
    throw new Error(
      "Cách dùng: node scripts/seedDailySampleTest.js <từ ngày> <đến ngày> [--dry] | --remove | --clear"
    );
  }
  const units = await loadUnits();
  // Checklist của hôm nay dùng cho mọi ngày, vì ngày cũ có thể chưa có checklist
  const criteriaOf = await checklistService.loadCriteria(moment().format(DAY), units);
  const boPhanIds = units.phongBan
    .flatMap((pb) => pb.boPhan.map((bp) => bp.id))
    .filter((id) => criteriaOf(id).length);
  if (!boPhanIds.length) throw new Error("Chưa có checklist nào đang dùng.");
  const context = {
    units,
    criteriaOf,
    unitOfSql: new Map(
      (await repository.findSourceIds(boPhanIds)).map((row) => [Number(row.id_sql), row.id])
    ),
    foremen: new Set(await repository.findForemen()),
  };

  const rows = [];
  for (const day = from.clone(); !day.isAfter(to); day.add(1, "day")) {
    const date = day.format(DAY);
    if (day.day() === 0 || (await repository.findHoliday(date))) continue;
    rows.push(await seedDay(date, context, isDry));
  }
  console.table(rows);
  console.log(isDry ? "Chạy thử: KHÔNG lưu gì." : "Đã tạo dữ liệu mẫu.");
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
