// backend/src/modules/daily/daily.score.js
// Hàm thuần (không SQL): điểm và tiền thưởng của một NLĐ trong ngày.
// Mỗi người có 10 điểm. Hạng mục có tiêu chí không đạt thì trừ điểm của hạng mục đó MỘT LẦN, dù
// không đạt một hay nhiều tiêu chí. Không trừ xuống dưới 0.
const MAX_SCORE = 10;
const DEFAULT_DEDUCT = 2; // hạng mục mới, chưa cấu hình điểm trừ

// criteria: tiêu chí đã chốt trong phiếu, failedIds: Set mã tiêu chí không đạt
// → { score, deductions: [{ id_category, name_category, deduct_points }] }
const scoreOf = (criteria, failedIds) => {
  const byCategory = new Map();
  criteria
    .filter((c) => failedIds.has(c.id))
    .forEach((c) => {
      byCategory.set(c.id_category, {
        id_category: c.id_category,
        name_category: c.name_category,
        deduct_points: c.deduct_points ?? DEFAULT_DEDUCT,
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
    .reduce((best, band) => (!best || band.min_score > best.min_score ? band : best), null)
    ?.amount ?? 0;

module.exports = { MAX_SCORE, DEFAULT_DEDUCT, scoreOf, bonusOf };
