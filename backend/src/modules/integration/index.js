// backend/src/modules/integration/index.js
// API cho hệ thống khác (Tiện ích nội bộ). Cách gọi: README.md cùng thư mục.
const express = require("express");
const handleErrors = require("../../utils/handleErrors");
const createDailyRepository = require("../daily/daily.repository");
const createUserUnits = require("../userUnits");
const createIntegrationService = require("./integration.service");
const createRejectionNotifier = require("./integration.rejection");
const { requireApiKey } = require("./integration.middleware");

// notifications: service của module notifications
const createIntegrationRouter = (pool, { notifications }) => {
  const service = createIntegrationService(createDailyRepository(pool), {
    onRejected: createRejectionNotifier({ notifications, userUnits: createUserUnits(pool) }),
  });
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
