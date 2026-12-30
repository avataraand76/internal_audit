// frontend/src/components/daily/LeaveConflicts.js
// Cảnh báo lỗi của người đã được khai báo nghỉ sau khi bị ghi không đạt. Còn lỗi như vậy thì phiếu
// của họ chưa xác nhận được; bấm vào từng lỗi để bỏ.
import React, { useState } from "react";
import { Alert, Button } from "antd";
import PersonName from "./PersonName";
import ViolationModal from "./ViolationModal";
import { SCORE_SIDES } from "./answers";

// Người xem không bỏ được lỗi này thì ai bỏ được
const ownerOf = (violation) =>
  violation.from_ten_bo_phan && violation.side !== "audit"
    ? `${violation.from_ten_bo_phan}${SCORE_SIDES.includes("audit") ? " hoặc kiểm soát viên" : ""}`
    : "Kiểm soát viên";

// violations: chỉ các lỗi có declared_leave. idBoPhan: bộ phận của phiếu đang xem
const LeaveConflicts = ({ violations, idBoPhan, canRemediate, onChanged }) => {
  const [openId, setOpenId] = useState(null);
  const opened = violations.find((v) => v.id_violation === openId);
  const blocksSheet = violations.some((v) => v.id_bo_phan === idBoPhan);
  return (
    <>
      {violations.length > 0 && (
        <Alert
          type="warning"
          showIcon
          className="tw-mb-3"
          message={
            <span className="tw-font-semibold">
              {blocksSheet
                ? "Có người đã khai báo nghỉ nhưng còn lỗi, chưa xác nhận phiếu được"
                : "Bạn đã ghi lỗi cho người của bộ phận khác, nay họ được khai báo nghỉ"}
            </span>
          }
          description={
            <>
              <div>
                Mở từng lỗi và bấm Chuyển thành "CÓ". Nếu họ có đi làm thì nhờ sửa lại khai báo vắng trễ.
              </div>
              <div className="tw-flex tw-flex-col tw-gap-2 tw-mt-2">
                {violations.map((v) => (
                  <div
                    key={v.id_violation}
                    className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-bg-white tw-border tw-border-solid tw-border-gray-200 tw-rounded-lg tw-px-3 tw-py-2"
                  >
                    <div className="tw-flex-1 tw-min-w-[200px] tw-break-words">
                      <div className="tw-font-semibold">
                        <PersonName person={v} />
                      </div>
                      <div className="tw-text-sm tw-text-orange-700">
                        Khai báo: {v.declared_leave}
                        {v.id_bo_phan !== idBoPhan && ` · Người của ${v.ten_bo_phan}`}
                      </div>
                      <div className="tw-text-sm tw-text-gray-600">
                        Lỗi: {v.criterion?.codename} {v.criterion?.name}
                      </div>
                    </div>
                    {v.can_edit ? (
                      <Button onClick={() => setOpenId(v.id_violation)}>Mở lỗi</Button>
                    ) : (
                      <span className="tw-text-sm tw-text-gray-600">{ownerOf(v)} mới chuyển thành "CÓ" được</span>
                    )}
                  </div>
                ))}
              </div>
            </>
          }
        />
      )}
      <ViolationModal
        target={opened ? { worker: opened, criterion: opened.criterion, violation: opened } : null}
        canRemediate={canRemediate}
        onClose={() => setOpenId(null)}
        onChanged={onChanged}
      />
    </>
  );
};

export default LeaveConflicts;
