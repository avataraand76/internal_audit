// backend/src/modules/integration/index.js
// API cho hệ thống khác (Tiện ích nội bộ). Cách gọi: README.md cùng thư mục.
const express = require("express");
const handleErrors = require("../../utils/handleErrors");
const createDailyRepository = require("../daily/daily.repository");
const createIntegrationService = require("./integration.service");
const { requireApiKey } = require("./integration.middleware");

const createIntegrationRouter = (pool) => {
  const service = createIntegrationService(createDailyRepository(pool));
  const router = express.Router();
  router.use(requireApiKey);
  router.get(
    "/daily-scores",
    handleErrors(async (req, res) =>
      res.json({ success: true, message: "", data: await service.listDailyScores(req.query) })
    )
  );
  router.post(
    "/daily-scores/response",
    handleErrors(async (req, res) =>
      res.json({
        success: true,
        message: "Đã lưu phản hồi",
        data: await service.respond(req.body),
      })
    )
  );
  return router;
};

module.exports = createIntegrationRouter;
