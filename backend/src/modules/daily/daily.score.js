// backend/src/modules/daily/daily.score.js
// Hàm thuần (không SQL): điểm và tiền thưởng của NLĐ trong ngày.
// Mỗi người có 10 điểm. Hạng mục có tiêu chí không đạt thì trừ điểm của hạng mục đó MỘT LẦN, dù
// không đạt một hay nhiều tiêu chí. Không trừ xuống dưới 0.
const MAX_SCORE = 10;
const DEFAULT_DEDUCT = 2; // hạng mục mới, chưa cấu hình điểm trừ

// criteria: tiêu chí đã chốt trong phiếu, failedIds: Set mã tiêu chí không đạt
// → { score, deductions: [{ id_category, name_category, deduct_points, criteria }] }
// deductions[].criteria: các tiêu chí không đạt của hạng mục, [{ id, codename, name }]
const scoreOf = (criteria, failedIds) => {
  const byCategory = new Map();
  criteria
    .filter((c) => failedIds.has(c.id))
    .forEach((c) => {
      if (!byCategory.has(c.id_category)) {
        byCategory.set(c.id_category, {
          id_category: c.id_category,
          name_category: c.name_category,
          deduct_points: c.deduct_points ?? DEFAULT_DEDUCT,
          criteria: [],
        });
      }
      byCategory.get(c.id_category).criteria.push({
        id_criteria: c.id,
        codename: c.codename,
        name_criteria: c.name,
      });
    });
  const deductions = [...byCategory.values()];
  const total = deductions.reduce((sum, item) => sum + item.deduct_points, 0);
  return { score: Math.max(0, MAX_SCORE - total), deductions };
};

// bands: [{ min_score, amount }]. Lấy mức cao nhất đạt được; dưới mọi mức thì không thưởng.
const bonusOf = (bands, score) =>
  bands
    .filter((band) => score >= band.min_score)
    .reduce(
      (best, band) => (!best || band.min_score > best.min_score ? band : best),
      null
    )?.amount ?? 0;

const parseJson = (value) =>
  typeof value === "string" ? JSON.parse(value) : value;

// failures: [{ id_sheet, ma_nv, id_daily_criteria }] → Map "phiếu|mã NV" → Set mã tiêu chí
const indexFailures = (failures) => {
  const index = new Map();
  failures.forEach((row) => {
    const key = `${row.id_sheet}|${row.ma_nv}`;
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(row.id_daily_criteria);
  });
  return index;
};

// Điểm của từng NLĐ trong các phiếu, theo tiêu chí, mức trừ và mức thưởng đã chốt trong phiếu.
// workers, failures: dòng NLĐ và lỗi của các phiếu đó. Người nghỉ: có leave, không có điểm.
// → [{ sheet, ma_nv, ten_nv, leave, score, bonus, deductions }]
const scoreSheets = (sheets, workers, failures) => {
  const failedOf = indexFailures(failures);
  const sheetOf = new Map(
    sheets.map((sheet) => [
      sheet.id_sheet,
      {
        sheet,
        criteria: parseJson(sheet.criteria),
        bands: parseJson(sheet.bonus_bands) || [],
      },
    ])
  );
  return workers.map(({ id_sheet, ma_nv, ten_nv, status, leave_label }) => {
    const { sheet, criteria, bands } = sheetOf.get(id_sheet);
    const worker = { sheet, ma_nv, ten_nv };
    if (status !== "present") {
      return {
        ...worker,
        leave: leave_label || "Nghỉ",
        score: null,
        bonus: 0,
        deductions: [],
      };
    }
    const failed = failedOf.get(`${id_sheet}|${ma_nv}`) || new Set();
    const { score, deductions } = scoreOf(criteria, failed);
    return {
      ...worker,
      leave: null,
      score,
      bonus: bonusOf(bands, score),
      deductions,
    };
  });
};

module.exports = {
  MAX_SCORE,
  DEFAULT_DEDUCT,
  scoreOf,
  bonusOf,
  parseJson,
  indexFailures,
  scoreSheets,
};
