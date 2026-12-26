// frontend/src/components/daily/BonusBandsModal.js
// Cấu hình tiền thưởng trong ngày theo điểm cá nhân (admin / kiểm soát viên).
import React from "react";
import { Button, InputNumber } from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { describeBands } from "./format";
import RateModal from "./RateModal";

const MAX_BANDS = 10;

// form: [{ key, min_score, amount }]
const toForm = (values) => values.map((band, key) => ({ ...band, key }));
const toValues = (rows) =>
  rows.length > 0 &&
  rows.every((row) => typeof row.min_score === "number" && typeof row.amount === "number")
    ? rows.map(({ min_score, amount }) => ({ min_score, amount }))
    : null;

const BonusBandsModal = ({ maxScore, ...modal }) => (
  <RateModal
    {...modal}
    title="Mức thưởng theo điểm"
    hint="Tiền thưởng một ngày của mỗi NLĐ, lấy theo mức cao nhất đạt được."
    path="bonus-bands"
    toForm={toForm}
    toValues={toValues}
    describe={describeBands}
  >
    {(rows, setRows) => {
      const change = (key, patch) =>
        setRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
      return (
        <div className="tw-flex tw-flex-col tw-gap-3">
          {rows.map((row, i) => (
            <div key={row.key} className="tw-flex tw-items-center tw-gap-2">
              <InputNumber
                className="tw-flex-1"
                min={0}
                max={maxScore}
                step={0.5}
                addonBefore="Từ"
                addonAfter="điểm"
                aria-label={`Mức ${i + 1}: từ bao nhiêu điểm`}
                value={row.min_score}
                onChange={(value) => change(row.key, { min_score: value })}
              />
              <InputNumber
                className="tw-flex-1"
                min={0}
                max={1000000}
                step={1000}
                precision={0}
                addonAfter="đ"
                aria-label={`Mức ${i + 1}: tiền thưởng`}
                formatter={(value) => `${value ?? ""}`.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}
                parser={(value) => (value || "").replace(/\D/g, "")}
                value={row.amount}
                onChange={(value) => change(row.key, { amount: value })}
              />
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label={`Xoá mức ${i + 1}`}
                disabled={rows.length === 1}
                onClick={() => setRows(rows.filter((item) => item.key !== row.key))}
              />
            </div>
          ))}
          <Button
            type="dashed"
            icon={<PlusOutlined />}
            disabled={rows.length >= MAX_BANDS}
            onClick={() =>
              setRows([
                ...rows,
                { key: Math.max(-1, ...rows.map((r) => r.key)) + 1, min_score: null, amount: null },
              ])
            }
          >
            Thêm mức
          </Button>
          {toValues(rows) && <div className="tw-text-sm">{describeBands(rows)}</div>}
        </div>
      );
    }}
  </RateModal>
);

export default BonusBandsModal;
