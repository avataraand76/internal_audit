// backend/src/modules/daily/daily.service.js
// Chấm điểm cá nhân NLĐ hằng ngày (cấu trúc mới).
// - Người chấm: người phụ trách bộ phận / phòng ban (Hi-TimeSheet hoặc được phân công) chấm
//   phần mình; kiểm soát viên và admin chấm được mọi bộ phận.
// - Mặc định mọi tiêu chí đều đạt, chỉ lưu tiêu chí KHÔNG đạt.
// - Điểm mỗi người tối đa 10, trừ theo hạng mục (daily.score.js). Mức trừ chốt vào phiếu lúc mở.
// - Điểm quy đổi ra tiền thưởng của ngày theo mức thưởng, cũng chốt vào phiếu lúc mở.
// - Mức trừ và mức thưởng có ngày áp dụng: phiếu ngày nào dùng mức của ngày đó.
// - Vắng, nghỉ: theo trang "Khai báo vắng trễ" của Tiện ích nội bộ, không đánh dấu ở đây.
// - Ngày không làm việc (Chủ nhật, ngày nghỉ khai trên Tiện ích nội bộ): không tạo phiếu.
// - Chỉ chấm được trong ngày. Phiếu ngày cũ khoá với mọi người, admin mở khoá thì mới chấm và xác
//   nhận được (kể cả admin). NLĐ, tiêu chí và mức điểm lấy theo đúng ngày đó.
// - Xác nhận đã chấm xong thì điểm mới được ghi nhận, và phiếu bị khoá với mọi người (kể cả
//   admin): danh sách NLĐ, vắng nghỉ và lỗi giữ nguyên như lúc xác nhận.
//   Admin mở khoá được; mở rồi thì phải xác nhận lại điểm mới được ghi nhận.
// - Sửa nội dung / phạm vi tiêu chí: thêm một phiên bản; phiếu ghi lại phiên bản đã dùng.
// - Khắc phục: người phụ trách (hoặc admin) tải ảnh, không giới hạn ngày.
const moment = require("moment");
const ApiError = require("../../utils/ApiError");
const {
  idList,
  normalizeScope,
  resolveBoPhan,
  hashOf,
} = require("../criteria/criteria.scope");
const {
  toUnitTree,
  describeVersions,
  attachStale,
} = require("../criteria/criteria.service");
const { indexAbsences, applyAbsences, buildRoster } = require("./daily.roster");
const {
  MAX_SCORE,
  DEFAULT_DEDUCT,
  scoreOf,
  bonusOf,
} = require("./daily.score");
const createScoreTable = require("./daily.scoreTable");

const ROLE = { ADMIN: 1, SUPERVISOR: 2 };
const MAX_CODENAME = 20;
const MAX_NAME = 255;
const MAX_NOTE = 1000;
const MAX_IMAGES = 5; // mỗi loại ảnh của một lỗi
const PENDING_DAYS = 90;
const MAX_BANDS = 10;
const MAX_BONUS = 1000000; // mỗi người mỗi ngày, chặn gõ nhầm

const parseJson = (value) =>
  typeof value === "string" ? JSON.parse(value) : value;
const today = () => moment().format("YYYY-MM-DD");
const text = (value) => (typeof value === "string" ? value.trim() : "");
const groupBy = (rows, keyOf) => {
  const groups = new Map();
  rows.forEach((row) => {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  return groups;
};

// Ảnh chụp một phiên bản tiêu chí. Bật / tắt không nằm trong phiên bản.
const toSnapshot = (criterion) => ({
  codename: criterion.codename,
  name_criteria: criterion.name_criteria,
  description: criterion.description || "",
  id_category: Number(criterion.id_category),
  phong_ban_ids: idList(criterion.phong_ban_ids),
  bo_phan_ids: idList(criterion.bo_phan_ids),
});

const toPublicCriterion = (row) => ({
  id_daily_criteria: row.id_daily_criteria,
  id_category: row.id_category,
  name_category: row.name_category,
  codename: row.codename,
  name_criteria: row.name_criteria,
  description: row.description || "",
  phong_ban_ids: idList(row.phong_ban_ids),
  bo_phan_ids: idList(row.bo_phan_ids),
  is_active: Number(row.is_active) === 1,
  version_no: row.version_no || null,
});

// attendance: { findLeaveCodes(date) → [{ ma_nv, leave_code }],
//               findWorkers(sqlIds) → [{ ma_nv, ten_nv, id_sql }] }
// drive: { upload(buffer, fileName) → fileId, remove(fileId) }
const createDailyService = ({
  repository,
  attendance,
  criteriaRepository,
  userUnits,
  findRolesFor,
  drive,
}) => {
  // Mọi phòng ban / bộ phận; bộ phận nào được chấm là do phạm vi của tiêu chí quyết định
  const loadUnits = async () =>
    toUnitTree(await criteriaRepository.findUnits());

  // → { isAdmin, isManager, unit, canSee(idPhongBan, idBoPhan) }
  const accessOf = async (user) => {
    const roles = await findRolesFor(user);
    const isAdmin = roles.includes(ROLE.ADMIN);
    const isManager = isAdmin || roles.includes(ROLE.SUPERVISOR);
    const unit = isManager ? null : await userUnits.findUnit(user);
    return {
      isAdmin,
      isManager,
      canSee: (idPhongBan, idBoPhan) =>
        isManager || userUnits.contains(unit, idPhongBan, idBoPhan),
    };
  };

  const assertCanSee = (access, idPhongBan, idBoPhan) => {
    if (!access.canSee(idPhongBan, idBoPhan)) {
      throw ApiError.forbidden("Bạn không phụ trách bộ phận này.");
    }
  };

  const parseDate = (value) => {
    if (value === undefined || value === "") return today();
    if (
      typeof value !== "string" ||
      !moment(value, "YYYY-MM-DD", true).isValid()
    ) {
      throw ApiError.badRequest("Ngày không hợp lệ.");
    }
    if (value > today()) throw ApiError.badRequest("Chưa tới ngày này.");
    return value;
  };

  // Chỉ trong ngày, hoặc khi admin đã mở khoá phiếu; admin cũng vậy.
  // sheet: phiếu hoặc lỗi (kèm unlocked_later), null nếu chưa có phiếu
  const canEditDate = (date, sheet) =>
    date === today() || Boolean(sheet?.unlocked_later);
  const assertCanEditDate = (date, sheet) => {
    if (!canEditDate(date, sheet)) {
      throw ApiError.forbidden(
        "Phiếu ngày cũ đã khoá. Cần admin mở khoá để chấm hoặc xác nhận."
      );
    }
  };

  // Lý do không chấm điểm nếu là ngày không làm việc, null nếu là ngày làm việc. Cùng quy tắc với
  // Tiện ích nội bộ: Chủ nhật và các ngày trong leave_holidays.
  const dayOffOn = async (date) => {
    const message = (name) => `Ngày này là ${name}, không tạo phiếu.`;
    if (moment(date, "YYYY-MM-DD").day() === 0) return message("Chủ nhật");
    const holiday = await repository.findHoliday(date);
    if (!holiday) return null;
    return message(
      holiday.is_holiday
        ? `ngày nghỉ ${holiday.name || "lễ"}`
        : "ngày nghỉ tập trung hoặc nghỉ bù"
    );
  };
  const assertWorkingDay = async (date) => {
    const dayOff = await dayOffOn(date);
    if (dayOff) throw ApiError.badRequest(dayOff);
  };

  const assertNotConfirmed = (sheet) => {
    if (sheet.confirmed_at) {
      throw ApiError.conflict(
        "Phiếu đã xác nhận chấm xong nên không thay đổi được nữa."
      );
    }
  };

  // ---- tiêu chí ----
  const listCriteria = async () =>
    (await repository.findCriteria()).map(toPublicCriterion);

  // Tiêu chí như trong ngày `date`: ngày cũ thì lấy nội dung, phạm vi của phiên bản lúc đó.
  // Bật / tắt không lưu theo ngày nên lấy theo hiện tại.
  const criteriaOn = async (date) => {
    if (date === today()) return listCriteria();
    const [list, versions, categories] = await Promise.all([
      listCriteria(),
      repository.findVersionsOn(date),
      criteriaRepository.findCategories(),
    ]);
    const versionOf = new Map(
      versions.map((row) => [row.id_daily_criteria, row])
    );
    const nameOf = new Map(
      categories.map((category) => [category.id, category.name])
    );
    return list
      .filter((c) => versionOf.has(c.id_daily_criteria))
      .map((c) => {
        const version = versionOf.get(c.id_daily_criteria);
        const data = parseJson(version.data);
        return {
          ...c,
          ...data,
          version_no: version.version_no,
          name_category: nameOf.get(data.id_category) || c.name_category,
        };
      });
  };

  // Cho trang cấu hình: kèm đơn vị đã ngưng trong phạm vi
  const listCriteriaWithStale = async () => {
    const [list, units] = await Promise.all([listCriteria(), loadUnits()]);
    return attachStale(criteriaRepository, list, units);
  };

  const getCriterion = async (id) => {
    const row = await repository.findCriterion(id);
    if (!row) throw ApiError.notFound("Không tìm thấy tiêu chí.");
    return toPublicCriterion(row);
  };

  // ---- điểm trừ, mức thưởng ----
  // Mức dùng để chấm ngày `date`
  const ratesOn = async (date) => {
    const [points, bands] = await Promise.all([
      repository.categoryPoints.findFrom(date),
      repository.bonusBands.findFrom(date),
    ]);
    const valuesOn = ([first]) =>
      first && first.effective_from <= date ? first.values : [];
    return {
      pointOf: new Map(
        valuesOn(points).map((row) => [row.id_category, row.deduct_points])
      ),
      bonusBands: valuesOn(bands),
    };
  };

  const getOptions = async () => {
    const [units, categories, categoryPoints, bonusBands] = await Promise.all([
      loadUnits(),
      criteriaRepository.findCategories(),
      repository.categoryPoints.findFrom(today()),
      repository.bonusBands.findFrom(today()),
    ]);
    return {
      units: units.companies,
      categories,
      max_score: MAX_SCORE,
      default_deduct: DEFAULT_DEDUCT,
      // Mức đang dùng rồi tới các mức đã lên lịch: [{ effective_from, values }]
      category_points: categoryPoints,
      bonus_bands: bonusBands,
    };
  };

  // Sớm nhất là ngày mai: hôm nay có thể đã có bộ phận chấm xong theo mức cũ
  const parseEffectiveFrom = (value) => {
    if (
      typeof value !== "string" ||
      !moment(value, "YYYY-MM-DD", true).isValid()
    ) {
      throw ApiError.badRequest("Ngày áp dụng không hợp lệ.");
    }
    if (value <= today())
      throw ApiError.badRequest("Ngày áp dụng phải từ ngày mai trở đi.");
    return value;
  };

  const isPoints = (value) =>
    typeof value === "number" &&
    value >= 0 &&
    value <= MAX_SCORE &&
    Number.isInteger(value * 2);

  const validateBonusBands = (values) => {
    const bands = values
      .map((band) => ({ min_score: band?.min_score, amount: band?.amount }))
      .sort((a, b) => b.min_score - a.min_score);
    if (!bands.length || bands.length > MAX_BANDS) {
      throw ApiError.badRequest(`Cần từ 1 đến ${MAX_BANDS} mức thưởng.`);
    }
    bands.forEach(({ min_score: score, amount }) => {
      if (!isPoints(score)) {
        throw ApiError.badRequest(
          `Điểm phải từ 0 đến ${MAX_SCORE}, chẵn hoặc lẻ 0,5.`
        );
      }
      if (!Number.isInteger(amount) || amount < 0 || amount > MAX_BONUS) {
        throw ApiError.badRequest("Tiền thưởng phải từ 0 đến 1.000.000 đồng.");
      }
    });
    bands.slice(1).forEach((lower, i) => {
      if (lower.min_score === bands[i].min_score) {
        throw ApiError.badRequest("Có hai mức thưởng cùng số điểm.");
      }
      if (lower.amount > bands[i].amount) {
        throw ApiError.badRequest(
          "Điểm cao hơn không được thưởng ít hơn điểm thấp."
        );
      }
    });
    return bands;
  };

  // Phải đủ mọi hạng mục vì mỗi ngày áp dụng là một bộ mức đầy đủ
  const validateCategoryPoints = async (values) => {
    const missing = new Set(
      (await criteriaRepository.findCategories()).map((c) => c.id)
    );
    values.forEach((item) => {
      if (!missing.delete(item?.id_category))
        throw ApiError.badRequest("Hạng mục không hợp lệ.");
      if (!isPoints(item.deduct_points)) {
        throw ApiError.badRequest(
          `Điểm trừ phải từ 0 đến ${MAX_SCORE}, chẵn hoặc lẻ 0,5.`
        );
      }
    });
    if (missing.size)
      throw ApiError.badRequest("Còn hạng mục chưa có điểm trừ.");
    return values;
  };

  // save(body: { effective_from, values }) và cancel(ngày) đều trả lại các bộ mức như getOptions
  const createRateEditor = (store, validate) => ({
    save: async (body, actor) => {
      const date = parseEffectiveFrom(body?.effective_from);
      const values = await validate(
        Array.isArray(body.values) ? body.values : []
      );
      await store.replace(date, values, actor);
      return store.findFrom(today());
    },
    cancel: async (rawDate, actor) => {
      const date = parseEffectiveFrom(rawDate);
      if (!(await store.cancel(date, actor))) {
        throw ApiError.notFound("Không có mức nào lên lịch cho ngày này.");
      }
      return store.findFrom(today());
    },
  });
  const categoryPoints = createRateEditor(
    repository.categoryPoints,
    validateCategoryPoints
  );
  const bonusBands = createRateEditor(
    repository.bonusBands,
    validateBonusBands
  );

  const validateCriterion = async (body, exceptId) => {
    const input = body || {};
    const codename = text(input.codename).toUpperCase();
    const name = text(input.name_criteria);
    if (!codename || !name)
      throw ApiError.badRequest("Vui lòng nhập mã và tên tiêu chí.");
    if (codename.length > MAX_CODENAME) {
      throw ApiError.badRequest(`Mã tiêu chí tối đa ${MAX_CODENAME} ký tự.`);
    }
    if (name.length > MAX_NAME) {
      throw ApiError.badRequest(`Tên tiêu chí tối đa ${MAX_NAME} ký tự.`);
    }
    if (await repository.codenameTaken(codename, exceptId)) {
      throw ApiError.conflict(`Mã tiêu chí ${codename} đã tồn tại.`);
    }
    const [units, categories] = await Promise.all([
      loadUnits(),
      criteriaRepository.findCategories(),
    ]);
    const idCategory = Number(input.id_category);
    if (!categories.some((category) => category.id === idCategory)) {
      throw ApiError.badRequest("Vui lòng chọn hạng mục.");
    }
    const scope = normalizeScope(input, units.phongBan);
    if (!scope.phong_ban_ids.length) {
      throw ApiError.badRequest("Vui lòng chọn ít nhất một phòng ban áp dụng.");
    }
    return toSnapshot({
      codename,
      name_criteria: name,
      description: text(input.description),
      id_category: idCategory,
      ...scope,
    });
  };

  const createCriterion = async (body, actor) => {
    const snapshot = await validateCriterion(body, 0);
    const id = await repository.inTransaction(async (conn) => {
      const newId = await repository.insertCriterion(conn, snapshot, actor);
      await repository.insertVersion(
        conn,
        newId,
        1,
        hashOf(snapshot),
        snapshot,
        actor
      );
      return newId;
    });
    return getCriterion(id);
  };

  // Không đổi gì -> không tạo phiên bản. Trả { criterion, versionCreated }.
  const updateCriterion = async (id, body, actor) => {
    await getCriterion(id);
    const snapshot = await validateCriterion(body, id);
    const hash = hashOf(snapshot);
    const versionCreated = await repository.inTransaction(async (conn) => {
      await repository.lockCriterion(conn, id);
      const latest = await repository.findLatestVersion(conn, id);
      if (latest?.hash === hash) return false;
      await repository.updateCriterion(conn, id, snapshot, actor);
      await repository.insertVersion(
        conn,
        id,
        (latest?.version_no || 0) + 1,
        hash,
        snapshot,
        actor
      );
      return true;
    });
    return { criterion: await getCriterion(id), versionCreated };
  };

  const listVersions = async (id) => {
    await getCriterion(id);
    return describeVersions(
      criteriaRepository,
      await repository.findVersions(id)
    );
  };

  const setCriterionActive = async (id, isActive, actor) => {
    if (typeof isActive !== "boolean")
      throw ApiError.badRequest("Trạng thái không hợp lệ.");
    await getCriterion(id);
    await repository.setCriterionActive(id, isActive, actor);
    return getCriterion(id);
  };

  // Tiêu chí đang dùng của một bộ phận, dạng chốt vào phiếu
  const criteriaFor = (criteria, units, idBoPhan, pointOf) =>
    criteria
      .filter(
        (c) =>
          c.is_active && resolveBoPhan(c, units.phongBan).includes(idBoPhan)
      )
      .map((c) => ({
        id: c.id_daily_criteria,
        version_no: c.version_no,
        codename: c.codename,
        name: c.name_criteria,
        description: c.description,
        id_category: c.id_category,
        name_category: c.name_category,
        deduct_points: pointOf.get(c.id_category) ?? DEFAULT_DEDUCT,
      }));

  // ---- NLĐ, vắng, nghỉ ----
  const hiTimeSheetError = (what) => (error) => {
    console.error(`Lỗi đọc ${what}:`, error.message);
    throw new ApiError(
      503,
      `Chưa lấy được dữ liệu ${what} từ Hi-TimeSheet. Vui lòng thử lại.`
    );
  };

  // NLĐ của các bộ phận trong ngày, theo Hi-TimeSheet: [{ ma_nv, ten_nv, id_bo_phan }]
  const findWorkers = async (boPhanIds, date) => {
    const sources = await repository.findSourceIds(boPhanIds);
    const idOf = new Map(sources.map((row) => [Number(row.id_sql), row.id]));
    const sqlIds = [...idOf.keys()];
    const workers = await (
      date === today()
        ? attendance.findWorkers(sqlIds)
        : attendance.findWorkersOn(date, sqlIds)
    ).catch(hiTimeSheetError("danh sách NLĐ"));
    return workers.map(({ id_sql, ...worker }) => ({
      ...worker,
      id_bo_phan: idOf.get(Number(id_sql)),
    }));
  };

  const loadAbsences = async (date) => {
    const [leaveCodes, quit] = await Promise.all([
      attendance
        .findLeaveCodes(date)
        .catch(hiTimeSheetError("khai báo vắng trễ")),
      repository.findQuit(date),
    ]);
    return indexAbsences({ leaveCodes, quit });
  };

  // ---- danh sách bộ phận trong ngày ----
  const listUnits = async (user, rawDate) => {
    const date = parseDate(rawDate);
    const [access, sheets, dayWorkers, absences, dayOff] = await Promise.all([
      accessOf(user),
      repository.findDaySheets(date),
      repository.findDayWorkers(date),
      loadAbsences(date),
      dayOffOn(date),
    ]);
    const workersBySheet = groupBy(dayWorkers, (row) => row.id_sheet);
    const failedOf = (rows) => rows.filter((row) => row.violations > 0);
    const codesOf = (rows) => new Set(rows.map((row) => row.ma_nv));
    const countLeave = (workers) =>
      workers.filter((w) => w.status === "leave").length;
    const toRow = (sheet) => {
      const workers = workersBySheet.get(sheet.id_sheet) || [];
      const failed = failedOf(workers);
      return {
        id_phong_ban: sheet.id_phong_ban,
        ten_phong_ban: sheet.ten_phong_ban,
        id_bo_phan: sheet.id_bo_phan,
        ten_bo_phan: sheet.ten_bo_phan,
        total: workers.length,
        leave: countLeave(
          sheet.confirmed_at
            ? workers
            : applyAbsences(workers, absences, codesOf(failed))
        ),
        violations: failed.reduce((sum, row) => sum + row.violations, 0),
        failed_workers: failed.length,
        started: true,
        confirmed: Boolean(sheet.confirmed_at),
      };
    };
    const base = { date, is_today: date === today(), day_off: dayOff };
    const visibleSheets = sheets.filter((s) =>
      access.canSee(s.id_phong_ban, s.id_bo_phan)
    );
    // Ngày không làm việc: chỉ còn phiếu đã có từ trước khi ngày này được khai là ngày nghỉ
    if (dayOff) return { ...base, units: visibleSheets.map(toRow) };

    const [units, criteria] = await Promise.all([
      loadUnits(),
      criteriaOn(date),
    ]);
    const applied = new Set(
      criteria
        .filter((c) => c.is_active)
        .flatMap((c) => resolveBoPhan(c, units.phongBan))
    );
    const visible = units.phongBan.flatMap((pb) =>
      pb.boPhan
        .filter((bp) => applied.has(bp.id) && access.canSee(pb.id, bp.id))
        .map((bp) => ({ pb, bp }))
    );
    const workersByUnit = groupBy(
      await findWorkers(
        visible.map(({ bp }) => bp.id),
        date
      ),
      (worker) => worker.id_bo_phan
    );
    const sheetByUnit = new Map(
      visibleSheets.map((sheet) => [sheet.id_bo_phan, sheet])
    );
    const rows = visible.map(({ pb, bp }) => {
      const sheet = sheetByUnit.get(bp.id);
      sheetByUnit.delete(bp.id);
      // Phiếu ngày cũ giữ danh sách NLĐ đã lưu
      if (sheet && (sheet.confirmed_at || !base.is_today)) return toRow(sheet);
      const stored = (sheet && workersBySheet.get(sheet.id_sheet)) || [];
      const roster = buildRoster(
        workersByUnit.get(bp.id) || [],
        absences,
        stored,
        codesOf(failedOf(stored))
      );
      return {
        ...(sheet
          ? toRow(sheet)
          : {
              violations: 0,
              failed_workers: 0,
              started: false,
              confirmed: false,
            }),
        id_phong_ban: pb.id,
        ten_phong_ban: pb.name,
        id_bo_phan: bp.id,
        ten_bo_phan: bp.name,
        total: roster.length,
        leave: countLeave(roster),
      };
    });
    return {
      ...base,
      has_criteria: applied.size > 0,
      // Bộ phận không có NLĐ (mã cũ sau khi gộp chuyền) thì không cần chấm; ngày cũ thì bỏ cả
      // bộ phận nghỉ hết
      units: [
        ...rows.filter(
          (row) => row.started || row.total > (base.is_today ? 0 : row.leave)
        ),
        ...[...sheetByUnit.values()].map(toRow),
      ],
    };
  };

  // ---- một phiếu ----
  const findUnitOrThrow = async (idBoPhan) => {
    const units = await loadUnits();
    const pb = units.phongBan.find((item) =>
      item.boPhan.some((bp) => bp.id === idBoPhan)
    );
    if (!pb)
      throw ApiError.notFound("Không tìm thấy bộ phận này trên Hi-TimeSheet.");
    return { units, pb, bp: pb.boPhan.find((bp) => bp.id === idBoPhan) };
  };

  // NLĐ của phiếu theo khai báo vắng trễ mới nhất. Phiếu ngày cũ: giữ danh sách đã lưu, chỉ cập
  // nhật ai nghỉ (có thể được khai báo sau khi chấm xong).
  const createRosterBuilder = async (idBoPhan, date, hasSheet) => {
    const [absences, workers] = await Promise.all([
      loadAbsences(date),
      date === today() || !hasSheet ? findWorkers([idBoPhan], date) : null,
    ]);
    return (stored, violations) => {
      const failed = new Set(violations.map((v) => v.ma_nv));
      return workers
        ? buildRoster(workers, absences, stored, failed)
        : applyAbsences(stored, absences, failed);
    };
  };

  const withImages = async (violations) => {
    const images = await repository.findImages(
      violations.map((v) => v.id_violation)
    );
    const byViolation = new Map();
    images.forEach((image) => {
      if (!byViolation.has(image.id_violation))
        byViolation.set(image.id_violation, []);
      byViolation.get(image.id_violation).push({
        id_image: image.id_image,
        kind: image.kind,
        file_id: image.file_id,
      });
    });
    return violations.map(
      ({ criteria, confirmed_at, unlocked_later, ...v }) => ({
        ...v,
        criterion:
          parseJson(criteria).find((c) => c.id === v.id_daily_criteria) || null,
        images: byViolation.get(v.id_violation) || [],
      })
    );
  };

  const getSheet = async (user, rawBoPhan, rawDate) => {
    const date = parseDate(rawDate);
    const idBoPhan = Number(rawBoPhan);
    const [access, sheet] = await Promise.all([
      accessOf(user),
      repository.findSheet(repository.db, date, idBoPhan),
    ]);
    const isToday = date === today();

    let unit;
    let criteria;
    let bands;
    if (sheet) {
      assertCanSee(access, sheet.id_phong_ban, idBoPhan);
      unit = sheet;
      criteria = parseJson(sheet.criteria);
      bands = parseJson(sheet.bonus_bands) || [];
    } else {
      const found = await findUnitOrThrow(idBoPhan);
      assertCanSee(access, found.pb.id, idBoPhan);
      await assertWorkingDay(date);
      unit = { ten_bo_phan: found.bp.name, ten_phong_ban: found.pb.name };
      const [all, rates] = await Promise.all([criteriaOn(date), ratesOn(date)]);
      criteria = criteriaFor(all, found.units, idBoPhan, rates.pointOf);
      if (!isToday && !criteria.length) {
        throw ApiError.notFound("Ngày này bộ phận chưa có tiêu chí chấm điểm.");
      }
      bands = rates.bonusBands;
    }

    const [stored, violations] = sheet
      ? await Promise.all([
          repository.findSheetWorkers(repository.db, sheet.id_sheet),
          repository.findSheetViolations(repository.db, sheet.id_sheet),
        ])
      : [[], []];
    const failedIds = groupBy(violations, (v) => v.ma_nv);
    // Người nghỉ (và bộ phận chưa có tiêu chí) không có điểm, không có thưởng
    const canEdit = canEditDate(date, sheet) && !sheet?.confirmed_at;
    // Chưa xác nhận: người còn chấm được thấy điểm tạm tính, hết hạn chấm thì không có điểm
    const hasScore = Boolean(sheet?.confirmed_at) || canEdit;
    const roster = sheet?.confirmed_at
      ? stored
      : (await createRosterBuilder(idBoPhan, date, Boolean(sheet)))(
          stored,
          violations
        );
    const workers = roster.map((worker) => {
      if (worker.status !== "present" || !criteria.length) {
        return { ...worker, score: null, bonus: 0, deductions: [] };
      }
      const failed = (failedIds.get(worker.ma_nv) || []).map(
        (v) => v.id_daily_criteria
      );
      const result = scoreOf(criteria, new Set(failed));
      return hasScore
        ? { ...worker, ...result, bonus: bonusOf(bands, result.score) }
        : { ...worker, ...result, score: null, bonus: 0 };
    });

    return {
      date,
      max_score: MAX_SCORE,
      bonus_bands: bands,
      id_bo_phan: idBoPhan,
      ten_bo_phan: unit.ten_bo_phan,
      ten_phong_ban: unit.ten_phong_ban,
      criteria,
      workers,
      violations: await withImages(violations),
      confirmed_at: sheet?.confirmed_at || null,
      confirmed_by: sheet?.confirmed_by || null,
      can_edit: canEdit,
      can_unlock:
        access.isAdmin &&
        Boolean(sheet?.confirmed_at || (!isToday && !sheet?.unlocked_later)),
      // Đang mở khoá, chờ xác nhận lại
      unlocked:
        sheet && !sheet.confirmed_at && (isToday || sheet.unlocked_later)
          ? await repository.findLastUnlock(sheet.id_sheet)
          : null,
      can_remediate: access.isAdmin || !access.isManager,
    };
  };

  // Mở phiếu (tạo nếu chưa có), cập nhật danh sách NLĐ rồi chạy work trong cùng transaction.
  // unlocking: admin đang mở khoá nên bỏ qua khoá ngày cũ
  const editSheet = async (
    user,
    body,
    actor,
    work,
    { unlocking = false } = {}
  ) => {
    const idBoPhan = Number(body?.id_bo_phan);
    if (!Number.isInteger(idBoPhan) || idBoPhan <= 0) {
      throw ApiError.badRequest("Bộ phận không hợp lệ.");
    }
    const date = parseDate(body.date);
    const access = await accessOf(user);
    const existing = await repository.findSheet(repository.db, date, idBoPhan);
    if (!unlocking) assertCanEditDate(date, existing);
    let draft = null;
    if (existing) {
      assertCanSee(access, existing.id_phong_ban, idBoPhan);
    } else {
      const { units, pb, bp } = await findUnitOrThrow(idBoPhan);
      assertCanSee(access, pb.id, idBoPhan);
      await assertWorkingDay(date);
      const [all, rates] = await Promise.all([criteriaOn(date), ratesOn(date)]);
      const criteria = criteriaFor(all, units, idBoPhan, rates.pointOf);
      if (!criteria.length) {
        throw ApiError.badRequest(
          "Bộ phận này chưa có tiêu chí chấm điểm hằng ngày."
        );
      }
      draft = {
        score_date: date,
        id_bo_phan: idBoPhan,
        id_phong_ban: pb.id,
        ten_bo_phan: bp.name,
        ten_phong_ban: pb.name,
        criteria,
        bonus_bands: rates.bonusBands,
      };
    }
    const rosterOf = await createRosterBuilder(
      idBoPhan,
      date,
      Boolean(existing)
    );

    return repository.inTransaction(async (conn) => {
      const idSheet = existing
        ? existing.id_sheet
        : await repository.ensureSheet(conn, draft, actor);
      await repository.lockSheet(conn, idSheet);
      const [sheet, stored, violations] = [
        await repository.findSheet(conn, date, idBoPhan),
        await repository.findSheetWorkers(conn, idSheet),
        await repository.findSheetViolations(conn, idSheet),
      ];
      assertNotConfirmed(sheet);
      const workers = rosterOf(stored, violations);
      await repository.replaceSheetWorkers(conn, idSheet, workers, actor);
      return work(conn, {
        idSheet,
        criteria: parseJson(sheet.criteria),
        workers,
      });
    });
  };

  const findWorkerOrThrow = (workers, maNv) => {
    const worker = workers.find((item) => item.ma_nv === text(maNv));
    if (!worker)
      throw ApiError.badRequest(
        "Người này không có trong danh sách của bộ phận hôm đó."
      );
    if (worker.status === "leave") {
      throw ApiError.badRequest(
        "Người này đã được khai báo vắng, nghỉ nên không chấm."
      );
    }
    return worker;
  };

  const saveViolation = (user, body, actor) =>
    editSheet(
      user,
      body,
      actor,
      async (conn, { idSheet, criteria, workers }) => {
        const worker = findWorkerOrThrow(workers, body.ma_nv);
        const criterion = criteria.find(
          (c) => c.id === Number(body.id_daily_criteria)
        );
        if (!criterion)
          throw ApiError.badRequest("Tiêu chí không áp dụng cho bộ phận này.");
        const note = text(body.note);
        if (note.length > MAX_NOTE)
          throw ApiError.badRequest(`Ghi chú tối đa ${MAX_NOTE} ký tự.`);
        const id = await repository.saveViolation(
          conn,
          {
            idSheet,
            maNv: worker.ma_nv,
            idCriteria: criterion.id,
            note: note || null,
          },
          actor
        );
        return { id_violation: id };
      }
    );

  const confirm = (user, body, actor) =>
    editSheet(user, body, actor, async (conn, { idSheet, workers }) => {
      if (!workers.length)
        throw ApiError.badRequest("Bộ phận không có NLĐ nào.");
      await repository.confirmSheet(conn, idSheet, actor);
    });

  // Phiếu đã xác nhận: bỏ xác nhận. Phiếu ngày cũ chưa xác nhận (kể cả chưa có phiếu): cho người
  // phụ trách và admin chấm, xác nhận tới khi phiếu được xác nhận.
  const unlock = async (user, body, actor) => {
    const date = parseDate(body?.date);
    const [access, sheet] = await Promise.all([
      accessOf(user),
      repository.findSheet(repository.db, date, Number(body?.id_bo_phan)),
    ]);
    if (!access.isAdmin)
      throw ApiError.forbidden("Chỉ admin được mở khoá phiếu.");
    const notLocked = () => ApiError.conflict("Phiếu này không còn khoá.");
    if (sheet?.confirmed_at) {
      if (!(await repository.unlockSheet(sheet.id_sheet, actor)))
        throw notLocked();
      return;
    }
    if (date === today() || sheet?.unlocked_later) throw notLocked();
    await editSheet(
      user,
      body,
      actor,
      (conn, { idSheet }) => repository.logUnlock(conn, idSheet, actor),
      { unlocking: true }
    );
  };

  // ---- lỗi, ảnh, khắc phục ----
  // Lỗi + quyền: before = người chấm trong ngày; after = người phụ trách, admin
  const violationFor = async (user, id, kind) => {
    const violation = await repository.findViolation(id);
    if (!violation) throw ApiError.notFound("Không tìm thấy lỗi này.");
    const access = await accessOf(user);
    assertCanSee(access, violation.id_phong_ban, violation.id_bo_phan);
    if (kind === "after") {
      if (access.isManager && !access.isAdmin) {
        throw ApiError.forbidden(
          "Chỉ bộ phận phụ trách được tải ảnh khắc phục."
        );
      }
    } else {
      assertCanEditDate(violation.score_date, violation);
      assertNotConfirmed(violation);
    }
    return violation;
  };

  const assertCanAddImage = async (user, id, kind) => {
    await violationFor(user, id, kind);
  };

  const removeFiles = (images) =>
    Promise.all(images.map((image) => drive.remove(image.file_id)));

  const deleteViolation = async (user, id, actor) => {
    const violation = await violationFor(user, id, "before");
    const images = await repository.findImages([violation.id_violation]);
    const deleted = await repository.deleteViolation(
      violation.id_violation,
      actor
    );
    if (!deleted) assertNotConfirmed({ confirmed_at: true });
    await removeFiles(images);
  };

  const addImages = async (user, id, kind, files, actor) => {
    const violation = await violationFor(user, id, kind);
    if (!files?.length) throw ApiError.badRequest("Chưa có ảnh nào.");
    const current = (await repository.findImages([id])).filter(
      (image) => image.kind === kind
    );
    if (current.length + files.length > MAX_IMAGES) {
      throw ApiError.badRequest(`Mỗi lỗi tối đa ${MAX_IMAGES} ảnh.`);
    }
    // Tên file không chứa tên / mã NLĐ vì thư mục Drive xem được bằng link
    const label = kind === "after" ? "khắc phục" : "vi phạm";
    const results = await Promise.allSettled(
      files.map((file, i) =>
        drive.upload(
          file.buffer,
          `Hằng ngày ${violation.score_date} - lỗi ${id} - ${label} - ${Date.now()}-${i}.${
            file.mimetype === "image/png" ? "png" : "jpg"
          }`
        )
      )
    );
    const uploaded = results
      .filter((r) => r.status === "fulfilled")
      .map((r) => r.value);
    if (uploaded.length) {
      await repository.insertImages(id, kind, uploaded, actor);
      if (kind === "after") await repository.refreshRemediated(id, actor);
    }
    const failed = results.length - uploaded.length;
    if (failed) {
      results
        .filter((r) => r.status === "rejected")
        .forEach((r) =>
          console.error("Lỗi tải ảnh chấm hằng ngày:", r.reason?.message)
        );
      throw new ApiError(
        502,
        `Có ${failed}/${results.length} ảnh chưa tải lên được. Vui lòng thử lại.`
      );
    }
  };

  const deleteImage = async (user, idImage, actor) => {
    const image = await repository.findImage(idImage);
    if (!image) throw ApiError.notFound("Không tìm thấy ảnh.");
    await violationFor(user, image.id_violation, image.kind);
    await repository.deleteImage(idImage, actor);
    if (image.kind === "after")
      await repository.refreshRemediated(image.id_violation, actor);
    await removeFiles([image]);
  };

  // Lỗi chưa khắc phục trong 90 ngày gần nhất, thuộc phạm vi của người xem
  const listPending = async (user) => {
    const from = moment().subtract(PENDING_DAYS, "days").format("YYYY-MM-DD");
    const [access, rows] = await Promise.all([
      accessOf(user),
      repository.findPendingViolations(from),
    ]);
    return {
      can_remediate: access.isAdmin || !access.isManager,
      violations: await withImages(
        rows.filter((v) => access.canSee(v.id_phong_ban, v.id_bo_phan))
      ),
    };
  };

  return {
    scoreTable: createScoreTable({
      repository,
      loadUnits,
      listCriteria,
      accessOf,
    }),
    listCriteriaWithStale,
    getOptions,
    categoryPoints,
    bonusBands,
    createCriterion,
    updateCriterion,
    listVersions,
    setCriterionActive,
    listUnits,
    getSheet,
    saveViolation,
    confirm,
    unlock,
    assertCanAddImage,
    addImages,
    deleteImage,
    deleteViolation,
    listPending,
  };
};

module.exports = createDailyService;
module.exports.MAX_IMAGES = MAX_IMAGES;
module.exports.toSnapshot = toSnapshot;
