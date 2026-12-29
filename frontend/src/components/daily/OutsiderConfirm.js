// frontend/src/components/daily/OutsiderConfirm.js
// Hỏi lại trước khi ghi không đạt cho người không thuộc bộ phận đang chấm: tick xác nhận từng người có làm
// việc ở đây, tick đủ mới tiếp tục được. Phòng khi chọn nhầm người trùng tên.
import React, { useState } from "react";
import { Button, Checkbox, Modal } from "antd";
import { ExclamationCircleFilled } from "@ant-design/icons";
import PersonName, { OUTSIDE } from "./PersonName";

// people: [{ ma_nv, ten_nv, role, ten_bo_phan, moves }], ten_bo_phan: bộ phận gốc của họ
const OutsiderConfirm = ({ open, people, unitName, onClose, onConfirm }) => {
  const [checked, setChecked] = useState([]); // mã NV đã xác nhận
  const toggle = (code) =>
    setChecked((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
    );
  return (
    <Modal
      open={open}
      width={480}
      onCancel={onClose}
      // Lần sau mở lại phải tick lại từ đầu
      afterClose={() => setChecked([])}
      title={
        <div className="tw-flex tw-gap-2 tw-pr-6">
          <ExclamationCircleFilled className="tw-mt-1 tw-text-lg tw-text-amber-500" />
          <span className="tw-min-w-0 tw-break-words">
            Hiện tại có {people.length} lao động không thuộc danh sách {unitName}, vui lòng xác nhận
            NLĐ có làm việc tại {unitName} hay không?
          </span>
        </div>
      }
      footer={
        <>
          <Button onClick={onClose}>Xem lại</Button>
          <Button
            type="primary"
            danger
            disabled={!people.every((w) => checked.includes(w.ma_nv))}
            onClick={onConfirm}
          >
            Tiếp tục
          </Button>
        </>
      }
    >
      <div className="tw-flex tw-flex-col tw-gap-2">
        {people.map((w) => (
          // Cả dòng bấm được, không chỉ ô tick
          <Checkbox
            key={w.ma_nv}
            checked={checked.includes(w.ma_nv)}
            onChange={() => toggle(w.ma_nv)}
            className={`!tw-flex tw-w-full !tw-px-3 !tw-py-2 tw-border tw-border-solid tw-rounded-lg ${OUTSIDE}`}
          >
            <span className="tw-break-words">
              <span className="tw-font-semibold">
                <PersonName person={w} />
              </span>{" "}
              · {w.ten_bo_phan}
            </span>
            {!w.moves && (
              <div className="tw-text-sm">Lỗi trừ điểm ở {w.ten_bo_phan}</div>
            )}
          </Checkbox>
        ))}
        <div className="tw-text-sm tw-text-gray-500">
          Tick vào người có làm việc tại {unitName}. Ai không làm ở đây thì bấm Xem lại để bỏ chọn.
        </div>
      </div>
    </Modal>
  );
};

export default OutsiderConfirm;
