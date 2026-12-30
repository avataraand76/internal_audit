// frontend/src/components/daily/SheetHeader.js
// Đầu phiếu chấm của một bộ phận: tên, trạng thái khoá của hai bên, nút xác nhận / mở khoá và các
// thông báo. Các bên phải khoá (LOCK_SIDES) đều đã khoá thì điểm mới được chốt.
import React from "react";
import { Alert, Button, Tag } from "antd";
import { ArrowLeftOutlined, CheckCircleOutlined, UnlockOutlined } from "@ant-design/icons";
import moment from "moment";
import { LOCK_SIDES, SCORE_SIDES, SIDE_LABELS } from "./answers";

// Vì sao điểm chưa chốt, "" nếu đang chấm bình thường
const pendingText = (sheet) => {
  const { side, locks, can_edit: canEdit, is_open_day: isOpenDay } = sheet;
  if (canEdit) return "";
  const missing = LOCK_SIDES.filter((item) => !locks[item])
    .map((item) => SIDE_LABELS[item])
    .join(" và ");
  // Phiếu khoá từ lúc còn cần cả hai bên, chưa được chốt
  if (!missing) return "Phiếu đã khoá nhưng điểm chưa được chốt. Nhờ admin mở khoá rồi khoá lại.";
  const isViewer = !SCORE_SIDES.includes(side);
  if (isOpenDay && isViewer) return `Bạn chỉ xem phiếu này. Điểm được chốt khi ${missing} khoá phiếu.`;
  if (isOpenDay) {
    return `${SIDE_LABELS[side]} đã khoá phần của mình. Điểm được chốt khi ${missing} cũng khoá phiếu.`;
  }
  return `${missing} chưa khoá phiếu nên điểm ngày này không được chốt. ${
    sheet.can_unlock
      ? `Bấm Mở khoá để ${isViewer ? "tổ trưởng " : ""}chấm tiếp.`
      : "Cần chấm tiếp thì nhờ admin mở khoá."
  }`;
};

const SheetHeader = ({ sheet, busy, onConfirm, onUnlock, onBack }) => {
  const { criteria, workers, can_edit: canEdit } = sheet;
  const present = workers.filter((w) => w.status === "present");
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
            {sheet.moved_away.length > 0 &&
              ` · ${sheet.moved_away.length} người chuyển tạm sang bộ phận khác`}
          </div>
        </div>
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          {/* Chỉ nêu bên đã khoá */}
          {Object.keys(SIDE_LABELS)
            .filter((item) => sheet.locks[item])
            .map((item) => (
              <Tag
                key={item}
                color="green"
                icon={<CheckCircleOutlined />}
                className="!tw-m-0"
              >
                {SIDE_LABELS[item]} đã khoá {moment(sheet.locks[item]).format("HH:mm DD/MM")}
              </Tag>
            ))}
          {sheet.confirmed_at && (
            <Tag color="blue" className="!tw-m-0">
              Đã chốt điểm
            </Tag>
          )}
          {sheet.can_unlock && (
            <Button icon={<UnlockOutlined />} loading={busy} onClick={onUnlock}>
              Mở khoá
            </Button>
          )}
          {canEdit && LOCK_SIDES.includes(sheet.side) && (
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

      {/* Đang chấm bình thường thì không cần thông báo gì */}
      {criteria.length > 0 && !sheet.confirmed_at && (!canEdit || sheet.unlocked) && (
        <Alert
          type={sheet.is_open_day ? "info" : "warning"}
          showIcon
          className="tw-mb-3"
          message={
            pendingText(sheet) || "Phiếu đang được mở khoá, điểm chưa được chốt."
          }
          description={
            sheet.unlocked &&
            `${sheet.unlocked.by_name || sheet.unlocked.by} đã mở khoá phiếu lúc ${moment(
              sheet.unlocked.at
            ).format("HH:mm DD/MM/YYYY")}.`
          }
        />
      )}
    </>
  );
};

export default SheetHeader;
