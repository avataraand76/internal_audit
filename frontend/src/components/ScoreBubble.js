// frontend/src/components/ScoreBubble.js
import React, { useState, useEffect } from "react";
import { Drawer, Popover } from "antd";
import { StarFilled } from "@ant-design/icons";
import { useIsMobile } from "../hooks/useMediaQuery";
import { useScrolledPast } from "../hooks/useScrolledPast";

const TYPE_TWO_GROUPS = [
  { categoryId: 1, label: "ATLĐ" },
  { categoryId: 5, label: "QMS" },
  { categoryId: 6, label: "TTNV" },
];

const renderKnockoutGroup = (label, codes, colorClass) => (
  <div key={label}>
    <div className="tw-text-gray-500">Tiêu chí điểm liệt {label}:</div>
    <div className={`tw-break-words ${colorClass}`}>
      {codes.length > 0 ? codes.join(", ") : "Không có"}
    </div>
  </div>
);

const ScoreBubble = ({
  score,
  hasRedStar,
  hasTypeTwoATLD,
  hasTypeTwoQMS,
  hasTypeTwoTTNV,
  hasAbsoluteKnockout,
  departmentName = "",
  failedCount = 0,
  totalCriteria = 0,
  redStarCriteria = [],
  typeTwoCriteria = [],
  pnklCriteria = [],
}) => {
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();
  const isVisible = useScrolledPast(500);

  // Close the details when scrolling above threshold
  useEffect(() => {
    if (!isVisible) {
      setOpen(false);
    }
  }, [isVisible]);

  if (!isVisible) {
    return null;
  }

  const isLow = hasRedStar || !(score >= 80);

  const bubble = (
    // Đặt dưới thanh trên cùng (56px), tránh nút về đầu trang ở góc dưới
    <button
      type="button"
      aria-label={`Điểm ${score}%`}
      onClick={isMobile ? () => setOpen(true) : undefined}
      className="tw-fixed tw-top-[68px] tw-right-3 md:tw-top-[72px] md:tw-right-6 tw-z-[1000] tw-flex tw-flex-col tw-items-center tw-justify-center tw-w-[56px] tw-h-[56px] md:tw-w-[72px] md:tw-h-[72px] tw-p-0 tw-rounded-full tw-border-solid tw-bg-white tw-shadow-md hover:tw-shadow-lg tw-cursor-pointer"
      style={{
        borderWidth: hasRedStar ? 2 : 1,
        borderColor: hasRedStar ? "#FF0000" : "#1677ff",
      }}
    >
      <span
        className="tw-text-base md:tw-text-xl tw-font-bold tw-leading-none"
        style={{ color: isLow ? "#FF0000" : undefined }}
      >
        {score}%
      </span>
      <StarFilled
        className="tw-mt-1"
        style={{ fontSize: 16, color: isLow ? "#FF0000" : "#4CAF50" }}
      />
    </button>
  );

  // Tiêu chí điểm liệt sao đỏ không còn dùng nữa nên không liệt kê
  const details = (
    <div className="tw-text-sm">
      <div className="tw-font-medium tw-mb-3">
        Số tiêu chí không đạt: {failedCount} / {totalCriteria}
      </div>
      <div className="tw-font-medium tw-mb-2">
        Danh sách các tiêu chí điểm liệt:
      </div>
      <div className="tw-flex tw-flex-col tw-gap-2">
        {TYPE_TWO_GROUPS.map(({ categoryId, label }) =>
          renderKnockoutGroup(
            label,
            typeTwoCriteria
              .filter((c) => c.category === categoryId)
              .map((c) => c.code),
            "tw-text-orange-500"
          )
        )}
        {renderKnockoutGroup("PNKL", pnklCriteria, "tw-text-red-700")}
      </div>
    </div>
  );

  const title = <span className="tw-text-[#1677ff]">{departmentName}</span>;

  if (isMobile) {
    return (
      <>
        {bubble}
        <Drawer
          title={title}
          placement="bottom"
          height="60%"
          zIndex={1050}
          open={open}
          onClose={() => setOpen(false)}
        >
          {details}
        </Drawer>
      </>
    );
  }

  return (
    <Popover
      trigger="click"
      placement="leftTop"
      open={open}
      onOpenChange={setOpen}
      title={title}
      content={<div className="tw-w-[320px]">{details}</div>}
    >
      {bubble}
    </Popover>
  );
};

export default ScoreBubble;
