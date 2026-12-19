// backend/src/modules/reports/index.js
// GIAI ĐOẠN 3 (chỉ BẢNG TEST): báo cáo đọc bản chốt theo đợt. server.js gắn router này
// TRƯỚC các API cũ khi KSNB_DEPARTMENT_SOURCE=hts_test; trả đúng định dạng API cũ để
// trang Báo cáo, biểu đồ, Excel, PDF dùng nguyên.
const express = require("express");
const ApiError = require("../../utils/ApiError");
const handleErrors = require("../../utils/handleErrors");
const createReportsRepository = require("./reports.repository");
const createReportsService = require("./reports.service");

const toInt = (value, label, { min = 1, max = Infinity } = {}) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw ApiError.badRequest(`${label} không hợp lệ.`);
  }
  return n;
};

const createReportsRouter = (pool) => {
  const service = createReportsService(createReportsRepository(pool));
  const router = express.Router();

  router.get(
    "/monthly-report/:month/:year",
    handleErrors(async (req, res) => {
      res.json(
        await service.monthlyReport(
          toInt(req.params.month, "Tháng", { max: 12 }),
          toInt(req.params.year, "Năm", { min: 2000 })
        )
      );
    })
  );

  router.get(
    "/get-all-violation-images/:month/:year",
    handleErrors(async (req, res) => {
      res.json(
        await service.violationImages(
          toInt(req.params.month, "Tháng", { max: 12 }),
          toInt(req.params.year, "Năm", { min: 2000 })
        )
      );
    })
  );

  router.get(
    "/error-counts/:phaseId/:departmentId",
    handleErrors(async (req, res) => {
      res.json(
        await service.errorCounts(
          toInt(req.params.phaseId, "Mã đợt"),
          toInt(req.params.departmentId, "Mã bộ phận")
        )
      );
    })
  );

  router.get(
    "/top-errors/:month/:year",
    handleErrors(async (req, res) => {
      const { phaseId, workshopType } = req.query;
      res.json(
        await service.topErrors(
          toInt(req.params.month, "Tháng", { max: 12 }),
          toInt(req.params.year, "Năm", { min: 2000 }),
          {
            idPhase: phaseId ? toInt(phaseId, "Mã đợt") : null,
            company: ["SIGP", "VLH"].includes(workshopType) ? workshopType : null,
          }
        )
      );
    })
  );

  return router;
};

module.exports = createReportsRouter;
