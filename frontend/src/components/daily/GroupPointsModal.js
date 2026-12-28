// frontend/src/components/daily/GroupPointsModal.js
// Đổi điểm trừ của một nhóm tiêu chí đã lưu, có ngày áp dụng (admin / kiểm soát viên).
import React from "react";
import { InputNumber } from "antd";
import { formatPoints } from "./format";
import RateModal from "./RateModal";

const toForm = (values) => ({ deduct_points: values[0]?.deduct_points ?? null });
const toValues = (form) => (typeof form.deduct_points === "number" ? [form] : null);
const describe = (values) => `Trừ ${formatPoints(values[0].deduct_points)} điểm`;

const GroupPointsModal = ({ group, maxScore, ...modal }) => (
  <RateModal
    {...modal}
    open={Boolean(group)}
    title={`Điểm trừ của nhóm "${group?.name_group || ""}"`}
    hint="Không đạt một hay nhiều tiêu chí trong nhóm đều trừ điểm của cả nhóm, một lần."
    path={`groups/${group?.id_group}/points`}
    sets={group?.points || []}
    toForm={toForm}
    toValues={toValues}
    describe={describe}
  >
    {(form, setForm) => (
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-3">
        <label htmlFor="group-points" className="tw-font-medium">
          Điểm trừ mới
        </label>
        <InputNumber
          id="group-points"
          className="!tw-w-[170px]"
          min={0}
          max={maxScore}
          step={0.5}
          addonAfter="điểm"
          status={typeof form.deduct_points === "number" ? undefined : "error"}
          value={form.deduct_points}
          onChange={(value) => setForm({ deduct_points: value })}
        />
      </div>
    )}
  </RateModal>
);

export default GroupPointsModal;
