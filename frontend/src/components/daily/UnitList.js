// frontend/src/components/daily/UnitList.js
// Các bộ phận trong ngày, nhóm theo xưởng. Bấm vào bộ phận để chấm / xem.
import React from "react";
import { Empty, Tag } from "antd";
import UnitCards from "./UnitCards";

// Tổ trưởng và KSNB khoá riêng, cả hai đã khoá là đã chốt điểm → [màu, chữ]
export const statusOf = (unit) => {
  if (unit.confirmed) return ["green", "Đã chốt điểm"];
  if (unit.self_locked) return ["blue", "Tổ trưởng đã khoá"];
  if (unit.audit_locked) return ["blue", "KSNB đã khoá"];
  return ["orange", "Chưa khoá"];
};
const StatusTag = ({ unit }) => {
  const [color, text] = statusOf(unit);
  return (
    <Tag color={color} className="!tw-m-0">
      {text}
    </Tag>
  );
};

const UnitList = ({ data, title, onSelect }) => {
  if (!data.units.length) {
    let text = "Ngày này không có bộ phận nào cần chấm";
    if (data.day_off) {
      text = data.day_off;
    } else if (data.is_today) {
      text = data.has_criteria
        ? "Hôm nay không có bộ phận nào bạn phụ trách cần chấm"
        : "Chưa có checklist cá nhân nào đang dùng. Admin hoặc kiểm soát viên tạo ở trang Cấu hình tiêu chí, thẻ Tiêu chí cá nhân.";
    }
    return <Empty description={text} />;
  }

  return (
    <UnitCards
      units={data.units}
      title={title}
      note={(units) =>
        `đã chốt điểm ${units.filter((unit) => unit.confirmed).length}/${units.length} bộ phận`
      }
      tag={(unit) => <StatusTag unit={unit} />}
      info={(unit) =>
        `${unit.total - unit.leave}/${unit.total} người lao động${
          unit.leave > 0 ? ` · ${unit.leave} vắng, nghỉ` : ""
        }`
      }
      onSelect={onSelect}
    />
  );
};

export default UnitList;
