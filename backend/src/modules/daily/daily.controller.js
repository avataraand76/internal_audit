// backend/src/modules/daily/daily.controller.js
const ApiError = require("../../utils/ApiError");
const handleErrors = require("../../utils/handleErrors");
const { actorCode } = require("../auth/auth.token");

const ok = (res, data = null, message = "") => res.json({ success: true, message, data });

const toId = (value, label) => {
  if (!/^\d+$/.test(String(value ?? ""))) throw ApiError.badRequest(`${label} không hợp lệ.`);
  return Number(value);
};

const kindOf = (req) => {
  if (!["before", "after"].includes(req.params.kind)) {
    throw ApiError.badRequest("Loại ảnh không hợp lệ.");
  }
  return req.params.kind;
};

const createDailyController = (service) => ({
  options: handleErrors(async (req, res) => ok(res, await service.getOptions())),
  saveBonusBands: handleErrors(async (req, res) =>
    ok(res, await service.bonusBands.save(req.body, actorCode(req.user)), "Đã lưu")
  ),
  cancelBonusBands: handleErrors(async (req, res) =>
    ok(res, await service.bonusBands.cancel(req.params.date, actorCode(req.user)), "Đã huỷ lịch")
  ),

  listChecklists: handleErrors(async (req, res) => ok(res, await service.checklists.list())),
  createChecklist: handleErrors(async (req, res) => {
    const id = await service.checklists.create(req.body, actorCode(req.user));
    res.status(201);
    ok(res, { id_checklist: id }, "Đã tạo checklist");
  }),
  updateChecklist: handleErrors(async (req, res) => {
    const versionNo = await service.checklists.update(
      toId(req.params.id, "Mã checklist"), req.body, actorCode(req.user)
    );
    ok(
      res,
      { version_no: versionNo },
      versionNo
        ? `Đã lưu, tạo phiên bản ${versionNo}`
        : "Nội dung không đổi, không tạo phiên bản mới"
    );
  }),
  setChecklistActive: handleErrors(async (req, res) => {
    const isActive = req.body?.is_active;
    await service.checklists.setActive(
      toId(req.params.id, "Mã checklist"), isActive, actorCode(req.user)
    );
    ok(res, null, isActive ? "Đã dùng lại checklist" : "Đã ngưng checklist");
  }),
  listChecklistVersions: handleErrors(async (req, res) =>
    ok(res, await service.checklists.listVersions(toId(req.params.id, "Mã checklist")))
  ),
  saveGroupPoints: handleErrors(async (req, res) =>
    ok(
      res,
      await service.checklists.savePoints(
        toId(req.params.id, "Mã nhóm"), req.body, actorCode(req.user)
      ),
      "Đã lưu"
    )
  ),
  cancelGroupPoints: handleErrors(async (req, res) =>
    ok(
      res,
      await service.checklists.cancelPoints(
        toId(req.params.id, "Mã nhóm"), req.params.date, actorCode(req.user)
      ),
      "Đã huỷ lịch"
    )
  ),

  listUnits: handleErrors(async (req, res) =>
    ok(res, await service.listUnits(req.user, req.query.date))
  ),
  getSheet: handleErrors(async (req, res) =>
    ok(
      res,
      await service.getSheet(req.user, toId(req.params.idBoPhan, "Mã bộ phận"), req.query.date)
    )
  ),
  scoreTableUnits: handleErrors(async (req, res) =>
    ok(res, await service.scoreTable.listUnits(req.user, req.query.month))
  ),
  scoreTable: handleErrors(async (req, res) =>
    ok(
      res,
      await service.scoreTable.getUnit(
        req.user, toId(req.params.idBoPhan, "Mã bộ phận"), req.query.month
      )
    )
  ),
  addViolations: handleErrors(async (req, res) =>
    ok(res, await service.addViolations(req.user, req.body, actorCode(req.user)), "Đã lưu")
  ),
  updateViolation: handleErrors(async (req, res) => {
    await service.updateViolation(
      req.user, toId(req.params.id, "Mã lỗi"), req.body, actorCode(req.user)
    );
    ok(res, null, "Đã lưu");
  }),
  confirm: handleErrors(async (req, res) => {
    await service.confirm(req.user, req.body, actorCode(req.user));
    ok(res, null, "Đã xác nhận chấm xong");
  }),
  unlock: handleErrors(async (req, res) => {
    await service.unlock(req.user, req.body, actorCode(req.user));
    ok(res, null, "Đã mở khoá phiếu");
  }),

  pending: handleErrors(async (req, res) => ok(res, await service.listPending(req.user))),
  deleteViolation: handleErrors(async (req, res) => {
    await service.deleteViolation(
      req.user, toId(req.params.id, "Mã lỗi"), actorCode(req.user)
    );
    ok(res, null, "Đã bỏ lỗi");
  }),

  // Kiểm tra quyền trước khi nhận file
  checkImageRight: handleErrors(async (req, res, next) => {
    await service.assertCanAddImage(req.user, toId(req.params.id, "Mã lỗi"), kindOf(req));
    next();
  }),
  addImages: handleErrors(async (req, res) => {
    await service.addImages(
      req.user, toId(req.params.id, "Mã lỗi"), kindOf(req), req.files, actorCode(req.user)
    );
    ok(res, null, "Đã tải ảnh lên");
  }),
  deleteImage: handleErrors(async (req, res) => {
    await service.deleteImage(req.user, toId(req.params.id, "Mã ảnh"), actorCode(req.user));
    ok(res, null, "Đã xoá ảnh");
  }),
});

module.exports = createDailyController;
