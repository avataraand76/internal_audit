// backend/src/modules/daily/daily.checklist.js
// Hàm thuần (không SQL) cho checklist chấm điểm cá nhân:
//   checklist (phạm vi áp dụng, lịch chấm) > nhóm tiêu chí (điểm trừ) > tiêu chí.
// Không đạt một tiêu chí bất kỳ trong nhóm thì bị trừ điểm của cả nhóm, một lần.
const crypto = require("crypto");
const { idList, resolveBoPhan } = require("../criteria/criteria.scope");
const { DEFAULT_DEDUCT, renumberSingleGroup } = require("./daily.score");

// Lịch chấm: hằng ngày, hoặc theo đợt (chỉ chấm những ngày được mở, xem daily.schedule.js).
// Tên đồng bộ với frontend/src/components/daily/schedule.js
const DAILY = "daily";
const SESSION = "session";
const SCHEDULE_LABELS = { [DAILY]: "Hằng ngày", [SESSION]: "Theo đợt" };

// Ảnh chụp một phiên bản. Bật / tắt và điểm trừ (có ngày áp dụng riêng) không nằm trong phiên bản.
const toSnapshot = (checklist) => ({
  name_checklist: checklist.name_checklist,
  description: checklist.description || "",
  phong_ban_ids: idList(checklist.phong_ban_ids),
  bo_phan_ids: idList(checklist.bo_phan_ids),
  // Bỏ hẳn khi là hằng ngày, để checklist lưu trước khi có lịch chấm không bị tính là đã sửa
  ...(checklist.schedule === SESSION ? { schedule: SESSION } : {}),
  groups: checklist.groups.map((group) => ({
    id_group: group.id_group,
    name_group: group.name_group,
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

// Nhóm đang ẩn thì không vào phiếu, số thứ tự các nhóm khác giữ nguyên, trừ khi chỉ còn một nhóm
// (renumberSingleGroup ở daily.score.js)
const isUsed = (checklist) =>
  checklist.is_active &&
  checklist.groups.some((group) => group.is_active && group.criteria.length);

// Bộ phận phải chấm một checklist. open_phong_ban: Set phòng ban được mở trong ngày (checklist theo
// đợt); bỏ trống = mọi phòng ban trong phạm vi.
const boPhanOf = (checklist, units) =>
  resolveBoPhan(
    checklist,
    checklist.open_phong_ban
      ? units.phongBan.filter((pb) => checklist.open_phong_ban.has(pb.id))
      : units.phongBan
  );

// Các bộ phận được chấm: có ít nhất một checklist đang dùng và đã có tiêu chí
const appliedBoPhan = (checklists, units) =>
  new Set(checklists.filter(isUsed).flatMap((c) => boPhanOf(c, units)));

// Tiêu chí của một bộ phận, dạng chốt vào phiếu. Bộ phận có thể thuộc nhiều checklist.
// pointOf: Map id nhóm → điểm trừ
const criteriaFor = (checklists, units, idBoPhan, pointOf) => {
  const criteria = checklists
    .filter((c) => c.is_active && boPhanOf(c, units).includes(idBoPhan))
    .flatMap((checklist) =>
      checklist.groups.flatMap((group, i) =>
        (group.is_active ? group.criteria : []).map((c) => ({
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
          deduct_points: pointOf.get(group.id_group) ?? DEFAULT_DEDUCT,
        }))
      )
    );
  return renumberSingleGroup(criteria);
};

// Các checklist cần chấm ở một bộ phận, để chọn theo khu vực.
// criteria: tiêu chí của phiếu; failures: [{ id_daily_criteria }]
// → [{ id_checklist, name_checklist, failures }]
const summarizeChecklists = (criteria, failures) => {
  const failed = new Map();
  failures.forEach(({ id_daily_criteria: id }) => failed.set(id, (failed.get(id) || 0) + 1));
  const result = new Map();
  criteria.forEach((c) => {
    // Phiếu trước khi có checklist: id_checklist = null
    if (!c.id_checklist) return;
    const item = result.get(c.id_checklist) || {
      id_checklist: c.id_checklist,
      name_checklist: c.name_checklist,
      failures: 0,
    };
    item.failures += failed.get(c.id) || 0;
    result.set(c.id_checklist, item);
  });
  return [...result.values()];
};

module.exports = {
  DAILY,
  SESSION,
  SCHEDULE_LABELS,
  isUsed,
  boPhanOf,
  summarizeChecklists,
  toSnapshot,
  hashOf,
  appliedBoPhan,
  criteriaFor,
};
