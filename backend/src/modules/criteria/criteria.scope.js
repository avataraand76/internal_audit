// backend/src/modules/criteria/criteria.scope.js
// Hàm thuần (không SQL) cho phạm vi áp dụng và ảnh chụp phiên bản tiêu chí.
// Dùng chung cho service và script khởi tạo dữ liệu.
const crypto = require("crypto");

// Các trường được chụp vào phiên bản. Đổi bất kỳ trường nào -> phiên bản mới.
const VERSIONED_FIELDS = [
  "codename",
  "name_criteria",
  "description",
  "failing_point_type",
  "red_star",
  "id_category",
  "phong_ban_ids",
  "bo_phan_ids",
];

// Mảng id số nguyên dương, bỏ trùng, sắp tăng dần (để hash ổn định)
const idList = (value) => {
  let list = value;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  return [
    ...new Set(
      list.map(Number).filter((id) => Number.isInteger(id) && id > 0)
    ),
  ].sort((a, b) => a - b);
};

// Phòng ban đang bị thu hẹp vào bộ phận đã ngưng (unit.retired). Khi không còn bộ phận nào
// đang hoạt động được chọn thì KHÔNG được hiểu thành "cả phòng ban".
const narrowedToRetired = (unit, chosen) =>
  (unit?.retired || []).some((bp) => chosen.has(bp.id));

// Phạm vi chuẩn hoá theo cây đơn vị hợp lệ
// (units: [{ id, boPhan: [{ id }], retired: [{ id }] }]):
// - chỉ giữ phòng ban hợp lệ;
// - chỉ giữ bộ phận thuộc một phòng ban đã chọn;
// - phòng ban mà mọi bộ phận đều được chọn -> lưu là cả phòng ban (bỏ danh sách bộ phận),
//   để bộ phận mới thêm trên Hi-TimeSheet tự được áp dụng;
// - phòng ban mà mọi bộ phận đã chọn đều ngưng -> bỏ phòng ban.
const normalizeScope = ({ phong_ban_ids, bo_phan_ids }, units) => {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const chosen = new Set(idList(bo_phan_ids));
  const phongBan = [];
  const boPhan = [];
  idList(phong_ban_ids).forEach((id) => {
    const unit = byId.get(id);
    if (!unit) return;
    const children = unit.boPhan.map((item) => item.id);
    const picked = children.filter((child) => chosen.has(child));
    if (!picked.length && narrowedToRetired(unit, chosen)) return;
    phongBan.push(id);
    if (picked.length && picked.length < children.length) boPhan.push(...picked);
  });
  return { phong_ban_ids: phongBan, bo_phan_ids: idList(boPhan) };
};

// Danh sách bộ phận thực sự áp dụng
const resolveBoPhan = ({ phong_ban_ids, bo_phan_ids }, units) => {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const chosen = new Set(idList(bo_phan_ids));
  return idList(phong_ban_ids).flatMap((id) => {
    const children = byId.get(id)?.boPhan.map((item) => item.id) || [];
    const narrowed = children.filter((child) => chosen.has(child));
    if (narrowed.length) return narrowed;
    return narrowedToRetired(byId.get(id), chosen) ? [] : children;
  });
};

// Đơn vị trong phạm vi không còn dùng được trên Hi-TimeSheet: phòng ban đã ngưng, bộ phận đã
// ngưng hoặc đã chuyển sang phòng ban không được chọn
const findStale = (scope, units) => {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const pbIds = idList(scope.phong_ban_ids);
  const usable = new Set(
    pbIds.flatMap((id) => (byId.get(id)?.boPhan || []).map((bp) => bp.id))
  );
  return {
    phongBan: pbIds.filter((id) => !byId.has(id)),
    boPhan: idList(scope.bo_phan_ids).filter((id) => !usable.has(id)),
  };
};

// Bỏ khỏi scope phần đã có trong cover (vd phân công tay trùng phần tự động Hi-TimeSheet):
// - phòng ban cover lấy cả phòng ban -> bỏ hẳn;
// - scope lấy cả phòng ban -> giữ nguyên cả phòng ban (để bộ phận mới thêm vẫn được áp dụng);
// - scope thu hẹp -> chỉ giữ bộ phận cover chưa có, hết thì bỏ phòng ban.
const subtractScope = (scope, cover, units) => {
  if (!scope) return null;
  if (!cover) return scope;
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const coverNarrowed = new Set(idList(cover.bo_phan_ids));
  const coverFull = new Set(
    idList(cover.phong_ban_ids).filter(
      (id) => !(byId.get(id)?.boPhan || []).some((bp) => coverNarrowed.has(bp.id))
    )
  );
  const chosen = new Set(idList(scope.bo_phan_ids));
  const phongBan = [];
  const boPhan = [];
  idList(scope.phong_ban_ids).forEach((id) => {
    if (coverFull.has(id)) return;
    const children = (byId.get(id)?.boPhan || []).map((bp) => bp.id);
    const picked = children.filter((child) => chosen.has(child));
    if (!picked.length) {
      if (!narrowedToRetired(byId.get(id), chosen)) phongBan.push(id);
      return;
    }
    const left = picked.filter((child) => !coverNarrowed.has(child));
    if (!left.length) return;
    phongBan.push(id);
    boPhan.push(...left);
  });
  return { phong_ban_ids: phongBan, bo_phan_ids: idList(boPhan) };
};

const toSnapshot = (criteria) => ({
  codename: criteria.codename,
  name_criteria: criteria.name_criteria,
  description: criteria.description || "",
  failing_point_type: Number(criteria.failing_point_type) || 0,
  red_star: Number(criteria.red_star) ? 1 : 0,
  id_category: Number(criteria.id_category),
  phong_ban_ids: idList(criteria.phong_ban_ids),
  bo_phan_ids: idList(criteria.bo_phan_ids),
});

const hashOf = (snapshot) =>
  crypto
    .createHash("sha1")
    .update(JSON.stringify(VERSIONED_FIELDS.map((key) => snapshot[key])))
    .digest("hex");

// Tên trường thay đổi giữa 2 ảnh chụp
const changedFields = (before, after) =>
  VERSIONED_FIELDS.filter(
    (key) => JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key])
  );

module.exports = {
  VERSIONED_FIELDS,
  idList,
  normalizeScope,
  resolveBoPhan,
  findStale,
  subtractScope,
  toSnapshot,
  hashOf,
  changedFields,
};
