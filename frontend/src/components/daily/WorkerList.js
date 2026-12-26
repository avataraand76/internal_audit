// frontend/src/components/daily/WorkerList.js
// NLĐ của một bộ phận trong ngày: chỉ hiện thông tin và điểm, bấm vào một người để chấm.
import React from "react";
import { Alert, Button, Empty, Input, Segmented, Tag } from "antd";
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  RightOutlined,
  SearchOutlined,
  UnlockOutlined,
} from "@ant-design/icons";
import moment from "moment";
import { formatMoney, formatPoints, normalize } from "./format";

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
        <div className="tw-text-sm tw-text-gray-500">{worker.ma_nv}</div>
        <div className="tw-font-semibold tw-break-words">{worker.ten_nv}</div>
        {failedCount > 0 && (
          <div className="tw-text-sm tw-text-red-600">
            {failedCount} tiêu chí không đạt
          </div>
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
  busy,
  keyword,
  onKeyword,
  filter,
  onFilter,
  onSelect,
  onConfirm,
  onUnlock,
  onBack,
}) => {
  const {
    criteria,
    workers,
    violations,
    can_edit: canEdit,
    max_score: maxScore,
  } = sheet;
  const present = workers.filter((w) => w.status === "present");
  const failedCounts = new Map();
  violations.forEach((v) =>
    failedCounts.set(v.ma_nv, (failedCounts.get(v.ma_nv) || 0) + 1)
  );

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
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-4">
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          aria-label="Quay lại"
          onClick={onBack}
        />
        <div className="tw-flex-grow">
          <h2 className="tw-text-xl tw-font-bold tw-m-0">
            {sheet.ten_phong_ban} · {sheet.ten_bo_phan}
          </h2>
          <div className="tw-text-sm tw-text-gray-500">
            {moment(sheet.date).format("DD/MM/YYYY")} · {present.length}/
            {workers.length} người lao động
          </div>
        </div>
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          {sheet.confirmed_at && (
            <Tag
              color="green"
              icon={<CheckCircleOutlined />}
              className="!tw-m-0"
            >
              Đã xác nhận {moment(sheet.confirmed_at).format("HH:mm DD/MM")}
            </Tag>
          )}
          {sheet.can_unlock && (
            <Button icon={<UnlockOutlined />} loading={busy} onClick={onUnlock}>
              Mở khoá
            </Button>
          )}
          {canEdit && (
            <Button
              type="primary"
              loading={busy}
              disabled={!criteria.length || !workers.length}
              onClick={onConfirm}
            >
              Xác nhận phiếu điểm
            </Button>
          )}
        </div>
      </div>

      {!criteria.length && (
        <Alert
          type="warning"
          showIcon
          className="tw-mb-3"
          message="Bộ phận này chưa có tiêu chí cá nhân nào."
        />
      )}

      {criteria.length > 0 && !sheet.confirmed_at && (
        <Alert
          type={canEdit ? "info" : "warning"}
          showIcon
          className="tw-mb-3"
          message={
            canEdit
              ? "Điểm đang là tạm tính, chỉ được ghi nhận sau khi xác nhận phiếu điểm."
              : `Bộ phận chưa xác nhận nên điểm ngày này không được ghi nhận. ${
                  sheet.can_unlock
                    ? "Bấm Mở khoá để chấm hoặc xác nhận."
                    : "Cần chấm hoặc xác nhận thì nhờ admin mở khoá."
                }`
          }
          description={
            sheet.unlocked &&
            `${sheet.unlocked.by_name || sheet.unlocked.by} đã mở khoá phiếu lúc ${moment(
              sheet.unlocked.at
            ).format("HH:mm DD/MM/YYYY")}.`
          }
        />
      )}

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
