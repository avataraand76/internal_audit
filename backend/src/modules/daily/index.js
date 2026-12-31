// backend/src/modules/daily/index.js
// Chấm điểm cá nhân NLĐ hằng ngày.
// options: { requireSupervisor, findRolesFor } từ module auth;
//          drive { upload(buffer, fileName) → fileId, remove(fileId) } từ server.js
const express = require("express");
const multer = require("multer");
const createHiTimeSheet = require("../../database/hiTimeSheet");
const { hiTimeSheet, tienIch } = require("../../config/env");
const createTienIchClient = require("../integration/integration.client");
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
      reviewClient: createTienIchClient(tienIch),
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
  // Người thuộc nhóm áp dụng đang sửa: { phong_ban_ids, bo_phan_ids, roles }. Chỉ đọc
  router.post("/audience-preview", requireSupervisor, controller.previewAudience);
  router.patch("/groups/:id/active", requireSupervisor, controller.setGroupActive);
  router.put("/groups/:id/points", requireSupervisor, controller.saveGroupPoints);
  router.delete("/groups/:id/points/:date", requireSupervisor, controller.cancelGroupPoints);

  // Chấm điểm: service kiểm tra phạm vi bộ phận và ngày
  router.get("/units", controller.listUnits);
  router.get("/sheets/:idBoPhan", controller.getSheet);
  router.get("/sheets/:idBoPhan/others", controller.listOthers);
  // Ngày chấm của checklist theo đợt: service kiểm tra quyền (kiểm soát viên, admin)
  router.get("/days", controller.listDays);
  router.post("/days", controller.openDays);
  router.delete("/days/:date/:idChecklist", controller.cancelDays);
  router.get("/score-table", controller.scoreTableUnits);
  router.get("/score-table/:idBoPhan", controller.scoreTable);
  router.put("/answers", controller.saveAnswers);
  router.post("/confirm", controller.confirm);
  router.post("/unlock", controller.unlock);
  // Chốt xem xét lại cho một NLĐ không đồng ý điểm: { id_bo_phan, date, ma_nv }
  router.post("/reviews/close", controller.closeReview);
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
