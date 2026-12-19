// backend/src/modules/phases/phases.scoring.js
// Tính điểm một bộ phận trong một đợt. Giữ nguyên luật của GET /total-point cũ, chỉ đổi
// nguồn: tiêu chí ĐÃ CHỐT của đợt (tb_phase_department_criteria_test + tb_phase_criteria_test)
// thay cho tiêu chí đang áp dụng hôm nay.
//
// applicable: tiêu chí áp dụng cho bộ phận trong đợt [{ id_criteria, id_category,
//             failing_point_type, red_star }]
// failedIds : id tiêu chí bị chấm "không đạt"
const CATEGORY = { ATLD: 1, PNKL: 4, QMS: 5, TTNV: 6 };

const computeTotalPoint = (applicable, failedIds) => {
  const failedSet = new Set(failedIds.map(Number));
  const failed = applicable.filter((c) => failedSet.has(Number(c.id_criteria)));
  const totalCriteria = applicable.length;

  // Số tiêu chí điểm liệt loại 2 theo hạng mục
  const failingType2Map = {};
  // Số tiêu chí của ATLĐ, PNKL, QMS
  const categoryCounts = {};
  applicable.forEach((c) => {
    if (c.failing_point_type === 2) {
      failingType2Map[c.id_category] = (failingType2Map[c.id_category] || 0) + 1;
    }
    if ([CATEGORY.ATLD, CATEGORY.PNKL, CATEGORY.QMS].includes(c.id_category)) {
      categoryCounts[c.id_category] = (categoryCounts[c.id_category] || 0) + 1;
    }
  });

  let deductPoints = 0;
  let hasRedStar = false;
  let hasTypeTwoQMS = false;
  let hasTypeTwoATLD = false;
  let hasTypeTwoTTNV = false;
  let hasTypeThree = false;
  const deductedCategories = new Set();
  const hasPNKLKnockout = failed.some((c) => c.failing_point_type === 3);

  failed.forEach((c) => {
    if (Number(c.red_star) === 1) hasRedStar = true;
    switch (c.failing_point_type) {
      case 0: // thường; PNKL đã bị điểm liệt thì không trừ thêm
        if (c.id_category !== CATEGORY.PNKL || !hasPNKLKnockout) deductPoints += 1;
        break;
      case 1: // sao đỏ kiểu cũ, không còn dùng
        deductPoints += 1;
        break;
      case 2: // điểm liệt: trừ cả số tiêu chí loại 2 của hạng mục, mỗi hạng mục một lần
        if (!deductedCategories.has(c.id_category)) {
          deductPoints += failingType2Map[c.id_category] || 0;
          deductedCategories.add(c.id_category);
        }
        if (c.id_category === CATEGORY.ATLD) hasTypeTwoATLD = true;
        if (c.id_category === CATEGORY.QMS) hasTypeTwoQMS = true;
        if (c.id_category === CATEGORY.TTNV) hasTypeTwoTTNV = true;
        break;
      case 3: // điểm liệt sao đỏ PNKL: trừ toàn bộ tiêu chí PNKL, một lần
        if (!hasTypeThree) {
          deductPoints += categoryCounts[CATEGORY.PNKL] || 0;
          hasTypeThree = true;
        }
        break;
      default:
        break;
    }
  });

  const totalPoint = totalCriteria
    ? Math.max(0, Math.round(((totalCriteria - deductPoints) / totalCriteria) * 100))
    : 100;

  return {
    total_point: totalPoint,
    has_red_star: hasRedStar,
    has_type_two_qms: hasTypeTwoQMS,
    has_type_two_atld: hasTypeTwoATLD,
    has_type_two_ttnv: hasTypeTwoTTNV,
    has_type_three: hasTypeThree,
    deducted_points: deductPoints,
    total_criteria: totalCriteria,
    category_counts: categoryCounts,
    failing_type2_counts: failingType2Map,
  };
};

module.exports = { computeTotalPoint };
