// backend/src/modules/daily/daily.checklist.service.js
// Cấu hình checklist chấm điểm cá nhân (admin / kiểm soát viên) và tiêu chí áp dụng theo ngày.
// - Lưu cả checklist một lần (thông tin, phạm vi, nhóm, tiêu chí); có thay đổi thì thêm MỘT phiên
//   bản, chỉ áp dụng cho phiếu mở sau đó. Phiếu đã mở giữ bản chốt của mình.
// - Điểm trừ thuộc về nhóm và có ngày áp dụng riêng, không nằm trong phiên bản.
const ApiError = require("../../utils/ApiError");
const { normalizeScope } = require("../criteria/criteria.scope");
const { attachStale } = require("../criteria/criteria.service");
const { MAX_ITEMS, itemLetter, parseJson } = require("./daily.score");
const { normalizeRoles } = require("./daily.roles");
const { today, text, isPoints, POINTS_RULE, parseEffectiveFrom } = require("./daily.common");
const {
  toSnapshot,
  hashOf,
  appliedBoPhan,
  criteriaFor,
} = require("./daily.checklist");
const { diffVersion } = require("./daily.checklist.diff");

const MAX_NAME = 255;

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

  // current: nhóm hiện có của checklist ([] khi tạo mới)
  const validate = (body, units, current) => {
    const input = body || {};
    const name = requireName(input.name_checklist, "tên checklist");
    const scope = normalizeScope(input, units.phongBan);
    if (!scope.phong_ban_ids.length) {
      throw ApiError.badRequest("Vui lòng chọn ít nhất một phòng ban áp dụng.");
    }
    const groupId = createIdChecker(current.map((group) => group.id_group));
    const criterionId = createIdChecker(
      current.flatMap((group) => group.criteria.map((c) => c.id_daily_criteria))
    );
    const listOf = (value) => (Array.isArray(value) ? value : []);

    const groups = listOf(input.groups).map((group, i) => {
      const id = groupId(group?.id_group);
      const nameGroup = requireName(group?.name_group, `tên nhóm ${i + 1}`);
      if (id === null && !isPoints(group.deduct_points)) {
        throw ApiError.badRequest(`Điểm trừ của nhóm "${nameGroup}" phải ${POINTS_RULE}.`);
      }
      return {
        id_group: id,
        name_group: nameGroup,
        roles: normalizeRoles(group.roles),
        ...(id === null ? { deduct_points: group.deduct_points } : {}),
        criteria: listOf(group.criteria).map((c, k) => {
          const number = `${i + 1}.${k + 1}`;
          const items = listOf(c?.items);
          if (items.length > MAX_ITEMS) {
            throw ApiError.badRequest(`Tiêu chí ${number} có quá ${MAX_ITEMS} mục con.`);
          }
          return {
            id_daily_criteria: criterionId(c?.id_daily_criteria),
            // Số thứ tự theo vị trí: nhóm 2, tiêu chí 1 → "2.1"
            codename: number,
            name_criteria: requireName(c?.name_criteria, `tên tiêu chí ${number}`),
            description: text(c?.description),
            items: items.map((item, n) =>
              requireName(item, `mục ${itemLetter(n)} của tiêu chí ${number}`)
            ),
          };
        }),
      };
    });
    return { name_checklist: name, description: text(input.description), ...scope, groups };
  };

  // ---- tạo, sửa ----
  const saveContent = async (conn, id, input, current, versionNo, actor) => {
    const groups = await repository.saveGroups(conn, id, input.groups, current, today(), actor);
    const snapshot = toSnapshot({ ...input, groups });
    await repository.insertVersion(conn, id, versionNo, hashOf(snapshot), snapshot, actor);
  };

  // → id checklist mới
  const create = async (body, actor) => {
    const input = validate(body, await loadUnits(), []);
    return inTransaction(async (conn) => {
      const id = await repository.insert(conn, input, actor);
      await saveContent(conn, id, input, [], 1, actor);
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
      const input = validate(body, units, current.groups);
      if (hashOf(toSnapshot(input)) === (await repository.findLatestHash(conn, id))) return null;
      const versionNo = current.version_no + 1;
      await repository.update(conn, id, input, actor);
      await saveContent(conn, id, input, current.groups, versionNo, actor);
      return versionNo;
    });
  };

  // Ngưng / dùng lại: không tạo phiên bản, chỉ ảnh hưởng phiếu mở sau
  const setActive = async (id, isActive, actor) => {
    if (typeof isActive !== "boolean") throw ApiError.badRequest("Trạng thái không hợp lệ.");
    await getOrThrow(db, id);
    await repository.setActive(id, isActive, actor);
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
  // Checklist như trong ngày `date`: ngày cũ thì lấy nội dung, phạm vi của phiên bản lúc đó.
  // Bật / tắt không lưu theo ngày nên lấy theo hiện tại.
  const checklistsOn = async (date) => {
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
        return { ...checklist, ...parseJson(data), version_no };
      });
  };

  // Bộ phận được chấm trong ngày: Set id
  const appliedOn = async (date, units) => appliedBoPhan(await checklistsOn(date), units);

  // → hàm lấy tiêu chí của một bộ phận trong ngày, dạng chốt vào phiếu. Đọc DB một lần cho mọi bộ phận
  const loadCriteria = async (date, units) => {
    const [checklists, points] = await Promise.all([checklistsOn(date), repository.findPoints()]);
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
    listVersions,
    savePoints,
    cancelPoints,
    appliedOn,
    loadCriteria,
    criteriaOn,
  };
};

module.exports = createChecklistService;
