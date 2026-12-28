// backend/src/modules/daily/index.js
// Chấm điểm cá nhân NLĐ hằng ngày.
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
  // Checklist, điểm trừ của nhóm, mức thưởng: admin / kiểm soát viên
  router.get("/options", controller.options);
  router.put("/bonus-bands", requireSupervisor, controller.saveBonusBands);
  router.delete("/bonus-bands/:date", requireSupervisor, controller.cancelBonusBands);
  router.get("/checklists", controller.listChecklists);
  router.post("/checklists", requireSupervisor, controller.createChecklist);
  router.put("/checklists/:id", requireSupervisor, controller.updateChecklist);
  router.patch("/checklists/:id/active", requireSupervisor, controller.setChecklistActive);
  router.get("/checklists/:id/versions", controller.listChecklistVersions);
  router.put("/groups/:id/points", requireSupervisor, controller.saveGroupPoints);
  router.delete("/groups/:id/points/:date", requireSupervisor, controller.cancelGroupPoints);

  // Chấm điểm: service kiểm tra phạm vi bộ phận và ngày
  router.get("/units", controller.listUnits);
  router.get("/sheets/:idBoPhan", controller.getSheet);
  router.get("/score-table", controller.scoreTableUnits);
  router.get("/score-table/:idBoPhan", controller.scoreTable);
  router.post("/confirm", controller.confirm);
  router.post("/unlock", controller.unlock);
  router.post("/violations", controller.addViolations);
  router.put("/violations/:id", controller.updateViolation);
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
