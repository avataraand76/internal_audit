// frontend/src/components/layout/MainLayout.js
// Khung chung của các trang sau đăng nhập, dựng theo trang Tiện ích nội bộ.
// Trang vẫn cuộn theo window vì các nút nổi và báo cáo dựa vào đó.
// z-index của khung nằm dưới 1000 để cửa sổ (Modal/Drawer) của antd luôn ở trên.
import React, { useEffect, useState } from "react";
import { FloatButton } from "antd";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import axios from "axios";
import API_URL from "../../data/api";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { getSession } from "../../utils/session";
import Navbar from "./Navbar";
import Sidebar from "./Sidebar";

const MainLayout = () => {
  const isMobile = useIsMobile();
  const { pathname } = useLocation();
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [roles, setRoles] = useState({
    isSupervisor: false,
    isSupervised: false,
    isAdmin: false,
  });
  const user = getSession();
  const userId = user?.id_user;
  const isOpen = isMobile ? mobileOpen : desktopOpen;

  useEffect(() => {
    if (!userId) return;
    Promise.all([
      axios.get(`${API_URL}/check-supervisor/${userId}`),
      axios.get(`${API_URL}/check-supervised/${userId}`),
      axios.get(`${API_URL}/check-admin/${userId}`),
    ])
      .then(([supervisor, supervised, admin]) =>
        setRoles({
          isSupervisor: supervisor.data.isSupervisor,
          isSupervised: supervised.data.isSupervised,
          isAdmin: admin.data.isAdmin,
        })
      )
      .catch((error) => console.error("Error checking user roles:", error));
  }, [userId]);

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="tw-flex tw-min-h-screen">
      {isMobile && mobileOpen && (
        <div
          className="tw-fixed tw-inset-0 tw-z-[905] tw-bg-black/40"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        // Đã thu lại thì các mục menu cũng ra khỏi thứ tự phím Tab
        inert={!isOpen}
        className={`tw-bg-[#222E3C] tw-transition-all tw-duration-300 tw-flex tw-flex-col tw-shrink-0 tw-h-[100svh] tw-overflow-hidden tw-top-0 ${
          isOpen ? "tw-w-[230px] tw-max-w-[85vw]" : "tw-w-0"
        } ${
          isMobile ? "tw-fixed tw-left-0 tw-z-[910] tw-shadow-2xl" : "tw-sticky"
        }`}
      >
        <div className="tw-flex-shrink-0 tw-h-[56px] tw-bg-[#1a2432] tw-flex tw-items-center tw-justify-center">
          <h2 className="tw-text-white tw-text-2xl tw-m-0 tw-whitespace-nowrap">
            KSNB
          </h2>
        </div>
        <nav className="tw-flex-grow tw-min-h-0 tw-w-[230px]">
          <Sidebar roles={roles} onNavigate={() => setMobileOpen(false)} />
        </nav>
      </aside>

      <div className="tw-flex tw-flex-col tw-flex-grow tw-min-w-0">
        <Navbar
          user={user}
          onToggleSidebar={() =>
            isMobile
              ? setMobileOpen((open) => !open)
              : setDesktopOpen((open) => !open)
          }
        />
        <main className="tw-flex-1 tw-bg-gray-100 tw-p-3 md:tw-p-6">
          {/* Trang bên trong lấy vai trò bằng useOutletContext() */}
          <Outlet context={roles} />
        </main>
      </div>
      {/* Trang báo cáo đã có nút điều hướng riêng ở góc này */}
      {!pathname.startsWith("/report") && !mobileOpen && (
        <FloatButton.BackTop visibilityHeight={50} />
      )}
    </div>
  );
};

export default MainLayout;
