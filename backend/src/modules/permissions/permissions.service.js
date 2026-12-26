// backend/src/modules/permissions/permissions.service.js
const bcrypt = require("bcryptjs");
const ApiError = require("../../utils/ApiError");
const { ROLE } = require("../auth/auth.access");
const { USER_TYPE } = require("../auth/auth.repository");
const { actorCode } = require("../auth/auth.token");
const { normalizeScope, resolveBoPhan, subtractScope } = require("../criteria/criteria.scope");

const ROLE_IDS = {
  admin: ROLE.ADMIN,
  supervisor: ROLE.SUPERVISOR,
  supervised: ROLE.SUPERVISED,
};

const MAX_MA_NV = 5; // tb_user.ma_nv là CHAR(5)
const MAX_NAME = 50; // tb_user.ten_nv là VARCHAR(50)
const MIN_PASSWORD = 6;

const toUserType = (value) => {
  if (!Object.hasOwn(USER_TYPE, value)) {
    throw ApiError.badRequest("Loại người dùng không hợp lệ.");
  }
  return value;
};

const isSelf = (currentUser, userType, maNv) =>
  (currentUser.user_type || USER_TYPE.VLH) === userType &&
  currentUser.ma_nv === maNv;

const groupIds = (rows, key) => {
  const map = new Map();
  rows.forEach((row) => {
    if (!map.has(row.id_user)) map.set(row.id_user, []);
    map.get(row.id_user).push(row[key]);
  });
  return map;
};

// Một người có nhiều vai trò thì lấy vai trò cao nhất (id nhỏ nhất)
const toRoleName = (roleIds) => {
  const id = Math.min(...roleIds);
  return Object.keys(ROLE_IDS).find((name) => ROLE_IDS[name] === id);
};

// options.testMode: phạm vi khắc phục theo phòng ban/bộ phận Hi-TimeSheet = TỰ ĐỘNG (người
// phụ trách trên Hi-TimeSheet) + PHÂN CÔNG TAY theo mã NV (tb_user_unit_test). Phân công tay
// được cho bất kỳ nhân viên nào (chỉ ghi bảng test). Thêm tài khoản / đổi vai trò / thu hồi ghi
// vào bảng quyền thật nên bị chặn khi đang test.
const createPermissionsService = (repository, options = {}) => {
  const {
    testMode = false,
    userUnits = null,
    loadUnits = null,
    criteriaRepository = null,
    dailyRepository = null,
  } = options;
  const personKey = (userType, maNv) => `${userType}-${maNv}`;
  const assertNotTest = () => {
    if (testMode) {
      throw ApiError.conflict(
        "Đang ở chế độ test: chỉ sửa được phạm vi khắc phục. Thêm người, đổi vai trò, thu hồi quyền hãy làm trên hệ thống chính thức."
      );
    }
  };
  const listUsers = async () => {
    const [users, roles, categories, workshops] = await Promise.all([
      repository.findUsers(),
      repository.findRoles(),
      repository.findUserCategories(),
      repository.findUserWorkshops(),
    ]);
    const roleMap = groupIds(roles, "id_permission");
    const categoryMap = groupIds(categories, "id_category");
    const workshopMap = groupIds(workshops, "id_workshop");

    const base = users.map((user) => {
      const role = toRoleName(roleMap.get(user.id_user));
      const isCt = user.user_type === USER_TYPE.CT;
      return {
        ma_nv: user.ma_nv,
        user_type: user.user_type,
        ten_nv: isCt ? user.ksnb_name : user.ten_nv || user.ksnb_name,
        ksnb_name: user.ksnb_name,
        ten_bo_phan: isCt ? null : user.ten_bo_phan,
        ten_phong_ban: isCt ? "Công Tiến" : user.ten_phong_ban,
        // Người CT không có trên Hi-TimeSheet: còn hay nghỉ do admin thu hồi quyền
        is_working: isCt || Number(user.is_working) === 1,
        role,
        // Chỉ trả phạm vi có tác dụng với vai trò đang giữ
        categoryIds:
          role === "supervised" ? [] : categoryMap.get(user.id_user) || [],
        workshopIds:
          role === "supervised" ? workshopMap.get(user.id_user) || [] : [],
        has_account: true,
      };
    });
    return testMode ? withRemediators(base) : base;
  };

  // Chế độ test: gắn phạm vi khắc phục (tự động + phân công) và thêm người chỉ có phạm vi
  // (người phụ trách trên Hi-TimeSheet, người được phân công) chưa có tài khoản KSNB
  const withRemediators = async (base) => {
    const [manualRows, autoRows, units] = await Promise.all([
      userUnits.findAllManual(),
      userUnits.findAllAuto(),
      loadUnits(),
    ]);
    const manual = new Map(manualRows.map((r) => [personKey(r.user_type, r.ma_nv), r]));
    const autoByMa = new Map();
    autoRows.forEach((r) => {
      if (!autoByMa.has(r.ma_nv)) autoByMa.set(r.ma_nv, []);
      autoByMa.get(r.ma_nv).push(r);
    });

    const rows = new Map(base.map((row) => [personKey(row.user_type, row.ma_nv), row]));
    const extraVlh = new Set();
    const extraCt = new Set();
    manualRows.forEach((r) => {
      if (!rows.has(personKey(r.user_type, r.ma_nv))) {
        (r.user_type === USER_TYPE.CT ? extraCt : extraVlh).add(r.ma_nv);
      }
    });
    autoByMa.forEach((_, maNv) => {
      if (!rows.has(personKey(USER_TYPE.VLH, maNv))) extraVlh.add(maNv);
    });
    const [employees, ctUsers] = await Promise.all([
      repository.findEmployeesInfo([...extraVlh]),
      repository.findCtUsers([...extraCt]),
    ]);
    // Người đã nghỉ việc không còn phụ trách (Hi-TimeSheet có thể chưa đổi phu_trach): không hiện
    const workingEmployees = employees.filter((e) => Number(e.is_working) === 1);
    workingEmployees.forEach((e) =>
      rows.set(personKey(USER_TYPE.VLH, e.ma_nv), {
        ma_nv: e.ma_nv,
        user_type: USER_TYPE.VLH,
        ten_nv: e.ten_nv,
        ksnb_name: e.ten_nv,
        ten_bo_phan: e.ten_bo_phan,
        ten_phong_ban: e.ten_phong_ban,
        is_working: true,
        role: "supervised",
        categoryIds: [],
        workshopIds: [],
        has_account: false,
      })
    );
    ctUsers.forEach((u) =>
      rows.set(personKey(USER_TYPE.CT, u.ma_nv), {
        ma_nv: u.ma_nv,
        user_type: USER_TYPE.CT,
        ten_nv: u.ten_nv,
        ksnb_name: u.ten_nv,
        ten_bo_phan: null,
        ten_phong_ban: "Công Tiến",
        is_working: true,
        role: "supervised",
        categoryIds: [],
        workshopIds: [],
        has_account: false,
      })
    );

    return [...rows.values()].map((row) => {
      // Admin / Kiểm soát viên không kiêm Bộ phận khắc phục: không gắn phạm vi khắc phục
      if (row.role === "admin" || row.role === "supervisor") {
        return { ...row, unit: null, autoUnit: null };
      }
      const auto = row.user_type === USER_TYPE.VLH ? autoByMa.get(row.ma_nv) : null;
      const autoUnit = auto ? userUnits.toAutoScope(auto) : null;
      const stored = manual.get(personKey(row.user_type, row.ma_nv));
      // Phân công tay chỉ hiện phần Hi-TimeSheet chưa có (bản lưu cũ có thể trùng)
      const unit = stored
        ? subtractScope(
            { phong_ban_ids: stored.phong_ban_ids, bo_phan_ids: stored.bo_phan_ids },
            autoUnit,
            units.phongBan
          )
        : null;
      return {
        ...row,
        // Phân công tay (sửa được) và phần tự động từ Hi-TimeSheet (chỉ xem)
        unit: unit && unit.phong_ban_ids.length ? unit : null,
        has_manual_unit: Boolean(stored),
        autoUnit,
      };
    });
  };

  // Bộ phận có tiêu chí cá nhân đang dùng và có NLĐ để chấm (bộ phận trống không bao giờ được chấm)
  const findDailyApplied = async (units) => {
    const applied = (await dailyRepository.findCriteria())
      .filter((c) => Number(c.is_active) === 1)
      .flatMap((c) => resolveBoPhan(c, units.phongBan));
    const workers = await dailyRepository.findWorkers([...new Set(applied)]);
    return workers.map((worker) => worker.id_bo_phan);
  };

  // Chế độ test: bộ phận đang có tiêu chí (bộ phận hoặc cá nhân) áp dụng nhưng chưa có người phụ
  // trách còn làm việc.
  // → [{ id, name, boPhan: [tên] | null (cả phòng ban) }]
  const coverage = async () => {
    if (!testMode) throw ApiError.notFound("Không có chức năng này.");
    const [units, criteria, allManual, allAuto, managers] = await Promise.all([
      loadUnits(),
      criteriaRepository.findAll(),
      userUnits.findAllManual(),
      userUnits.findAllAuto(),
      repository.findManagerKeys(),
    ]);
    // Admin / Kiểm soát viên không kiêm Bộ phận khắc phục nên không tính là người phụ trách
    const manualRows = allManual.filter((r) => !managers.has(personKey(r.user_type, r.ma_nv)));
    const autoRows = allAuto.filter((r) => !managers.has(personKey(USER_TYPE.VLH, r.ma_nv)));
    const parentOf = new Map(
      units.phongBan.flatMap((pb) => [...pb.boPhan, ...pb.retired].map((bp) => [bp.id, pb.id]))
    );
    const applied = new Set([
      ...criteria
        .filter((c) => Number(c.is_active) === 1)
        .flatMap((c) => resolveBoPhan(c, units.phongBan)),
      ...(await findDailyApplied(units)),
    ]);

    // Chỉ tính người còn làm việc (người CT: có tài khoản là còn)
    const vlhCodes = [
      ...new Set([
        ...autoRows.map((r) => r.ma_nv),
        ...manualRows.filter((r) => r.user_type === USER_TYPE.VLH).map((r) => r.ma_nv),
      ]),
    ];
    const working = new Set(
      (await repository.findEmployeesInfo(vlhCodes))
        .filter((e) => Number(e.is_working) === 1)
        .map((e) => e.ma_nv)
    );
    const isWorking = (userType, maNv) => userType === USER_TYPE.CT || working.has(maNv);

    const fullPb = new Set();
    const coveredBp = new Set();
    autoRows
      .filter((r) => isWorking(USER_TYPE.VLH, r.ma_nv))
      .forEach((r) => (r.kind === "pb" ? fullPb.add(r.id) : coveredBp.add(r.id)));
    manualRows
      .filter((r) => isWorking(r.user_type, r.ma_nv))
      .forEach((r) => {
        const narrowed = new Set(r.bo_phan_ids.map((id) => parentOf.get(id)));
        r.bo_phan_ids.forEach((id) => coveredBp.add(id));
        r.phong_ban_ids.filter((id) => !narrowed.has(id)).forEach((id) => fullPb.add(id));
      });

    return units.phongBan
      .map((pb) => {
        const missing = pb.boPhan.filter(
          (bp) => applied.has(bp.id) && !fullPb.has(pb.id) && !coveredBp.has(bp.id)
        );
        if (!missing.length) return null;
        return {
          id: pb.id,
          name: pb.name,
          boPhan: missing.length === pb.boPhan.length ? null : missing.map((bp) => bp.name),
        };
      })
      .filter(Boolean);
  };

  const getOptions = async () => {
    const [categories, workshops] = await Promise.all([
      repository.findCategories(),
      repository.findWorkshops(),
    ]);
    const result = { categories, workshops, testMode };
    if (testMode) result.units = (await loadUnits()).companies;
    return result;
  };

  // Chế độ test: phân công khắc phục (tay) cho một nhân viên, không cần tài khoản KSNB.
  // Người VLH phải đang làm việc trên Hi-TimeSheet; người CT phải có tài khoản CT.
  const saveUnit = async (currentUser, rawType, maNv, body) => {
    if (!testMode) throw ApiError.notFound("Không có chức năng này.");
    const userType = toUserType(rawType);
    if (!/^\d+$/.test(maNv) || maNv.length > MAX_MA_NV) {
      throw ApiError.badRequest("Mã nhân viên không hợp lệ.");
    }
    if (userType === USER_TYPE.VLH) {
      if (!(await repository.findActiveEmployee(maNv))) {
        throw ApiError.badRequest("Không tìm thấy nhân viên đang hoạt động với mã này.");
      }
    } else if (!(await repository.findCtUsers([maNv])).length) {
      throw ApiError.badRequest("Không tìm thấy tài khoản Công Tiến với mã này.");
    }
    const idUser = await repository.findUserIdByType(userType, maNv);
    const roles = idUser === null ? [] : await repository.findUserRoleIds(idUser);
    if (roles.some((id) => id === ROLE_IDS.admin || id === ROLE_IDS.supervisor)) {
      throw ApiError.badRequest("Admin và Kiểm soát viên đã xem được mọi bộ phận, không cần phân công.");
    }
    const units = await loadUnits();
    // Không lưu lại phần người này đã phụ trách trên Hi-TimeSheet
    const auto =
      userType === USER_TYPE.VLH ? await userUnits.findAllAuto(maNv) : [];
    const scope = subtractScope(
      normalizeScope(body || {}, units.phongBan),
      auto.length ? userUnits.toAutoScope(auto) : null,
      units.phongBan
    );
    if (!scope.phong_ban_ids.length) {
      throw ApiError.badRequest(
        "Vui lòng chọn ít nhất một phòng ban / bộ phận ngoài phần đang phụ trách trên Hi-TimeSheet."
      );
    }
    await userUnits.saveManual(userType, maNv, scope, actorCode(currentUser));
    return scope;
  };

  // Chế độ test: bỏ phân công tay (phần tự động từ Hi-TimeSheet không bị ảnh hưởng)
  const deleteUnit = async (rawType, maNv) => {
    if (!testMode) throw ApiError.notFound("Không có chức năng này.");
    if (!(await userUnits.deleteManual(toUserType(rawType), maNv))) {
      throw ApiError.badRequest("Người này không có phân công nào để bỏ.");
    }
  };

  const searchEmployees = async (keyword) => {
    const text = typeof keyword === "string" ? keyword.trim() : "";
    return text.length < 2 ? [] : repository.searchEmployees(text);
  };

  const pickIds = (ids, options, emptyMessage) => {
    const valid = new Set(options.map((option) => option.id));
    if (!Array.isArray(ids) || !ids.every((id) => valid.has(id))) {
      throw ApiError.badRequest("Phạm vi phân quyền không hợp lệ.");
    }
    if (!ids.length) throw ApiError.badRequest(emptyMessage);
    return [...new Set(ids)];
  };

  // Người VLH phải đang làm việc trên Hi-TimeSheet; người CT khai báo tay tên và
  // mật khẩu (bắt buộc khi tạo mới, bỏ trống khi sửa là giữ mật khẩu cũ).
  const buildAccount = async (userType, maNv, body) => {
    if (userType === USER_TYPE.VLH) {
      const employee = await repository.findActiveEmployee(maNv);
      if (!employee) {
        throw ApiError.badRequest(
          "Không tìm thấy nhân viên đang hoạt động với mã này."
        );
      }
      return { ...employee, user_type: userType, passwordHash: null };
    }

    const name = typeof body.ten_nv === "string" ? body.ten_nv.trim() : "";
    if (!name) throw ApiError.badRequest("Vui lòng nhập họ tên.");
    if (name.length > MAX_NAME) {
      throw ApiError.badRequest(`Họ tên tối đa ${MAX_NAME} ký tự.`);
    }
    const password = typeof body.password === "string" ? body.password : "";
    const exists = await repository.ctUserExists(maNv);
    if (!password && !exists) {
      throw ApiError.badRequest("Vui lòng nhập mật khẩu cho tài khoản mới.");
    }
    if (password && password.length < MIN_PASSWORD) {
      throw ApiError.badRequest(`Mật khẩu tối thiểu ${MIN_PASSWORD} ký tự.`);
    }
    return {
      ma_nv: maNv,
      ten_nv: name,
      user_type: userType,
      passwordHash: password ? await bcrypt.hash(password, 10) : null,
    };
  };

  const saveUser = async (currentUser, rawType, maNv, body) => {
    assertNotTest();
    const userType = toUserType(rawType);
    const { role, categoryIds, workshopIds } = body || {};
    if (!Object.hasOwn(ROLE_IDS, role)) {
      throw ApiError.badRequest("Vui lòng chọn vai trò.");
    }
    if (isSelf(currentUser, userType, maNv) && role !== "admin") {
      throw ApiError.badRequest("Bạn không thể tự bỏ quyền Admin của mình.");
    }
    if (!/^\d+$/.test(maNv) || maNv.length > MAX_MA_NV) {
      throw ApiError.badRequest(
        `Mã nhân viên chỉ gồm chữ số, tối đa ${MAX_MA_NV} ký tự.`
      );
    }

    const account = await buildAccount(userType, maNv, body || {});

    const { categories, workshops } = await getOptions();
    const access = { roleId: ROLE_IDS[role], categoryIds: [], workshopIds: [] };
    if (role === "admin") {
      // Các trang chấm điểm đọc hạng mục từ tb_user_supervisor kể cả với admin
      access.categoryIds = categories.map((category) => category.id);
    } else if (role === "supervisor") {
      access.categoryIds = pickIds(
        categoryIds,
        categories,
        "Vui lòng chọn ít nhất một hạng mục."
      );
    } else {
      access.workshopIds = pickIds(
        workshopIds,
        workshops,
        "Vui lòng chọn ít nhất một xưởng/phòng."
      );
    }
    await repository.saveAccess(account, access, actorCode(currentUser));
  };

  const revokeUser = async (currentUser, rawType, maNv) => {
    assertNotTest();
    const userType = toUserType(rawType);
    if (isSelf(currentUser, userType, maNv)) {
      throw ApiError.badRequest("Bạn không thể tự thu hồi quyền của mình.");
    }
    if (!(await repository.revokeAccess(userType, maNv))) {
      throw ApiError.badRequest("Nhân viên này chưa được phân quyền.");
    }
  };

  return {
    listUsers,
    getOptions,
    searchEmployees,
    saveUser,
    revokeUser,
    saveUnit,
    deleteUnit,
    coverage,
  };
};

module.exports = createPermissionsService;
