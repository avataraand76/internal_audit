// frontend/src/components/daily/SheetHeader.js
// Đầu phiếu chấm của một bộ phận: tên, trạng thái, nút xác nhận / mở khoá và các thông báo.
import React from "react";
import { Alert, Button, Tag } from "antd";
import { ArrowLeftOutlined, CheckCircleOutlined, UnlockOutlined } from "@ant-design/icons";
import moment from "moment";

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
    </>
  );
};

export default SheetHeader;
