// frontend/src/components/daily/PersonName.js
// Số thẻ, tên và chức vụ của một người: "01090 - TRẦN THỊ KIM DUYÊN [Tổ trưởng]"
import React from "react";
import { Tag } from "antd";
import { TITLES } from "./roles";

const Title = ({ role, className }) =>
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
// thì kèm lý do nghỉ.
export const PersonOption = ({ person }) => (
  <span className="tw-flex tw-items-center tw-min-w-0">
    <span className="tw-truncate">
      {person.ma_nv} - {person.ten_nv}
      {person.status !== "present" && ` (${person.leave_label || "Nghỉ"})`}
    </span>
    <Title role={person.role} className="tw-shrink-0" />
  </span>
);

export default PersonName;
