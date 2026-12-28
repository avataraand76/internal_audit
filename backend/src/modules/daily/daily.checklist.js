// backend/src/modules/daily/daily.checklist.js
// Hàm thuần (không SQL) cho checklist chấm điểm cá nhân:
//   checklist (phạm vi áp dụng) > nhóm tiêu chí (đối tượng áp dụng, điểm trừ) > tiêu chí.
// Không đạt một tiêu chí bất kỳ trong nhóm thì bị trừ điểm của cả nhóm, một lần.
const crypto = require("crypto");
const { idList, resolveBoPhan } = require("../criteria/criteria.scope");
const { DEFAULT_DEDUCT } = require("./daily.score");
const { appliesTo } = require("./daily.roles");

// Ảnh chụp một phiên bản. Bật / tắt và điểm trừ (có ngày áp dụng riêng) không nằm trong phiên bản.
const toSnapshot = (checklist) => ({
  name_checklist: checklist.name_checklist,
  description: checklist.description || "",
  phong_ban_ids: idList(checklist.phong_ban_ids),
  bo_phan_ids: idList(checklist.bo_phan_ids),
  groups: checklist.groups.map((group) => ({
    id_group: group.id_group,
    name_group: group.name_group,
    // Bỏ hẳn khi là mọi người, để nhóm lưu trước khi có đối tượng không bị tính là đã sửa
    ...(group.roles?.length ? { roles: group.roles } : {}),
    criteria: group.criteria.map((c) => ({
      id_daily_criteria: c.id_daily_criteria,
      codename: c.codename,
      name_criteria: c.name_criteria,
      description: c.description || "",
      // Bỏ hẳn khi không có, để tiêu chí lưu trước khi có mục con không bị tính là đã sửa
      ...(c.items?.length ? { items: c.items } : {}),
    })),
  })),
});

const hashOf = (snapshot) =>
  crypto.createHash("sha1").update(JSON.stringify(snapshot)).digest("hex");

const isUsed = (checklist) =>
  checklist.is_active && checklist.groups.some((group) => group.criteria.length);

// Các bộ phận được chấm: có ít nhất một checklist đang dùng và đã có tiêu chí
const appliedBoPhan = (checklists, units) =>
  new Set(checklists.filter(isUsed).flatMap((c) => resolveBoPhan(c, units.phongBan)));

// Tiêu chí của một bộ phận, dạng chốt vào phiếu. Bộ phận có thể thuộc nhiều checklist.
// pointOf: Map id nhóm → điểm trừ
const criteriaFor = (checklists, units, idBoPhan, pointOf) =>
  checklists
    .filter((c) => c.is_active && resolveBoPhan(c, units.phongBan).includes(idBoPhan))
    .flatMap((checklist) =>
      checklist.groups.flatMap((group, i) =>
        group.criteria.map((c) => ({
          id: c.id_daily_criteria,
          version_no: checklist.version_no,
          codename: c.codename,
          name: c.name_criteria,
          description: c.description,
          items: c.items || [],
          id_checklist: checklist.id_checklist,
          name_checklist: checklist.name_checklist,
          id_group: group.id_group,
          group_no: i + 1,
          name_group: group.name_group,
          roles: group.roles || [],
          deduct_points: pointOf.get(group.id_group) ?? DEFAULT_DEDUCT,
        }))
      )
    );

// Các checklist cần chấm ở một bộ phận, để chọn theo khu vực. Bỏ checklist mà bộ phận không có ai
// thuộc đối tượng áp dụng (trừ khi đã có lỗi).
// criteria: tiêu chí của phiếu; workers: [{ role }]; failures: [{ id_daily_criteria }]
// → [{ id_checklist, name_checklist, failures }]
const summarizeChecklists = (criteria, workers, failures) => {
  const failed = new Map();
  failures.forEach(({ id_daily_criteria: id }) => failed.set(id, (failed.get(id) || 0) + 1));
  const result = new Map();
  criteria.forEach((c) => {
    const count = failed.get(c.id) || 0;
    // Phiếu trước khi có checklist: id_checklist = null
    if (!c.id_checklist || (!count && !workers.some((w) => appliesTo(c.roles, w.role)))) return;
    const item = result.get(c.id_checklist) || {
      id_checklist: c.id_checklist,
      name_checklist: c.name_checklist,
      failures: 0,
    };
    item.failures += count;
    result.set(c.id_checklist, item);
  });
  return [...result.values()];
};

module.exports = {
  summarizeChecklists,
  toSnapshot,
  hashOf,
  appliedBoPhan,
  criteriaFor,
};
