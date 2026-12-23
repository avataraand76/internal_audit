// backend/src/modules/daily/daily.service.js
// Chấm điểm cá nhân NLĐ hằng ngày (bảng test).
// - Người chấm: người phụ trách bộ phận / phòng ban (Hi-TimeSheet hoặc được phân công) chấm
//   phần mình; kiểm soát viên và admin chấm được mọi bộ phận.
// - Mặc định mọi tiêu chí đều đạt, chỉ lưu tiêu chí KHÔNG đạt.
// - Vắng, nghỉ: theo trang "Khai báo vắng trễ" của Tiện ích nội bộ, không đánh dấu ở đây.
// - Chỉ chấm được trong ngày; admin sửa được phiếu của ngày cũ.
// - Sửa nội dung / phạm vi tiêu chí: thêm một phiên bản; phiếu ghi lại phiên bản đã dùng.
// - Khắc phục: người phụ trách (hoặc admin) tải ảnh, không giới hạn ngày.
const moment = require("moment");
const ApiError = require("../../utils/ApiError");
const { idList, normalizeScope, resolveBoPhan, hashOf } = require("../criteria/criteria.scope");
const { toUnitTree, describeVersions, attachStale } = require("../criteria/criteria.service");
const { indexAbsences, applyAbsences, buildRoster } = require("./daily.roster");

const ROLE = { ADMIN: 1, SUPERVISOR: 2 };
const MAX_CODENAME = 20;
const MAX_NAME = 255;
const MAX_NOTE = 1000;
const MAX_IMAGES = 5; // mỗi loại ảnh của một lỗi
const PENDING_DAYS = 90;

const parseJson = (value) => (typeof value === "string" ? JSON.parse(value) : value);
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

// attendance: { findLeaveCodes(date) → [{ ma_nv, leave_code }] }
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
  const loadUnits = async () => toUnitTree(await criteriaRepository.findUnits());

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
    if (typeof value !== "string" || !moment(value, "YYYY-MM-DD", true).isValid()) {
      throw ApiError.badRequest("Ngày không hợp lệ.");
    }
    if (value > today()) throw ApiError.badRequest("Chưa tới ngày này.");
    return value;
  };

  // Admin sửa được ngày cũ; người khác chỉ trong ngày
  const canEditDate = (access, date) => access.isAdmin || date === today();
  const assertCanEditDate = (access, date) => {
    if (!canEditDate(access, date)) {
      throw ApiError.forbidden("Chỉ chấm và sửa điểm được trong ngày.");
    }
  };

  // ---- tiêu chí ----
  const listCriteria = async () => (await repository.findCriteria()).map(toPublicCriterion);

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

  const getOptions = async () => {
    const [units, categories] = await Promise.all([
      loadUnits(),
      criteriaRepository.findCategories(),
    ]);
    return { units: units.companies, categories };
  };

  const validateCriterion = async (body, exceptId) => {
    const input = body || {};
    const codename = text(input.codename).toUpperCase();
    const name = text(input.name_criteria);
    if (!codename || !name) throw ApiError.badRequest("Vui lòng nhập mã và tên tiêu chí.");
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
      await repository.insertVersion(conn, newId, 1, hashOf(snapshot), snapshot, actor);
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
        conn, id, (latest?.version_no || 0) + 1, hash, snapshot, actor
      );
      return true;
    });
    return { criterion: await getCriterion(id), versionCreated };
  };

  const listVersions = async (id) => {
    await getCriterion(id);
    return describeVersions(criteriaRepository, await repository.findVersions(id));
  };

  const setCriterionActive = async (id, isActive, actor) => {
    if (typeof isActive !== "boolean") throw ApiError.badRequest("Trạng thái không hợp lệ.");
    await getCriterion(id);
    await repository.setCriterionActive(id, isActive, actor);
    return getCriterion(id);
  };

  // Tiêu chí đang dùng của một bộ phận, dạng chốt vào phiếu
  const criteriaFor = (criteria, units, idBoPhan) =>
    criteria
      .filter((c) => c.is_active && resolveBoPhan(c, units.phongBan).includes(idBoPhan))
      .map((c) => ({
        id: c.id_daily_criteria,
        version_no: c.version_no,
        codename: c.codename,
        name: c.name_criteria,
        description: c.description,
        id_category: c.id_category,
        name_category: c.name_category,
      }));

  // ---- vắng, nghỉ ----
  const loadAbsences = async (date) => {
    const [leaveCodes, quit] = await Promise.all([
      attendance.findLeaveCodes(date).catch((error) => {
        console.error("Lỗi đọc khai báo vắng trễ:", error.message);
        throw new ApiError(
          503,
          "Chưa lấy được dữ liệu khai báo vắng trễ từ Hi-TimeSheet. Vui lòng thử lại."
        );
      }),
      repository.findQuit(date),
    ]);
    return indexAbsences({ leaveCodes, quit });
  };

  // ---- danh sách bộ phận trong ngày ----
  const listUnits = async (user, rawDate) => {
    const date = parseDate(rawDate);
    const [access, sheets, dayWorkers, absences] = await Promise.all([
      accessOf(user),
      repository.findDaySheets(date),
      repository.findDayWorkers(date),
      loadAbsences(date),
    ]);
    const workersBySheet = groupBy(dayWorkers, (row) => row.id_sheet);
    const failedOf = (rows) => rows.filter((row) => row.violations > 0);
    const codesOf = (rows) => new Set(rows.map((row) => row.ma_nv));
    const countLeave = (workers) => workers.filter((w) => w.status === "leave").length;
    const toRow = (sheet) => {
      const workers = workersBySheet.get(sheet.id_sheet) || [];
      const failed = failedOf(workers);
      return {
        id_phong_ban: sheet.id_phong_ban,
        ten_phong_ban: sheet.ten_phong_ban,
        id_bo_phan: sheet.id_bo_phan,
        ten_bo_phan: sheet.ten_bo_phan,
        total: workers.length,
        leave: countLeave(applyAbsences(workers, absences, codesOf(failed))),
        violations: failed.reduce((sum, row) => sum + row.violations, 0),
        failed_workers: failed.length,
        started: true,
        confirmed: Boolean(sheet.confirmed_at),
      };
    };
    const base = { date, is_today: date === today() };
    const visibleSheets = sheets.filter((s) => access.canSee(s.id_phong_ban, s.id_bo_phan));

    // Ngày cũ: chỉ có những phiếu đã chấm, không dựng lại danh sách NLĐ của ngày đó
    if (!base.is_today) return { ...base, units: visibleSheets.map(toRow) };

    const [units, criteria] = await Promise.all([loadUnits(), listCriteria()]);
    const applied = new Set(
      criteria.filter((c) => c.is_active).flatMap((c) => resolveBoPhan(c, units.phongBan))
    );
    const visible = units.phongBan.flatMap((pb) =>
      pb.boPhan
        .filter((bp) => applied.has(bp.id) && access.canSee(pb.id, bp.id))
        .map((bp) => ({ pb, bp }))
    );
    const workersByUnit = groupBy(
      await repository.findWorkers(visible.map(({ bp }) => bp.id)),
      (worker) => worker.id_bo_phan
    );
    const sheetByUnit = new Map(visibleSheets.map((sheet) => [sheet.id_bo_phan, sheet]));
    const rows = visible.map(({ pb, bp }) => {
      const sheet = sheetByUnit.get(bp.id);
      sheetByUnit.delete(bp.id);
      const stored = (sheet && workersBySheet.get(sheet.id_sheet)) || [];
      const roster = buildRoster(
        workersByUnit.get(bp.id) || [], absences, stored, codesOf(failedOf(stored))
      );
      return {
        ...(sheet ? toRow(sheet) : { violations: 0, failed_workers: 0, started: false, confirmed: false }),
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
      // Bộ phận không có NLĐ (mã cũ sau khi gộp chuyền) thì không cần chấm
      units: [
        ...rows.filter((row) => row.total || row.started),
        ...[...sheetByUnit.values()].map(toRow),
      ],
    };
  };

  // ---- một phiếu ----
  const findUnitOrThrow = async (idBoPhan) => {
    const units = await loadUnits();
    const pb = units.phongBan.find((item) => item.boPhan.some((bp) => bp.id === idBoPhan));
    if (!pb) throw ApiError.notFound("Không tìm thấy bộ phận này trên Hi-TimeSheet.");
    return { units, pb, bp: pb.boPhan.find((bp) => bp.id === idBoPhan) };
  };

  // NLĐ của phiếu theo khai báo vắng trễ mới nhất. Hôm nay: theo bộ phận hiện tại; ngày cũ:
  // giữ danh sách đã chốt, chỉ cập nhật ai nghỉ (có thể được khai báo sau khi chấm xong).
  const createRosterBuilder = async (idBoPhan, date) => {
    const [absences, workers] = await Promise.all([
      loadAbsences(date),
      date === today() ? repository.findWorkers([idBoPhan]) : null,
    ]);
    return (stored, violations) => {
      const failed = new Set(violations.map((v) => v.ma_nv));
      return workers
        ? buildRoster(workers, absences, stored, failed)
        : applyAbsences(stored, absences, failed);
    };
  };

  const withImages = async (violations) => {
    const images = await repository.findImages(violations.map((v) => v.id_violation));
    const byViolation = new Map();
    images.forEach((image) => {
      if (!byViolation.has(image.id_violation)) byViolation.set(image.id_violation, []);
      byViolation.get(image.id_violation).push({
        id_image: image.id_image,
        kind: image.kind,
        file_id: image.file_id,
      });
    });
    return violations.map(({ criteria, ...v }) => ({
      ...v,
      criterion: parseJson(criteria).find((c) => c.id === v.id_daily_criteria) || null,
      images: byViolation.get(v.id_violation) || [],
    }));
  };

  const getSheet = async (user, rawBoPhan, rawDate) => {
    const date = parseDate(rawDate);
    const idBoPhan = Number(rawBoPhan);
    const [access, sheet] = await Promise.all([
      accessOf(user),
      repository.findSheet(repository.db, date, idBoPhan),
    ]);
    const isToday = date === today();
    if (!sheet && !isToday) throw ApiError.notFound("Ngày này bộ phận chưa được chấm.");

    let unit;
    let criteria;
    if (sheet) {
      assertCanSee(access, sheet.id_phong_ban, idBoPhan);
      unit = sheet;
      criteria = parseJson(sheet.criteria);
    } else {
      const found = await findUnitOrThrow(idBoPhan);
      assertCanSee(access, found.pb.id, idBoPhan);
      unit = { ten_bo_phan: found.bp.name, ten_phong_ban: found.pb.name };
      criteria = criteriaFor(await listCriteria(), found.units, idBoPhan);
    }

    const [stored, violations] = sheet
      ? await Promise.all([
          repository.findSheetWorkers(repository.db, sheet.id_sheet),
          repository.findSheetViolations(repository.db, sheet.id_sheet),
        ])
      : [[], []];
    const workers = (await createRosterBuilder(idBoPhan, date))(stored, violations);

    return {
      date,
      id_bo_phan: idBoPhan,
      ten_bo_phan: unit.ten_bo_phan,
      ten_phong_ban: unit.ten_phong_ban,
      criteria,
      workers,
      violations: await withImages(violations),
      confirmed_at: sheet?.confirmed_at || null,
      confirmed_by: sheet?.confirmed_by || null,
      can_edit: canEditDate(access, date),
      can_remediate: access.isAdmin || !access.isManager,
    };
  };

  // Mở phiếu (tạo nếu chưa có), cập nhật danh sách NLĐ rồi chạy work trong cùng transaction.
  const editSheet = async (user, body, actor, work) => {
    const idBoPhan = Number(body?.id_bo_phan);
    if (!Number.isInteger(idBoPhan) || idBoPhan <= 0) {
      throw ApiError.badRequest("Bộ phận không hợp lệ.");
    }
    const date = parseDate(body.date);
    const access = await accessOf(user);
    assertCanEditDate(access, date);

    const existing = await repository.findSheet(repository.db, date, idBoPhan);
    const isToday = date === today();
    let draft = null;
    if (existing) {
      assertCanSee(access, existing.id_phong_ban, idBoPhan);
    } else {
      if (!isToday) throw ApiError.badRequest("Ngày này bộ phận chưa được chấm nên không sửa được.");
      const { units, pb, bp } = await findUnitOrThrow(idBoPhan);
      assertCanSee(access, pb.id, idBoPhan);
      const criteria = criteriaFor(await listCriteria(), units, idBoPhan);
      if (!criteria.length) {
        throw ApiError.badRequest("Bộ phận này chưa có tiêu chí chấm điểm hằng ngày.");
      }
      draft = {
        score_date: date,
        id_bo_phan: idBoPhan,
        id_phong_ban: pb.id,
        ten_bo_phan: bp.name,
        ten_phong_ban: pb.name,
        criteria,
      };
    }
    const rosterOf = await createRosterBuilder(idBoPhan, date);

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
      const workers = rosterOf(stored, violations);
      await repository.replaceSheetWorkers(conn, idSheet, workers, actor);
      return work(conn, { idSheet, criteria: parseJson(sheet.criteria), workers });
    });
  };

  const findWorkerOrThrow = (workers, maNv) => {
    const worker = workers.find((item) => item.ma_nv === text(maNv));
    if (!worker) throw ApiError.badRequest("Người này không có trong danh sách của bộ phận hôm đó.");
    if (worker.status === "leave") {
      throw ApiError.badRequest("Người này đã được khai báo vắng, nghỉ nên không chấm.");
    }
    return worker;
  };

  const saveViolation = (user, body, actor) =>
    editSheet(user, body, actor, async (conn, { idSheet, criteria, workers }) => {
      const worker = findWorkerOrThrow(workers, body.ma_nv);
      const criterion = criteria.find((c) => c.id === Number(body.id_daily_criteria));
      if (!criterion) throw ApiError.badRequest("Tiêu chí không áp dụng cho bộ phận này.");
      const note = text(body.note);
      if (note.length > MAX_NOTE) throw ApiError.badRequest(`Ghi chú tối đa ${MAX_NOTE} ký tự.`);
      const id = await repository.saveViolation(
        conn,
        { idSheet, maNv: worker.ma_nv, idCriteria: criterion.id, note: note || null },
        actor
      );
      return { id_violation: id };
    });

  const confirm = (user, body, actor) =>
    editSheet(user, body, actor, async (conn, { idSheet, workers }) => {
      if (!workers.length) throw ApiError.badRequest("Bộ phận không có NLĐ nào.");
      await repository.confirmSheet(conn, idSheet, actor);
    });

  // ---- lỗi, ảnh, khắc phục ----
  // Lỗi + quyền: before = người chấm trong ngày; after = người phụ trách, admin
  const violationFor = async (user, id, kind) => {
    const violation = await repository.findViolation(id);
    if (!violation) throw ApiError.notFound("Không tìm thấy lỗi này.");
    const access = await accessOf(user);
    assertCanSee(access, violation.id_phong_ban, violation.id_bo_phan);
    if (kind === "after") {
      if (access.isManager && !access.isAdmin) {
        throw ApiError.forbidden("Chỉ bộ phận phụ trách được tải ảnh khắc phục.");
      }
    } else {
      assertCanEditDate(access, violation.score_date);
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
    await repository.deleteViolation(violation.id_violation, actor);
    await removeFiles(images);
  };

  const addImages = async (user, id, kind, files, actor) => {
    const violation = await violationFor(user, id, kind);
    if (!files?.length) throw ApiError.badRequest("Chưa có ảnh nào.");
    const current = (await repository.findImages([id])).filter((image) => image.kind === kind);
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
    const uploaded = results.filter((r) => r.status === "fulfilled").map((r) => r.value);
    if (uploaded.length) {
      await repository.insertImages(id, kind, uploaded, actor);
      if (kind === "after") await repository.refreshRemediated(id, actor);
    }
    const failed = results.length - uploaded.length;
    if (failed) {
      results
        .filter((r) => r.status === "rejected")
        .forEach((r) => console.error("Lỗi tải ảnh chấm hằng ngày:", r.reason?.message));
      throw new ApiError(502, `Có ${failed}/${results.length} ảnh chưa tải lên được. Vui lòng thử lại.`);
    }
  };

  const deleteImage = async (user, idImage, actor) => {
    const image = await repository.findImage(idImage);
    if (!image) throw ApiError.notFound("Không tìm thấy ảnh.");
    await violationFor(user, image.id_violation, image.kind);
    await repository.deleteImage(idImage, actor);
    if (image.kind === "after") await repository.refreshRemediated(image.id_violation, actor);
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
    listCriteriaWithStale,
    getOptions,
    createCriterion,
    updateCriterion,
    listVersions,
    setCriterionActive,
    listUnits,
    getSheet,
    saveViolation,
    confirm,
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
