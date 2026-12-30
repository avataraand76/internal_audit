// backend/src/modules/daily/daily.checklist.service.js
// Cấu hình checklist chấm điểm cá nhân (admin / kiểm soát viên) và tiêu chí áp dụng theo ngày.
// - Lưu cả checklist một lần (thông tin, phạm vi, nhóm áp dụng, nhóm, tiêu chí); có thay đổi thì thêm MỘT phiên
//   bản, chỉ áp dụng cho phiếu mở sau đó. Phiếu đã mở giữ bản chốt của mình.
// - Checklist chấm hằng ngày, hoặc theo đợt: chỉ chấm ở phòng ban và ngày đã mở (daily.schedule.js).
// - Điểm trừ thuộc về nhóm và có ngày áp dụng riêng, không nằm trong phiên bản.
const ApiError = require("../../utils/ApiError");
const { normalizeScope } = require("../criteria/criteria.scope");
const { attachStale } = require("../criteria/criteria.service");
const { MAX_ITEMS, itemLetter, parseJson } = require("./daily.score");
const { today, text, isPoints, POINTS_RULE, parseEffectiveFrom } = require("./daily.common");
const {
  DAILY,
  SESSION,
  SCHEDULE_LABELS,
  DEFAULT_AUDIENCE,
  isUsed,
  boPhanOf,
  toSnapshot,
  hashOf,
  appliedBoPhan,
  criteriaFor,
} = require("./daily.checklist");
const { diffVersion } = require("./daily.checklist.diff");
const { ROLES } = require("./daily.roles");

const MAX_NAME = 255;
const MAX_FAIL_TEXT = 500;

// Mức đang dùng ngày `date` (nếu có) rồi tới các mức sau đó
const pointsFrom = (rows, date) =>
  rows.slice(Math.max(0, rows.filter((row) => row.effective_from <= date).length - 1));

const createChecklistService = ({ repository, criteriaRepository, loadUnits, inTransaction, db }) => {
  // Dạng dùng chung với mức thưởng trên giao diện: [{ effective_from, values: [{ deduct_points }] }]
  const pointSets = (points, idGroup) =>
    pointsFrom(points.get(idGroup) || [], today()).map(({ effective_from, deduct_points }) => ({
      effective_from,
      values: [{ deduct_points }],
    }));

  // Cho trang cấu hình: kèm đơn vị đã ngưng trong phạm vi và các mức điểm trừ của từng nhóm
  const list = async () => {
    const [checklists, units, points] = await Promise.all([
      repository.findAll(),
      loadUnits(),
      repository.findPoints(),
    ]);
    return attachStale(
      criteriaRepository,
      checklists.map((checklist) => ({
        ...checklist,
        groups: checklist.groups.map((group) => ({
          ...group,
          points: pointSets(points, group.id_group),
        })),
      })),
      units
    );
  };

  const getOrThrow = async (conn, id) => {
    const checklist = await repository.findById(conn, id);
    if (!checklist) throw ApiError.notFound("Không tìm thấy checklist.");
    return checklist;
  };

  // ---- kiểm tra dữ liệu gửi lên ----
  const requireName = (value, label) => {
    const name = text(value);
    if (!name) throw ApiError.badRequest(`Vui lòng nhập ${label}.`);
    if (name.length > MAX_NAME) {
      throw ApiError.badRequest(`Vui lòng nhập ${label} tối đa ${MAX_NAME} ký tự.`);
    }
    return name;
  };

  // id của dòng đã có: phải thuộc checklist này và chỉ gửi một lần. Dòng mới: null
  const createIdChecker = (validIds) => {
    const unused = new Set(validIds);
    return (value) => {
      if (value === null || value === undefined) return null;
      if (!unused.delete(value)) {
        throw ApiError.conflict("Checklist vừa thay đổi. Vui lòng tải lại trang.");
      }
      return value;
    };
  };

  // current: checklist đang có, NEW_CHECKLIST khi tạo mới
  const NEW_CHECKLIST = { audiences: [DEFAULT_AUDIENCE], groups: [] };
  const validate = (body, units, { audiences: currentAudiences, groups: current }) => {
    const input = body || {};
    const name = requireName(input.name_checklist, "tên checklist");
    const scope = normalizeScope(input, units.phongBan);
    if (!scope.phong_ban_ids.length) {
      throw ApiError.badRequest("Vui lòng chọn ít nhất một phòng ban áp dụng.");
    }
    // Bỏ trống = hằng ngày
    const schedule = input.schedule ?? DAILY;
    if (!Object.hasOwn(SCHEDULE_LABELS, schedule)) {
      throw ApiError.badRequest("Lịch chấm không hợp lệ.");
    }
    const groupId = createIdChecker(current.map((group) => group.id_group));
    const criterionId = createIdChecker(
      current.flatMap((group) => group.criteria.map((c) => c.id_daily_criteria))
    );
    const listOf = (value) => (Array.isArray(value) ? value : []);
    // Câu gửi sang Tiện ích khi không đạt, trống = gửi tên tiêu chí / mục con. Giao diện cũ không gửi thì giữ như
    // đang có
    const criterionById = new Map(
      current.flatMap((group) => group.criteria.map((c) => [c.id_daily_criteria, c]))
    );
    const parseFailText = (value, label) => {
      const failText = text(value).replace(/\s+/g, " ");
      if (failText.length > MAX_FAIL_TEXT) {
        throw ApiError.badRequest(`Câu gửi sang Tiện ích của ${label} tối đa ${MAX_FAIL_TEXT} ký tự.`);
      }
      return failText;
    };
    const failTextOf = (c, number) =>
      parseFailText(
        c?.fail_text ?? criterionById.get(c?.id_daily_criteria)?.fail_text,
        `tiêu chí ${number}`
      );
    // items: mục con đã kiểm tra → câu của từng mục, [] nếu không mục nào có
    const itemFailTextsOf = (c, items, number) => {
      const old = criterionById.get(c?.id_daily_criteria);
      const sent = c?.item_fail_texts;
      const failTexts = items.map((item, n) =>
        parseFailText(
          Array.isArray(sent) ? sent[n] : old?.item_fail_texts[old.items.indexOf(item)],
          `mục ${itemLetter(n)} của tiêu chí ${number}`
        )
      );
      return failTexts.some(Boolean) ? failTexts : [];
    };

    const audienceId = createIdChecker(
      currentAudiences.map((item) => item.id_audience).filter((id) => id !== null)
    );
    // Giao diện cũ, file nhập checklist không gửi nhóm áp dụng: giữ như đang có, nhóm mới vào nhóm đầu tiên
    // có công nhân
    const keepsAudiences = input.audiences === undefined;
    const audiences = keepsAudiences
      ? currentAudiences
      : listOf(input.audiences).map((item, i) => {
          const nameAudience = requireName(item?.name_audience, `tên nhóm áp dụng ${i + 1}`);
          const chosen = listOf(item.roles);
          if (!chosen.length || chosen.some((role) => !ROLES.includes(role))) {
            throw ApiError.badRequest(
              `Vui lòng chọn chức vụ cho nhóm áp dụng "${nameAudience}".`
            );
          }
          return {
            id_audience: audienceId(item.id_audience),
            name_audience: nameAudience,
            roles: ROLES.filter((role) => chosen.includes(role)),
          };
        });
    if (!audiences.length) throw ApiError.badRequest("Checklist cần ít nhất một nhóm áp dụng.");
    const audienceById = new Map(current.map((group) => [group.id_group, group.audience]));
    const forWorkers = Math.max(
      0, audiences.findIndex(({ roles }) => roles.includes("cong_nhan"))
    );
    const audienceOf = (group) => {
      if (keepsAudiences) return audienceById.get(group?.id_group) ?? forWorkers;
      if (!Number.isInteger(group?.audience) || !audiences[group.audience]) {
        throw ApiError.badRequest("Nhóm tiêu chí chưa thuộc nhóm áp dụng nào.");
      }
      return group.audience;
    };
    // Số nhóm đánh tiếp từ nhóm áp dụng này sang nhóm áp dụng kia
    const ordered = listOf(input.groups)
      .map((group) => ({ ...group, audience: audienceOf(group) }))
      .sort((a, b) => a.audience - b.audience);

    const groups = ordered.map((group, i) => {
      const id = groupId(group?.id_group);
      const nameGroup = requireName(group?.name_group, `tên nhóm ${i + 1}`);
      if (id === null && !isPoints(group.deduct_points)) {
        throw ApiError.badRequest(`Điểm trừ của nhóm "${nameGroup}" phải ${POINTS_RULE}.`);
      }
      return {
        id_group: id,
        name_group: nameGroup,
        audience: group.audience,
        ...(id === null ? { deduct_points: group.deduct_points } : {}),
        criteria: listOf(group.criteria).map((c, k) => {
          const number = `${i + 1}.${k + 1}`;
          if (listOf(c?.items).length > MAX_ITEMS) {
            throw ApiError.badRequest(`Tiêu chí ${number} có quá ${MAX_ITEMS} mục con.`);
          }
          const items = listOf(c?.items).map((item, n) =>
            requireName(item, `mục ${itemLetter(n)} của tiêu chí ${number}`)
          );
          return {
            id_daily_criteria: criterionId(c?.id_daily_criteria),
            // Số thứ tự theo vị trí: nhóm 2, tiêu chí 1 → "2.1"
            codename: number,
            name_criteria: requireName(c?.name_criteria, `tên tiêu chí ${number}`),
            fail_text: failTextOf(c, number),
            description: text(c?.description),
            items,
            item_fail_texts: itemFailTextsOf(c, items, number),
          };
        }),
      };
    });
    return {
      name_checklist: name,
      description: text(input.description),
      ...scope,
      schedule,
      audiences,
      groups,
    };
  };

  // ---- tạo, sửa ----
  const saveContent = async (conn, id, input, current, versionNo, actor) => {
    const audiences = await repository.saveAudiences(
      conn, id, input.audiences, current.audiences, actor
    );
    const groups = await repository.saveGroups(
      conn, id, { audiences, groups: input.groups }, current.groups, today(), actor
    );
    const snapshot = toSnapshot({ ...input, audiences, groups });
    await repository.insertVersion(conn, id, versionNo, hashOf(snapshot), snapshot, actor);
  };

  // → id checklist mới
  const create = async (body, actor) => {
    const input = validate(body, await loadUnits(), NEW_CHECKLIST);
    return inTransaction(async (conn) => {
      const id = await repository.insert(conn, input, actor);
      await saveContent(conn, id, input, NEW_CHECKLIST, 1, actor);
      return id;
    });
  };

  // body.version_no: phiên bản người sửa đang xem, khác bản mới nhất thì không ghi đè.
  // → số phiên bản mới, null nếu không có gì thay đổi
  const update = async (id, body, actor) => {
    const units = await loadUnits();
    return inTransaction(async (conn) => {
      await repository.lock(conn, id);
      const current = await getOrThrow(conn, id);
      if (body?.version_no !== current.version_no) {
        throw ApiError.conflict(
          "Checklist vừa được người khác sửa. Vui lòng tải lại trang rồi sửa lại."
        );
      }
      const input = validate(body, units, current);
      if (hashOf(toSnapshot(input)) === (await repository.findLatestHash(conn, id))) return null;
      const versionNo = current.version_no + 1;
      await repository.update(conn, id, input, actor);
      await saveContent(conn, id, input, current, versionNo, actor);
      return versionNo;
    });
  };

  // Ngưng / dùng lại: không tạo phiên bản, chỉ ảnh hưởng phiếu mở sau
  const setActive = async (id, isActive, actor) => {
    if (typeof isActive !== "boolean") throw ApiError.badRequest("Trạng thái không hợp lệ.");
    await getOrThrow(db, id);
    await repository.setActive(id, isActive, actor);
  };

  // Ẩn / hiện một nhóm: như trên, nội dung nhóm giữ nguyên
  const setGroupActive = async (idGroup, isActive, actor) => {
    if (typeof isActive !== "boolean") throw ApiError.badRequest("Trạng thái không hợp lệ.");
    if (!(await repository.setGroupActive(idGroup, isActive, actor))) {
      throw ApiError.notFound("Không tìm thấy nhóm tiêu chí.");
    }
  };

  // Lịch sử phiên bản, mới nhất trước, kèm nội dung đánh dấu thêm / bỏ so với bản liền
  // trước
  const listVersions = async (id) => {
    await getOrThrow(db, id);
    const versions = (await repository.findVersions(id)).map((row) => ({
      ...row,
      data: parseJson(row.data),
    }));
    const names = await criteriaRepository.findUnitNames(
      [...new Set(versions.flatMap((v) => v.data.phong_ban_ids))],
      [...new Set(versions.flatMap((v) => v.data.bo_phan_ids))]
    );
    const byId = (rows) => new Map(rows.map((item) => [item.id, item]));
    const unitsById = { phongBan: byId(names.phongBan), boPhan: byId(names.boPhan) };
    const nameOf = (rows) => Object.fromEntries(rows.map((item) => [item.id, item.name]));
    return {
      unitNames: { phongBan: nameOf(names.phongBan), boPhan: nameOf(names.boPhan) },
      versions: versions.map((version, i) => ({
        ...version,
        ...diffVersion(versions[i + 1]?.data || null, version.data, unitsById),
      })),
    };
  };

  // ---- điểm trừ của nhóm ----
  // Lưu và huỷ đều trả lại các mức của nhóm như trong list()
  const setsOf = async (idGroup) => pointSets(await repository.findPoints(), idGroup);

  const savePoints = async (idGroup, body, actor) => {
    const date = parseEffectiveFrom(body?.effective_from);
    const points = body.values?.[0]?.deduct_points;
    if (!isPoints(points)) throw ApiError.badRequest(`Điểm trừ phải ${POINTS_RULE}.`);
    if (!(await repository.replacePoint(idGroup, date, points, actor))) {
      throw ApiError.notFound("Không tìm thấy nhóm tiêu chí.");
    }
    return setsOf(idGroup);
  };

  const cancelPoints = async (idGroup, rawDate, actor) => {
    const date = parseEffectiveFrom(rawDate);
    if (!(await repository.cancelPoint(idGroup, date, actor))) {
      throw ApiError.notFound("Không có mức nào lên lịch cho ngày này.");
    }
    return setsOf(idGroup);
  };

  // ---- dùng khi chấm điểm ----
  // Checklist như trong ngày `date`: ngày cũ thì lấy nội dung, phạm vi, lịch chấm của phiên bản lúc
  // đó. Bật / tắt checklist và nhóm không lưu theo ngày nên lấy theo hiện tại.
  const contentOn = async (date) => {
    if (date === today()) return repository.findAll();
    const [checklists, versions] = await Promise.all([
      repository.findAll(),
      repository.findVersionsOn(date),
    ]);
    const versionOf = new Map(versions.map((row) => [row.id_checklist, row]));
    return checklists
      .filter((checklist) => versionOf.has(checklist.id_checklist))
      .map((checklist) => {
        const { version_no, data } = versionOf.get(checklist.id_checklist);
        const content = parseJson(data);
        const hidden = new Set(
          checklist.groups.filter((group) => !group.is_active).map((group) => group.id_group)
        );
        return {
          ...checklist,
          // Ảnh chụp không ghi lịch chấm khi là hằng ngày, nhóm áp dụng khi chỉ có nhóm mặc định
          schedule: DAILY,
          audiences: [DEFAULT_AUDIENCE],
          ...content,
          groups: content.groups.map((group) => ({
            audience: 0,
            ...group,
            is_active: !hidden.has(group.id_group),
          })),
          version_no,
        };
      });
  };

  // Kèm open_phong_ban: Set phòng ban đã mở ngày chấm, null nếu chấm hằng ngày
  const checklistsOn = async (date) => {
    const [checklists, days] = await Promise.all([
      contentOn(date),
      repository.findDays(date, date),
    ]);
    return checklists.map((checklist) => ({
      ...checklist,
      open_phong_ban:
        checklist.schedule === SESSION
          ? new Set(
              days
                .filter((d) => d.id_checklist === checklist.id_checklist)
                .map((d) => d.id_phong_ban)
            )
          : null,
    }));
  };

  // Các checklist theo đợt đang dùng, mỗi phòng ban trong phạm vi một dòng, đúng thứ tự phòng ban:
  // [{ id_checklist, name_checklist, id_phong_ban, ten_phong_ban, is_open }]
  const sessionsOn = async (date, units) =>
    (await checklistsOn(date))
      .filter((c) => c.open_phong_ban && isUsed(c))
      .flatMap((c) => {
        const inScope = new Set(boPhanOf({ ...c, open_phong_ban: null }, units));
        return units.phongBan
          .filter((pb) => pb.boPhan.some((bp) => inScope.has(bp.id)))
          .map((pb) => ({
            id_checklist: c.id_checklist,
            name_checklist: c.name_checklist,
            id_phong_ban: pb.id,
            ten_phong_ban: pb.name,
            is_open: c.open_phong_ban.has(pb.id),
          }));
      });

  // Bộ phận được chấm trong ngày: Set id
  const appliedOn = async (date, units) => appliedBoPhan(await checklistsOn(date), units);

  // → hàm lấy tiêu chí của một bộ phận trong ngày, dạng chốt vào phiếu. Đọc DB một lần cho mọi bộ phận.
  // only: chỉ lấy các checklist này, coi như đã mở ở mọi phòng ban (dùng khi đang mở ngày chấm)
  const loadCriteria = async (date, units, only = null) => {
    const [checklists, points] = await Promise.all([
      only
        ? contentOn(date).then((list) => list.filter((c) => only.includes(c.id_checklist)))
        : checklistsOn(date),
      repository.findPoints(),
    ]);
    const pointOf = new Map(
      [...points].flatMap(([idGroup, rows]) => {
        const row = rows.filter((item) => item.effective_from <= date).pop();
        return row ? [[idGroup, row.deduct_points]] : [];
      })
    );
    return (idBoPhan) => criteriaFor(checklists, units, idBoPhan, pointOf);
  };
  const criteriaOn = async (date, units, idBoPhan) => (await loadCriteria(date, units))(idBoPhan);

  return {
    list,
    create,
    update,
    setActive,
    setGroupActive,
    listVersions,
    savePoints,
    cancelPoints,
    appliedOn,
    sessionsOn,
    loadCriteria,
    criteriaOn,
  };
};

module.exports = createChecklistService;
