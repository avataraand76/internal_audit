// backend/scripts/importDailyChecklists.js
// XOÁ SẠCH checklist chấm điểm cá nhân (checklist, nhóm, điểm trừ, tiêu chí, lịch sử phiên bản) rồi
// nhập lại từ scripts/dailyChecklists.json. Chạy trên DB khai trong backend/.env.
//
//   node scripts/importDailyChecklists.js                          xem trước, KHÔNG thay đổi gì
//   node scripts/importDailyChecklists.js --run                    sao lưu, xoá và nhập lại
//   node scripts/importDailyChecklists.js --restore <file>         xem trước việc khôi phục
//   node scripts/importDailyChecklists.js --restore <file> --run   khôi phục từ một file sao lưu
//
// - Ngày chấm đã mở của checklist theo đợt cũng bị xoá, mở lại trên web.
// - Mỗi lần --run đều sao lưu dữ liệu đang có vào backend/backups/ trước khi xoá.
// - Dừng lại nếu đã có phiếu chấm: phiếu và lỗi đã ghi trỏ tới mã tiêu chí, xoá sạch thì mã bị dùng lại.
// - Không đụng tới mức thưởng và tiêu chí phòng ban / bộ phận.
// - Checklist nhập lại tính là tạo hôm nay, nên không chấm bù được cho các ngày trước đó.
//
// dailyChecklists.json: danh sách checklist
//   units          "XƯỞNG 1" = cả phòng ban; "XƯỞNG 1 / QUẢN LÝ XƯỞNG 1" = chỉ bộ phận đó
//   schedule       lịch chấm: "daily" = hằng ngày (mặc định), "session" = theo đợt, chỉ chấm ngày được mở
//   deduct_points  điểm trừ của nhóm, áp dụng từ hôm nay
//   items          mục con a, b, c của tiêu chí (không ghi chữ cái)
const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mysql = require("mysql2");
const moment = require("moment");
const createDailyRepository = require("../src/modules/daily/daily.repository");
const createChecklistService = require("../src/modules/daily/daily.checklist.service");
const createCriteriaRepository = require("../src/modules/criteria/criteria.repository");
const { toUnitTree } = require("../src/modules/criteria/criteria.service");

const ACTOR = "EXCEL"; // hiện ở cột người sửa trong lịch sử phiên bản
const DATA_FILE = path.join(__dirname, "dailyChecklists.json");
const BACKUP_DIR = path.join(__dirname, "../backups");
const TABLES = [
  "tb_daily_checklist",
  "tb_daily_checklist_version",
  "tb_daily_audience",
  "tb_daily_group",
  "tb_daily_group_point",
  "tb_daily_criteria",
  "tb_daily_checklist_day",
];
// Bản sao lưu cũ không có các bảng này: ngày chấm (trước 29/12/2026), nhóm áp dụng (trước 30/12/2026)
const LATER_TABLES = { tb_daily_checklist_day: [], tb_daily_audience: [] };

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
const repository = createDailyRepository(pool);
const { db } = repository;
const criteriaRepository = createCriteriaRepository(pool);
const loadUnits = async () => toUnitTree(await criteriaRepository.findUnits());
const createService = (inTransaction) =>
  createChecklistService({
    repository: repository.checklists,
    criteriaRepository,
    loadUnits,
    inTransaction,
    db,
  });

const countRows = async () => {
  const counts = {};
  for (const table of TABLES) {
    const [[row]] = await db.query(`SELECT COUNT(*) AS total FROM ${table}`);
    counts[table] = row.total;
  }
  return counts;
};

const assertNoSheets = async () => {
  const [[{ total }]] = await db.query("SELECT COUNT(*) AS total FROM tb_daily_sheet");
  if (total) {
    throw new Error(
      `Đã có ${total} phiếu chấm nên không xoá checklist được. Sửa checklist trên web, hoặc nếu đó ` +
        "chỉ là phiếu thử thì xoá phiếu trước."
    );
  }
};

// "XƯỞNG 1 / QUẢN LÝ XƯỞNG 1" → mã phòng ban, bộ phận. Tên phải khớp đúng một đơn vị đang hoạt động.
const toScope = (names, phongBan) => {
  const find = (list, name, label) => {
    const found = list.filter((item) => item.name.trim() === name);
    if (found.length !== 1) {
      throw new Error(`${label} "${name}": tìm thấy ${found.length} đơn vị trên Hi-TimeSheet.`);
    }
    return found[0];
  };
  const scope = { phong_ban_ids: [], bo_phan_ids: [] };
  names.forEach((text) => {
    const [pbName, bpName] = text.split(" / ").map((name) => name.trim());
    const pb = find(phongBan, pbName, "Phòng ban");
    scope.phong_ban_ids.push(pb.id);
    if (bpName) scope.bo_phan_ids.push(find(pb.boPhan, bpName, "Bộ phận").id);
  });
  return scope;
};

const loadData = async () => {
  const { phongBan } = await loadUnits();
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")).map(({ units, ...checklist }) => ({
    ...checklist,
    ...toScope(units, phongBan),
  }));
};

// Nhập thử rồi hoàn tác: dữ liệu sai thì biết trước khi xoá
const rehearse = async (checklists) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const service = createService((work) => work(conn));
    for (const checklist of checklists) await service.create(checklist, ACTOR);
  } finally {
    await conn.rollback();
    conn.release();
  }
};

const backup = async () => {
  const tables = {};
  for (const table of TABLES) [tables[table]] = await db.query(`SELECT * FROM ${table}`);
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(BACKUP_DIR, `checklist_ca_nhan_${moment().format("YYYYMMDD_HHmmss")}.json`);
  const content = { database: process.env.DB_NAME, at: moment().format(), tables };
  fs.writeFileSync(file, JSON.stringify(content, null, 1), { flag: "wx" });
  console.log(`Đã sao lưu: ${file}`);
  return file;
};

const clear = async () => {
  for (const table of TABLES) await db.query(`TRUNCATE TABLE ${table}`);
};

const importAll = async (run) => {
  const checklists = await loadData();
  await rehearse(checklists);
  const groups = checklists.flatMap((checklist) => checklist.groups);
  console.log("Sẽ nhập:");
  console.table(
    checklists.map((checklist) => ({
      checklist: checklist.name_checklist,
      nhom: checklist.groups.length,
      tieu_chi: checklist.groups.reduce((sum, group) => sum + group.criteria.length, 0),
    }))
  );
  if (!run) return;

  const file = await backup();
  try {
    await clear();
    const service = createService(repository.inTransaction);
    for (const checklist of checklists) await service.create(checklist, ACTOR);
  } catch (error) {
    console.error(`Lỗi giữa chừng. Khôi phục bằng: --restore "${file}" --run`);
    throw error;
  }
  const saved = await countRows();
  const criteria = groups.reduce((sum, group) => sum + group.criteria.length, 0);
  if (
    saved.tb_daily_checklist !== checklists.length ||
    saved.tb_daily_group !== groups.length ||
    saved.tb_daily_criteria !== criteria
  ) {
    throw new Error(`Số dòng sau khi nhập không khớp. Bản sao lưu: ${file}`);
  }
  console.log(`Đã nhập ${checklists.length} checklist, ${groups.length} nhóm, ${criteria} tiêu chí.`);
};

// Giá trị trong file sao lưu → giá trị ghi vào DB: ngày giờ là chuỗi ISO, cột JSON là mảng / đối tượng
const toColumn = (value) => {
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  if (typeof value === "string" && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(value)) return new Date(value);
  return value;
};

const restore = async (file, run) => {
  const { tables: saved, at } = JSON.parse(fs.readFileSync(file, "utf8"));
  const tables = { ...LATER_TABLES, ...saved };
  const missing = TABLES.filter((table) => !Array.isArray(tables[table]));
  if (missing.length) throw new Error(`File sao lưu thiếu bảng: ${missing.join(", ")}`);
  console.log(`Sẽ khôi phục bản sao lưu lúc ${at}:`);
  console.table(Object.fromEntries(TABLES.map((table) => [table, tables[table].length])));
  if (!run) return;

  await backup();
  await clear();
  await repository.inTransaction(async (conn) => {
    for (const table of TABLES) {
      for (const row of tables[table]) {
        const columns = Object.keys(row);
        await conn.query(`INSERT INTO ${table} (??) VALUES (?)`, [
          columns,
          columns.map((column) => toColumn(row[column])),
        ]);
      }
    }
  });
  console.log("Đã khôi phục.");
};

const main = async () => {
  const args = process.argv.slice(2);
  const run = args.includes("--run");
  const at = args.indexOf("--restore");
  const file = at < 0 ? null : args[at + 1];
  const known = args.filter((arg, i) => arg === "--run" || i === at || (at >= 0 && i === at + 1));
  if (known.length !== args.length || (at >= 0 && (!file || file.startsWith("--")))) {
    throw new Error("Cách dùng: node scripts/importDailyChecklists.js [--restore <file>] [--run]");
  }

  console.log(`DB: ${process.env.DB_NAME} trên ${process.env.DB_HOST}`);
  await assertNoSheets();
  console.log("Đang có, sẽ bị xoá:");
  console.table(await countRows());
  await (file ? restore(file, run) : importAll(run));
  if (!run) console.log("Mới xem trước, chưa thay đổi gì. Thêm --run để thực hiện.");
};

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
