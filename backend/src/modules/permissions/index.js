// backend/src/modules/permissions/index.js
// Khai báo phân quyền KSNB. Nơi gắn router phải chặn bằng auth.requireAdmin.
const express = require("express");
const createPermissionsRepository = require("./permissions.repository");
const createPermissionsService = require("./permissions.service");
const createPermissionsController = require("./permissions.controller");

// options.testMode: phạm vi khắc phục theo phòng ban/bộ phận trên bảng test (giai đoạn 4)
const createPermissionsRouter = (pool, { testMode = false } = {}) => {
  const serviceOptions = { testMode };
  if (testMode) {
    const createUserUnits = require("../userUnits");
    const createCriteriaRepository = require("../criteria/criteria.repository");
    const createDailyRepository = require("../daily/daily.repository");
    const { toUnitTree } = require("../criteria/criteria.service");
    const criteriaRepository = createCriteriaRepository(pool);
    serviceOptions.userUnits = createUserUnits(pool);
    serviceOptions.loadUnits = async () => toUnitTree(await criteriaRepository.findUnits());
    serviceOptions.criteriaRepository = criteriaRepository;
    serviceOptions.dailyRepository = createDailyRepository(pool);
  }
  const controller = createPermissionsController(
    createPermissionsService(createPermissionsRepository(pool), serviceOptions)
  );

  const router = express.Router();
  router.get("/users", controller.listUsers);
  router.put("/users/:userType/:maNv", controller.saveUser);
  router.delete("/users/:userType/:maNv", controller.revokeUser);
  router.put("/units/:userType/:maNv", controller.saveUnit);
  router.delete("/units/:userType/:maNv", controller.deleteUnit);
  router.get("/coverage", controller.coverage);
  router.get("/options", controller.getOptions);
  router.get("/employees", controller.searchEmployees);
  return router;
};

module.exports = createPermissionsRouter;
