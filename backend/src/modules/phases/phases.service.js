// backend/src/modules/phases/phases.service.js
// Đợt chấm điểm trên bản chốt (giai đoạn 2, cấu trúc mới).
const moment = require("moment");
const ApiError = require("../../utils/ApiError");
const { computeTotalPoint } = require("./phases.scoring");
const { resolveBoPhan, toSnapshot } = require("../criteria/criteria.scope");
const { toUnitTree } = require("../criteria/criteria.service");

const ROLE_ADMIN = 1;
const ROLE_SUPERVISOR = 2;

const parseJson = (value) => {
  if (typeof value !== "string") return value || {};
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
};

const toDateTime = (value) =>
  value ? moment(value).format("YYYY-MM-DD HH:mm:ss") : null;

// Hàng phẳng -> [{ id, name, departments: [{ id, name }] }] theo phòng ban, giống
// định dạng xưởng cũ (id = id phòng ban Hi-TimeSheet)
const groupByPhongBan = (rows) => {
  const groups = new Map();
  rows.forEach((row) => {
    if (!groups.has(row.id_phong_ban)) {
      groups.set(row.id_phong_ban, {
        id: row.id_phong_ban,
        name: row.name_phong_ban,
        company: row.name_company,
        departments: [],
      });
    }
    groups.get(row.id_phong_ban).departments.push({
      id: row.id_department,
      name: row.name_department,
    });
  });
  return [...groups.values()];
};

// Hàng tiêu chí -> [{ id, name, criteria: [...] }] theo hạng mục (định dạng API cũ)
const groupByCategory = (rows) => {
  const groups = new Map();
  rows.forEach((row) => {
    if (!groups.has(row.id_category)) {
      groups.set(row.id_category, { id: row.id_category, name: row.name_category, criteria: [] });
    }
    groups.get(row.id_category).criteria.push({
      id: row.id_criteria,
      codename: row.codename,
      name: row.name_criteria,
      description: row.description,
      failingPointType: row.failing_point_type,
      versionNo: row.version_no,
    });
  });
  return [...groups.values()];
};

// userUnits: phạm vi khắc phục theo phòng ban/bộ phận (modules/userUnits)
const createPhasesService = (repository, criteriaRepository, userUnits) => {
  // Lọc hàng có id_workshop/id_phong_ban + id_department theo phạm vi khắc phục của người dùng
  const inUnit = (unit, row) =>
    userUnits.contains(unit, row.id_phong_ban ?? row.id_workshop, row.id_department);

  // Tạo đợt + chốt tiêu chí (phiên bản hiện tại) và bộ phận (theo Hi-TimeSheet lúc này)
  const createPhase = async (body, actor) => {
    const name = typeof body?.name_phase === "string" ? body.name_phase.trim() : "";
    if (!name) throw ApiError.badRequest("Vui lòng nhập tên đợt.");

    const phase = {
      name_phase: name,
      date_recorded: moment().format("YYYY-MM-DD HH:mm:ss"),
      time_limit_start: toDateTime(body.time_limit_start),
      time_limit_end: toDateTime(body.time_limit_end),
      actor,
    };
    const units = toUnitTree(await criteriaRepository.findUnits());
    const unitIndex = new Map(units.phongBan.map((pb) => [pb.id, pb]));
    const companyOf = new Map(
      units.companies.flatMap((c) => c.phongBan.map((pb) => [pb.id, c.name]))
    );

    return repository.inTransaction(async (conn) => {
      const versions = await repository.findActiveCriteriaVersions(conn);
      if (!versions.length) {
        throw ApiError.badRequest("Chưa có tiêu chí nào đang dùng để tạo đợt.");
      }
      const idPhase = await repository.insertPhase(conn, phase);

      const criteria = [];
      const links = [];
      const departments = new Map();
      versions.forEach((row) => {
        const data = toSnapshot(parseJson(row.data));
        criteria.push([
          idPhase, row.id_criteria, row.id_version, row.version_no, data.id_category,
          data.codename, data.name_criteria, data.description, data.failing_point_type,
          data.red_star, actor, actor,
        ]);
        data.phong_ban_ids.forEach((pbId) => {
          const pb = unitIndex.get(pbId);
          if (!pb) return; // phòng ban đã ngừng trên Hi-TimeSheet
          const boPhan = resolveBoPhan({ phong_ban_ids: [pbId], bo_phan_ids: data.bo_phan_ids }, units.phongBan);
          boPhan.forEach((bpId) => {
            links.push([idPhase, bpId, row.id_criteria, actor, actor]);
            if (!departments.has(bpId)) {
              const bp = pb.boPhan.find((item) => item.id === bpId);
              departments.set(bpId, [
                idPhase, bpId, pbId, bp?.name || null, pb.name, companyOf.get(pbId) || null,
                0, actor, actor,
              ]);
            }
          });
        });
      });

      await repository.insertSnapshot(conn, {
        criteria,
        departments: [...departments.values()],
        links,
      });
      return {
        id_phase: idPhase,
        name_phase: phase.name_phase,
        date_recorded: phase.date_recorded,
        time_limit_start: phase.time_limit_start,
        time_limit_end: phase.time_limit_end,
        criteria_count: criteria.length,
        department_count: departments.size,
      };
    });
  };

  const deletePhase = async (idPhase) =>
    repository.inTransaction((conn) => repository.deletePhase(conn, idPhase));

  // GET /workshops/:userId?phaseId - bộ phận được chấm của đợt, bỏ bộ phận tạm ngưng
  // user = req.user { id_user, ma_nv, user_type }
  const userWorkshops = async (user, idPhase) => {
    if (!idPhase) return [];
    const rows = await repository.findPhaseDepartments(idPhase);
    // Kiểm soát viên (có hạng mục) xem mọi bộ phận; người khác chỉ thấy phạm vi khắc phục
    if (await repository.isCategorySupervisor(user.id_user)) return groupByPhongBan(rows);
    const unit = await userUnits.findUnit(user);
    return groupByPhongBan(rows.filter((row) => inUnit(unit, row)));
  };

  // GET /workshops?phaseId - mọi bộ phận của đợt (kể cả tạm ngưng), cho trang Quản lý đợt
  const allWorkshops = async (idPhase) =>
    idPhase
      ? groupByPhongBan(await repository.findPhaseDepartments(idPhase, { includeInactive: true }))
      : [];

  // GET /categories/:userId/:departmentId?phaseId - tiêu chí người chấm được chấm
  const scorerCategories = async (idUser, idDepartment, idPhase) =>
    idPhase
      ? groupByCategory(
          await repository.findApplicableCriteria(idPhase, idDepartment, { categoryUserId: idUser })
        )
      : [];

  // GET /supervised-categories/:userId/:departmentId?phaseId - bộ phận khắc phục
  const supervisedCategories = async (user, idDepartment, idPhase) => {
    if (!idPhase) return [];
    const department = await repository.findPhaseDepartment(idPhase, idDepartment);
    if (!department || !inUnit(await userUnits.findUnit(user), department)) return [];
    return groupByCategory(await repository.findApplicableCriteria(idPhase, idDepartment));
  };

  const totalCriteria = async (idDepartment, idPhase) => ({
    total_criteria: idPhase
      ? (await repository.findApplicableCriteria(idPhase, idDepartment)).length
      : 0,
  });

  const calculatePoint = async (idPhase, idDepartment) => {
    const [applicable, failedIds] = await Promise.all([
      repository.findApplicableCriteria(idPhase, idDepartment),
      repository.findFailedCriteriaIds(idPhase, idDepartment),
    ]);
    return computeTotalPoint(applicable, failedIds);
  };

  // GET /total-point: tính lại và lưu. Đợt chép từ lịch sử: KHÔNG ghi đè, trả điểm đã lưu
  // (nội dung tiêu chí cũ không còn nên tính lại có thể ra số khác điểm đã công bố)
  const totalPoint = async (idPhase, idDepartment, actor, { recalc = false } = {}) => {
    const result = await calculatePoint(idPhase, idDepartment);
    if (!recalc && (await repository.isMigratedPhase(idPhase))) {
      const stored = await repository.findStoredPoint(idPhase, idDepartment);
      if (stored !== null) return { ...result, total_point: stored };
    }
    await repository.saveTotalPoint(idPhase, idDepartment, result.total_point, actor);
    return result;
  };

  // POST /phase-details: chỉ nhận tiêu chí thuộc bản chốt của đợt cho bộ phận đó
  const savePhaseDetail = async (body, user, actor) => {
    const d = body || {};
    if (!(await repository.isApplicable(d.id_phase, d.id_department, d.id_criteria))) {
      throw ApiError.badRequest("Tiêu chí không áp dụng cho bộ phận này trong đợt.");
    }
    await repository.savePhaseDetail(
      {
        ...d,
        id_user: user.id_user,
        date_updated: moment(d.date_updated).format("YYYY-MM-DD HH:mm:ss"),
      },
      actor
    );
    if (d.is_fail === undefined) return { message: "Status updated successfully" };
    // Có người chấm lại thì tính và lưu điểm mới, kể cả đợt chép từ lịch sử
    const result = await totalPoint(d.id_phase, d.id_department, actor, { recalc: true });
    return {
      message: "Phase details and total point updated successfully",
      totalPoint: result.total_point,
      created: true,
    };
  };

  const knockouts = async (idPhase, idDepartment) => {
    const rows = await repository.findFailedKnockouts(idPhase, idDepartment);
    return {
      redStar: rows.filter((r) => r.failing_point_type === 1),
      typeTwo: rows.filter((r) => r.failing_point_type === 2),
      PNKL: rows.filter((r) => r.failing_point_type === 3),
    };
  };

  // GET /inactive-departments/:phaseId - định dạng cũ
  const inactiveDepartments = async (idPhase) =>
    (await repository.findPhaseDepartments(idPhase, { includeInactive: true })).map((row) => ({
      id_department: row.id_department,
      name_department: row.name_department,
      name_workshop: row.name_phong_ban,
      is_inactive: Number(row.is_inactive),
    }));

  const setInactiveDepartments = async (idPhase, ids, actor) => {
    if (!Array.isArray(ids) || !ids.every((id) => /^\d+$/.test(String(id)))) {
      throw ApiError.badRequest("Danh sách bộ phận không hợp lệ.");
    }
    const inPhase = new Set(
      (await repository.findPhaseDepartments(idPhase, { includeInactive: true })).map(
        (row) => row.id_department
      )
    );
    const valid = [...new Set(ids.map(Number))].filter((id) => inPhase.has(id));
    await repository.inTransaction((conn) =>
      repository.setInactiveDepartments(conn, idPhase, valid, actor)
    );
  };

  const failedLog = (idPhase) => repository.findPhaseDetailsLog(idPhase);

  // Admin / kiểm soát viên xem mọi lỗi; người khác chỉ lỗi trong phạm vi khắc phục
  const pendingRemediation = async (user) => {
    let rows = await repository.findPendingRemediation();
    const seesAll =
      (await repository.hasRole(user.id_user, ROLE_ADMIN)) ||
      (await repository.hasRole(user.id_user, ROLE_SUPERVISOR));
    if (!seesAll) {
      const unit = await userUnits.findUnit(user);
      rows = rows.filter((row) => inUnit(unit, row));
    }
    return rows.map((row) => ({ ...row, date_recorded: row.formatted_date, formatted_date: undefined }));
  };

  // Có vai trò "Bộ phận khắc phục" và đã có phạm vi phòng ban/bộ phận
  // Có phạm vi khắc phục (tự động từ Hi-TimeSheet hoặc được phân công) và không phải
  // Admin / Kiểm soát viên (hai vai trò này không kiêm Bộ phận khắc phục)
  const isSupervised = async (user) =>
    !(await repository.hasRole(user.id_user, ROLE_ADMIN)) &&
    !(await repository.hasRole(user.id_user, ROLE_SUPERVISOR)) &&
    Boolean(await userUnits.findUnit(user));

  return {
    isSupervised,
    createPhase,
    deletePhase,
    userWorkshops,
    allWorkshops,
    scorerCategories,
    supervisedCategories,
    totalCriteria,
    totalPoint,
    savePhaseDetail,
    knockouts,
    inactiveDepartments,
    setInactiveDepartments,
    failedLog,
    pendingRemediation,
  };
};

module.exports = createPhasesService;
