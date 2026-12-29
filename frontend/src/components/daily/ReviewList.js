// frontend/src/components/daily/ReviewList.js
// Những người không đồng ý điểm, đang chờ xem xét lại: lý do, bên nào đã xem xét và nút xem xét.
import React from "react";
import { Button, Tag } from "antd";
import { SIDE_LABELS } from "./answers";
import { anchors, showCriterion } from "./reviews";

export const ReviewTag = () => (
  <Tag color="orange" className="!tw-m-0">
    Cần xem xét lại
  </Tag>
);

const statusOf = (review) =>
  review.sides
    .map((side) => `${SIDE_LABELS[side]} ${review.done[side] ? "đã xem xét" : "chưa xem xét"}`)
    .join(" · ");

// onOpen(review): mở cửa sổ xem xét (ReviewModal); onResend(review): gửi lại kết quả sang Tiện ích
export const ReviewAction = ({ review, busy, onOpen, onResend }) => {
  if (review.can_resend) {
    return (
      <Button size="small" loading={busy} onClick={() => onResend(review)}>
        Gửi lại sang Tiện ích
      </Button>
    );
  }
  if (!review.can_edit) return null;
  return (
    <Button size="small" type="primary" onClick={() => onOpen(review)}>
      Xem xét lại
    </Button>
  );
};

const ReviewList = ({ sheet, busy, onOpen, onResend }) => {
  const nameOf = new Map(sheet.criteria.map((c) => [c.id, c.codename]));
  return sheet.reviews.map((review) => (
    <div
      key={review.ma_nv}
      id={anchors.review(review.ma_nv)}
      className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-3 tw-rounded-lg tw-border tw-border-solid tw-border-orange-400 tw-bg-orange-50 tw-px-3 tw-py-2"
    >
      <div className="tw-flex-1 tw-min-w-[220px] tw-break-words">
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <span className="tw-font-semibold">
            {review.ma_nv} - {review.ten_nv}
          </span>
          <ReviewTag />
        </div>
        <div>Lý do không đồng ý: {review.reason}</div>
        <div className="tw-text-sm tw-text-gray-600">
          {review.criteria.length ? "Bị trừ điểm ở câu " : "Hiện không bị trừ điểm ở câu nào"}
          {review.criteria.map((id) => (
            <Button
              key={id}
              type="link"
              size="small"
              className="!tw-px-1"
              onClick={() => showCriterion(id)}
            >
              {nameOf.get(id)}
            </Button>
          ))}
        </div>
        <div className="tw-text-sm tw-text-gray-600">{statusOf(review)}</div>
        {review.can_resend && (
          <div className="tw-text-sm tw-text-red-600">
            Chưa báo được sang Tiện ích{review.send_error && `: ${review.send_error}`}
          </div>
        )}
      </div>
      <ReviewAction review={review} busy={busy} onOpen={onOpen} onResend={onResend} />
    </div>
  ));
};

export default ReviewList;
