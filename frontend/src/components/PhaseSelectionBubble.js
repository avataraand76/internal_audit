// frontend/src/components/PhaseSelectionBubble.js
import React from "react";
import { FloatButton } from "antd";
import { CalendarOutlined, FlagOutlined } from "@ant-design/icons";

const PhaseSelectionBubble = ({ phases, selectedOption, onOptionChange }) => {
  const actions = [
    {
      icon: <CalendarOutlined />,
      name: "TỔNG THÁNG",
      value: "month",
    },
    ...phases.map((phase) => ({
      icon: <FlagOutlined />,
      name: phase.name_phase,
      value: `phase-${phase.id_phase}`,
    })),
  ];

  return (
    // Nằm ngay trên nút điều hướng (NavigationBubble: cao 40px, cách đáy 16px)
    <FloatButton.Group
      shape="square"
      style={{ insetInlineEnd: 16, bottom: 72, zIndex: 1000 }}
    >
      {actions.map((action) => (
        <FloatButton
          key={action.value}
          type={selectedOption === action.value ? "primary" : "default"}
          icon={action.icon}
          tooltip={action.name}
          aria-label={action.name}
          aria-pressed={selectedOption === action.value}
          onClick={() => onOptionChange(action.value)}
        />
      ))}
    </FloatButton.Group>
  );
};

export default PhaseSelectionBubble;
