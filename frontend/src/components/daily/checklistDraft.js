// frontend/src/components/daily/checklistDraft.js
// Bản đang sửa của một checklist (chưa lưu): checklist > nhóm áp dụng > nhóm > tiêu chí
// (group.audienceKey: key của nhóm áp dụng). Dòng mới chưa có id nên
// mỗi nhóm áp dụng / nhóm / tiêu chí có thêm `key` để React và các thao tác sửa nhận ra.
import { DEFAULT_AUDIENCE } from "./audiences";

let nextKey = 0;
export const newKey = () => `new-${(nextKey += 1)}`;

export const MAX_ITEMS = 26; // a đến z
export const MAX_FAIL_TEXT = 500;

// Câu điền sẵn khi mục con không đạt: "Đeo thẻ" → "Không đeo thẻ", "Không để tóc dài" → "Để tóc dài"
export const autoFailText = (item) => {
  const value = item.trim();
  if (!value) return "";
  const rest = value.replace(/^không\s+/i, "");
  if (rest !== value) return rest.charAt(0).toUpperCase() + rest.slice(1);
  // Chữ viết tắt (BTP...) thì giữ nguyên
  const isAcronym = /^\p{Lu}{2}/u.test(value);
  return `Không ${isAcronym ? value : value.charAt(0).toLowerCase() + value.slice(1)}`;
};

// Mục con trong ô nhập: [{ item, failText }], failText = null là đang dùng câu điền sẵn, tự đổi theo mục con
export const toItemRows = ({ items, item_fail_texts: failTexts }) =>
  items.map((item, i) => {
    const failText = failTexts?.length ? failTexts[i] : null;
    return { item, failText: failText === autoFailText(item) ? null : failText };
  });
export const failTextOf = ({ item, failText }) => failText ?? autoFailText(item);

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
  audiences: [DEFAULT_AUDIENCE],
  groups: [],
};

const audienceKey = ({ id_audience: id }) => `audience-${id ?? "default"}`;

export const toDraft = (checklist) => ({
  name_checklist: checklist.name_checklist,
  description: checklist.description,
  phong_ban_ids: checklist.phong_ban_ids,
  bo_phan_ids: checklist.bo_phan_ids,
  schedule: checklist.schedule,
  audiences: checklist.audiences.map((audience) => ({
    key: audienceKey(audience),
    id_audience: audience.id_audience,
    name_audience: audience.name_audience,
    roles: audience.roles,
  })),
  groups: checklist.groups.map((group) => ({
    key: `group-${group.id_group}`,
    id_group: group.id_group,
    name_group: group.name_group,
    audienceKey: audienceKey(checklist.audiences[group.audience]),
    criteria: group.criteria.map((c) => ({
      key: `criterion-${c.id_daily_criteria}`,
      id_daily_criteria: c.id_daily_criteria,
      name_criteria: c.name_criteria,
      fail_text: c.fail_text,
      description: c.description,
      items: c.items,
      item_fail_texts: c.item_fail_texts,
    })),
  })),
});

// Dữ liệu gửi lên máy chủ. audience của nhóm: vị trí của nhóm áp dụng trong audiences
export const toPayload = (draft) => ({
  ...draft,
  audiences: draft.audiences.map(({ key, ...audience }) => audience),
  groups: draft.groups.map(({ key, audienceKey: owner, ...group }) => ({
    ...group,
    audience: draft.audiences.findIndex((audience) => audience.key === owner),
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
