// backend/src/modules/phases/index.js
// GIAI ĐOẠN 2 (chỉ BẢNG TEST): đợt chấm điểm dùng bản chốt tiêu chí/bộ phận theo đợt.
// server.js gắn router này TRƯỚC các API cũ khi KSNB_DEPARTMENT_SOURCE=hts_test, nên
// cùng đường dẫn thì router này xử lý; các API còn lại (ảnh, ghi chú, trạng thái khắc
// phục...) vẫn do code cũ chạy trên bảng test.
// guards: { requireSupervisor, requireAdmin, requireScorer } lấy từ module auth.
const express = require("express");
const createPhasesRepository = require("./phases.repository");
const createPhasesService = require("./phases.service");
const createPhasesController = require("./phases.controller");
const createCriteriaRepository = require("../criteria/criteria.repository");
const createUserUnits = require("../userUnits");

const createPhasesRouter = (pool, guards) => {
  const controller = createPhasesController(
    createPhasesService(
      createPhasesRepository(pool),
      createCriteriaRepository(pool),
      createUserUnits(pool)
    )
  );

  const router = express.Router();
  router.get("/check-supervised/:userId", controller.checkSupervised);
  router.post("/phases", guards.requireSupervisor, controller.createPhase);
  router.delete("/phases/:id", guards.requireAdmin, controller.deletePhase);

  router.get("/workshops", controller.allWorkshops);
  router.get("/workshops/:userId", controller.userWorkshops);
  router.get("/categories/:userId/:departmentId", controller.scorerCategories);
  router.get("/supervised-categories/:userId/:departmentId", controller.supervisedCategories);
  router.get("/total-criteria/:departmentId", controller.totalCriteria);
  router.get("/total-point/:phaseId/:departmentId", controller.totalPoint);
  router.get("/knockout-criteria/:phaseId/:departmentId", controller.knockouts);
  router.post("/phase-details", guards.requireScorer, controller.savePhaseDetail);

  router.get("/inactive-departments/:phaseId", controller.inactiveDepartments);
  router.post(
    "/inactive-departments/:phaseId",
    guards.requireSupervisor,
    controller.setInactiveDepartments
  );

  router.get("/failed/:phaseId", controller.failedLog);
  router.get("/departments-without-remediation/:phaseId", controller.pendingRemediation);
  return router;
};

module.exports = createPhasesRouter;
