// frontend/src/components/daily/CriterionItems.js
// Mục con a, b, c... của một tiêu chí. Không đạt một mục là cả tiêu chí không đạt.
import React from "react";
import { Button, Input } from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { itemLetter } from "./format";
import { MAX_ITEMS, parseLines } from "./checklistDraft";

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

// Ô nhập. Dán nhiều dòng (vd một ô Excel) thì mỗi dòng thành một mục.
export const CriterionItemsField = ({ items, onChange }) => {
  const add = () => onChange([...items, ""]);
  const paste = (event, i) => {
    const lines = parseLines(event.clipboardData.getData("text"));
    if (lines.length < 2) return;
    event.preventDefault();
    onChange([
      ...items.slice(0, i),
      ...(items[i].trim() ? [items[i]] : []),
      ...lines,
      ...items.slice(i + 1),
    ]);
  };
  return (
    <div className="tw-mb-4">
      <div className="tw-mb-1">Mục con (không bắt buộc)</div>
      <div className="tw-text-sm tw-text-gray-500 tw-mb-2">
        Khi chấm, người chấm tick mục không đạt. Dán nhiều dòng từ Excel thì mỗi dòng thành một mục.
      </div>
      <div className="tw-flex tw-flex-col tw-gap-2">
        {items.map((item, i) => (
          <div key={i} className="tw-flex tw-items-start tw-gap-2">
            <span className="tw-w-5 tw-shrink-0 tw-font-semibold tw-leading-8">{itemLetter(i)}.</span>
            <Input.TextArea
              autoSize
              aria-label={`Mục ${itemLetter(i)}`}
              // Ô vừa thêm thì đưa con trỏ vào luôn
              autoFocus={!item && i === items.length - 1}
              value={item}
              onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))}
              onPaste={(event) => paste(event, i)}
              onPressEnter={(event) => {
                event.preventDefault();
                if (item.trim() && i === items.length - 1 && items.length < MAX_ITEMS) add();
              }}
            />
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label={`Bỏ mục ${itemLetter(i)}`}
              onClick={() => onChange(items.filter((_, k) => k !== i))}
            />
          </div>
        ))}
        <Button
          type="dashed"
          className="tw-self-start"
          icon={<PlusOutlined />}
          disabled={items.length >= MAX_ITEMS}
          onClick={add}
        >
          Thêm mục con
        </Button>
      </div>
    </div>
  );
};
