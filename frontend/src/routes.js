// frontend/src/routes.js
import React from "react";
import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import HomePage from "./pages/HomePage.js";
import LoginPage from "./pages/LoginPage.js";
import CreatePhasePage from "./pages/CreatePhasePage.js";
import DetailedPhasePage from "./pages/DetailedPhasePage.js";
import ReportPage from "./pages/ReportPage.js";
import CriteriaConfigPage from "./pages/CriteriaConfigPage.js";

const AppRoutes = () => {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/create-phase" element={<CreatePhasePage />} />
        <Route
          path="/scoring-phases/:phaseId"
          element={<DetailedPhasePage />}
        />
        <Route path="/report" element={<ReportPage />} />
        <Route path="/report/:month/:year" element={<ReportPage />} />
        <Route path="/criteria-config" element={<CriteriaConfigPage />} />
      </Routes>
    </Router>
  );
};

export default AppRoutes;
