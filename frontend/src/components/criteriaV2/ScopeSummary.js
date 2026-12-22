// frontend/src/components/criteriaV2/ScopeSummary.js
// Hiển thị phạm vi giống trang phân quyền của module khảo sát: mỗi phòng ban một thẻ.
//   - áp dụng cả phòng ban: "BỘ PHẬN CƠ ĐIỆN" (rê chuột xem các bộ phận);
//   - chỉ vài bộ phận:      "XƯỞNG 1: CHUYỀN 01+02, CHUYỀN 03+05";
//   - đơn vị đã ngưng trên Hi-TimeSheet: gạch ngang.
// Nhiều phòng ban thì hiện `max` thẻ đầu, bấm "+N phòng ban" để xem hết.
import React, { useState } from "react";
import { Button, Tag, Tooltip } from "antd";
import { describeScope } from "./scope";

const TAG_CLASS = "!tw-m-0 !tw-whitespace-normal !tw-h-auto tw-leading-5";

const ScopeSummary = ({ scope, index, fallbackNames, max = 6 }) => {
  const [expanded, setExpanded] = useState(false);
  const items = describeScope(scope || { phong_ban_ids: [], bo_phan_ids: [] }, index, fallbackNames);
  if (!items.length) return <span className="tw-text-gray-400">Chưa có phạm vi</span>;

  const shown = expanded ? items : items.slice(0, max);
  const hidden = items.length - shown.length;

  const renderTag = (item) => {
    if (item.missing) {
      return (
        <Tooltip key={item.id} title="Không còn hoạt động trên Hi-TimeSheet">
          <Tag className={`${TAG_CLASS} tw-line-through`}>{item.name}</Tag>
        </Tooltip>
      );
    }
    if (!item.boPhan) {
      const children = index.phongBan.get(item.id)?.boPhan || [];
      return (
        <Tooltip
          key={item.id}
          title={`Cả phòng ban (${children.length} bộ phận): ${children
            .map((bp) => bp.name)
            .join(", ")}`}
        >
          <Tag color="blue" className={TAG_CLASS}>
            {item.name}
          </Tag>
        </Tooltip>
      );
    }
    return (
      <Tag key={item.id} color={item.boPhan.length ? "blue" : undefined} className={TAG_CLASS}>
        {item.name}: {item.boPhan.join(", ")}
        {item.retired.length > 0 && (
          <Tooltip title="Không còn hoạt động trên Hi-TimeSheet">
            {item.boPhan.length > 0 && ", "}
            <span className="tw-line-through tw-text-gray-400">{item.retired.join(", ")}</span>
          </Tooltip>
        )}
      </Tag>
    );
  };

  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-1">
      {shown.map(renderTag)}
      {items.length > max && (
        <Button
          type="link"
          size="small"
          className="!tw-px-1 !tw-h-auto"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Thu gọn" : `+${hidden} phòng ban`}
        </Button>
      )}
    </div>
  );
};

export default ScopeSummary;
