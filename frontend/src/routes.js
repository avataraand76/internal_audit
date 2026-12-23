// frontend/src/routes.js
import React from "react";
import { BrowserRouter as Router, Navigate, Route, Routes } from "react-router-dom";
import MainLayout from "./components/layout/MainLayout.js";
import HomePage from "./pages/HomePage.js";
import LoginPage from "./pages/LoginPage.js";
import CreatePhasePage from "./pages/CreatePhasePage.js";
import DetailedPhasePage from "./pages/DetailedPhasePage.js";
import ReportPage from "./pages/ReportPage.js";
import CriteriaConfigPage from "./pages/CriteriaConfigPage.js";
import PermissionsPage from "./pages/PermissionsPage.js";
import CriteriaV2Page from "./pages/CriteriaV2Page.js";
import DailyScorePage from "./pages/DailyScorePage.js";
import useAppInfo from "./hooks/useAppInfo.js";

// Chế độ test dùng trang tiêu chí mới (phạm vi Hi-TimeSheet + phiên bản)
const CriteriaConfigRoute = () => {
  const { loading, testMode } = useAppInfo();
  if (loading) return null;
  return testMode ? <CriteriaV2Page /> : <CriteriaConfigPage />;
};

// Chấm điểm hằng ngày hiện chỉ có trên bảng test
const DailyScoreRoute = () => {
  const { loading, testMode } = useAppInfo();
  if (loading) return null;
  return testMode ? <DailyScorePage /> : <Navigate to="/" replace />;
};

const AppRoutes = () => {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<MainLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/create-phase" element={<CreatePhasePage />} />
          <Route
            path="/scoring-phases/:phaseId"
            element={<DetailedPhasePage />}
          />
          <Route path="/report" element={<ReportPage />} />
          <Route path="/report/:month/:year" element={<ReportPage />} />
          <Route path="/criteria-config" element={<CriteriaConfigRoute />} />
          <Route path="/daily-score" element={<DailyScoreRoute />} />
          <Route path="/permissions" element={<PermissionsPage />} />
        </Route>
      </Routes>
    </Router>
  );
};

export default AppRoutes;
