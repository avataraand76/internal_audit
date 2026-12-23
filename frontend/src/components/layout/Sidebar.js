// frontend/src/components/layout/Sidebar.js
import React from "react";
import { Menu } from "antd";
import {
  BarChartOutlined,
  CalendarOutlined,
  FileDoneOutlined,
  HomeOutlined,
  QuestionCircleOutlined,
  SettingOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useLocation, useNavigate } from "react-router-dom";
import useAppInfo from "../../hooks/useAppInfo";

export const GUIDE_URL =
  "https://drive.google.com/drive/folders/1x0alWVPg_Iapu9nZF0Q42SA-GhM8Ppw7";

const getMenuItems = ({ isSupervisor, isSupervised, isAdmin }, testMode) => [
  { key: "/", label: "Trang chủ", icon: <HomeOutlined /> },
  (isSupervisor || isSupervised) && {
    key: "/create-phase",
    label: isSupervisor ? "Quản lý đợt chấm điểm" : "Xem đợt chấm điểm",
    icon: <FileDoneOutlined />,
  },
  testMode && {
    key: "/daily-score",
    label: "Chấm điểm hằng ngày",
    icon: <CalendarOutlined />,
  },
  { key: "/report", label: "Báo cáo", icon: <BarChartOutlined /> },
  isSupervisor && {
    key: "/criteria-config",
    label: "Cấu hình tiêu chí",
    icon: <SettingOutlined />,
  },
  isAdmin && {
    key: "/permissions",
    label: "Phân quyền",
    icon: <TeamOutlined />,
  },
  {
    key: "guide",
    icon: <QuestionCircleOutlined />,
    label: (
      <a
        href={GUIDE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="tw-no-underline"
      >
        Hướng dẫn sử dụng
      </a>
    ),
  },
];

const getSelectedKey = (pathname) => {
  // Trang chi tiết đợt nằm dưới mục đợt chấm điểm
  if (pathname.startsWith("/scoring-phases")) return "/create-phase";
  if (pathname.startsWith("/report")) return "/report";
  return pathname;
};

const Sidebar = ({ roles, onNavigate }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { testMode } = useAppInfo();

  return (
    <div className="tw-flex tw-flex-col tw-h-full">
      <div className="tw-flex-grow tw-overflow-y-auto">
        <Menu
          mode="inline"
          theme="dark"
          inlineIndent={14}
          className="tw-border-r-0 custom-menu"
          style={{ background: "transparent", color: "#ffffff" }}
          selectedKeys={[getSelectedKey(pathname)]}
          items={getMenuItems(roles, testMode).filter(Boolean)}
          onClick={({ key }) => {
            if (key !== "guide") navigate(key);
            onNavigate();
          }}
        />
      </div>
      <div className="tw-mt-auto tw-p-3 tw-border-t tw-border-gray-700 tw-text-center tw-text-gray-400 tw-text-xs">
        <div>© {new Date().getFullYear()} Công ty TNHH May VLH</div>
        <div>Version 2.0.0</div>
      </div>
    </div>
  );
};

export default Sidebar;
