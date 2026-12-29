// frontend/src/components/daily/YesNo.js
// Hai nút Có / Không của một tiêu chí. value: true | false | null (chưa chọn)
import React from "react";
import { Button } from "antd";
import { CheckOutlined, CloseOutlined } from "@ant-design/icons";

const YesNo = ({ value, label, disabled, onChange }) => (
  <div role="group" aria-label={label} className="tw-grid tw-grid-cols-2 tw-gap-2">
    <Button
      color={value === true ? "green" : "default"}
      variant={value === true ? "solid" : "outlined"}
      icon={value === true && <CheckOutlined />}
      aria-pressed={value === true}
      disabled={disabled}
      onClick={() => onChange(true)}
    >
      Có
    </Button>
    <Button
      color={value === false ? "danger" : "default"}
      variant={value === false ? "solid" : "outlined"}
      icon={value === false && <CloseOutlined />}
      aria-pressed={value === false}
      disabled={disabled}
      onClick={() => onChange(false)}
    >
      Không
    </Button>
  </div>
);

export default YesNo;
