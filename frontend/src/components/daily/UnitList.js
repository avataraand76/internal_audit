// frontend/src/components/daily/UnitList.js
// Các bộ phận trong ngày, nhóm theo xưởng. Bấm vào bộ phận để chấm / xem.
import React from "react";
import { Empty, Tag } from "antd";
import { RightOutlined } from "@ant-design/icons";

const StatusTag = ({ unit }) => {
  if (unit.confirmed) return <Tag color="green" className="!tw-m-0">Đã chấm</Tag>;
  if (unit.started) return <Tag color="blue" className="!tw-m-0">Đang chấm</Tag>;
  return <Tag className="!tw-m-0">Chưa chấm</Tag>;
};

const UnitList = ({ data, onSelect }) => {
  if (!data.units.length) {
    let text = "Ngày này chưa có bộ phận nào được chấm";
    if (data.is_today) {
      text = data.has_criteria
        ? "Không có bộ phận nào bạn phụ trách đang được chấm hằng ngày"
        : "Chưa có tiêu chí cá nhân nào đang dùng. Admin hoặc kiểm soát viên thêm ở thẻ Tiêu chí cá nhân.";
    }
    return <Empty description={text} />;
  }

  const groups = new Map();
  data.units.forEach((unit) => {
    if (!groups.has(unit.ten_phong_ban)) groups.set(unit.ten_phong_ban, []);
    groups.get(unit.ten_phong_ban).push(unit);
  });

  return (
    <div className="tw-flex tw-flex-col tw-gap-5">
      {[...groups].map(([name, units]) => (
        <section key={name}>
          <h3 className="tw-text-base tw-font-semibold tw-mb-2">
            {name}{" "}
            <span className="tw-font-normal tw-text-gray-500 tw-text-sm">
              đã chấm {units.filter((unit) => unit.confirmed).length}/{units.length} bộ phận
            </span>
          </h3>
          <div className="tw-grid tw-grid-cols-1 sm:tw-grid-cols-2 xl:tw-grid-cols-3 tw-gap-3">
            {units.map((unit) => (
              <button
                key={unit.id_bo_phan}
                type="button"
                onClick={() => onSelect(unit.id_bo_phan)}
                className="tw-flex tw-items-center tw-gap-3 tw-text-left tw-bg-white tw-border tw-border-solid tw-border-gray-200 tw-rounded-lg tw-p-3 hover:tw-border-blue-500"
              >
                <div className="tw-flex-grow tw-min-w-0">
                  <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
                    <span className="tw-font-semibold">{unit.ten_bo_phan}</span>
                    <StatusTag unit={unit} />
                  </div>
                  <div className="tw-text-sm tw-text-gray-500 tw-mt-1">
                    {unit.total - unit.leave}/{unit.total} người được chấm
                    {unit.leave > 0 && ` · ${unit.leave} vắng, nghỉ`}
                  </div>
                  {unit.violations > 0 && (
                    <div className="tw-text-sm tw-text-red-600">
                      {unit.violations} lỗi của {unit.failed_workers} người
                    </div>
                  )}
                </div>
                <RightOutlined className="tw-text-gray-400" />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

export default UnitList;
