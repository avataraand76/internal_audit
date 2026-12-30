// backend/src/modules/daily/daily.checklist.js
// Hàm thuần (không SQL) cho checklist chấm điểm cá nhân:
//   checklist (phạm vi áp dụng, lịch chấm) > nhóm áp dụng (các chức vụ) > nhóm tiêu chí (điểm trừ) >
//   tiêu chí [mục con].
// checklist.audiences: [{ id_audience, name_audience, roles }]; checklist.groups xếp theo thứ tự nhóm áp
// dụng, group.audience = vị trí của nhóm áp dụng trong checklist.audiences.
// Không đạt một tiêu chí bất kỳ trong nhóm thì bị trừ điểm của cả nhóm, một lần.
const crypto = require("crypto");
const { idList, resolveBoPhan } = require("../criteria/criteria.scope");
const { DEFAULT_DEDUCT, renumberSingleGroup } = require("./daily.score");
const { isLeader, WORKER_ROLES, appliesTo } = require("./daily.roles");

// Lịch chấm: hằng ngày, hoặc theo đợt (chỉ chấm những ngày được mở, xem daily.schedule.js).
// Tên đồng bộ với frontend/src/components/daily/schedule.js
const DAILY = "daily";
const SESSION = "session";
const SCHEDULE_LABELS = { [DAILY]: "Hằng ngày", [SESSION]: "Theo đợt" };

// Checklist lưu trước khi có nhóm áp dụng: mọi nhóm tiêu chí nằm trong nhóm áp dụng này
const DEFAULT_AUDIENCE = {
  id_audience: null,
  name_audience: "Công nhân / nhân viên",
  roles: WORKER_ROLES,
};
const isDefaultAudience = ({ name_audience, roles }) =>
  name_audience === DEFAULT_AUDIENCE.name_audience && roles.join() === WORKER_ROLES.join();

// Ảnh chụp một phiên bản. Bật / tắt và điểm trừ (có ngày áp dụng riêng) không nằm trong phiên bản.
const toSnapshot = (checklist) => {
  // Bỏ hẳn khi chỉ có nhóm mặc định, như schedule ở dưới
  const { audiences } = checklist;
  const hasAudiences = audiences.length !== 1 || !isDefaultAudience(audiences[0]);
  return {
    name_checklist: checklist.name_checklist,
    description: checklist.description || "",
    phong_ban_ids: idList(checklist.phong_ban_ids),
    bo_phan_ids: idList(checklist.bo_phan_ids),
    // Bỏ hẳn khi là hằng ngày, để checklist lưu trước khi có lịch chấm không bị tính là đã sửa
    ...(checklist.schedule === SESSION ? { schedule: SESSION } : {}),
    ...(hasAudiences
      ? {
          audiences: audiences.map(({ id_audience, name_audience, roles }) => ({
            id_audience,
            name_audience,
            roles,
          })),
        }
      : {}),
    groups: checklist.groups.map((group) => ({
      id_group: group.id_group,
      name_group: group.name_group,
      ...(hasAudiences ? { audience: group.audience } : {}),
      criteria: group.criteria.map((c) => ({
        id_daily_criteria: c.id_daily_criteria,
        codename: c.codename,
        name_criteria: c.name_criteria,
        description: c.description || "",
        // Bỏ hẳn khi không có, để tiêu chí lưu trước khi có các trường này không bị tính là đã sửa
        ...(c.items?.length ? { items: c.items } : {}),
        ...(c.fail_text ? { fail_text: c.fail_text } : {}),
        ...(c.item_fail_texts?.length ? { item_fail_texts: c.item_fail_texts } : {}),
      })),
    })),
  };
};

const hashOf = (snapshot) =>
  crypto.createHash("sha1").update(JSON.stringify(snapshot)).digest("hex");

// Nhóm đang ẩn thì không vào phiếu, số thứ tự các nhóm khác giữ nguyên, trừ khi chỉ còn một nhóm
// (renumberSingleGroup ở daily.score.js)
// TẠM CHƯA CHẤM TỔ TRƯỞNG / QUẢN LÝ: nhóm áp dụng chỉ gồm họ (isLeader) mới cấu hình được, chưa vào phiếu,
// vì tổ trưởng không tự chấm mình và KSNB đang chỉ xem (SCORE_SIDES ở daily.answers.js)
const rolesOf = (checklist, group) => checklist.audiences[group.audience].roles;
const isScored = (checklist, group) =>
  group.is_active && rolesOf(checklist, group).some((role) => !isLeader(role));

const isUsed = (checklist) =>
  checklist.is_active &&
  checklist.groups.some((group) => isScored(checklist, group) && group.criteria.length);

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
        (isScored(checklist, group) ? group.criteria : []).map((c) => ({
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
          // Chỉ ghi khi không phải mọi công nhân, nhân viên đều áp dụng (appliesTo)
          ...(WORKER_ROLES.every((role) => rolesOf(checklist, group).includes(role))
            ? {}
            : { roles: rolesOf(checklist, group) }),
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
  DEFAULT_AUDIENCE,
  isDefaultAudience,
  isUsed,
  appliesTo,
  boPhanOf,
  summarizeChecklists,
  toSnapshot,
  hashOf,
  appliedBoPhan,
  criteriaFor,
};
