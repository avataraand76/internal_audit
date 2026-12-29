// frontend/src/components/daily/ReviewModal.js
// Xem xét lại cho một người không đồng ý điểm: lý do của họ và các tiêu chí đang làm họ bị trừ điểm. Mở từng
// lỗi để sửa hoặc bỏ, xong thì bấm Hoàn tất; đủ các bên hoàn tất thì kết quả được báo sang Tiện ích.
import React, { useRef, useState } from "react";
import { Button, Modal, Popconfirm } from "antd";
import ViolationModal from "./ViolationModal";
import { itemLetter } from "./format";
import useModalLayout from "./useModalLayout";

const FailedCriterion = ({ violation, onOpen }) => {
  const { criterion, note, images, can_edit: canEdit } = violation;
  const items = (criterion?.items || [])
    .map((item, i) => ({ letter: itemLetter(i), item }))
    .filter(({ letter }) => violation.failed_items.includes(letter));
  return (
    <div className="tw-border tw-border-solid tw-border-red-300 tw-bg-red-50 tw-rounded-lg tw-px-3 tw-py-2">
      <div className="tw-text-xs tw-text-gray-500">{criterion?.codename}</div>
      <div className="tw-font-semibold tw-break-words">{criterion?.name}</div>
      {items.map(({ letter, item }) => (
        <div key={letter} className="tw-text-sm tw-text-red-600 tw-break-words">
          {letter}. {item}
        </div>
      ))}
      {note && (
        <div className="tw-text-sm tw-text-gray-600 tw-whitespace-pre-wrap tw-break-words">
          Ghi chú: {note}
        </div>
      )}
      {images.length > 0 && (
        <div className="tw-text-sm tw-text-gray-600">{images.length} ảnh</div>
      )}
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mt-2">
        <Button onClick={onOpen}>{canEdit ? "Xem và sửa" : "Xem lỗi"}</Button>
        {!canEdit && violation.side === "audit" && (
          <span className="tw-text-sm tw-text-gray-600">KSNB ghi, chỉ KSNB sửa được</span>
        )}
      </div>
    </div>
  );
};

// review: lượt đang xem xét (sheet.reviews); violations: các lỗi của người đó trong phiếu
// onFinish(review): hoàn tất phần của bên đang xem; onRemoved, onChanged: như CriterionModal
const ReviewModal = ({
  open,
  review: openReview,
  violations,
  busy,
  canRemediate,
  onFinish,
  onRemoved,
  onChanged,
  onClose,
}) => {
  const [openId, setOpenId] = useState(null);
  const layout = useModalLayout();
  // Hoàn tất xong thì lượt này có thể không còn trong phiếu: giữ nội dung lúc cửa sổ đang đóng
  const lastReview = useRef(null);
  if (openReview) lastReview.current = openReview;
  const review = openReview || lastReview.current;
  if (!review) return null;

  const opened = violations.find((v) => v.id_violation === openId);
  return (
    <Modal
      {...layout}
      open={open && Boolean(openReview)}
      closable={!busy}
      onCancel={busy ? undefined : onClose}
      title={
        <div className="tw-pr-8">
          <div className="tw-text-xs tw-font-normal tw-text-gray-500 tw-mb-1">Xem xét lại</div>
          <div className="tw-break-words">
            {review.ma_nv} - {review.ten_nv}
          </div>
        </div>
      }
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Đóng
          </Button>
          {review.can_close && (
            <Popconfirm
              title="Hoàn tất xem xét?"
              description="Hoàn tất rồi thì bạn không sửa lỗi của người này được nữa. Đủ các bên hoàn tất thì kết quả được báo sang Tiện ích."
              okText="Hoàn tất"
              cancelText="Hủy"
              overlayStyle={{ maxWidth: 340 }}
              onConfirm={() => onFinish(review)}
            >
              <Button type="primary" loading={busy}>
                Hoàn tất xem xét
              </Button>
            </Popconfirm>
          )}
        </>
      }
    >
      <div className="tw-flex tw-flex-col tw-gap-3">
        <div className="tw-rounded-lg tw-bg-orange-100 tw-px-3 tw-py-2 tw-break-words">
          <span className="tw-font-semibold">Lý do không đồng ý:</span> {review.reason}
        </div>
        <div className="tw-font-semibold">
          {violations.length
            ? `Tiêu chí bị trừ điểm (${violations.length})`
            : "Hiện không bị trừ điểm ở tiêu chí nào"}
        </div>
        {violations.map((v) => (
          <FailedCriterion
            key={v.id_violation}
            violation={v}
            onOpen={() => setOpenId(v.id_violation)}
          />
        ))}
        {!review.can_close && (
          <div className="tw-text-sm tw-text-gray-600">
            Phiếu đang mở khoá. Khoá phiếu lại rồi mới hoàn tất xem xét được.
          </div>
        )}
      </div>

      <ViolationModal
        target={opened ? { worker: opened, criterion: opened.criterion, violation: opened } : null}
        canRemediate={canRemediate}
        onClose={() => setOpenId(null)}
        onRemoved={onRemoved}
        onChanged={onChanged}
      />
    </Modal>
  );
};

export default ReviewModal;
