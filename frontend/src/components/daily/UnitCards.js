// frontend/src/components/daily/UnitCards.js
// Thẻ các bộ phận nhóm theo xưởng, dùng chung cho thẻ "Chấm điểm" và "Bảng điểm".
import React from "react";
import { RightOutlined } from "@ant-design/icons";

// title: thay cho tên xưởng khi chỉ có bộ phận của một xưởng
// note(units) → chữ cạnh tên xưởng; tag(unit), info(unit) → góc phải và dòng dưới của thẻ
const UnitCards = ({ units: allUnits, title, note, tag, info, onSelect }) => {
  const groups = new Map();
  allUnits.forEach((unit) => {
    if (!groups.has(unit.ten_phong_ban)) groups.set(unit.ten_phong_ban, []);
    groups.get(unit.ten_phong_ban).push(unit);
  });

  return (
    <div className="tw-flex tw-flex-col tw-gap-5">
      {[...groups].map(([name, units]) => (
        <section key={name}>
          <h3 className="tw-text-base tw-font-semibold tw-mb-2">
            {title || name}{" "}
            <span className="tw-font-normal tw-text-gray-500 tw-text-sm">
              {note(units)}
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
                    {tag(unit)}
                  </div>
                  <div className="tw-text-sm tw-text-gray-500 tw-mt-1">
                    {info(unit)}
                  </div>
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

export default UnitCards;
