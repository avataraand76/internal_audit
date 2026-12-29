// frontend/src/components/daily/areas.js
// Các checklist phải chấm ở một xưởng, để kiểm soát viên / admin chọn chỗ chấm.
import dayjs from "dayjs";

export const isLine = (unit) => /^CHUYỀN\b/i.test(unit.ten_bo_phan.trim());

// units: các bộ phận của một phòng ban; sessions: checklist theo đợt của phòng ban đó
// → [{ idChecklist, name, units (bộ phận phải chấm), isSession (theo đợt, được mở trong ngày),
//      closed (theo đợt, ngày này không chấm), nextDate (ngày chấm tới của checklist đang closed, có thể
//      không có) }], theo mã checklist để xưởng nào cũng cùng thứ tự
export const buildChecklists = (units, sessions = []) => {
  const checklists = new Map();
  units.forEach((unit) =>
    unit.checklists.forEach((c) => {
      if (!checklists.has(c.id_checklist)) {
        checklists.set(c.id_checklist, {
          idChecklist: c.id_checklist,
          name: c.name_checklist,
          units: [],
        });
      }
      const item = checklists.get(c.id_checklist);
      // Phiếu đã mở giữ tên lúc mở: checklist vừa đổi tên thì lấy tên mới ở bộ phận chưa có phiếu
      if (!unit.started) item.name = c.name_checklist;
      item.units.push(unit);
    })
  );
  sessions.forEach((s) => {
    // Đổi sang theo đợt khi phiếu hôm nay đã mở: phiếu vẫn còn checklist nên vẫn chấm
    const item = checklists.get(s.id_checklist) || {
      idChecklist: s.id_checklist,
      name: s.name_checklist,
      units: [],
      closed: !s.is_open,
      nextDate: s.next_date,
    };
    checklists.set(s.id_checklist, { ...item, isSession: s.is_open });
  });
  return [...checklists.values()].sort((a, b) => a.idChecklist - b.idChecklist);
};

// Lý do không chấm được một checklist
export const disabledText = ({ closed, nextDate }, isToday) => {
  if (!closed) return "Không áp dụng cho bộ phận nào";
  if (nextDate) return `Đợt tới: ${dayjs(nextDate).format("DD/MM")}`;
  return `Không chấm ${isToday ? "hôm nay" : "ngày này"}`;
};
