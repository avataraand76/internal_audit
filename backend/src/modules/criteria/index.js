// backend/src/modules/criteria/index.js
// Tiêu chí có phạm vi + phiên bản (giai đoạn 1, chỉ BẢNG TEST).
// server.js chỉ gắn router này khi KSNB_DEPARTMENT_SOURCE=hts_test.
// Đọc: mọi người đã đăng nhập. Ghi: kiểm soát viên / admin (requireSupervisor).
const express = require("express");
const createCriteriaRepository = require("./criteria.repository");
const createCriteriaService = require("./criteria.service");
const createCriteriaController = require("./criteria.controller");

const createCriteriaRouter = (pool, { requireSupervisor }) => {
  const controller = createCriteriaController(
    createCriteriaService(createCriteriaRepository(pool))
  );

  const router = express.Router();
  router.get("/units", controller.getUnits);
  router.get("/categories", controller.getCategories);
  router.get("/", controller.list);
  router.post("/", requireSupervisor, controller.create);
  router.get("/:id", controller.get);
  router.put("/:id", requireSupervisor, controller.update);
  router.patch("/:id/active", requireSupervisor, controller.setActive);
  router.get("/:id/versions", controller.versions);
  return router;
};

module.exports = createCriteriaRouter;
