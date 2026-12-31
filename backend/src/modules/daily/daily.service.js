// backend/src/modules/daily/daily.service.js
// Chấm điểm cá nhân NLĐ hằng ngày (cấu trúc mới).
// - Người chấm: người phụ trách bộ phận / phòng ban (Hi-TimeSheet hoặc được phân công) chấm
//   phần mình, trừ tổ trưởng, quản lý và chính mình; kiểm soát viên và admin chấm được mọi
//   người ở mọi bộ phận.
// - Mỗi tiêu chí trả lời Có / Không (daily.answers.js), chung cho hai bên: người phụ trách cam kết đã thực
//   hiện, kiểm soát viên chấm lại thì ghi đè. Phải trả lời hết mới xác nhận được phiếu.
// - Điểm chỉ trừ người được chọn là không đạt ở tiêu chí trả lời Không. Không thì phải chọn ít nhất một
//   người mới khoá được phiếu.
// - Tiêu chí chỉ ghi lỗi cho người có chức vụ của nhóm áp dụng (appliesTo); tạm thời nhóm áp dụng chỉ gồm tổ
//   trưởng, quản lý thì chưa vào phiếu (isScored ở daily.checklist.js). Chức vụ (daily.roles.js) chốt vào phiếu.
// - Người làm tạm ở bộ phận khác: nơi đó dò được và ghi lỗi. Ghi lỗi thì họ chuyển tạm sang phiếu của
//   nơi ghi trong ngày đó, bỏ hết lỗi thì về lại bộ phận gốc. Người đã có lỗi ở phiếu khác và tổ
//   trưởng, quản lý thì không chuyển: lỗi nằm trong phiếu đang có họ, chỉ nơi ghi và kiểm soát viên,
//   admin sửa, bỏ được.
// - Mỗi người chỉ ở một phiếu trong ngày, kể cả khi Hi-TimeSheet đổi bộ phận giữa ngày.
// - Tiêu chí lấy từ các checklist áp dụng cho bộ phận (daily.checklist.service.js).
// - Checklist theo đợt chỉ có trong phiếu của những ngày được mở (daily.schedule.js).
// - Điểm mỗi người tối đa 10, trừ theo nhóm tiêu chí (daily.score.js). Mức trừ chốt vào phiếu lúc mở.
// - Điểm quy đổi ra tiền thưởng của ngày theo mức thưởng, cũng chốt vào phiếu lúc mở.
// - Mức trừ và mức thưởng có ngày áp dụng: phiếu ngày nào dùng mức của ngày đó.
// - Vắng, nghỉ: theo trang "Khai báo vắng trễ" của Tiện ích nội bộ, không đánh dấu ở đây. Người đã
//   có lỗi mà sau đó được khai báo nghỉ: phải bỏ lỗi thì phiếu mới xác nhận được.
// - Ngày không làm việc (Chủ nhật, ngày nghỉ khai trên Tiện ích nội bộ): không tạo phiếu.
// - Chỉ chấm được trong ngày. Phiếu ngày cũ khoá với mọi người, admin mở khoá thì mới chấm và xác
//   nhận được (kể cả admin). NLĐ, tiêu chí và mức điểm lấy theo đúng ngày đó.
// - TẠM BỎ PHẦN CHẤM CỦA KSNB (SCORE_SIDES ở daily.answers.js): chỉ người phụ trách chấm, kiểm soát viên và
//   admin chỉ xem; admin vẫn mở khoá phiếu được. Những chỗ ghi kiểm soát viên chấm là khi bật lại.
// - TẠM BỎ KHOÁ CỦA KSNB (LOCK_SIDES ở daily.locks.js): người phụ trách khoá là điểm được chốt, kiểm
//   soát viên và admin không khoá, chỉ chấm được trước lúc đó. Hai đoạn dưới là khi cần cả hai khoá.
// - Xác nhận chia hai luồng riêng (daily.locks.js): người phụ trách khoá phần của mình, kiểm soát viên
//   và admin khoá phần của mình, bên nào trước cũng được, bên đã khoá thì không sửa được nữa. Cả hai
//   bên đã khoá thì điểm mới được chốt: danh sách NLĐ, vắng nghỉ và lỗi giữ nguyên từ lúc đó.
//   NLĐ không đồng ý điểm thì hai bên xem xét lại riêng người đó, không cần mở khoá (daily.review.js).
//   Admin mở khoá từng bên được; mở rồi thì bên đó phải khoá lại điểm mới được chốt.
// - Khắc phục: người phụ trách (hoặc admin) tải ảnh, không giới hạn ngày.
const moment = require("moment");
const ApiError = require("../../utils/ApiError");
const { toUnitTree } = require("../criteria/criteria.service");
const { indexAbsences, applyAbsences, buildRoster } = require("./daily.roster");
const { createReviews, isReviewing } = require("./daily.review");
const { roleOf, isLeader, ROLES } = require("./daily.roles");
const {
  SELF,
  AUDIT,
  SCORE_SIDES,
  sideOf,
  canScore,
  indexAnswers,
  missingAnswers,
  unpickedAnswers,
  auditFailedOf,
} = require("./daily.answers");
const {
  SIDES,
  LOCK_SIDES,
  isFinal,
  isSideLocked,
  isLockedFor,
  isAnyLocked,
  isLastLock,
  lockedAtOf,
} = require("./daily.locks");
const {
  MAX_SCORE,
  DEFAULT_DEDUCT,
  scoreOf,
  bonusOf,
  parseJson,
  readCriteria,
  itemLetter,
} = require("./daily.score");
const {
  today,
  text,
  isDate,
  isPoints,
  POINTS_RULE,
  parseEffectiveFrom,
} = require("./daily.common");
const { appliesTo, boPhanOf, summarizeChecklists } = require("./daily.checklist");
const createChecklistService = require("./daily.checklist.service");
const createScoreTable = require("./daily.scoreTable");
const createSchedule = require("./daily.schedule");

const ROLE = { ADMIN: 1, SUPERVISOR: 2 };
const MAX_NOTE = 1000;
const MAX_IMAGES = 5; // mỗi loại ảnh của một lỗi
const PENDING_DAYS = 90;
const MAX_BANDS = 10;
const MAX_BONUS = 1000000; // mỗi người mỗi ngày, chặn gõ nhầm

const groupBy = (rows, keyOf) => {
  const groups = new Map();
  rows.forEach((row) => {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  return groups;
};

// attendance: { findLeaveCodes(date) → [{ ma_nv, leave_code }],
//               findWorkers(sqlIds) → [{ ma_nv, ten_nv, id_sql }] }
// drive: { upload(buffer, fileName) → fileId, remove(fileId) }
// reviewClient: { sendReviewed({ date, ma_nv }) } báo kết quả xem xét lại sang Tiện ích nội bộ
const createDailyService = ({
  repository,
  attendance,
  criteriaRepository,
  userUnits,
  findRolesFor,
  drive,
  reviewClient,
}) => {
  // Mọi phòng ban / bộ phận; bộ phận nào được chấm là do phạm vi của checklist quyết định
  const loadUnits = async () =>
    toUnitTree(await criteriaRepository.findUnits());

  const checklists = createChecklistService({
    repository: repository.checklists,
    criteriaRepository,
    loadUnits,
    inTransaction: repository.inTransaction,
    db: repository.db,
  });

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

  const auditScores = SCORE_SIDES.includes(AUDIT);
  const assertCanScore = (access) => {
    if (!canScore(access)) {
      throw ApiError.forbidden("Hiện chỉ tổ trưởng chấm điểm, KSNB và admin chỉ xem.");
    }
  };

  // worker: { ma_nv, role } trong phiếu
  const canScoreWorker = (access, user, worker) =>
    canScore(access) &&
    (access.isManager ||
      // Mã thẻ Công Tiến có thể trùng số với người VLH
      !(isLeader(worker.role) || (user.user_type !== "CT" && worker.ma_nv === text(user.ma_nv))));
  const assertCanScoreWorker = (access, user, worker) => {
    if (!canScoreWorker(access, user, worker)) {
      throw ApiError.forbidden(
        `${worker.ma_nv} - ${worker.ten_nv}: tổ trưởng, quản lý và chính bạn ${
          auditScores ? "chỉ kiểm soát viên và admin chấm được" : "không chấm ở đây"
        }.`
      );
    }
  };

  // Lỗi ghi từ bộ phận khác thì quyền sửa thuộc về nơi ghi, không phải bộ phận gốc
  const ownsViolation = (access, v) =>
    v.from_bo_phan
      ? access.canSee(v.from_phong_ban, v.from_bo_phan)
      : access.canSee(v.id_phong_ban, v.id_bo_phan);
  // Lỗi kiểm soát viên ghi thì người phụ trách không sửa, bỏ được
  const isOtherSide = (access, v) => v.side === AUDIT && !access.isManager;
  const canChangeViolation = (access, user, v) =>
    ownsViolation(access, v) &&
    !isOtherSide(access, v) &&
    canScoreWorker(access, user, v) &&
    (isReviewing(v, access) || (!isLockedFor(v, access) && canEditDate(v.score_date, v)));

  const reviews = createReviews({
    repository,
    userUnits,
    client: reviewClient,
    accessOf,
    assertCanSee,
    canScoreWorker,
  });

  const parseDate = (value) => {
    if (value === undefined || value === "") return today();
    if (!isDate(value)) throw ApiError.badRequest("Ngày không hợp lệ.");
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

  // Phần của người đang sửa đã khoá chưa
  const assertNotLocked = (sheet, access) => {
    if (isLockedFor(sheet, access)) {
      throw ApiError.conflict(
        `Phiếu ${sheet.ten_bo_phan} đã khoá nên không thay đổi được nữa. Cần sửa thì nhờ admin mở khoá.`
      );
    }
  };

  // ---- mức thưởng ----
  // Mức dùng để chấm ngày `date`
  const bonusBandsOn = async (date) => {
    const [first] = await repository.bonusBands.findFrom(date);
    return first && first.effective_from <= date ? first.values : [];
  };

  const getOptions = async () => {
    const [units, bands] = await Promise.all([
      loadUnits(),
      repository.bonusBands.findFrom(today()),
    ]);
    return {
      units: units.companies,
      max_score: MAX_SCORE,
      default_deduct: DEFAULT_DEDUCT,
      // Mức đang dùng rồi tới các mức đã lên lịch: [{ effective_from, values }]
      bonus_bands: bands,
    };
  };

  const validateBonusBands = (values) => {
    const bands = values
      .map((band) => ({ min_score: band?.min_score, amount: band?.amount }))
      .sort((a, b) => b.min_score - a.min_score);
    if (!bands.length || bands.length > MAX_BANDS) {
      throw ApiError.badRequest(`Cần từ 1 đến ${MAX_BANDS} mức thưởng.`);
    }
    bands.forEach(({ min_score: score, amount }) => {
      if (!isPoints(score)) {
        throw ApiError.badRequest(`Điểm phải ${POINTS_RULE}.`);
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

  // Lưu và huỷ đều trả lại các bộ mức như getOptions
  const bonusBands = {
    save: async (body, actor) => {
      const date = parseEffectiveFrom(body?.effective_from);
      const bands = validateBonusBands(
        Array.isArray(body.values) ? body.values : []
      );
      await repository.bonusBands.replace(date, bands, actor);
      return repository.bonusBands.findFrom(today());
    },
    cancel: async (rawDate, actor) => {
      const date = parseEffectiveFrom(rawDate);
      if (!(await repository.bonusBands.cancel(date, actor))) {
        throw ApiError.notFound("Không có mức nào lên lịch cho ngày này.");
      }
      return repository.bonusBands.findFrom(today());
    },
  };

  // ---- NLĐ, vắng, nghỉ ----
  const hiTimeSheetError = (what) => (error) => {
    console.error(`Lỗi đọc ${what}:`, error.message);
    throw new ApiError(
      503,
      `Chưa lấy được dữ liệu ${what} từ Hi-TimeSheet. Vui lòng thử lại.`
    );
  };

  // NLĐ của các bộ phận trong ngày, theo Hi-TimeSheet: [{ ma_nv, ten_nv, kh, id_bo_phan }]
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

  // Không đọc được thì vẫn chấm bình thường, chỉ là quản đốc hiện là quản lý
  const loadForemen = async () => {
    try {
      return new Set(await repository.findForemen());
    } catch (error) {
      console.error("Lỗi đọc danh sách quản đốc:", error.message);
      return new Set();
    }
  };

  // Ai đang được tính ở phiếu nào trong ngày:
  // - elsewhere(maNv, idBoPhan): phiếu của bộ phận khác đang tính người này, undefined nếu không có
  // - keepsGuest(row, idBoPhan): giữ người chuyển tạm dù đã hết lỗi, vì bộ phận gốc đã xác nhận phiếu
  //   không có họ, trả về thì họ mất điểm của ngày
  const loadPlacement = async (date, conn) => {
    const rows = await repository.findHeldWorkers(date, conn);
    const held = groupBy(rows, (row) => row.ma_nv);
    const confirmed = new Set(rows.filter((row) => row.confirmed).map((row) => row.id_bo_phan));
    const elsewhere = (maNv, idBoPhan) =>
      (held.get(maNv) || []).find((row) => row.id_bo_phan !== idBoPhan);
    return {
      elsewhere,
      keepsGuest: (row, idBoPhan) =>
        confirmed.has(row.home_bo_phan) && !elsewhere(row.ma_nv, idBoPhan),
    };
  };

  const withRoles = (workers, foremen) =>
    workers.map((worker) => ({
      ...worker,
      role: roleOf(worker.kh, foremen.has(worker.ma_nv)),
    }));

  const loadAbsences = async (date) => {
    const [leaveCodes, quit] = await Promise.all([
      attendance
        .findLeaveCodes(date)
        .catch(hiTimeSheetError("khai báo vắng trễ")),
      repository.findQuit(date),
    ]);
    return indexAbsences({ leaveCodes, quit });
  };

  // Xem trước người thuộc một nhóm áp dụng, theo phạm vi và chức vụ đang sửa (có thể chưa lưu):
  // [{ ma_nv, ten_nv, role, ten_bo_phan, ten_phong_ban }], đúng thứ tự phòng ban, bộ phận.
  // Gồm cả người đang nghỉ và người đang làm tạm nơi khác: tính theo bộ phận gốc.
  const previewAudience = async (body) => {
    const roles = Array.isArray(body?.roles) ? body.roles : [];
    if (!roles.length || roles.some((role) => !ROLES.includes(role))) {
      throw ApiError.badRequest("Vui lòng chọn chức vụ cho nhóm áp dụng.");
    }
    const units = await loadUnits();
    const inScope = new Set(
      boPhanOf({ phong_ban_ids: body.phong_ban_ids, bo_phan_ids: body.bo_phan_ids }, units)
    );
    const [found, foremen, quit] = await Promise.all([
      findWorkers([...inScope], today()),
      loadForemen(),
      repository.findQuit(today()),
    ]);
    const hasQuit = new Set(quit);
    const byUnit = groupBy(
      withRoles(found, foremen).filter(
        (worker) => roles.includes(worker.role) && !hasQuit.has(worker.ma_nv)
      ),
      (worker) => worker.id_bo_phan
    );
    return units.phongBan.flatMap((pb) =>
      pb.boPhan.flatMap((bp) =>
        (byUnit.get(bp.id) || []).map(({ ma_nv, ten_nv, role }) => ({
          ma_nv,
          ten_nv,
          role,
          ten_bo_phan: bp.name,
          ten_phong_ban: pb.name,
        }))
      )
    );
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
    const visibleSheets = sheets.filter((s) =>
      access.canSee(s.id_phong_ban, s.id_bo_phan)
    );
    const failuresOf = groupBy(
      await repository.findFailures(visibleSheets.map((s) => s.id_sheet)),
      (row) => row.id_sheet
    );
    const countLeave = (workers) =>
      workers.filter((w) => w.status === "leave").length;
    // confirmed: điểm đã chốt
    const lockStates = (sheet) => ({
      confirmed: isFinal(sheet),
      self_locked: isSideLocked(sheet, "self"),
      audit_locked: isSideLocked(sheet, AUDIT),
    });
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
        ...lockStates(sheet),
        checklists: summarizeChecklists(
          readCriteria(sheet.criteria),
          failuresOf.get(sheet.id_sheet) || []
        ),
      };
    };
    const base = {
      date,
      is_today: date === today(),
      day_off: dayOff,
      is_manager: access.isManager,
    };
    // Ngày không làm việc: chỉ còn phiếu đã có từ trước khi ngày này được khai là ngày nghỉ
    if (dayOff) {
      return { ...base, sessions: [], units: visibleSheets.map((sheet) => toRow(sheet)) };
    }

    const units = await loadUnits();
    const [applied, criteriaOf, foremen, sessions, upcoming, placement] = await Promise.all([
      checklists.appliedOn(date, units),
      checklists.loadCriteria(date, units),
      loadForemen(),
      checklists.sessionsOn(date, units),
      base.is_today ? repository.checklists.findDays(date) : [],
      loadPlacement(date),
    ]);
    // Ngày chấm gần nhất sau hôm nay của một checklist theo đợt
    const nextDateOf = (session) =>
      upcoming.find(
        (d) =>
          d.score_date > date &&
          d.id_checklist === session.id_checklist &&
          d.id_phong_ban === session.id_phong_ban
      )?.score_date ?? null;
    const visible = units.phongBan.flatMap((pb) =>
      pb.boPhan
        .filter((bp) => applied.has(bp.id) && access.canSee(pb.id, bp.id))
        .map((bp) => ({ pb, bp }))
    );
    const workersByUnit = groupBy(
      withRoles(
        await findWorkers(
          visible.map(({ bp }) => bp.id),
          date
        ),
        foremen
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
        (workersByUnit.get(bp.id) || []).filter((w) => !placement.elsewhere(w.ma_nv, bp.id)),
        absences,
        stored,
        codesOf(failedOf(stored)),
        (row) => placement.keepsGuest(row, bp.id)
      );
      return {
        ...(sheet
          ? toRow(sheet)
          : {
              violations: 0,
              failed_workers: 0,
              started: false,
              ...lockStates(null),
              checklists: summarizeChecklists(criteriaOf(bp.id), []),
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
      has_criteria: applied.size > 0 || sessions.length > 0,
      // Checklist theo đợt, để biết checklist nào không chấm trong ngày. Chỉ người xem được cả xưởng
      sessions: access.isManager
        ? sessions.map((session) => ({ ...session, next_date: nextDateOf(session) }))
        : [],
      // Bộ phận không có NLĐ (mã cũ sau khi gộp chuyền) thì không cần chấm; ngày cũ thì bỏ cả
      // bộ phận nghỉ hết
      units: [
        ...rows.filter(
          (row) => row.started || row.total > (base.is_today ? 0 : row.leave)
        ),
        ...[...sheetByUnit.values()].map((sheet) => toRow(sheet)),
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
  const createRosterBuilder = async (
    idBoPhan,
    date,
    hasSheet,
    absencesLoad = loadAbsences(date)
  ) => {
    const fresh = date === today() || !hasSheet;
    const [absences, found, foremen] = await Promise.all([
      absencesLoad,
      fresh ? findWorkers([idBoPhan], date) : null,
      fresh ? loadForemen() : null,
    ]);
    const workers = found && withRoles(found, foremen);
    // placement: kết quả loadPlacement
    // → người của bộ phận đang được tính ở phiếu khác: [{ ma_nv, ten_nv, ten_bo_phan }]
    const awayOf = (placement) =>
      (workers || []).flatMap(({ ma_nv, ten_nv }) => {
        const at = placement.elsewhere(ma_nv, idBoPhan);
        return at ? [{ ma_nv, ten_nv, ten_bo_phan: at.ten_bo_phan }] : [];
      });
    const rosterOf = (stored, violations, placement) => {
      const isFree = (worker) => !placement.elsewhere(worker.ma_nv, idBoPhan);
      const failed = new Set(violations.map((v) => v.ma_nv));
      return workers
        ? buildRoster(workers.filter(isFree), absences, stored, failed, (row) =>
            placement.keepsGuest(row, idBoPhan)
          )
        : applyAbsences(
            stored.filter((worker) => isFree(worker) || failed.has(worker.ma_nv)),
            absences,
            failed
          );
    };
    return { rosterOf, awayOf };
  };

  // access, user: người đang xem, để biết họ sửa được lỗi nào
  // absences: để biết lỗi nào của người đã khai báo nghỉ (declared_leave), null thì bỏ qua
  const withImages = async (violations, access, user, absences = null) => {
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
      ({
        criteria, confirmed_at, self_confirmed_at, audit_confirmed_at, unlocked_later,
        id_review, self_reviewed_at, audit_reviewed_at, reviewed_at, ...v
      }) => ({
        ...v,
        can_edit: canChangeViolation(access, user, {
          ...v, confirmed_at, self_confirmed_at, audit_confirmed_at, unlocked_later,
          id_review, self_reviewed_at, audit_reviewed_at, reviewed_at,
        }),
        declared_leave: (!confirmed_at && absences?.leaves.get(v.ma_nv)) || null,
        failed_items: parseJson(v.failed_items) || [],
        criterion:
          readCriteria(criteria).find((c) => c.id === v.id_daily_criteria) || null,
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
      criteria = readCriteria(sheet.criteria);
      bands = parseJson(sheet.bonus_bands) || [];
    } else {
      const found = await findUnitOrThrow(idBoPhan);
      assertCanSee(access, found.pb.id, idBoPhan);
      await assertWorkingDay(date);
      unit = { ten_bo_phan: found.bp.name, ten_phong_ban: found.pb.name };
      [criteria, bands] = await Promise.all([
        checklists.criteriaOn(date, found.units, idBoPhan),
        bonusBandsOn(date),
      ]);
      if (!isToday && !criteria.length) {
        throw ApiError.notFound("Ngày này bộ phận chưa có tiêu chí chấm điểm.");
      }
    }

    const outside = await repository.findOutsideViolations(idBoPhan, date);
    const [stored, violations, answerRows] = sheet
      ? await Promise.all([
          repository.findSheetWorkers(repository.db, sheet.id_sheet),
          repository.findSheetViolations(repository.db, sheet.id_sheet),
          repository.findAnswers(repository.db, sheet.id_sheet),
        ])
      : [[], [], []];
    const answers = indexAnswers(answerRows);
    const violationsOf = groupBy(violations, (v) => v.ma_nv);
    // Người nghỉ (và bộ phận chưa có tiêu chí) không có điểm, không có thưởng
    const isOpenDay = canEditDate(date, sheet);
    const canEdit = canScore(access) && isOpenDay && !isLockedFor(sheet, access);
    // Chưa chốt: còn hạn chấm thì thấy điểm tạm tính, hết hạn thì không có điểm
    const hasScore = isFinal(sheet) || isOpenDay;
    let roster = stored;
    let movedAway = [];
    let absences = null;
    if (!sheet?.confirmed_at) {
      const absencesLoad = loadAbsences(date);
      const [{ rosterOf, awayOf }, placement] = await Promise.all([
        createRosterBuilder(idBoPhan, date, Boolean(sheet), absencesLoad),
        loadPlacement(date),
      ]);
      roster = rosterOf(stored, violations, placement);
      movedAway = awayOf(placement);
      absences = await absencesLoad;
    } else if (outside.some((v) => !v.confirmed_at)) {
      // Phiếu đã chốt thì xem được cả khi không đọc được Hi-TimeSheet
      absences = await loadAbsences(date).catch(() => null);
    }
    const workers = roster.map((worker) => {
      if (worker.status !== "present" || !criteria.length) {
        return { ...worker, score: null, bonus: 0, deductions: [], audit_failed: [] };
      }
      const failed = new Map(
        (violationsOf.get(worker.ma_nv) || []).map((v) => [
          v.id_daily_criteria,
          parseJson(v.failed_items),
        ])
      );
      const auditFailed = auditFailedOf(worker, answers).filter(
        (id) => !failed.has(id) && criteria.some((c) => c.id === id)
      );
      auditFailed.forEach((id) => failed.set(id, null));
      const result = { ...scoreOf(criteria, failed), audit_failed: auditFailed };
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
      // Bên của người đang xem, và câu trả lời của hai bên: { [mã tiêu chí]: { self, audit } }, audit ghi đè self
      side: sideOf(access),
      answers,
      // can_score: người đang xem có được chấm người này không; audit_failed: các tiêu chí kiểm soát
      // viên chấm Không làm người này (tổ trưởng) bị trừ điểm, ngoài các lỗi trong violations
      workers: workers.map((worker) => ({
        ...worker,
        can_score: canScoreWorker(access, user, worker),
      })),
      violations: await withImages(violations, access, user, absences),
      // NLĐ không đồng ý điểm, đang chờ xem xét lại
      reviews: sheet ? await reviews.list(sheet, workers, violations, access, user) : [],
      // Người của bộ phận hôm nay được tính ở phiếu của bộ phận khác
      moved_away: movedAway,
      // Lỗi ghi từ bộ phận này cho người của bộ phận khác, không tính vào phiếu này
      outside_violations: await withImages(outside, access, user, absences),
      // Điểm đã chốt: mọi bên phải khoá (LOCK_SIDES) đã khoá
      confirmed_at: sheet?.confirmed_at || null,
      confirmed_by: sheet?.confirmed_by || null,
      // Lúc mỗi bên khoá phần của mình, null = chưa khoá
      locks: Object.fromEntries(SIDES.map((side) => [side, lockedAtOf(sheet, side)])),
      // Còn trong hạn chấm: hôm nay, hoặc ngày cũ admin đã mở
      is_open_day: isOpenDay,
      can_edit: canEdit,
      can_unlock: access.isAdmin && (isAnyLocked(sheet) || !isOpenDay),
      // Đang mở khoá, chờ xác nhận lại
      unlocked:
        sheet && !sheet.confirmed_at && (isToday || sheet.unlocked_later)
          ? await repository.findLastUnlock(sheet.id_sheet)
          : null,
      can_remediate: access.isAdmin || !access.isManager,
    };
  };

  const parseBoPhan = (value) => {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) throw ApiError.badRequest("Bộ phận không hợp lệ.");
    return id;
  };

  // Đọc trước mọi thứ cần để mở phiếu (tạo nếu chưa có), chưa ghi gì.
  // unlocking: admin đang mở khoá nên bỏ qua khoá ngày cũ
  // authorized: nơi gọi đã kiểm tra quyền, vd ghi lỗi cho người của bộ phận khác
  const prepareSheet = async (
    access,
    idBoPhan,
    date,
    { unlocking = false, authorized = false } = {}
  ) => {
    const assertAllowed = (idPhongBan) =>
      authorized || assertCanSee(access, idPhongBan, idBoPhan);
    const existing = await repository.findSheet(repository.db, date, idBoPhan);
    if (!unlocking) assertCanEditDate(date, existing);
    let draft = null;
    if (existing) {
      assertAllowed(existing.id_phong_ban);
    } else {
      const { units, pb, bp } = await findUnitOrThrow(idBoPhan);
      assertAllowed(pb.id);
      await assertWorkingDay(date);
      const [criteria, bands] = await Promise.all([
        checklists.criteriaOn(date, units, idBoPhan),
        bonusBandsOn(date),
      ]);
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
        bonus_bands: bands,
      };
    }
    const { rosterOf } = await createRosterBuilder(
      idBoPhan,
      date,
      Boolean(existing)
    );

    return { access, idBoPhan, date, existing, draft, rosterOf };
  };

  // Mở (tạo nếu chưa có) và khoá phiếu. prepared: kết quả của prepareSheet → id phiếu
  const lockPrepared = async (conn, { existing, draft }, actor) => {
    const idSheet = existing
      ? existing.id_sheet
      : await repository.ensureSheet(conn, draft, actor);
    await repository.lockSheet(conn, idSheet);
    return idSheet;
  };

  // Đọc phiếu đã khoá và cập nhật danh sách NLĐ. Khoá đủ các phiếu cần dùng rồi mới gọi, để thấy đúng
  // những gì người khác vừa lưu
  const readLocked = async (conn, { access, idBoPhan, date, rosterOf }, idSheet, actor) => {
    const [sheet, stored, violations] = [
      await repository.findSheet(conn, date, idBoPhan),
      await repository.findSheetWorkers(conn, idSheet),
      await repository.findSheetViolations(conn, idSheet),
    ];
    // Vừa huỷ ngày chấm nên phiếu hết tiêu chí
    if (!sheet) throw ApiError.conflict("Phiếu vừa thay đổi. Vui lòng tải lại trang.");
    assertNotLocked(sheet, access);
    const workers = rosterOf(stored, violations, await loadPlacement(date, conn));
    await repository.replaceSheetWorkers(conn, idSheet, workers, actor);
    return {
      idSheet,
      sheet,
      criteria: readCriteria(sheet.criteria),
      workers,
      violations,
    };
  };

  const openSheet = async (conn, prepared, actor) =>
    readLocked(conn, prepared, await lockPrepared(conn, prepared, actor), actor);

  // Mở phiếu rồi chạy work(conn, phiếu, access) trong cùng transaction. options: như prepareSheet
  const editSheet = async (user, body, actor, work, options) => {
    const idBoPhan = parseBoPhan(body?.id_bo_phan);
    const date = parseDate(body.date);
    const access = await accessOf(user);
    const prepared = await prepareSheet(access, idBoPhan, date, options);
    return repository.inTransaction(async (conn) =>
      work(conn, await openSheet(conn, prepared, actor), access)
    );
  };

  // Người xem được ghi lỗi từ bộ phận này cho người của bộ phận khác không: phải chấm được tiêu chí
  // đó ở chính bộ phận này → tiêu chí đó
  const assertCanScoreFrom = async (access, idBoPhan, date, idCriteria) => {
    assertCanScore(access);
    const sheet = await repository.findSheet(repository.db, date, idBoPhan);
    let criteria;
    if (sheet) {
      assertCanSee(access, sheet.id_phong_ban, idBoPhan);
      assertNotLocked(sheet, access);
      criteria = readCriteria(sheet.criteria);
    } else {
      const { units, pb } = await findUnitOrThrow(idBoPhan);
      assertCanSee(access, pb.id, idBoPhan);
      criteria = await checklists.criteriaOn(date, units, idBoPhan);
    }
    assertCanEditDate(date, sheet);
    const criterion = criteria.find((c) => c.id === idCriteria);
    if (!criterion) throw ApiError.badRequest("Tiêu chí không áp dụng cho bộ phận này.");
    return criterion;
  };

  // Người của các bộ phận khác cũng được chấm tiêu chí này trong ngày, để ghi lỗi khi họ sang làm tạm:
  // [{ ma_nv, ten_nv, role, status, leave_label, id_bo_phan, ten_bo_phan, ten_phong_ban, moves, blocked }]
  // moves: ghi lỗi thì chuyển tạm sang phiếu này (canMove); blocked: lý do không ghi được, null nếu ghi được
  const canMove = (worker, hasFailed) => !isLeader(worker.role) && !hasFailed;
  const listOthers = async (user, idBoPhan, rawDate, idCriteria) => {
    const date = parseDate(rawDate);
    const access = await accessOf(user);
    const criterion = await assertCanScoreFrom(access, idBoPhan, date, idCriteria);
    const units = await loadUnits();
    const [sheets, dayWorkers, criteriaOf, absences, foremen, placement] = await Promise.all([
      repository.findDaySheets(date),
      repository.findDayWorkers(date),
      checklists.loadCriteria(date, units),
      loadAbsences(date),
      loadForemen(),
      loadPlacement(date),
    ]);
    const sheetOf = new Map(sheets.map((sheet) => [sheet.id_bo_phan, sheet]));
    const targets = units.phongBan.flatMap((pb) =>
      pb.boPhan
        .map((bp) => ({ pb, bp, sheet: sheetOf.get(bp.id) }))
        .filter(
          ({ bp, sheet }) =>
            bp.id !== idBoPhan &&
            (sheet ? readCriteria(sheet.criteria) : criteriaOf(bp.id)).some(
              (c) => c.id === idCriteria
            )
        )
    );
    const [found, failures] = await Promise.all([
      findWorkers(targets.map(({ bp }) => bp.id), date),
      repository.findFailures(targets.flatMap(({ sheet }) => (sheet ? [sheet.id_sheet] : []))),
    ]);
    const liveOf = groupBy(withRoles(found, foremen), (worker) => worker.id_bo_phan);
    const storedOf = groupBy(dayWorkers, (row) => row.id_sheet);
    const failed = new Set(
      failures
        .filter((v) => v.id_daily_criteria === idCriteria)
        .map((v) => `${v.id_sheet}|${v.ma_nv}`)
    );
    return targets.flatMap(({ pb, bp, sheet }) => {
      const stored = (sheet && storedOf.get(sheet.id_sheet)) || [];
      const withFailures = new Set(
        stored.filter((row) => row.violations > 0).map((row) => row.ma_nv)
      );
      const roster =
        sheet && (sheet.confirmed_at || date !== today())
          ? stored
          : buildRoster(
              (liveOf.get(bp.id) || []).filter((w) => !placement.elsewhere(w.ma_nv, bp.id)),
              absences,
              stored,
              withFailures,
              (row) => placement.keepsGuest(row, bp.id)
            );
      const blockedBySheet =
        (isLockedFor(sheet, access) && "phiếu đã khoá") ||
        (!canEditDate(date, sheet) && "phiếu đã khoá") ||
        null;
      return roster
        .filter((worker) => canScoreWorker(access, user, worker) && appliesTo(criterion, worker))
        .map(({ ma_nv, ten_nv, role, status, leave_label, declared_leave }) => ({
          ma_nv,
          ten_nv,
          role,
          status,
          leave_label: leave_label || null,
          id_bo_phan: bp.id,
          ten_bo_phan: bp.name,
          ten_phong_ban: pb.name,
          moves: canMove({ role }, withFailures.has(ma_nv)),
          blocked:
            (status !== "present" && (leave_label || "Nghỉ")) ||
            declared_leave ||
            (failed.has(`${sheet?.id_sheet}|${ma_nv}`) && "đã ghi không đạt") ||
            blockedBySheet,
        }));
    });
  };

  const findWorkerOrThrow = (workers, maNv) => {
    const worker = workers.find((item) => item.ma_nv === text(maNv));
    if (!worker)
      throw ApiError.badRequest(
        "Người này không có trong danh sách của bộ phận hôm đó."
      );
    if (worker.status === "leave" || worker.declared_leave) {
      throw ApiError.badRequest(
        "Người này đã được khai báo vắng, nghỉ nên không chấm."
      );
    }
    return worker;
  };

  // Tiêu chí có mục con: phải chọn ít nhất một mục không đạt. Không có mục con: null
  const parseFailedItems = (value, items) => {
    if (!items?.length) return null;
    const failed = items
      .map((_, i) => itemLetter(i))
      .filter((letter) => Array.isArray(value) && value.includes(letter));
    if (!failed.length)
      throw ApiError.badRequest("Vui lòng chọn mục không đạt.");
    return failed;
  };

  const parseNote = (value) => {
    const note = text(value);
    if (note.length > MAX_NOTE)
      throw ApiError.badRequest(`Ghi chú tối đa ${MAX_NOTE} ký tự.`);
    return note || null;
  };

  // Ghi lỗi cho những người đã chọn của một phiếu đang mở. itemsOf: Map mã NV → mục con không đạt
  // → [{ ma_nv, id_violation }]
  const saveToSheet = async (conn, sheet, { idCriteria, itemsOf, note, fromBoPhan, side }, by) => {
    const { idSheet, criteria, workers, violations } = sheet;
    const { access, user, actor } = by;
    const criterion = criteria.find((c) => c.id === idCriteria);
    if (!criterion) {
      throw ApiError.badRequest("Tiêu chí không áp dụng cho bộ phận này.");
    }
    const failed = new Set(
      violations.filter((v) => v.id_daily_criteria === idCriteria).map((v) => v.ma_nv)
    );
    const chosen = [...itemsOf].map(([code, items]) => {
      const worker = findWorkerOrThrow(workers, code);
      assertCanScoreWorker(access, user, worker);
      if (!appliesTo(criterion, worker)) {
        throw ApiError.badRequest(
          `Tiêu chí ${criterion.codename} không áp dụng cho ${worker.ma_nv} - ${worker.ten_nv}.`
        );
      }
      // Người khác vừa ghi: không ghi đè mục con và ghi chú của họ
      if (failed.has(worker.ma_nv)) {
        throw ApiError.conflict(
          `${worker.ma_nv} - ${worker.ten_nv} đã được ghi không đạt tiêu chí này.`
        );
      }
      return { maNv: worker.ma_nv, failedItems: parseFailedItems(items, criterion.items) };
    });
    const saved = [];
    for (const { maNv, failedItems } of chosen) {
      const id = await repository.saveViolation(
        conn,
        { idSheet, maNv, idCriteria, failedItems, note, fromBoPhan, side },
        actor
      );
      saved.push({ ma_nv: maNv, id_violation: id });
    }
    return saved;
  };

  // Kiểm soát viên đã chấm câu này thì người phụ trách không đổi được. answers: như indexAnswers
  const assertNotAudited = (side, answers, idCriteria, isYes) => {
    const audited = answers[idCriteria]?.[AUDIT] ?? null;
    if (side === SELF && audited !== null && audited !== isYes) {
      throw ApiError.conflict("KSNB đã chấm câu này nên chỉ KSNB đổi được.");
    }
  };

  // Trả lời Có / Không: người phụ trách trả lời, kiểm soát viên chấm lại thì ghi đè. body: { id_bo_phan, date,
  // answers: [{ id_daily_criteria, is_yes }] }
  const saveAnswers = async (user, body, actor) => {
    const idBoPhan = parseBoPhan(body?.id_bo_phan);
    const date = parseDate(body.date);
    const answers = (Array.isArray(body.answers) ? body.answers : []).map((a) => ({
      idCriteria: a?.id_daily_criteria,
      isYes: a?.is_yes,
    }));
    if (!answers.length || answers.some(({ isYes }) => typeof isYes !== "boolean")) {
      throw ApiError.badRequest("Vui lòng chọn Có hoặc Không.");
    }
    const access = await accessOf(user);
    assertCanScore(access);
    const side = sideOf(access);
    const outside = await repository.findOutsideViolations(idBoPhan, date);
    const save = async (conn, { idSheet, criteria, violations, isReview = false }) => {
      const ids = new Set(criteria.map((c) => c.id));
      if (answers.some(({ idCriteria }) => !ids.has(idCriteria))) {
        throw ApiError.badRequest("Tiêu chí không áp dụng cho bộ phận này. Vui lòng tải lại trang.");
      }
      const current = indexAnswers(await repository.findAnswers(conn, idSheet));
      answers.forEach((a) => assertNotAudited(side, current, a.idCriteria, a.isYes));
      // Lỗi ghi từ bộ phận này, kể cả của bên kia, thì phải bỏ trước, nếu không Có mà vẫn có người bị trừ.
      // Đang xem xét cho tổ trưởng thì lỗi của người khác ở câu đó vẫn khoá: giữ nguyên, kể cả lỗi
      // nằm trong phiếu của bộ phận khác
      const recorded = isReview ? [] : [...violations.filter((v) => !v.from_bo_phan), ...outside];
      const yes = new Set(answers.filter((a) => a.isYes).map((a) => a.idCriteria));
      const left = recorded.filter((v) => yes.has(v.id_daily_criteria));
      if (left.length) {
        const names = [...new Set(left.map((v) => `${v.ma_nv} - ${v.ten_nv}`))].join(", ");
        throw ApiError.conflict(`Còn người bị ghi không đạt: ${names}. Chuyển họ thành "CÓ" rồi chọn Có.`);
      }
      await repository.saveAnswers(conn, idSheet, side, answers, actor);
    };

    const existing = await repository.findSheet(repository.db, date, idBoPhan);
    if (!existing) {
      await editSheet(user, body, actor, save);
      return;
    }
    // Phiếu đã có thì không đọc lại danh sách NLĐ từ Hi-TimeSheet, để bấm liên tục được nhanh
    assertCanSee(access, existing.id_phong_ban, idBoPhan);
    await repository.inTransaction(async (conn) => {
      await repository.lockSheet(conn, existing.id_sheet);
      const sheet = await repository.findSheet(conn, date, idBoPhan);
      if (!sheet) throw ApiError.conflict("Phiếu vừa thay đổi. Vui lòng tải lại trang.");
      const isOpen = !isLockedFor(sheet, access) && canEditDate(date, sheet);
      const isReview = !isOpen && (await reviews.canChangeAnswer(conn, sheet, access, answers));
      if (!isReview) {
        assertCanEditDate(date, sheet);
        assertNotLocked(sheet, access);
      }
      await save(conn, {
        idSheet: sheet.id_sheet,
        criteria: readCriteria(sheet.criteria),
        violations: await repository.findSheetViolations(conn, sheet.id_sheet),
        isReview,
      });
    });
  };

  // Chuyển tạm những người được chọn của bộ phận khác sang phiếu đang chấm, bỏ khỏi phiếu của bộ phận
  // họ. opened: Map id bộ phận → phiếu đã đọc (sửa workers ngay trong đó) → mã NV đã chuyển
  const moveGuests = async (conn, { idBoPhan, opened, byUnit }, actor) => {
    const here = opened.get(idBoPhan);
    const guests = [];
    for (const [unit, items] of byUnit) {
      if (unit === idBoPhan) continue;
      const sheet = opened.get(unit);
      const failed = new Set(sheet.violations.map((v) => v.ma_nv));
      const leaving = [...items.keys()]
        .map((code) => findWorkerOrThrow(sheet.workers, code))
        .filter((worker) => canMove(worker, failed.has(worker.ma_nv)));
      if (!leaving.length) continue;
      sheet.workers = sheet.workers.filter((worker) => !leaving.includes(worker));
      await repository.replaceSheetWorkers(conn, sheet.idSheet, sheet.workers, actor);
      guests.push(
        ...leaving.map((worker) => ({ ...worker, home_bo_phan: worker.home_bo_phan ?? unit }))
      );
    }
    if (guests.length) {
      here.workers = [...here.workers, ...guests].map((worker) =>
        // Về lại đúng bộ phận gốc thì không còn là chuyển tạm
        worker.home_bo_phan === idBoPhan ? { ...worker, home_bo_phan: null } : worker
      );
      await repository.replaceSheetWorkers(conn, here.idSheet, here.workers, actor);
    }
    return guests.map((worker) => worker.ma_nv);
  };

  // Ghi một tiêu chí không đạt cho một hoặc nhiều NLĐ, mỗi người có mục con không đạt riêng, chung
  // ghi chú. Tiêu chí đó thành Không ở bộ phận đang chấm.
  // body.id_bo_phan: bộ phận đang chấm; body.workers: [{ ma_nv, failed_items, id_bo_phan }], id_bo_phan
  // của NLĐ chỉ cần khi họ thuộc bộ phận khác (listOthers): họ chuyển tạm sang phiếu của bộ phận đang
  // chấm, hoặc lỗi ghi vào phiếu của bộ phận đó nếu không chuyển được (canMove).
  // Ghi được hết hoặc không ghi ai. → { violations: [{ ma_nv, id_violation }] }
  const addViolations = async (user, body, actor) => {
    const idBoPhan = parseBoPhan(body?.id_bo_phan);
    const date = parseDate(body.date);
    const idCriteria = Number(body.id_daily_criteria);
    const note = parseNote(body.note);
    const byUnit = new Map(); // id bộ phận gốc → Map mã NV → mục con
    (Array.isArray(body.workers) ? body.workers : []).forEach((w) => {
      const home = parseBoPhan(w?.id_bo_phan ?? idBoPhan);
      if (!byUnit.has(home)) byUnit.set(home, new Map());
      byUnit.get(home).set(text(w?.ma_nv), w?.failed_items);
    });
    if (!byUnit.size) throw ApiError.badRequest("Vui lòng chọn NLĐ không đạt.");

    const access = await accessOf(user);
    assertCanScore(access);
    const side = sideOf(access);
    // Khoá các phiếu theo cùng một thứ tự để hai người ghi cùng lúc không chờ nhau. Luôn có phiếu của
    // bộ phận đang chấm, để ghi câu trả lời Không
    const homes = [...new Set([idBoPhan, ...byUnit.keys()])].sort((x, y) => x - y);
    if (homes.length > 1) {
      await assertCanScoreFrom(access, idBoPhan, date, idCriteria);
    }
    const prepared = await Promise.all(
      homes.map((home) =>
        prepareSheet(access, home, date, { authorized: home !== idBoPhan })
      )
    );
    return repository.inTransaction(async (conn) => {
      const ids = new Map();
      for (const item of prepared) {
        ids.set(item.idBoPhan, await lockPrepared(conn, item, actor));
      }
      const opened = new Map();
      for (const item of prepared) {
        opened.set(
          item.idBoPhan,
          await readLocked(conn, item, ids.get(item.idBoPhan), actor)
        );
      }
      const here = opened.get(idBoPhan);
      assertNotAudited(
        side, indexAnswers(await repository.findAnswers(conn, here.idSheet)), idCriteria, false
      );
      const moved = new Set(await moveGuests(conn, { idBoPhan, opened, byUnit }, actor));
      const itemsOf = (home) => new Map(
        [...byUnit].flatMap(([unit, items]) =>
          [...items].filter(([code]) => (moved.has(code) ? idBoPhan : unit) === home)
        )
      );

      const violations = [];
      for (const [home, sheet] of opened) {
        const isHere = home === idBoPhan;
        const saved = await saveToSheet(
          conn,
          sheet,
          {
            idCriteria,
            itemsOf: itemsOf(home),
            note,
            fromBoPhan: isHere ? null : idBoPhan,
            side,
          },
          { access, user, actor }
        );
        if (isHere) {
          await repository.saveAnswers(
            conn, sheet.idSheet, side, [{ idCriteria, isYes: false }], actor
          );
        }
        violations.push(...saved);
      }
      return { violations };
    });
  };

  // Khoá phần của bên đang xác nhận → true nếu mọi bên phải khoá đã khoá, tức là điểm được chốt
  const confirm = (user, body, actor) =>
    editSheet(user, body, actor, async (conn, opened, access) => {
      const { idSheet, sheet, criteria, workers, violations } = opened;
      const side = sideOf(access);
      if (!LOCK_SIDES.includes(side)) {
        throw ApiError.badRequest(
          "Hiện KSNB không cần khoá phiếu. Điểm được chốt khi tổ trưởng khoá."
        );
      }
      if (!workers.length)
        throw ApiError.badRequest("Bộ phận không có NLĐ nào.");
      const isLast = isLastLock(sheet, side);
      // Lỗi kiểm soát viên ghi thì để kiểm soát viên bỏ, trừ khi lần khoá này chốt điểm
      const blocking = new Set(
        violations.filter((v) => isLast || !isOtherSide(access, v)).map((v) => v.ma_nv)
      );
      const onLeave = workers.filter((w) => w.declared_leave && blocking.has(w.ma_nv));
      if (onLeave.length) {
        const names = onLeave.map((w) => `${w.ma_nv} - ${w.ten_nv}`).join(", ");
        throw ApiError.conflict(
          `Chưa xác nhận được: ${names} đã được khai báo nghỉ nhưng còn lỗi. Chuyển họ thành "CÓ" rồi xác nhận lại.`
        );
      }
      const answers = indexAnswers(await repository.findAnswers(conn, idSheet));
      const missing = missingAnswers(criteria, answers);
      if (missing.length) {
        throw ApiError.conflict(
          `Còn ${missing.length}/${criteria.length} câu chưa chọn Có / Không nên chưa xác nhận được.`
        );
      }
      // Bộ phận không có ai đang làm mà người phụ trách chấm được thì không bắt chọn người
      if (
        side === SELF &&
        workers.some((w) => w.status === "present" && canScoreWorker(access, user, w))
      ) {
        const outside = await repository.findOutsideViolations(sheet.id_bo_phan, sheet.score_date);
        const unpicked = unpickedAnswers(criteria, answers, [...violations, ...outside]);
        if (unpicked.length) {
          throw ApiError.conflict(
            `Câu ${unpicked.map((c) => c.codename).join(", ")} chọn Không nhưng chưa chọn người không đạt. Chọn ít nhất 1 người hoặc đổi thành Có.`
          );
        }
      }
      await repository.confirmSheet(conn, idSheet, side, isLast, actor);
      return isLast;
    });

  // Ngày cũ chưa chốt (kể cả chưa có phiếu): mở lại để hai bên chấm, khoá tiếp; phần đã khoá giữ nguyên.
  // Còn lại: bỏ khoá của body.side (self | audit), bỏ trống = cả hai. Chỉ một bên phải khoá thì luôn mở cả
  // phiếu, nếu không phần còn khoá không ai khoá lại để chốt điểm được.
  const unlock = async (user, body, actor) => {
    const date = parseDate(body?.date);
    const [access, sheet] = await Promise.all([
      accessOf(user),
      repository.findSheet(repository.db, date, Number(body?.id_bo_phan)),
    ]);
    if (!access.isAdmin)
      throw ApiError.forbidden("Chỉ admin được mở khoá phiếu.");
    const wanted = body.side ?? null;
    if (wanted !== null && !SIDES.includes(wanted)) {
      throw ApiError.badRequest("Phần mở khoá không hợp lệ.");
    }
    const isSingleLock = LOCK_SIDES.length === 1;
    const side = isSingleLock ? null : wanted;
    if (isFinal(sheet) || canEditDate(date, sheet) || (isSingleLock && isAnyLocked(sheet))) {
      if (!sheet || !(await repository.unlockSheet(sheet.id_sheet, side, actor))) {
        throw ApiError.conflict("Phiếu này không còn khoá.");
      }
      return;
    }
    if (sheet) {
      await repository.logUnlock(repository.db, sheet.id_sheet, actor);
      return;
    }
    await editSheet(
      user,
      body,
      actor,
      (conn, { idSheet }) => repository.logUnlock(conn, idSheet, actor),
      { unlocking: true }
    );
  };

  const closeReview = (user, body, actor) =>
    reviews.close(
      user,
      {
        date: parseDate(body?.date),
        idBoPhan: parseBoPhan(body?.id_bo_phan),
        maNv: text(body?.ma_nv),
      },
      actor
    );

  // ---- lỗi, ảnh, khắc phục ----
  // Lỗi + quyền: before = người chấm trong ngày; after = người phụ trách, admin
  const violationFor = async (user, id, kind) => {
    const violation = await repository.findViolation(id);
    if (!violation) throw ApiError.notFound("Không tìm thấy lỗi này.");
    const access = await accessOf(user);
    if (kind === "after") {
      assertCanSee(access, violation.id_phong_ban, violation.id_bo_phan);
      if (access.isManager && !access.isAdmin) {
        throw ApiError.forbidden(
          "Chỉ bộ phận phụ trách được tải ảnh khắc phục."
        );
      }
    } else {
      assertCanScore(access);
      if (!ownsViolation(access, violation)) {
        throw ApiError.forbidden(
          violation.from_bo_phan
            ? `Lỗi này do ${violation.from_ten_bo_phan} ghi, chỉ nơi ghi${auditScores ? " và kiểm soát viên" : ""} sửa được.`
            : "Bạn không phụ trách bộ phận này."
        );
      }
      if (isOtherSide(access, violation)) {
        throw ApiError.forbidden('Lỗi này do kiểm soát viên ghi, chỉ kiểm soát viên sửa hoặc chuyển thành "CÓ" được.');
      }
      assertCanScoreWorker(access, user, violation);
      if (!isReviewing(violation, access)) {
        assertCanEditDate(violation.score_date, violation);
        assertNotLocked(violation, access);
      }
    }
    return violation;
  };

  const assertCanAddImage = async (user, id, kind) => {
    await violationFor(user, id, kind);
  };

  const removeFiles = (images) =>
    Promise.all(images.map((image) => drive.remove(image.file_id)));

  // Sửa mục không đạt, ghi chú của một lỗi đã ghi
  const updateViolation = async (user, id, body, actor) => {
    const violation = await violationFor(user, id, "before");
    if (isReviewing(violation, await accessOf(user))) {
      // Phiếu đang khoá: chỉ sửa đúng lỗi này, không cập nhật danh sách NLĐ
      const items = readCriteria(violation.criteria).find(
        (c) => c.id === violation.id_daily_criteria
      )?.items;
      await repository.inTransaction((conn) =>
        repository.saveViolation(
          conn,
          {
            idSheet: violation.id_sheet,
            maNv: violation.ma_nv,
            idCriteria: violation.id_daily_criteria,
            failedItems: parseFailedItems(body?.failed_items, items),
            note: parseNote(body?.note),
          },
          actor
        )
      );
      return;
    }
    await editSheet(
      user,
      { id_bo_phan: violation.id_bo_phan, date: violation.score_date },
      actor,
      async (conn, { idSheet, criteria, violations }) => {
        if (!violations.some((v) => v.id_violation === violation.id_violation)) {
          throw ApiError.notFound('Lỗi này vừa được chuyển thành "CÓ".');
        }
        const criterion = criteria.find((c) => c.id === violation.id_daily_criteria);
        await repository.saveViolation(
          conn,
          {
            idSheet,
            maNv: violation.ma_nv,
            idCriteria: criterion.id,
            failedItems: parseFailedItems(body?.failed_items, criterion.items),
            note: parseNote(body?.note),
          },
          actor
        );
      },
      { authorized: true }
    );
  };

  const deleteViolation = async (user, id, actor) => {
    const violation = await violationFor(user, id, "before");
    const access = await accessOf(user);
    const images = await repository.findImages([violation.id_violation]);
    const deleted = await repository.deleteViolation(
      violation.id_violation,
      (sheet) => isLockedFor(sheet, access) && !isReviewing(violation, access),
      actor
    );
    if (!deleted) assertNotLocked({ ...violation, confirmed_at: true }, access);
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
        rows.filter((v) => access.canSee(v.id_phong_ban, v.id_bo_phan)),
        access,
        user
      ),
    };
  };

  return {
    scoreTable: createScoreTable({
      repository,
      loadUnits,
      checklists,
      accessOf,
    }),
    schedule: createSchedule({
      repository,
      loadUnits,
      checklists,
      accessOf,
      dayOffOn,
    }),
    checklists,
    previewAudience,
    getOptions,
    bonusBands,
    listUnits,
    getSheet,
    listOthers,
    saveAnswers,
    addViolations,
    updateViolation,
    confirm,
    unlock,
    closeReview,
    assertCanAddImage,
    addImages,
    deleteImage,
    deleteViolation,
    listPending,
  };
};

module.exports = createDailyService;
module.exports.MAX_IMAGES = MAX_IMAGES;
