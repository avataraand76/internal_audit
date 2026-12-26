// backend/src/modules/daily/index.js
// Chấm điểm cá nhân NLĐ hằng ngày (BẢNG TEST, chỉ gắn khi KSNB_DEPARTMENT_SOURCE=hts_test).
// options: { requireSupervisor, findRolesFor } từ module auth;
//          drive { upload(buffer, fileName) → fileId, remove(fileId) } từ server.js
const express = require("express");
const multer = require("multer");
const createHiTimeSheet = require("../../database/hiTimeSheet");
const { hiTimeSheet } = require("../../config/env");
const createDailyRepository = require("./daily.repository");
const createDailyAttendance = require("./daily.attendance");
const createDailyService = require("./daily.service");
const createDailyController = require("./daily.controller");
const createCriteriaRepository = require("../criteria/criteria.repository");
const createUserUnits = require("../userUnits");

const { MAX_IMAGES } = createDailyService;
const IMAGE_TYPES = ["image/jpeg", "image/png"];

const receiveImages = (req, res, next) =>
  multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: MAX_IMAGES },
    fileFilter: (_, file, callback) => callback(null, IMAGE_TYPES.includes(file.mimetype)),
  }).array("photos", MAX_IMAGES)(req, res, (error) => {
    if (!error) return next();
    res.status(400).json({
      success: false,
      message: `Ảnh không hợp lệ (tối đa ${MAX_IMAGES} ảnh, mỗi ảnh 10MB).`,
      data: null,
    });
  });

const createDailyRouter = (pool, { requireSupervisor, findRolesFor, drive }) => {
  const controller = createDailyController(
    createDailyService({
      repository: createDailyRepository(pool),
      attendance: createDailyAttendance(createHiTimeSheet(hiTimeSheet)),
      criteriaRepository: createCriteriaRepository(pool),
      userUnits: createUserUnits(pool),
      findRolesFor,
      drive,
    })
  );

  const router = express.Router();
  // Tiêu chí cá nhân: admin / kiểm soát viên
  router.get("/options", controller.options);
  Object.entries({ "category-points": "categoryPoints", "bonus-bands": "bonusBands" }).forEach(
    ([path, rate]) => {
      router.put(`/${path}`, requireSupervisor, controller.saveRate(rate));
      router.delete(`/${path}/:date`, requireSupervisor, controller.cancelRate(rate));
    }
  );
  router.get("/criteria", controller.listCriteria);
  router.post("/criteria", requireSupervisor, controller.createCriterion);
  router.put("/criteria/:id", requireSupervisor, controller.updateCriterion);
  router.get("/criteria/:id/versions", controller.listVersions);
  router.patch("/criteria/:id/active", requireSupervisor, controller.setCriterionActive);

  // Chấm điểm: service kiểm tra phạm vi bộ phận và ngày
  router.get("/units", controller.listUnits);
  router.get("/sheets/:idBoPhan", controller.getSheet);
  router.get("/score-table", controller.scoreTableUnits);
  router.get("/score-table/:idBoPhan", controller.scoreTable);
  router.post("/confirm", controller.confirm);
  router.post("/unlock", controller.unlock);
  router.post("/violations", controller.saveViolation);
  router.get("/violations/pending", controller.pending);
  router.delete("/violations/:id", controller.deleteViolation);
  router.post(
    "/violations/:id/images/:kind",
    controller.checkImageRight,
    receiveImages,
    controller.addImages
  );
  router.delete("/images/:id", controller.deleteImage);
  return router;
};

module.exports = createDailyRouter;
