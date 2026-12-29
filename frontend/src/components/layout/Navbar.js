// frontend/src/components/layout/Navbar.js
import React from "react";
import { Avatar, Dropdown } from "antd";
import {
  BarsOutlined,
  BookOutlined,
  LogoutOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import logo from "../../assets/icon_vlh.jpg";
import { removePush } from "../../utils/push";
import { clearSession } from "../../utils/session";
import NotificationBell from "../notifications/NotificationBell";
import { GUIDE_URL } from "./Sidebar";

const Navbar = ({ user, onToggleSidebar }) => {
  const navigate = useNavigate();

  // Gỡ thông báo đẩy trước khi xoá phiên, để người dùng sau trên máy này không nhận nhầm
  const handleLogout = async () => {
    await removePush();
    clearSession();
    navigate("/login", { replace: true });
  };

  const items = [
    {
      key: "user",
      disabled: true,
      label: (
        <div className="tw-text-gray-600">
          <div className="tw-font-semibold tw-text-gray-900">{user.ten_nv}</div>
          <div className="tw-text-sm">
            {[user.ma_nv, user.ten_bo_phan].filter(Boolean).join(" · ")}
          </div>
        </div>
      ),
    },
    { type: "divider" },
    {
      key: "guide",
      icon: <BookOutlined />,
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
    {
      key: "logout",
      icon: <LogoutOutlined />,
      label: "Đăng xuất",
      onClick: handleLogout,
    },
  ];

  return (
    <header
      className="tw-sticky tw-top-0 tw-z-[900] tw-h-[56px] tw-bg-white"
      style={{ borderBottom: "0.1px solid #8080803b" }}
    >
      <div className="tw-flex tw-items-center tw-justify-between tw-h-full tw-py-2 tw-px-4">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Ẩn/hiện menu"
          className="tw-border-0 tw-bg-transparent tw-p-0 tw-flex"
        >
          <BarsOutlined className="tw-text-2xl" />
        </button>
        <div className="tw-flex tw-items-center tw-gap-4">
          <NotificationBell />
          <Dropdown
            menu={{ items }}
            trigger={["hover", "click"]}
            placement="bottomRight"
          >
            <button
              type="button"
              aria-label={`Tài khoản ${user.ten_nv || ""}`}
              className="tw-flex tw-items-center tw-gap-1 tw-border-0 tw-bg-transparent tw-p-0"
            >
              <Avatar
                src={logo}
                alt=""
                shape="square"
                className="tw-hidden md:tw-inline-block"
              />
              <span className="tw-hidden md:tw-inline-block">{user.ten_nv}</span>
              <SettingOutlined className="tw-text-[20px] md:tw-hidden" />
            </button>
          </Dropdown>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
