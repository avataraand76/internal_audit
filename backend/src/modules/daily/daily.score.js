// backend/src/modules/daily/daily.score.js
// Hàm thuần (không SQL): điểm và tiền thưởng của NLĐ trong ngày.
// Mỗi người có 10 điểm. Nhóm có tiêu chí không đạt thì trừ điểm của cả nhóm MỘT LẦN, dù không
// đạt một hay nhiều tiêu chí. Không trừ xuống dưới 0.
const { isLeader, appliesTo } = require("./daily.roles");

const MAX_SCORE = 10;
const DEFAULT_DEDUCT = 2; // nhóm chưa có điểm trừ

const parseJson = (value) =>
  typeof value === "string" ? JSON.parse(value) : value;

// Mục con của tiêu chí: chữ a, b, c... theo vị trí
const MAX_ITEMS = 26;
const itemLetter = (index) => String.fromCharCode(97 + index);

// Checklist chỉ có một nhóm trong phiếu (các nhóm khác đang ẩn) thì đánh số lại từ 1: nhóm 4 → 1, câu 4.2 → 1.2.
// Có từ hai nhóm thì giữ số như ở trang cấu hình.
const renumberSingleGroup = (criteria) => {
  const groupsOf = new Map();
  criteria.forEach((c) => {
    if (!groupsOf.has(c.id_checklist)) groupsOf.set(c.id_checklist, new Set());
    groupsOf.get(c.id_checklist).add(c.id_group);
  });
  return criteria.map((c) =>
    c.group_no && groupsOf.get(c.id_checklist).size === 1
      ? { ...c, group_no: 1, codename: String(c.codename).replace(/^\d+(?=\.)/, "1") }
      : c
  );
};

// Tiêu chí đã chốt trong phiếu. Phiếu trước khi có checklist chia theo hạng mục: đọc hạng mục
// như một nhóm, không thuộc checklist nào.
const readCriteria = (value) =>
  renumberSingleGroup(
    parseJson(value).map(({ id_category, name_category, ...c }) =>
      id_category === undefined
        ? c
        : {
            ...c,
            id_checklist: null,
            name_checklist: null,
            id_group: id_category,
            name_group: name_category,
          }
    )
  );

// criteria: kết quả readCriteria; failed: Map mã tiêu chí không đạt → mục con không đạt (["a", "d"],
// null nếu tiêu chí không có mục con)
// → { score, deductions: [{ id_checklist, name_checklist, id_group, name_group, deduct_points,
//                           criteria }] }
// deductions[].criteria: các tiêu chí không đạt của nhóm, [{ id_criteria, codename, name_criteria,
// failed_items: ["a. Đeo thẻ"] }]
const scoreOf = (criteria, failed) => {
  const byGroup = new Map();
  criteria
    .filter((c) => failed.has(c.id))
    .forEach((c) => {
      if (!byGroup.has(c.id_group)) {
        byGroup.set(c.id_group, {
          id_checklist: c.id_checklist,
          name_checklist: c.name_checklist,
          id_group: c.id_group,
          name_group: c.name_group,
          deduct_points: c.deduct_points ?? DEFAULT_DEDUCT,
          criteria: [],
        });
      }
      byGroup.get(c.id_group).criteria.push({
        id_criteria: c.id,
        codename: c.codename,
        name_criteria: c.name,
        failed_items: (c.items || []).flatMap((item, i) =>
          failed.get(c.id)?.includes(itemLetter(i)) ? [`${itemLetter(i)}. ${item}`] : []
        ),
      });
    });
  const deductions = [...byGroup.values()];
  const total = deductions.reduce((sum, item) => sum + item.deduct_points, 0);
  return { score: Math.max(0, MAX_SCORE - total), deductions };
};

// Các nhóm người này đạt hết, được giữ điểm của nhóm: [{ id_checklist, name_checklist, id_group, name_group,
// add_points }]. Tổng add_points chỉ bằng điểm trong ngày khi điểm trừ của các nhóm trong phiếu cộng lại đúng
// MAX_SCORE. Tổ trưởng, quản lý hiện chưa ai chấm nên không có nhóm nào.
const additionsOf = (criteria, failed, worker) => {
  if (isLeader(worker.role)) return [];
  const own = criteria.filter((c) => appliesTo(c, worker));
  const failedGroups = new Set(
    criteria.filter((c) => failed.has(c.id)).map((c) => c.id_group)
  );
  const passed = new Map();
  own
    .filter((c) => !failedGroups.has(c.id_group) && !passed.has(c.id_group))
    .forEach((c) =>
      passed.set(c.id_group, {
        id_checklist: c.id_checklist,
        name_checklist: c.name_checklist,
        id_group: c.id_group,
        name_group: c.name_group,
        add_points: c.deduct_points ?? DEFAULT_DEDUCT,
      })
    );
  return [...passed.values()];
};

// bands: [{ min_score, amount }]. Lấy mức cao nhất đạt được; dưới mọi mức thì không thưởng.
const bonusOf = (bands, score) =>
  bands
    .filter((band) => score >= band.min_score)
    .reduce(
      (best, band) => (!best || band.min_score > best.min_score ? band : best),
      null
    )?.amount ?? 0;

// failures: [{ id_sheet, ma_nv, id_daily_criteria, failed_items }]
// → Map "phiếu|mã NV" → Map mã tiêu chí → mục con không đạt (như tham số failed của scoreOf)
const indexFailures = (failures) => {
  const index = new Map();
  failures.forEach((row) => {
    const key = `${row.id_sheet}|${row.ma_nv}`;
    if (!index.has(key)) index.set(key, new Map());
    index.get(key).set(row.id_daily_criteria, parseJson(row.failed_items));
  });
  return index;
};

// Điểm của từng NLĐ trong các phiếu, theo tiêu chí, mức trừ và mức thưởng đã chốt trong phiếu.
// workers, failures: dòng NLĐ và lỗi của các phiếu đó. Người nghỉ: có leave, không có điểm.
// → [{ sheet, ma_nv, ten_nv, role, leave, score, bonus, additions, deductions }]
const scoreSheets = (sheets, workers, failures) => {
  const failedOf = indexFailures(failures);
  const sheetOf = new Map(
    sheets.map((sheet) => [
      sheet.id_sheet,
      {
        sheet,
        criteria: readCriteria(sheet.criteria),
        bands: parseJson(sheet.bonus_bands) || [],
      },
    ])
  );
  return workers.map(({ id_sheet, ma_nv, ten_nv, role, status, leave_label }) => {
    const { sheet, criteria, bands } = sheetOf.get(id_sheet);
    const worker = { sheet, ma_nv, ten_nv, role };
    if (status !== "present") {
      return {
        ...worker,
        leave: leave_label || "Nghỉ",
        score: null,
        bonus: 0,
        additions: [],
        deductions: [],
      };
    }
    const failed = failedOf.get(`${id_sheet}|${ma_nv}`) || new Map();
    const { score, deductions } = scoreOf(criteria, failed);
    return {
      ...worker,
      leave: null,
      score,
      bonus: bonusOf(bands, score),
      additions: additionsOf(criteria, failed, worker),
      deductions,
    };
  });
};

module.exports = {
  MAX_SCORE,
  DEFAULT_DEDUCT,
  MAX_ITEMS,
  itemLetter,
  scoreOf,
  bonusOf,
  parseJson,
  renumberSingleGroup,
  readCriteria,
  indexFailures,
  scoreSheets,
};
