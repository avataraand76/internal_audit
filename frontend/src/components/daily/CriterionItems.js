// frontend/src/components/daily/CriterionItems.js
// Mục con a, b, c... của một tiêu chí. Không đạt một mục là cả tiêu chí không đạt.
import React from "react";
import { Button, Input } from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { itemLetter } from "./format";
import {
  MAX_FAIL_TEXT,
  MAX_ITEMS,
  failTextOf,
  parseLines,
} from "./checklistDraft";

// Chỉ xem
export const CriterionItemList = ({ items }) =>
  items?.length > 0 && (
    <div className="tw-text-sm tw-text-gray-500 tw-break-words">
      {items.map((item, i) => (
        <div key={i}>
          {itemLetter(i)}. {item}
        </div>
      ))}
    </div>
  );

// Ô nhập. rows: [{ item, failText }] (toItemRows). Dán nhiều dòng (vd một ô Excel) thì mỗi dòng thành một mục.
export const CriterionItemsField = ({ rows, onChange }) => {
  const add = () => onChange([...rows, { item: "", failText: null }]);
  const change = (i, patch) =>
    onChange(rows.map((row, k) => (k === i ? { ...row, ...patch } : row)));
  const paste = (event, i) => {
    const lines = parseLines(event.clipboardData.getData("text"));
    if (lines.length < 2) return;
    event.preventDefault();
    onChange([
      ...rows.slice(0, i),
      ...(rows[i].item.trim() ? [rows[i]] : []),
      ...lines.map((item) => ({ item, failText: null })),
      ...rows.slice(i + 1),
    ]);
  };
  return (
    <div className="tw-mb-4">
      <div className="tw-mb-1">Mục con (không bắt buộc)</div>
      <div className="tw-text-sm tw-text-gray-500 tw-mb-2">
        Khi chấm, người chấm tick mục không đạt. Dán nhiều dòng từ Excel thì mỗi
        dòng thành một mục. Ô "Ghi chú" là câu gửi cho NLĐ khi mục đó không đạt,
        để trống sẽ gửi nguyên văn mục con.
      </div>
      <div className="tw-flex tw-flex-col tw-gap-3">
        {rows.map((row, i) => (
          <div key={i} className="tw-flex tw-items-start tw-gap-2">
            <span className="tw-w-5 tw-shrink-0 tw-font-semibold tw-leading-8">
              {itemLetter(i)}.
            </span>
            <div className="tw-flex-1 tw-min-w-0 tw-flex tw-flex-col tw-gap-1">
              <Input.TextArea
                autoSize
                aria-label={`Mục ${itemLetter(i)}`}
                // Ô vừa thêm thì đưa con trỏ vào luôn
                autoFocus={!row.item && i === rows.length - 1}
                value={row.item}
                onChange={(e) => change(i, { item: e.target.value })}
                onPaste={(event) => paste(event, i)}
                onPressEnter={(event) => {
                  event.preventDefault();
                  if (
                    row.item.trim() &&
                    i === rows.length - 1 &&
                    rows.length < MAX_ITEMS
                  )
                    add();
                }}
              />
              {row.item.trim() && (
                <div className="tw-flex tw-items-start tw-gap-2">
                  <span className="tw-shrink-0 tw-text-sm tw-text-gray-500 tw-leading-8">
                    Ghi chú:
                  </span>
                  <Input.TextArea
                    autoSize
                    aria-label={`Câu NLĐ thấy khi mục ${itemLetter(i)} không đạt`}
                    maxLength={MAX_FAIL_TEXT}
                    value={failTextOf(row)}
                    onChange={(e) => change(i, { failText: e.target.value })}
                    onPressEnter={(event) => event.preventDefault()}
                  />
                </div>
              )}
            </div>
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label={`Bỏ mục ${itemLetter(i)}`}
              onClick={() => onChange(rows.filter((_, k) => k !== i))}
            />
          </div>
        ))}
        <Button
          type="dashed"
          className="tw-self-start"
          icon={<PlusOutlined />}
          disabled={rows.length >= MAX_ITEMS}
          onClick={add}
        >
          Thêm mục con
        </Button>
      </div>
    </div>
  );
};
