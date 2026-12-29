// frontend/src/components/daily/WorkerList.js
// NLĐ của một bộ phận trong ngày: thông tin và điểm, bấm vào một người để xem các lỗi.
import React from "react";
import { Empty, Input, Segmented, Tag } from "antd";
import { RightOutlined, SearchOutlined } from "@ant-design/icons";
import { formatMoney, formatPoints, normalize } from "./format";
import { Title } from "./PersonName";

const WorkerCard = ({ worker, maxScore, failedCount, onSelect }) => {
  const isPresent = worker.status === "present";
  const hasScore = worker.score !== null;
  return (
    <button
      type="button"
      // Người vắng, nghỉ không chấm nên không có gì để mở
      disabled={!isPresent}
      onClick={() => onSelect(worker.ma_nv)}
      className={`tw-flex tw-items-center tw-gap-3 tw-w-full tw-text-left tw-border tw-border-solid tw-border-gray-200 tw-rounded-lg tw-p-3 ${
        isPresent
          ? "tw-bg-white tw-text-gray-900 tw-cursor-pointer hover:tw-border-blue-500"
          : "tw-bg-gray-50 tw-text-gray-500 tw-cursor-not-allowed"
      }`}
    >
      <div className="tw-flex-grow tw-min-w-0">
        <div className="tw-text-sm tw-text-gray-500">
          {worker.ma_nv}
          <Title role={worker.role} />
        </div>
        <div className="tw-font-semibold tw-break-words">{worker.ten_nv}</div>
        {failedCount > 0 && (
          <div className="tw-text-sm tw-text-red-600">
            {failedCount} tiêu chí không đạt
          </div>
        )}
        {worker.declared_leave && (
          <Tag color="orange" className="!tw-m-0 !tw-mt-1 !tw-whitespace-normal">
            Đã khai báo nghỉ: {worker.declared_leave}
          </Tag>
        )}
      </div>
      {isPresent && hasScore && (
        <div className="tw-shrink-0 tw-text-right">
          <div
            className={`tw-font-semibold ${
              worker.score < maxScore ? "tw-text-red-600" : "tw-text-green-700"
            }`}
          >
            {formatPoints(worker.score)}/{maxScore} điểm
          </div>
          <div className="tw-text-sm tw-text-gray-500">
            {worker.bonus ? formatMoney(worker.bonus) : "Không thưởng"}
          </div>
        </div>
      )}
      {isPresent ? (
        <RightOutlined className="tw-text-gray-400" />
      ) : (
        <Tag className="!tw-m-0">{worker.leave_label || "Nghỉ"}</Tag>
      )}
    </button>
  );
};

const WorkerList = ({
  sheet,
  keyword,
  onKeyword,
  filter,
  onFilter,
  onSelect,
}) => {
  const { workers, violations, max_score: maxScore } = sheet;
  const present = workers.filter((w) => w.status === "present");
  const failedCounts = new Map();
  violations.forEach((v) =>
    failedCounts.set(v.ma_nv, (failedCounts.get(v.ma_nv) || 0) + 1)
  );
  // Tổ trưởng bị trừ vì KSNB chấm Không
  workers.forEach((w) => {
    const count = w.audit_failed?.length;
    if (count) failedCounts.set(w.ma_nv, (failedCounts.get(w.ma_nv) || 0) + count);
  });

  const search = normalize(keyword.trim());
  const shown = workers.filter(
    (w) =>
      normalize(`${w.ma_nv} ${w.ten_nv}`).includes(search) &&
      (filter === "all" ||
        (filter === "failed" && failedCounts.has(w.ma_nv)) ||
        (filter === "off" && w.status !== "present"))
  );

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-gap-2 tw-mb-3">
        <Input
          allowClear
          className="!tw-w-full sm:!tw-w-[260px]"
          prefix={<SearchOutlined className="tw-text-gray-400" />}
          placeholder="Tìm mã, tên NLĐ"
          aria-label="Tìm mã, tên NLĐ"
          value={keyword}
          onChange={(e) => onKeyword(e.target.value)}
        />
        <Segmented
          aria-label="Lọc NLĐ"
          value={filter}
          onChange={onFilter}
          options={[
            { value: "all", label: `Tất cả (${workers.length})` },
            // TẠM ẨN KHẮC PHỤC
            // { value: "failed", label: `Có lỗi (${failedCounts.size})` },
            {
              value: "off",
              label: `Vắng, nghỉ (${workers.length - present.length})`,
            },
          ]}
        />
      </div>

      {shown.length ? (
        <div className="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 xl:tw-grid-cols-3 tw-gap-3">
          {shown.map((worker) => (
            <WorkerCard
              key={worker.ma_nv}
              worker={worker}
              maxScore={maxScore}
              failedCount={failedCounts.get(worker.ma_nv) || 0}
              onSelect={onSelect}
            />
          ))}
        </div>
      ) : (
        <Empty description="Không có ai" />
      )}
    </>
  );
};

export default WorkerList;
