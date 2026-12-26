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
  // rate: "categoryPoints" | "bonusBands"
  saveRate: (rate) =>
    handleErrors(async (req, res) =>
      ok(res, await service[rate].save(req.body, actorCode(req.user)), "Đã lưu")
    ),
  cancelRate: (rate) =>
    handleErrors(async (req, res) =>
      ok(res, await service[rate].cancel(req.params.date, actorCode(req.user)), "Đã huỷ lịch")
    ),
  listCriteria: handleErrors(async (req, res) => ok(res, await service.listCriteriaWithStale())),
  createCriterion: handleErrors(async (req, res) => {
    const data = await service.createCriterion(req.body, actorCode(req.user));
    res.status(201);
    ok(res, data, "Đã thêm tiêu chí");
  }),
  updateCriterion: handleErrors(async (req, res) => {
    const data = await service.updateCriterion(
      toId(req.params.id, "Mã tiêu chí"), req.body, actorCode(req.user)
    );
    ok(
      res,
      data,
      data.versionCreated
        ? `Đã lưu, tạo phiên bản ${data.criterion.version_no}`
        : "Nội dung không đổi, không tạo phiên bản mới"
    );
  }),
  listVersions: handleErrors(async (req, res) =>
    ok(res, await service.listVersions(toId(req.params.id, "Mã tiêu chí")))
  ),
  setCriterionActive: handleErrors(async (req, res) => {
    const data = await service.setCriterionActive(
      toId(req.params.id, "Mã tiêu chí"), req.body?.is_active, actorCode(req.user)
    );
    ok(res, data, data.is_active ? "Đã dùng lại tiêu chí" : "Đã ngưng tiêu chí");
  }),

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
  saveViolation: handleErrors(async (req, res) =>
    ok(res, await service.saveViolation(req.user, req.body, actorCode(req.user)), "Đã lưu")
  ),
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
