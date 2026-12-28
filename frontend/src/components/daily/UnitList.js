// frontend/src/components/daily/UnitList.js
// Các bộ phận trong ngày, nhóm theo xưởng. Bấm vào bộ phận để chấm / xem.
import React from "react";
import { Empty, Tag } from "antd";
import UnitCards from "./UnitCards";

const StatusTag = ({ confirmed }) => (
  <Tag color={confirmed ? "green" : "orange"} className="!tw-m-0">
    {confirmed ? "Đã xác nhận" : "Chưa xác nhận"}
  </Tag>
);

const UnitList = ({ data, title, onSelect }) => {
  if (!data.units.length) {
    let text = "Ngày này không có bộ phận nào cần chấm";
    if (data.day_off) {
      text = data.day_off;
    } else if (data.is_today) {
      text = data.has_criteria
        ? "Không có bộ phận nào bạn phụ trách đang được chấm hằng ngày"
        : "Chưa có checklist cá nhân nào đang dùng. Admin hoặc kiểm soát viên tạo ở trang Cấu hình tiêu chí, thẻ Tiêu chí cá nhân.";
    }
    return <Empty description={text} />;
  }

  return (
    <UnitCards
      units={data.units}
      title={title}
      note={(units) =>
        `đã xác nhận ${units.filter((unit) => unit.confirmed).length}/${units.length} bộ phận`
      }
      tag={(unit) => <StatusTag confirmed={unit.confirmed} />}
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
