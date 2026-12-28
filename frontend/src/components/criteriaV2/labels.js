// frontend/src/components/criteriaV2/labels.js
export const FAILING_TYPES = {
  0: { label: "Thường", color: "default" },
  1: { label: "Loại 1", color: "gold" },
  2: { label: "Điểm liệt", color: "orange" },
  3: { label: "Điểm liệt sao đỏ", color: "red" },
};

export const FIELD_LABELS = {
  codename: "Mã",
  name_criteria: "Tên",
  description: "Mô tả",
  failing_point_type: "Loại điểm liệt",
  red_star: "Sao đỏ",
  id_category: "Hạng mục",
  phong_ban_ids: "Phạm vi",
  bo_phan_ids: "Phạm vi",
};

// Người tạo phiên bản
export const actorText = (version) => {
  if (version.created_by === "SEED") return "Khởi tạo từ dữ liệu cũ";
  if (version.created_by === "MAU") return "Dữ liệu mẫu";
  return [version.created_by, version.created_by_name].filter(Boolean).join(" - ");
};

export const apiErrorMessage = (error) =>
  error.response?.data?.message || "Không kết nối được máy chủ.";
