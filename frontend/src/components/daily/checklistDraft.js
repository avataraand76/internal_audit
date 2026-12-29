// frontend/src/components/daily/checklistDraft.js
// Bản đang sửa của một checklist (chưa lưu): checklist > nhóm > tiêu chí. Dòng mới chưa có id nên
// mỗi nhóm / tiêu chí có thêm `key` để React và các thao tác sửa nhận ra.
let nextKey = 0;
export const newKey = () => `new-${(nextKey += 1)}`;

export const MAX_ITEMS = 26; // a đến z

// Văn bản dán vào -> từng dòng, bỏ dòng trống, số / chữ đầu dòng ("a. ", "2) ", "- ") và dấu nháy
// Excel thêm vào khi chép một ô có nhiều dòng
export const parseLines = (value) => {
  const raw = value.trim();
  const cell = /^"[\s\S]*\n[\s\S]*"$/.test(raw) ? raw.slice(1, -1).replace(/""/g, '"') : raw;
  return cell
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^(?:(?:[a-zđ]|\d{1,2})[.)]|[-•+])\s+/i, ""))
    .filter(Boolean);
};

export const EMPTY_CHECKLIST = {
  id_checklist: null,
  version_no: null,
  name_checklist: "",
  description: "",
  phong_ban_ids: [],
  bo_phan_ids: [],
  schedule: "daily",
  is_active: true,
  stale: null,
  groups: [],
};

export const toDraft = (checklist) => ({
  name_checklist: checklist.name_checklist,
  description: checklist.description,
  phong_ban_ids: checklist.phong_ban_ids,
  bo_phan_ids: checklist.bo_phan_ids,
  schedule: checklist.schedule,
  groups: checklist.groups.map((group) => ({
    key: `group-${group.id_group}`,
    id_group: group.id_group,
    name_group: group.name_group,
    criteria: group.criteria.map((c) => ({
      key: `criterion-${c.id_daily_criteria}`,
      id_daily_criteria: c.id_daily_criteria,
      name_criteria: c.name_criteria,
      description: c.description,
      items: c.items,
    })),
  })),
});

// Dữ liệu gửi lên máy chủ
export const toPayload = (draft) => ({
  ...draft,
  groups: draft.groups.map(({ key, ...group }) => ({
    ...group,
    criteria: group.criteria.map(({ key: _, ...c }) => c),
  })),
});

export const countCriteria = (checklist) =>
  checklist.groups.reduce((sum, group) => sum + group.criteria.length, 0);

// Lưu một tiêu chí vào nhóm groupKey: cùng nhóm thì thay tại chỗ, khác nhóm hoặc mới thì thêm cuối
export const putCriterion = (groups, groupKey, criterion) =>
  groups.map((group) => {
    const exists = group.criteria.some((c) => c.key === criterion.key);
    if (group.key !== groupKey) {
      return exists
        ? { ...group, criteria: group.criteria.filter((c) => c.key !== criterion.key) }
        : group;
    }
    return {
      ...group,
      criteria: exists
        ? group.criteria.map((c) => (c.key === criterion.key ? criterion : c))
        : [...group.criteria, criterion],
    };
  });
