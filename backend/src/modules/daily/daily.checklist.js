// backend/src/modules/daily/daily.checklist.js
// Hàm thuần (không SQL) cho checklist chấm điểm cá nhân:
//   checklist (phạm vi áp dụng) > nhóm tiêu chí (điểm trừ) > tiêu chí.
// Không đạt một tiêu chí bất kỳ trong nhóm thì bị trừ điểm của cả nhóm, một lần.
const crypto = require("crypto");
const { idList, resolveBoPhan } = require("../criteria/criteria.scope");
const { DEFAULT_DEDUCT } = require("./daily.score");

// Ảnh chụp một phiên bản. Bật / tắt và điểm trừ (có ngày áp dụng riêng) không nằm trong phiên bản.
const toSnapshot = (checklist) => ({
  name_checklist: checklist.name_checklist,
  description: checklist.description || "",
  phong_ban_ids: idList(checklist.phong_ban_ids),
  bo_phan_ids: idList(checklist.bo_phan_ids),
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
          deduct_points: pointOf.get(group.id_group) ?? DEFAULT_DEDUCT,
        }))
      )
    );

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Thứ tự của các phần tử có mặt ở cả hai danh sách có đổi không
const reordered = (before, after) => {
  const [inBefore, inAfter] = [new Set(before), new Set(after)];
  return !same(
    before.filter((id) => inAfter.has(id)),
    after.filter((id) => inBefore.has(id))
  );
};

// Mô tả thay đổi giữa hai ảnh chụp: ["Thêm nhóm "5S"", "Bỏ tiêu chí "Che kim""...]
const describeChanges = (before, after) => {
  const changes = [];
  if (before.name_checklist !== after.name_checklist) changes.push("Đổi tên checklist");
  if (before.description !== after.description) changes.push("Sửa mô tả");
  if (
    !same(before.phong_ban_ids, after.phong_ban_ids) ||
    !same(before.bo_phan_ids, after.bo_phan_ids)
  ) {
    changes.push("Đổi phạm vi áp dụng");
  }

  const groupsBefore = new Map(before.groups.map((g) => [g.id_group, g]));
  const groupsAfter = new Map(after.groups.map((g) => [g.id_group, g]));
  after.groups.forEach((g) => {
    const old = groupsBefore.get(g.id_group);
    if (!old) changes.push(`Thêm nhóm "${g.name_group}"`);
    else if (old.name_group !== g.name_group) {
      changes.push(`Đổi tên nhóm "${old.name_group}" thành "${g.name_group}"`);
    }
  });
  before.groups
    .filter((g) => !groupsAfter.has(g.id_group))
    .forEach((g) => changes.push(`Bỏ nhóm "${g.name_group}"`));

  const flatten = (snapshot) =>
    new Map(
      snapshot.groups.flatMap((g) =>
        g.criteria.map((c) => [c.id_daily_criteria, { ...c, id_group: g.id_group }])
      )
    );
  const [criteriaBefore, criteriaAfter] = [flatten(before), flatten(after)];
  criteriaAfter.forEach((c, id) => {
    const old = criteriaBefore.get(id);
    if (!old) {
      changes.push(`Thêm tiêu chí "${c.name_criteria}"`);
      return;
    }
    // codename là số thứ tự, đổi theo vị trí nên không tính là sửa tiêu chí
    if (["name_criteria", "description", "items"].some((key) => !same(old[key], c[key]))) {
      changes.push(`Sửa tiêu chí "${c.name_criteria}"`);
    }
    if (old.id_group !== c.id_group) {
      changes.push(
        `Chuyển tiêu chí "${c.name_criteria}" sang nhóm "${groupsAfter.get(c.id_group).name_group}"`
      );
    }
  });
  criteriaBefore.forEach((c, id) => {
    if (!criteriaAfter.has(id)) changes.push(`Bỏ tiêu chí "${c.name_criteria}"`);
  });

  const criteriaIds = (group) => group.criteria.map((c) => c.id_daily_criteria);
  if (
    reordered([...groupsBefore.keys()], [...groupsAfter.keys()]) ||
    after.groups.some((g) => {
      const old = groupsBefore.get(g.id_group);
      return old && reordered(criteriaIds(old), criteriaIds(g));
    })
  ) {
    changes.push("Đổi thứ tự");
  }
  return changes;
};

module.exports = {
  toSnapshot,
  hashOf,
  appliedBoPhan,
  criteriaFor,
  describeChanges,
};
