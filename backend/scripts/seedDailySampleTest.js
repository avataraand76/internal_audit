// backend/scripts/seedDailySampleTest.js
// Dữ liệu MẪU cho chấm điểm hằng ngày (chỉ bảng tb_daily_*): phiếu của mọi bộ phận trong các ngày chỉ
// định, theo ĐÚNG checklist, điểm trừ đang dùng hôm nay (không tạo, không sửa checklist). Câu trả lời,
// lỗi và người chuyển tạm chọn NGẪU NHIÊN trên NLĐ thật nên mỗi lỗi đều ghi chú "Dữ liệu mẫu". Mọi phiếu
// có created_by = 'MAU'.
//
//   node scripts/seedDailySampleTest.js 2026-12-01 2026-12-29 --dry   chạy thử, không lưu gì
//   node scripts/seedDailySampleTest.js 2026-12-01 2026-12-29         tạo (bỏ qua phiếu đã có)
//   node scripts/seedDailySampleTest.js 2026-12-01 2026-12-29 --fail 00533                           người này ngày nào đi làm cũng bị trừ điểm,
//                                                                     phiếu của họ luôn đã chốt
//   node scripts/seedDailySampleTest.js 2026-12-01 2026-12-01 --only 00533                           CHỈ tạo phiếu có một mình người này,
//                                                                     luôn bị trừ điểm và đã chốt; chỉ ngày cũ
//   node scripts/seedDailySampleTest.js --remove                      xoá phiếu mẫu, giữ phiếu chấm tay
//   node scripts/seedDailySampleTest.js --clear                       xoá MỌI phiếu, kể cả phiếu chấm tay;
//                                                                     giữ checklist và cấu hình
//
// NLĐ và vắng nghỉ lấy từ Hi-TimeSheet của đúng từng ngày. Bỏ qua Chủ nhật và ngày nghỉ. Một số phiếu để
// thiếu khoá nên điểm chưa chốt. Bên nào phải khoá: LOCK_SIDES ở daily.locks.js.
// Mỗi lúc chỉ chạy được một lượt (kể cả --dry, --remove, --clear, từ máy khác), vì hai lượt cùng ghi sẽ
// bị deadlock.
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
const {
  SELF,
  AUDIT,
  SCORE_SIDES,
} = require("../src/modules/daily/daily.answers");
const { LOCK_SIDES } = require("../src/modules/daily/daily.locks");
const { roleOf, isLeader } = require("../src/modules/daily/daily.roles");
const {
  indexAbsences,
  buildRoster,
} = require("../src/modules/daily/daily.roster");
const { itemLetter } = require("../src/modules/daily/daily.score");
const { appliesTo } = require("../src/modules/daily/daily.checklist");

const ACTOR = "MAU";
const NOTE = "Dữ liệu mẫu";
const DAY = "YYYY-MM-DD";
const TIME = "YYYY-MM-DD HH:mm:ss";

const NOT_SCORED = { past: 0.03, today: 0.15 }; // tỉ lệ bộ phận chưa có phiếu
// Tỉ lệ các bên đã khoá: cả hai, chỉ tổ trưởng, chỉ KSNB, còn lại là chưa bên nào
const LOCKS = { past: [0.9, 0.05, 0.03], today: [0.4, 0.3, 0.1] };
const WORKER_FAIL = 0.004; // mỗi NLĐ, mỗi tiêu chí: tổ trưởng ghi không đạt
const AUDIT_NO = 0.02; // KSNB chấm lại thành No, kèm một người không đạt
const AUDIT_SCORES = SCORE_SIDES.includes(AUDIT); // KSNB chỉ xem thì không tạo lỗi, câu trả lời của KSNB
const GUESTS_PER_DAY = 3; // người chuyển tạm sang bộ phận khác

// Mọi bên phải khoá đã khoá thì điểm được chốt, như daily.locks.js
const isFinalWith = (selfLocked, auditLocked) =>
  (selfLocked || !LOCK_SIDES.includes(SELF)) &&
  (auditLocked || !LOCK_SIDES.includes(AUDIT));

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

// Giữ khoá trên MySQL tới khi script kết thúc; bị tắt ngang thì MySQL tự nhả
const lockRun = async () => {
  const conn = await repository.db.getConnection();
  const [[{ locked }]] = await conn.query("SELECT GET_LOCK(?, 0) AS locked", [
    `seedDailySampleTest.${process.env.DB_NAME}`,
  ]);
  if (Number(locked) !== 1) {
    throw new Error(
      "Đang có một lượt khác của script này chạy. Đợi lượt đó xong rồi chạy lại."
    );
  }
};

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
// failCode: mã NV luôn phải có lỗi, null = không có ai
// isOnly: chỉ một phiếu, trong phiếu chỉ có failCode
const planDay = async (
  date,
  isToday,
  { units, unitOfSql, criteriaOf, foremen, failCode, isOnly }
) => {
  const sqlIds = [...unitOfSql.keys()];
  const [workers, leaveCodes, quit, heldRows, sheets] = await Promise.all([
    isToday
      ? attendance.findWorkers(sqlIds)
      : attendance.findWorkersOn(date, sqlIds),
    attendance.findLeaveCodes(date),
    repository.findQuit(date),
    repository.findHeldWorkers(date), // người đã được tính ở phiếu có sẵn
    repository.findDaySheets(date),
  ]);
  const scored = new Set(sheets.map((sheet) => sheet.id_bo_phan));
  const held = new Set(heldRows.map((row) => row.ma_nv));
  const workersByUnit = new Map();
  workers
    .filter((worker) => !held.has(worker.ma_nv))
    .forEach(({ id_sql: idSql, ...worker }) => {
      const id = unitOfSql.get(Number(idSql));
      if (!workersByUnit.has(id)) workersByUnit.set(id, []);
      workersByUnit.get(id).push({
        ...worker,
        role: roleOf(worker.kh, foremen.has(worker.ma_nv)),
      });
    });
  const absences = indexAbsences({ leaveCodes, quit });

  const plan = [];
  for (const pb of units.phongBan) {
    for (const bp of pb.boPhan) {
      const criteria = criteriaOf(bp.id);
      const roster = buildRoster(workersByUnit.get(bp.id) || [], absences);
      if (!criteria.length || !roster.some((w) => w.status === "present"))
        continue;
      if (scored.has(bp.id)) continue;
      const target = roster.find(
        (w) => w.ma_nv === failCode && w.status === "present"
      );
      if (isOnly) {
        if (target)
          plan.push({ pb, bp, criteria, roster: [target], guests: [], target });
        continue;
      }
      if (!target && chance(isToday ? NOT_SCORED.today : NOT_SCORED.past))
        continue;
      plan.push({ pb, bp, criteria, roster, guests: [], target });
    }
  }
  const lines = plan.filter(({ bp }) => /^CHUYỀN\b/i.test(bp.name.trim()));
  for (let i = 0; i < GUESTS_PER_DAY && lines.length > 1; i += 1) {
    const [from, to] = [pick(lines), pick(lines)];
    const worker = pick(
      from.roster.filter(
        (w) =>
          w.status === "present" &&
          !isLeader(w.role) &&
          !w.home_bo_phan &&
          w.ma_nv !== failCode
      )
    );
    if (from === to || !worker) continue;
    from.roster = from.roster.filter((w) => w !== worker);
    to.roster = [...to.roster, { ...worker, home_bo_phan: from.bp.id }];
    to.guests.push(worker.ma_nv);
  }
  return plan;
};

// Câu trả lời và lỗi của một phiếu → { answers: [[id, side, isYes]], violations: [[mã NV, tiêu chí, side]] }
const scoreSheet = ({ criteria, roster, guests, target }, isPartial) => {
  const present = roster.filter(
    (w) => w.status === "present" && !isLeader(w.role)
  );
  const violations = new Map();
  const fail = (maNv, criterion, side) =>
    violations.set(`${maNv}|${criterion.id}`, [maNv, criterion, side]);
  // Một tiêu chí bất kỳ áp dụng cho chức vụ của người này
  const failAny = (worker, side) => {
    const own = criteria.filter((c) => appliesTo(c, worker));
    if (own.length) fail(worker.ma_nv, pick(own), side);
  };
  // Người chuyển tạm phải có lỗi ở nơi chuyển tới
  guests.forEach((maNv) => failAny(roster.find((w) => w.ma_nv === maNv), SELF));
  // Tổ trưởng, quản lý chỉ KSNB ghi lỗi được
  if (target && (AUDIT_SCORES || !isLeader(target.role)))
    failAny(target, isLeader(target.role) ? AUDIT : SELF);
  const isFailedBy = (criterion, side) =>
    [...violations.values()].some(
      ([, x, by]) => x === criterion && by === side
    );

  const answers = [];
  criteria.forEach((c) => {
    const own = present.filter((w) => appliesTo(c, w));
    own.forEach((w) => chance(WORKER_FAIL) && fail(w.ma_nv, c, SELF));
    const isFailed = isFailedBy(c, SELF);
    // Phiếu đang chấm dở: còn vài câu chưa trả lời
    if (isFailed || !isPartial || chance(0.5)) {
      answers.push([c.id, SELF, !isFailed]);
    }
    // Câu trả lời của KSNB ghi đè tổ trưởng nên chỉ có ở những câu KSNB chấm lại
    if (!isFailedBy(c, AUDIT)) {
      if (!AUDIT_SCORES || !own.length || !chance(AUDIT_NO)) return;
      const worker = pick(own);
      if (violations.has(`${worker.ma_nv}|${c.id}`)) return;
      fail(worker.ma_nv, c, AUDIT);
    }
    answers.push([c.id, AUDIT, false]);
  });
  return { answers, violations: [...violations.values()] };
};

const failedItemsOf = ({ items }) => {
  if (!items?.length) return null;
  const letters = items.map((_, i) => itemLetter(i));
  return JSON.stringify([...new Set([pick(letters), pick(letters)])].sort());
};

// Ghi mọi phiếu của một ngày bằng vài lệnh gộp, vì mỗi lệnh phải chờ một lượt đi về tới máy chủ.
// rows: [{ item (planDay), answers, violations (scoreSheet), selfLocked, auditLocked }]
const saveDay = async (
  conn,
  date,
  rows,
  bonusBands,
  { scoredAt, selfAt, auditAt }
) => {
  // Phiếu đã hết tiêu chí thì dùng lại, như ensureSheet
  await conn.query(
    `INSERT INTO tb_daily_sheet
       (score_date, id_bo_phan, id_phong_ban, ten_bo_phan, ten_phong_ban, criteria, bonus_bands,
        created_by, updated_by) VALUES ?
     ON DUPLICATE KEY UPDATE
       bonus_bands = IF(JSON_LENGTH(criteria) = 0, VALUES(bonus_bands), bonus_bands),
       criteria = IF(JSON_LENGTH(criteria) = 0, VALUES(criteria), criteria)`,
    [
      rows.map(({ item: { pb, bp, criteria } }) => [
        date,
        bp.id,
        pb.id,
        bp.name,
        pb.name,
        JSON.stringify(criteria),
        JSON.stringify(bonusBands),
        ACTOR,
        ACTOR,
      ]),
    ]
  );
  const [sheets] = await conn.query(
    "SELECT id_sheet, id_bo_phan FROM tb_daily_sheet WHERE score_date = ? AND id_bo_phan IN (?)",
    [date, rows.map(({ item }) => item.bp.id)]
  );
  const idOf = new Map(
    sheets.map((sheet) => [sheet.id_bo_phan, sheet.id_sheet])
  );
  const ids = [...idOf.values()];
  // Mọi dòng của các phiếu: toRows(row, id phiếu) → [giá trị các cột]
  const collect = (toRows) =>
    rows.flatMap((row) => toRows(row, idOf.get(row.item.bp.id)));

  await conn.query("DELETE FROM tb_daily_sheet_worker WHERE id_sheet IN (?)", [
    ids,
  ]);
  await conn.query(
    `INSERT INTO tb_daily_sheet_worker
       (id_sheet, ma_nv, ten_nv, role, home_bo_phan, status, leave_label, created_by, updated_by)
     VALUES ?`,
    [
      collect(({ item }, id) =>
        item.roster.map((w) => [
          id,
          w.ma_nv,
          w.ten_nv,
          w.role ?? null,
          w.home_bo_phan ?? null,
          w.status,
          w.leave_label,
          ACTOR,
          ACTOR,
        ])
      ),
    ]
  );
  const answers = collect((row, id) =>
    row.answers.map(([idCriteria, side, isYes]) => [
      id,
      idCriteria,
      side,
      isYes ? 1 : 0,
      scoredAt,
      ACTOR,
      ACTOR,
    ])
  );
  if (answers.length) {
    await conn.query(
      `INSERT INTO tb_daily_answer
         (id_sheet, id_daily_criteria, side, is_yes, created_at, created_by, updated_by) VALUES ?`,
      [answers]
    );
  }
  const violations = collect((row, id) =>
    row.violations.map(([maNv, c, side]) => [
      id,
      maNv,
      c.id,
      failedItemsOf(c),
      NOTE,
      side,
      scoredAt,
      ACTOR,
      ACTOR,
    ])
  );
  if (violations.length) {
    await conn.query(
      `INSERT INTO tb_daily_violation
         (id_sheet, ma_nv, id_daily_criteria, failed_items, note, side, created_at, created_by,
          updated_by) VALUES ?`,
      [violations]
    );
  }
  // Các phiếu cùng tình trạng khoá thì cập nhật chung một lệnh
  for (const selfLocked of [true, false]) {
    for (const auditLocked of [true, false]) {
      const same = rows
        .filter(
          (row) =>
            row.selfLocked === selfLocked && row.auditLocked === auditLocked
        )
        .map((row) => idOf.get(row.item.bp.id));
      if (!same.length) continue;
      const isFinal = isFinalWith(selfLocked, auditLocked);
      const finalAt = LOCK_SIDES.includes(AUDIT) ? auditAt : selfAt;
      await conn.query(
        `UPDATE tb_daily_sheet
         SET self_confirmed_at = ?, self_confirmed_by = ?, audit_confirmed_at = ?,
             audit_confirmed_by = ?, confirmed_at = ?, confirmed_by = ?, created_at = ?
         WHERE id_sheet IN (?)`,
        [
          selfLocked ? selfAt : null,
          selfLocked ? ACTOR : null,
          auditLocked ? auditAt : null,
          auditLocked ? ACTOR : null,
          isFinal ? finalAt : null,
          isFinal ? ACTOR : null,
          scoredAt,
          same,
        ]
      );
    }
  }
};

const ROLLBACK = new Error("Chạy thử");

const seedDay = async (date, context, isDry) => {
  const isToday = date === moment().format(DAY);
  const at = (time) =>
    moment.min(moment(`${date} ${time}`), moment()).format(TIME);
  const [scoredAt, selfAt, auditAt] = [at("09:30"), at("16:00"), at("16:30")];
  const plan = await planDay(date, isToday, context);
  const bonusBands =
    (await repository.bonusBands.findFrom(date))[0]?.values || [];
  const stats = {
    date,
    phieu: 0,
    chot: 0,
    thieu_khoa: 0,
    nld: 0,
    nghi: 0,
    loi: 0,
    loi_ksnb: 0,
    ksnb_no: 0,
    chuyen_tam: 0,
    ...(context.failCode
      ? { [context.failCode]: "không tạo: nghỉ, hoặc đã có phiếu" }
      : {}),
  };

  const rows = plan.map((item) => {
    const { roster, guests, target } = item;
    const [both, onlySelf, onlyAudit] = isToday ? LOCKS.today : LOCKS.past;
    const dice = target ? 0 : Math.random(); // 0: cả hai bên đã khoá
    const selfLocked = dice < both + onlySelf;
    const auditLocked =
      LOCK_SIDES.includes(AUDIT) &&
      (dice < both ||
        (dice >= both + onlySelf && dice < both + onlySelf + onlyAudit));
    const { answers, violations } = scoreSheet(
      item,
      !selfLocked && !auditLocked
    );

    stats.phieu += 1;
    if (target) {
      stats[target.ma_nv] =
        violations
          .filter(([maNv]) => maNv === target.ma_nv)
          .map(([, c]) => c.codename)
          .join(", ") || "không ai chấm";
    }
    stats[isFinalWith(selfLocked, auditLocked) ? "chot" : "thieu_khoa"] += 1;
    stats.nld += roster.length;
    stats.nghi += roster.filter((worker) => worker.status === "leave").length;
    stats.loi += violations.length;
    stats.loi_ksnb += violations.filter(([, , side]) => side === AUDIT).length;
    stats.ksnb_no += answers.filter(
      ([, side, isYes]) => side === AUDIT && !isYes
    ).length;
    stats.chuyen_tam += guests.length;
    return { item, answers, violations, selfLocked, auditLocked };
  });
  if (!rows.length) return stats;

  await repository
    .inTransaction(async (conn) => {
      await saveDay(conn, date, rows, bonusBands, {
        scoredAt,
        selfAt,
        auditAt,
      });
      if (isDry) throw ROLLBACK;
    })
    .catch((error) => {
      if (error !== ROLLBACK) throw error;
    });
  return stats;
};

const main = async () => {
  if (["--remove", "--clear"].includes(process.argv[2])) {
    await lockRun();
    return process.argv[2] === "--remove" ? remove() : clear();
  }

  const from = moment(process.argv[2], DAY, true);
  const to = moment(process.argv[3], DAY, true);
  const options = process.argv.slice(4);
  const isDry = options.includes("--dry");
  const isOnly = options.includes("--only");
  const failAt = options.indexOf(isOnly ? "--only" : "--fail");
  const failCode = failAt >= 0 ? options[failAt + 1] : null;
  const known = (isDry ? 1 : 0) + (failAt >= 0 ? 2 : 0);
  if (
    !from.isValid() ||
    !to.isValid() ||
    to.isBefore(from) ||
    to.isAfter(moment(), "day") ||
    options.length !== known ||
    (failAt >= 0 && !/^\d+$/.test(failCode))
  ) {
    throw new Error(
      "Cách dùng: node scripts/seedDailySampleTest.js <từ ngày> <đến ngày> [--dry] [--fail <mã NV> | --only <mã NV>] | --remove | --clear"
    );
  }
  // Phiếu hôm nay chỉ có một người và đã khoá thì tổ trưởng không chấm được những người còn lại
  if (isOnly && !to.isBefore(moment(), "day")) {
    throw new Error(
      "--only chỉ tạo cho ngày trước hôm nay, để không chiếm phiếu thật của chuyền."
    );
  }
  await lockRun();
  const units = await loadUnits();
  // Checklist của hôm nay dùng cho mọi ngày, vì ngày cũ có thể chưa có checklist
  const criteriaOf = await checklistService.loadCriteria(
    moment().format(DAY),
    units
  );
  const boPhanIds = units.phongBan
    .flatMap((pb) => pb.boPhan.map((bp) => bp.id))
    .filter((id) => criteriaOf(id).length);
  if (!boPhanIds.length) throw new Error("Chưa có checklist nào đang dùng.");
  const context = {
    failCode,
    isOnly,
    units,
    criteriaOf,
    unitOfSql: new Map(
      (await repository.findSourceIds(boPhanIds)).map((row) => [
        Number(row.id_sql),
        row.id,
      ])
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
