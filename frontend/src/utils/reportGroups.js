// frontend/src/utils/reportGroups.js
// Chia bộ phận trong báo cáo thành các nhóm biểu đồ (XUONG_1..4, SUPPORT, OFFICE, SIGP).
//
// Báo cáo từ bảng thật: dùng danh sách mã bộ phận KSNB cũ gắn trong từng biểu đồ.
// Báo cáo theo Hi-TimeSheet (máy chủ cấu trúc mới, mỗi nhóm có trường `company`): mã bộ
// phận là id Hi-TimeSheet nên chọn theo tên nhóm (phòng ban) và tên bộ phận.

export const isHtsReport = (data) =>
  Boolean(data?.workshops?.some((workshop) => workshop.company !== undefined));

const SUPPORT_WORKSHOPS = ["XƯỞNG CẮT", "KHO NGUYÊN PHỤ LIỆU"];
const SUPPORT_DEPARTMENT = /^KHO (THÀNH PHẨM|NGUYÊN PHỤ LIỆU|NPL)\b/;

// Nhóm của một bộ phận trong báo cáo theo Hi-TimeSheet
export const htsGroupKey = (workshopName = "", departmentName = "") => {
  if (workshopName === "SIGP") return "SIGP";
  const xuong = /^XƯỞNG ([1-4])$/.exec(workshopName);
  if (xuong) return `XUONG_${xuong[1]}`;
  if (SUPPORT_WORKSHOPS.includes(workshopName) || SUPPORT_DEPARTMENT.test(departmentName)) {
    return "SUPPORT";
  }
  return "OFFICE";
};

// Bộ phận thuộc nhóm groupKey; legacyIds: danh sách mã cũ của nhóm (bảng thật)
export const departmentsOfGroup = (data, groupKey, legacyIds = []) => {
  if (!data?.workshops) return [];
  if (!isHtsReport(data)) {
    return data.workshops
      .flatMap((workshop) => workshop.departments)
      .filter((dept) => legacyIds.includes(dept.id_department));
  }
  return data.workshops.flatMap((workshop) =>
    workshop.departments.filter(
      (dept) => htsGroupKey(workshop.workshopName, dept.name_department) === groupKey
    )
  );
};
