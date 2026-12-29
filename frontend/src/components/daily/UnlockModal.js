// frontend/src/components/daily/UnlockModal.js
// Admin mở khoá phiếu: chọn mở phần của tổ trưởng, của KSNB hoặc cả hai khi cả hai đã khoá. Chỉ một bên
// phải khoá (LOCK_SIDES) thì luôn mở cả phiếu.
import React, { useState } from "react";
import { Modal, Radio } from "antd";
import { LOCK_SIDES, SIDE_LABELS } from "./answers";

const isSingleLock = LOCK_SIDES.length === 1;
const NOTE = isSingleLock
  ? `Điểm và tiền thưởng của ngày này sẽ không được chốt cho tới khi ${SIDE_LABELS[LOCK_SIDES[0]]} khoá lại phiếu.`
  : "Điểm và tiền thưởng của ngày này sẽ không được chốt cho tới khi phần đã mở được khoá lại.";

// onUnlock(side): side = "self" | "audit", null = cả hai, hoặc mở lại ngày cũ chưa chốt
const UnlockModal = ({ open, sheet, onClose, onUnlock }) => {
  const [choice, setChoice] = useState("self");
  const locked = Object.keys(SIDE_LABELS).filter((side) => sheet.locks[side]);
  // Ngày cũ chưa chốt: chỉ mở lại hạn chấm, phần đã khoá giữ nguyên
  const isReopenDay = !sheet.is_open_day && !sheet.confirmed_at;
  const hasChoice = !isSingleLock && !isReopenDay && locked.length > 1;

  const submit = () => {
    onClose();
    if (isReopenDay || isSingleLock) onUnlock(null);
    else if (hasChoice) onUnlock(choice === "both" ? null : choice);
    else onUnlock(locked[0]);
  };

  let text = NOTE;
  if (isReopenDay) {
    text = isSingleLock
      ? "Phiếu ngày này được mở lại để chấm và khoá tiếp."
      : "Bên chưa khoá sẽ chấm và khoá tiếp được phiếu ngày này. Phần đã khoá giữ nguyên.";
  } else if (!isSingleLock && !hasChoice && locked.length) {
    text = `Mở phần của ${SIDE_LABELS[locked[0]]}. ${NOTE}`;
  }

  return (
    <Modal
      open={open}
      title="Mở khoá phiếu này?"
      okText="Mở khoá"
      cancelText="Hủy"
      okButtonProps={{ danger: true }}
      onOk={submit}
      onCancel={onClose}
    >
      {hasChoice && (
        <Radio.Group
          className="!tw-flex tw-flex-col tw-gap-2 !tw-mb-3"
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
          options={[
            { value: "self", label: "Phần của tổ trưởng" },
            { value: "audit", label: "Phần của KSNB" },
            { value: "both", label: "Cả hai" },
          ]}
        />
      )}
      <div>{text}</div>
    </Modal>
  );
};

export default UnlockModal;
