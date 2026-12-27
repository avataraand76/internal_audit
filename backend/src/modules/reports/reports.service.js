// backend/src/modules/reports/reports.service.js
// Báo cáo trên bản chốt theo đợt (giai đoạn 3, cấu trúc mới). Trả đúng định dạng API cũ.
//
// "Xưởng" trong báo cáo = phòng ban Hi-TimeSheet; riêng mọi phòng ban của công ty SIGP
// gom thành một nhóm "SIGP" như xưởng SIGP cũ, để các chỗ lọc SIGP ở giao diện, Excel,
// PDF vẫn dùng được.
const { computeTotalPoint } = require("../phases/phases.scoring");

const SIGP = "SIGP";

const workshopOf = (row) =>
  row.name_company === SIGP
    ? { key: SIGP, name: SIGP, company: SIGP, id: SIGP }
    : {
        key: `pb-${row.id_phong_ban}`,
        name: row.name_phong_ban,
        company: row.name_company,
        id: row.id_phong_ban,
      };

// Thứ tự: xưởng sản xuất trước, rồi phòng ban khác; Công Tiến, SIGP sau cùng
const workshopRank = (w) => [
  w.company === SIGP ? 2 : w.company && w.company !== "VLH" ? 1 : 0,
  /^XƯỞNG/i.test(w.workshopName || "") ? 0 : 1,
  w.workshopName || "",
];
const compareWorkshops = (a, b) => {
  const ra = workshopRank(a);
  const rb = workshopRank(b);
  return (
    ra[0] - rb[0] || ra[1] - rb[1] || ra[2].localeCompare(rb[2], "vi", { numeric: true })
  );
};

const key = (idPhase, idDepartment) => `${idPhase}:${idDepartment}`;

const groupBy = (rows, makeKey) => {
  const map = new Map();
  rows.forEach((row) => {
    const k = makeKey(row);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(row);
  });
  return map;
};

const createReportsService = (repository) => {
  const monthlyReport = async (month, year) => {
    const phases = await repository.findPhasesInMonth(month, year);
    if (!phases.length) {
      return {
        month,
        year,
        phases: [],
        workshops: [],
        summary: { totalDepartments: 0, totalPhases: 0 },
        message: "Không có dữ liệu cho tháng này",
      };
    }
    const phaseIds = phases.map((p) => p.id_phase);
    const [departmentRows, applicableRows, failedRows, storedRows] = await Promise.all([
      repository.findPhaseDepartments(phaseIds),
      repository.findApplicable(phaseIds),
      repository.findFailed(phaseIds),
      repository.findStoredPoints(phaseIds),
    ]);
    // Điểm đã lưu (giống báo cáo cũ); đợt chép từ lịch sử cần điểm này vì nội dung tiêu
    // chí lúc chấm không còn. Đợt mới luôn lưu điểm mỗi lần chấm nên hai số trùng nhau.
    const stored = new Map(storedRows.map((r) => [key(r.id_phase, r.id_department), r.total_point]));
    const applicable = groupBy(applicableRows, (r) => key(r.id_phase, r.id_department));
    const failed = groupBy(failedRows, (r) => key(r.id_phase, r.id_department));
    const inPhase = new Map(departmentRows.map((r) => [key(r.id_phase, r.id_department), r]));

    // Mọi bộ phận xuất hiện trong các đợt của tháng; tên lấy theo đợt mới nhất
    const order = new Map(phaseIds.map((id, i) => [id, i]));
    const departments = new Map();
    departmentRows
      .slice()
      .sort((a, b) => order.get(a.id_phase) - order.get(b.id_phase))
      .forEach((row) => departments.set(row.id_department, row));

    const phaseInfo = phases.map((phase) => ({
      id_phase: phase.id_phase,
      name_phase: phase.name_phase,
      // Bộ phận tạm ngưng HOẶC không thuộc đợt (không có tiêu chí áp dụng lúc tạo đợt)
      // đều coi là không hoạt động trong đợt đó
      inactiveDepartments: [...departments.keys()].filter((id) => {
        const row = inPhase.get(key(phase.id_phase, id));
        return !row || Number(row.is_inactive) === 1;
      }),
    }));

    const workshops = new Map();
    departments.forEach((dept, idDepartment) => {
      const phaseResults = phases.map((phase) => {
        const k = key(phase.id_phase, idDepartment);
        const fails = failed.get(k) || [];
        const result = computeTotalPoint(
          applicable.get(k) || [],
          fails.map((f) => f.id_criteria)
        );
        const knockouts = fails.filter((f) => [1, 2, 3].includes(f.failing_point_type));
        const hasKnockout = knockouts.length > 0;
        const score = stored.has(k) ? stored.get(k) : result.total_point;
        return {
          phaseId: phase.id_phase,
          phaseName: phase.name_phase,
          failedCount: fails.length,
          deductedPoints: result.deducted_points,
          scorePercentage: score,
          has_red_star: result.has_red_star,
          knockoutTypes: [...new Set(knockouts.map((f) => f.name_category))].join(", "),
          hasKnockout,
          needsHighlight: hasKnockout || score < 80,
        };
      });

      // Số tiêu chí tối đa = theo đợt mới nhất có bộ phận này
      const latest = [...phaseIds].reverse().find((id) => inPhase.has(key(id, idDepartment)));
      const workshop = workshopOf(dept);
      if (!workshops.has(workshop.key)) {
        workshops.set(workshop.key, {
          id: workshop.id,
          company: workshop.company,
          workshopName: workshop.name,
          departments: [],
        });
      }
      workshops.get(workshop.key).departments.push({
        id_department: idDepartment,
        name_department: dept.name_department,
        name_phong_ban: dept.name_phong_ban,
        max_points: (applicable.get(key(latest, idDepartment)) || []).length,
        phases: phaseResults,
      });
    });

    const workshopList = [...workshops.values()].sort(compareWorkshops);
    workshopList.forEach((w) =>
      w.departments.sort(
        (a, b) =>
          (a.name_phong_ban || "").localeCompare(b.name_phong_ban || "", "vi") ||
          a.name_department.localeCompare(b.name_department, "vi", { numeric: true })
      )
    );

    return {
      month,
      year,
      phases: phaseInfo,
      workshops: workshopList,
      summary: { totalDepartments: departments.size, totalPhases: phases.length },
    };
  };

  // { xưởng: { bộ phận: { đợt: { idTiêuChí: {...} } } } } như API cũ
  const violationImages = async (month, year) => {
    const rows = await repository.findImages(month, year);
    const result = {};
    rows.forEach((row) => {
      const w = workshopOf(row).name;
      const dept = row.name_department;
      result[w] ??= {};
      result[w][dept] ??= {};
      result[w][dept][row.name_phase] ??= {};
      result[w][dept][row.name_phase][row.id_criteria] = {
        criterionName: row.name_criteria,
        codename: row.codename,
        before: row.imgURL_before,
        after: row.imgURL_after,
        note_before: row.note_before,
        note_after: row.note_after,
      };
    });
    return result;
  };

  const errorCounts = async (idPhase, idDepartment) => {
    const [categories, counts] = await Promise.all([
      repository.findCategories(),
      repository.countFailedByCategory(idPhase, idDepartment),
    ]);
    const byCategory = new Map(counts.map((c) => [c.id_category, c.error_count]));
    return Object.fromEntries(
      categories.map((c) => [c.name_category, byCategory.get(c.id_category) || 0])
    );
  };

  const topErrors = async (month, year, { idPhase, company }) => {
    const rows = await repository.findFailedInMonth(month, year, { idPhase, company });
    if (!rows.length) return [];
    const byCriteria = new Map();
    rows.forEach((row) => {
      // Hàng đã sắp đợt mới nhất trước: tên/mã lấy theo phiên bản mới nhất trong tháng
      if (!byCriteria.has(row.id_criteria)) {
        byCriteria.set(row.id_criteria, {
          id_criteria: row.id_criteria,
          codename: row.codename,
          name_criteria: row.name_criteria,
          name_category: row.name_category,
          error_count: 0,
          departments: new Set(),
        });
      }
      const item = byCriteria.get(row.id_criteria);
      item.error_count += 1;
      item.departments.add(row.name_department);
    });
    const total = rows.length;
    return [...byCriteria.values()]
      .sort((a, b) => b.error_count - a.error_count)
      .slice(0, 10)
      .map((item) => ({
        ...item,
        departments: [...item.departments],
        error_rate: ((item.error_count * 100) / total).toFixed(1),
      }));
  };

  return { monthlyReport, violationImages, errorCounts, topErrors };
};

module.exports = createReportsService;
