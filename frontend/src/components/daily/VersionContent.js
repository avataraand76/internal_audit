// frontend/src/components/daily/VersionContent.js
// Nội dung một phiên bản checklist, đánh dấu ngay tại chỗ những gì khác bản liền trước: dòng thêm có
// dấu + nền xanh, dòng bỏ có dấu - nền đỏ, sửa thì có cả dòng cũ và dòng mới, đổi chỗ có dấu ↕.
// Các dòng do daily.checklist.diff.js ghép sẵn.
import React from "react";

const KINDS = {
  add: { sign: "+", label: "Thêm", className: "tw-bg-green-50 tw-text-green-800" },
  remove: { sign: "−", label: "Bỏ", className: "tw-bg-red-50 tw-text-red-700" },
  move: { sign: "↕", label: "Đổi chỗ", className: "tw-bg-blue-50 tw-text-blue-800" },
};

const LEVELS = {
  title: "tw-font-semibold",
  text: "tw-whitespace-pre-wrap",
  scope: "tw-text-sm",
  schedule: "tw-text-sm",
  audience: "tw-font-semibold tw-text-base",
  group: "tw-font-medium",
  criterion: "tw-text-sm",
  detail: "tw-text-sm tw-pl-4 tw-whitespace-pre-wrap",
};
const MUTED = ["text", "schedule", "detail"]; // chữ xám khi không đổi

// scope: phần hiện phạm vi khi phạm vi không đổi
const VersionContent = ({ lines, scope }) => (
  <div>
    {lines.map((line, i) => {
      if (line.level === "scope" && !line.text) {
        return (
          <div key={i} className="tw-pl-7 tw-py-1">
            {scope}
          </div>
        );
      }
      const kind = KINDS[line.kind];
      const color =
        kind?.className || (MUTED.includes(line.level) ? "tw-text-gray-500" : undefined);
      // Nhóm cách nhau một khoảng; tên cũ và tên mới của cùng một nhóm thì liền nhau
      const isNewBlock =
        (line.level === "audience" && lines[i - 1]?.level !== "audience") ||
        (line.level === "group" && !["group", "audience"].includes(lines[i - 1]?.level));
      return (
        <div
          key={i}
          className={`tw-flex tw-gap-2 tw-px-2 tw-py-0.5 ${isNewBlock ? "tw-mt-3" : ""} ${color || ""}`}
        >
          <span
            className="tw-w-3 tw-shrink-0 tw-font-bold"
            {...(kind && { role: "img", "aria-label": kind.label })}
          >
            {kind?.sign}
          </span>
          <span className={`tw-min-w-0 tw-break-words ${LEVELS[line.level]}`}>
            {line.number && <span className="tw-font-medium">{line.number} </span>}
            {line.level === "schedule" && "Lịch chấm: "}
            {line.text}
            {line.note && <em> ({line.note})</em>}
          </span>
        </div>
      );
    })}
  </div>
);

export default VersionContent;
