// frontend/src/components/daily/PersonName.js
// Số thẻ, tên và chức vụ của một người: "01090 - TRẦN THỊ KIM DUYÊN [Tổ trưởng]"
import React from "react";
import { Tag } from "antd";
import { TITLES } from "./roles";

// Bộ phận của người trong ô chọn nếu không phải bộ phận đang chấm: ten_bo_phan = người ở phiếu khác,
// home_ten_bo_phan = người đã chuyển tạm sang phiếu này
export const otherUnitOf = (person) => person.ten_bo_phan || person.home_ten_bo_phan || null;

// Người của bộ phận khác: nền cam ở mọi chỗ trong cửa sổ chọn người
export const OUTSIDE = "tw-bg-orange-100 tw-border-orange-400";

export const Title = ({ role, className }) =>
  TITLES[role] ? (
    <Tag color="blue" className={`!tw-mr-0 !tw-ml-2 tw-font-normal ${className || ""}`}>
      {TITLES[role]}
    </Tag>
  ) : null;

// person: { ma_nv, ten_nv, role }
const PersonName = ({ person }) => (
  <>
    {person.ma_nv} - {person.ten_nv}
    <Title role={person.role} />
  </>
);

// Trên một dòng, dùng trong ô chọn: hết chỗ thì cắt bớt tên, chức vụ luôn hiện đủ. Người không chấm
// thì kèm lý do nghỉ. Người của bộ phận khác thì kèm tên bộ phận.
export const PersonOption = ({ person }) => (
  <span className="tw-flex tw-items-center tw-min-w-0">
    <span className="tw-truncate">
      {person.ma_nv} - {person.ten_nv}
      {otherUnitOf(person) && ` · ${otherUnitOf(person)}`}
      {(person.blocked || person.status !== "present") &&
        ` (${person.blocked || person.leave_label || "Nghỉ"})`}
    </span>
    <Title role={person.role} className="tw-shrink-0" />
  </span>
);

export default PersonName;
