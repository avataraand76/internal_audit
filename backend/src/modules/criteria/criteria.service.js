// backend/src/modules/criteria/criteria.service.js
// Tiêu chí có phạm vi áp dụng (phòng ban/bộ phận Hi-TimeSheet) và phiên bản.
// Mỗi lần nội dung đổi (so hash ảnh chụp) -> thêm 1 phiên bản; đợt chấm điểm sẽ
// gắn phiên bản lúc tạo đợt (giai đoạn 2) nên đợt cũ không bị ảnh hưởng.
const ApiError = require("../../utils/ApiError");
const {
  idList,
  normalizeScope,
  resolveBoPhan,
  findStale,
  toSnapshot,
  hashOf,
  changedFields,
} = require("./criteria.scope");

const FAILING_POINT_TYPES = [0, 1, 2, 3];
const MAX_CODENAME = 20; // codename CHAR(20)

const parseJson = (value) => {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

// Hàng phẳng -> cây công ty / phòng ban / bộ phận. Bộ phận đã ngưng để riêng ở `retired`;
// phòng ban không còn bộ phận nào hoạt động thì không đưa vào cây.
const toUnitTree = (allRows) => {
  const rows = allRows.filter((row) => Number(row.bp_active) === 1);
  const companies = new Map();
  const phongBan = new Map();
  rows.forEach((row) => {
    if (!companies.has(row.id_company)) {
      companies.set(row.id_company, {
        id: row.id_company,
        name: row.company,
        phongBan: [],
      });
    }
    if (!phongBan.has(row.phong_ban_id)) {
      const unit = { id: row.phong_ban_id, name: row.ten_phong_ban, boPhan: [], retired: [] };
      phongBan.set(row.phong_ban_id, unit);
      companies.get(row.id_company).phongBan.push(unit);
    }
    phongBan.get(row.phong_ban_id).boPhan.push({
      id: row.bo_phan_id,
      name: row.ten_bo_phan,
    });
  });
  allRows
    .filter((row) => Number(row.bp_active) !== 1)
    .forEach((row) =>
      phongBan.get(row.phong_ban_id)?.retired.push({ id: row.bo_phan_id, name: row.ten_bo_phan })
    );
  return { companies: [...companies.values()], phongBan: [...phongBan.values()] };
};

const toPublic = (row) => ({
  id_criteria: row.id_criteria,
  id_category: row.id_category,
  name_category: row.name_category,
  codename: row.codename,
  name_criteria: row.name_criteria,
  description: row.description || "",
  failing_point_type: Number(row.failing_point_type) || 0,
  red_star: Number(row.red_star) ? 1 : 0,
  phong_ban_ids: idList(row.phong_ban_ids),
  bo_phan_ids: idList(row.bo_phan_ids),
  is_active: Number(row.is_active) === 1,
  version_no: row.version_no || null,
  updated_at: row.updated_at,
  updated_by: row.updated_by,
});

// Hàng phiên bản (mới nhất trước) -> kèm danh sách trường đổi so với bản liền trước và tên
// đơn vị. Dùng chung với tiêu chí cá nhân (modules/daily).
const describeVersions = async (repository, rows) => {
  const versions = rows.map((row) => ({ ...row, data: parseJson(row.data) || {} }));
  const pbIds = idList(versions.flatMap((v) => v.data.phong_ban_ids || []));
  const bpIds = idList(versions.flatMap((v) => v.data.bo_phan_ids || []));
  const names = await repository.findUnitNames(pbIds, bpIds);
  const nameOf = (list) => Object.fromEntries(list.map((item) => [item.id, item.name]));

  return {
    unitNames: { phongBan: nameOf(names.phongBan), boPhan: nameOf(names.boPhan) },
    versions: versions.map((version, index) => ({
      id_version: version.id_version,
      version_no: version.version_no,
      created_at: version.created_at,
      created_by: version.created_by,
      created_by_name: version.created_by_name,
      data: version.data,
      changed: versions[index + 1]
        ? changedFields(versions[index + 1].data, version.data)
        : [],
    })),
  };
};

// Gắn stale: đơn vị trong phạm vi đã ngưng trên Hi-TimeSheet (null nếu không có);
// stale.noUnits: không còn bộ phận nào áp dụng. Dùng chung với tiêu chí cá nhân.
const attachStale = async (repository, list, units) => {
  const stales = list.map((item) => findStale(item, units.phongBan));
  const names = await repository.findUnitNames(
    idList(stales.flatMap((s) => s.phongBan)),
    idList(stales.flatMap((s) => s.boPhan))
  );
  const pbName = new Map(names.phongBan.map((pb) => [pb.id, pb.name]));
  const bpInfo = new Map(names.boPhan.map((bp) => [bp.id, bp]));
  return list.map((item, i) => {
    const { phongBan, boPhan } = stales[i];
    if (!phongBan.length && !boPhan.length) return { ...item, stale: null };
    const deadPb = new Set(phongBan);
    return {
      ...item,
      stale: {
        phongBan: phongBan.map((id) => ({ id, name: pbName.get(id) || `Phòng ban ${id}` })),
        // Phòng ban đã ngưng thì không liệt kê thêm từng bộ phận của nó
        boPhan: boPhan
          .filter((id) => !deadPb.has(bpInfo.get(id)?.id_phong_ban))
          .map((id) => ({ id, name: bpInfo.get(id)?.name || `Bộ phận ${id}` })),
        noUnits: !resolveBoPhan(item, units.phongBan).length,
      },
    };
  });
};

const createCriteriaService = (repository) => {
  const loadUnits = async () => toUnitTree(await repository.findUnits());

  const getUnits = async () => (await loadUnits()).companies;

  const getCategories = () => repository.findCategories();

  const listCriteria = async () => {
    const [rows, units] = await Promise.all([repository.findAll(), loadUnits()]);
    return attachStale(repository, rows.map(toPublic), units);
  };

  const getCriteria = async (id) => {
    const row = await repository.findById(repository.db, id);
    if (!row) throw ApiError.notFound("Không tìm thấy tiêu chí.");
    return toPublic(row);
  };

  const listVersions = async (id) => {
    await getCriteria(id);
    return describeVersions(repository, await repository.findVersions(id));
  };

  const validate = async (conn, body, units, categories, exceptId) => {
    const input = body || {};
    const codename =
      typeof input.codename === "string" ? input.codename.trim().toUpperCase() : "";
    const name =
      typeof input.name_criteria === "string" ? input.name_criteria.trim() : "";
    if (!codename || !name) {
      throw ApiError.badRequest("Vui lòng nhập mã và tên tiêu chí.");
    }
    if (codename.length > MAX_CODENAME) {
      throw ApiError.badRequest(`Mã tiêu chí tối đa ${MAX_CODENAME} ký tự.`);
    }
    if (await repository.codenameTaken(conn, codename, exceptId)) {
      throw ApiError.conflict(`Mã tiêu chí ${codename} đã tồn tại.`);
    }
    const idCategory = Number(input.id_category);
    if (!categories.some((category) => category.id === idCategory)) {
      throw ApiError.badRequest("Vui lòng chọn hạng mục.");
    }
    const failingPointType = Number(input.failing_point_type ?? 0);
    if (!FAILING_POINT_TYPES.includes(failingPointType)) {
      throw ApiError.badRequest("Loại điểm liệt không hợp lệ.");
    }
    if (input.description != null && typeof input.description !== "string") {
      throw ApiError.badRequest("Mô tả không hợp lệ.");
    }

    const scope = normalizeScope(input, units.phongBan);
    if (!scope.phong_ban_ids.length) {
      throw ApiError.badRequest("Vui lòng chọn ít nhất một phòng ban áp dụng.");
    }

    return toSnapshot({
      codename,
      name_criteria: name,
      description: (input.description || "").trim(),
      failing_point_type: failingPointType,
      red_star: input.red_star,
      id_category: idCategory,
      ...scope,
    });
  };

  const linkDepartments = (conn, id, snapshot, isActive, units, actor) =>
    repository.replaceDepartmentLinks(
      conn,
      id,
      isActive ? resolveBoPhan(snapshot, units.phongBan) : [],
      actor
    );

  const createCriteria = async (body, actor) => {
    const [units, categories] = await Promise.all([loadUnits(), getCategories()]);
    const id = await repository.inTransaction(async (conn) => {
      const snapshot = await validate(conn, body, units, categories, 0);
      const newId = await repository.insertCriteria(conn, snapshot, actor);
      await repository.insertVersion(conn, newId, 1, hashOf(snapshot), snapshot, actor);
      await linkDepartments(conn, newId, snapshot, true, units, actor);
      return newId;
    });
    return getCriteria(id);
  };

  // Không đổi gì -> không tạo phiên bản. Trả { criteria, versionCreated }.
  const updateCriteria = async (id, body, actor) => {
    const [units, categories] = await Promise.all([loadUnits(), getCategories()]);
    const versionCreated = await repository.inTransaction(async (conn) => {
      const current = await repository.findById(conn, id);
      if (!current) throw ApiError.notFound("Không tìm thấy tiêu chí.");
      const snapshot = await validate(conn, body, units, categories, id);
      const hash = hashOf(snapshot);
      const latest = await repository.findLatestVersion(conn, id);
      if (latest && latest.hash === hash) return false;

      await repository.updateCriteria(conn, id, snapshot, actor);
      await repository.insertVersion(
        conn,
        id,
        (latest?.version_no || 0) + 1,
        hash,
        snapshot,
        actor
      );
      await linkDepartments(conn, id, snapshot, Number(current.is_active) === 1, units, actor);
      return true;
    });
    return { criteria: await getCriteria(id), versionCreated };
  };

  // Ngưng / dùng lại: không tạo phiên bản (không đổi nội dung), chỉ ảnh hưởng đợt tạo sau
  const setActive = async (id, isActive, actor) => {
    if (typeof isActive !== "boolean") {
      throw ApiError.badRequest("Trạng thái không hợp lệ.");
    }
    const units = await loadUnits();
    await repository.inTransaction(async (conn) => {
      const current = await repository.findById(conn, id);
      if (!current) throw ApiError.notFound("Không tìm thấy tiêu chí.");
      if (isActive && !resolveBoPhan(toSnapshot(current), units.phongBan).length) {
        throw ApiError.badRequest(
          "Phạm vi áp dụng không còn bộ phận nào hoạt động trên Hi-TimeSheet. Hãy sửa và chọn lại phạm vi trước."
        );
      }
      await repository.setActive(conn, id, isActive, actor);
      await linkDepartments(conn, id, toSnapshot(current), isActive, units, actor);
    });
    return getCriteria(id);
  };

  return {
    getUnits,
    getCategories,
    listCriteria,
    getCriteria,
    listVersions,
    createCriteria,
    updateCriteria,
    setActive,
  };
};

module.exports = createCriteriaService;
module.exports.toUnitTree = toUnitTree;
module.exports.describeVersions = describeVersions;
module.exports.attachStale = attachStale;
