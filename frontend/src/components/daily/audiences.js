// frontend/src/components/daily/audiences.js
// Nhóm áp dụng của checklist: các câu hỏi dành cho những chức vụ nào. Tên chức vụ đồng bộ với
// backend/src/modules/daily/daily.roles.js
export const ROLE_OPTIONS = [
  { value: "to_truong", label: "Tổ trưởng" },
  { value: "quan_doc", label: "Quản đốc" },
  { value: "quan_ly", label: "Quản lý" },
  { value: "to_pho", label: "Tổ phó" },
  { value: "cong_nhan", label: "Công nhân" },
  { value: "khac", label: "Nhân viên" },
];

// Checklist mới có sẵn nhóm này, giống DEFAULT_AUDIENCE của máy chủ
export const DEFAULT_AUDIENCE = {
  id_audience: null,
  name_audience: "Công nhân / nhân viên",
  roles: ["to_pho", "cong_nhan", "khac"],
};

// Luôn theo thứ tự của ROLE_OPTIONS, giống máy chủ
export const sortRoles = (roles) =>
  ROLE_OPTIONS.map((role) => role.value).filter((role) => roles.includes(role));

export const describeRoles = (roles) =>
  ROLE_OPTIONS.filter((role) => roles.includes(role.value))
    .map((role) => role.label)
    .join(", ");

// Xếp nhóm tiêu chí theo thứ tự nhóm áp dụng: số nhóm đánh tiếp từ nhóm áp dụng này sang nhóm kia
export const orderGroups = (audiences, groups) =>
  audiences.flatMap(({ key }) => groups.filter((group) => group.audienceKey === key));

// Tiêu chí trong phiếu có áp dụng cho người này không (appliesTo ở daily.checklist.js)
export const appliesTo = (criterion, worker) =>
  !criterion.roles || !worker.role || criterion.roles.includes(worker.role);
