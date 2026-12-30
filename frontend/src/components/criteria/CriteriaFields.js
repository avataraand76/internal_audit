import React from "react";
import { Checkbox, Form, Input, Select } from "antd";
import { StarFilled } from "@ant-design/icons";

const renderTypeLabel = (dotClassName, text) => (
  <span className="tw-inline-flex tw-items-center tw-gap-2">
    <span className={`tw-h-2 tw-w-2 tw-rounded-full ${dotClassName}`} />
    {text}
  </span>
);

const FAILING_POINT_TYPE_OPTIONS = [
  { value: 0, label: renderTypeLabel("tw-bg-gray-400", "Thường") },
  { value: 2, label: renderTypeLabel("tw-bg-orange-500", "Điểm liệt") },
  { value: 3, label: renderTypeLabel("tw-bg-red-500", "Điểm liệt sao đỏ") },
];

// Các ô nhập dùng chung cho hộp thoại thêm và sửa tiêu chí.
// onChange nhận phần thay đổi, ví dụ { codename: "ATLĐ1" }.

export const CodenameField = ({ idPrefix, value, onChange, ...itemProps }) => (
  <Form.Item label="Mã tiêu chí" htmlFor={`${idPrefix}-codename`} {...itemProps}>
    <Input
      id={`${idPrefix}-codename`}
      placeholder="Ví dụ: ATLĐ1"
      value={value}
      onChange={(e) => onChange({ codename: e.target.value.toUpperCase() })}
    />
  </Form.Item>
);

// Tên dài thì ô tự cao lên để thấy hết, nhưng tên vẫn chỉ là một dòng: Enter không xuống dòng, dán nhiều dòng thì
// nối lại
export const NameField = ({ idPrefix, value, onChange, ...itemProps }) => (
  <Form.Item label="Tên tiêu chí" htmlFor={`${idPrefix}-name`} {...itemProps}>
    <Input.TextArea
      id={`${idPrefix}-name`}
      autoSize
      value={value}
      onChange={(e) => onChange({ name_criteria: e.target.value.replace(/\s*\n\s*/g, " ") })}
      onPressEnter={(e) => e.preventDefault()}
    />
  </Form.Item>
);

export const DescriptionField = ({ idPrefix, value, onChange }) => (
  <Form.Item label="Mô tả" htmlFor={`${idPrefix}-description`}>
    <Input.TextArea
      id={`${idPrefix}-description`}
      rows={4}
      value={value}
      onChange={(e) => onChange({ description: e.target.value })}
    />
  </Form.Item>
);

export const FailingPointFields = ({
  idPrefix,
  failingPointType,
  redStar,
  onChange,
}) => (
  <>
    <Form.Item label="Loại điểm liệt" htmlFor={`${idPrefix}-failing-type`}>
      <Select
        id={`${idPrefix}-failing-type`}
        options={FAILING_POINT_TYPE_OPTIONS}
        value={failingPointType}
        onChange={(value) => onChange({ failing_point_type: value })}
      />
    </Form.Item>
    <Checkbox
      checked={redStar}
      onChange={(e) => onChange({ red_star: e.target.checked ? 1 : 0 })}
    >
      <StarFilled className="tw-mr-1 tw-text-red-500" />
      Sao đỏ
    </Checkbox>
  </>
);
