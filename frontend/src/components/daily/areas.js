// frontend/src/components/daily/areas.js
import dayjs from "dayjs";

// Các khu vực của một xưởng may theo sơ đồ kiểm tra hàng ngày, đúng thứ tự đi kiểm tra.
// checklist: số trong tên checklist, vd "ĐẦU CHUYỀN (Check list số 2)". Đổi tên checklist mà bỏ số
// này thì checklist vẫn chọn được, nhưng nằm ở phần "Checklist khác" thay vì trên sơ đồ.
// perLine: khu vực của từng chuyền; còn lại là khu vực chung của xưởng.
export const AREAS = [
  { no: 1, name: "Hành lang bảng thông tin, cửa ra vào", checklist: 1 },
  { no: 2, name: "Hành lang đầu chuyền", checklist: 1 },
  { no: 3, name: "Đầu chuyền", checklist: 2, perLine: true },
  { no: 4, name: "Khu vực máy chuẩn bị vào chuyền", checklist: 3 },
  { no: 5, name: "Trong chuyền", checklist: 4, perLine: true },
  { no: 6, name: "Cuối chuyền", checklist: 5, perLine: true },
  { no: 7, name: "Hành lang cuối chuyền", checklist: 1 },
  { no: 8, name: "Khu vực tổ phó", checklist: 8 },
  { no: 9, name: "Khu vực đổi kim", checklist: 7 },
  { no: 10, name: "Khu vực máy dự phòng", checklist: 6 },
  { no: 11, name: "Hành lang ngoài xưởng", checklist: 1 },
  { no: 12, name: "Nhà vệ sinh", checklist: 10 },
  { no: 13, name: "Phòng cơ điện", checklist: 9 },
];

const numberOf = (name) => Number(name.match(/check\s*list số\s*(\d+)/i)?.[1]) || null;

export const isLine = (unit) => /^CHUYỀN\b/i.test(unit.ten_bo_phan.trim());
// "CHUYỀN 01+02" -> "01+02"
export const lineName = (unit) => unit.ten_bo_phan.trim().replace(/^CHUYỀN\s*/i, "");

// Số lỗi của một bộ phận ở một checklist, null nếu không phải chấm checklist đó
export const failuresIn = (unit, idChecklist) =>
  unit.checklists.find((c) => c.id_checklist === idChecklist)?.failures ?? null;

// units: các bộ phận của một phòng ban; sessions: checklist theo đợt của phòng ban đó
// → { areas, others }: khu vực trên sơ đồ (bỏ khu vực có checklist đang ngưng hoặc đã ẩn hết nhóm),
//   và checklist không thuộc khu vực nào. Mỗi phần tử có
//   idChecklist, units (bộ phận phải chấm), failures, shared (nhiều khu vực dùng chung checklist),
//   isSession (theo đợt, được mở trong ngày), closed (theo đợt, ngày này không chấm), nextDate (ngày
//   chấm tới của checklist đang closed, có thể không có)
export const buildAreas = (units, sessions = []) => {
  const checklists = new Map();
  units.forEach((unit) =>
    unit.checklists.forEach((c) => {
      if (!checklists.has(c.id_checklist)) {
        checklists.set(c.id_checklist, {
          idChecklist: c.id_checklist,
          name: c.name_checklist,
          units: [],
          failures: 0,
        });
      }
      const item = checklists.get(c.id_checklist);
      item.units.push(unit);
      item.failures += c.failures;
    })
  );
  sessions.forEach((s) => {
    // Đổi sang theo đợt khi phiếu hôm nay đã mở: phiếu vẫn còn checklist nên vẫn chấm
    const item = checklists.get(s.id_checklist) || {
      idChecklist: s.id_checklist,
      name: s.name_checklist,
      units: [],
      failures: 0,
      closed: !s.is_open,
      nextDate: s.next_date,
    };
    checklists.set(s.id_checklist, { ...item, isSession: s.is_open });
  });
  const byNumber = new Map();
  const others = [];
  checklists.forEach((item) => {
    const number = numberOf(item.name);
    if (AREAS.some((area) => area.checklist === number) && !byNumber.has(number)) {
      byNumber.set(number, item);
    } else others.push(item);
  });
  const areas = AREAS.filter((area) => byNumber.has(area.checklist)).map((area) => ({
    ...byNumber.get(area.checklist),
    ...area,
    shared: AREAS.filter((x) => x.checklist === area.checklist).length > 1,
  }));
  return { areas, others };
};

// Lý do không chấm được một khu vực. perLine: đang nói về một chuyền
export const disabledText = ({ closed, nextDate }, isToday, perLine) => {
  if (!closed) return `Không áp dụng cho ${perLine ? "chuyền này" : "bộ phận nào"}`;
  if (nextDate) return `Đợt tới: ${dayjs(nextDate).format("DD/MM")}`;
  return `Không chấm ${isToday ? "hôm nay" : "ngày này"}`;
};

export const failureText = ({ failures, shared }) =>
  failures > 0 ? `${failures} lỗi${shared ? " chung" : ""}` : "";
