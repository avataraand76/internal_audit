// frontend/src/components/daily/CategoryPointsModal.js
// Cấu hình điểm trừ của từng hạng mục khi chấm cá nhân (admin / kiểm soát viên).
import React, { useCallback } from "react";
import { InputNumber } from "antd";
import { formatPoints } from "./format";
import RateModal from "./RateModal";

const CategoryPointsModal = ({ categories, maxScore, defaultDeduct, ...modal }) => {
  // form: { [id hạng mục]: điểm | null }
  const toForm = useCallback(
    (values) => {
      const saved = new Map(values.map((row) => [row.id_category, row.deduct_points]));
      return Object.fromEntries(categories.map((c) => [c.id, saved.get(c.id) ?? defaultDeduct]));
    },
    [categories, defaultDeduct]
  );
  const toValues = (form) =>
    categories.every((c) => typeof form[c.id] === "number")
      ? categories.map((c) => ({ id_category: c.id, deduct_points: form[c.id] }))
      : null;

  // Mức sắp áp dụng chỉ nêu hạng mục thay đổi so với mức trước đó
  const describe = (values, previous) => {
    const points = toForm(values);
    if (!previous) return categories.map((c) => `${c.name}: ${formatPoints(points[c.id])}`).join(" · ");
    const before = toForm(previous);
    return (
      categories
        .filter((c) => points[c.id] !== before[c.id])
        .map((c) => `${c.name}: ${formatPoints(before[c.id])} → ${formatPoints(points[c.id])} điểm`)
        .join(" · ") || "Giống mức trước đó"
    );
  };

  return (
    <RateModal
      {...modal}
      title="Điểm trừ theo hạng mục"
      hint={`Mỗi NLĐ có tối đa ${maxScore} điểm. Không đạt một hay nhiều tiêu chí trong cùng hạng mục chỉ trừ điểm một lần, thấp nhất là 0 điểm.`}
      path="category-points"
      toForm={toForm}
      toValues={toValues}
      describe={describe}
    >
      {(form, setForm) => (
        <div className="tw-flex tw-flex-col tw-gap-3">
          {categories.map((c) => (
            <div key={c.id} className="tw-flex tw-items-center tw-justify-between tw-gap-3">
              <label htmlFor={`category-points-${c.id}`}>{c.name}</label>
              <InputNumber
                id={`category-points-${c.id}`}
                className="!tw-w-[130px] tw-shrink-0"
                min={0}
                max={maxScore}
                step={0.5}
                addonAfter="điểm"
                status={typeof form[c.id] === "number" ? undefined : "error"}
                value={form[c.id]}
                onChange={(value) => setForm({ ...form, [c.id]: value })}
              />
            </div>
          ))}
        </div>
      )}
    </RateModal>
  );
};

export default CategoryPointsModal;
