// backend/src/modules/criteria/criteria.controller.js
const ApiError = require("../../utils/ApiError");
const handleErrors = require("../../utils/handleErrors");
const { actorCode } = require("../auth/auth.token");

const ok = (res, data = null, message = "") =>
  res.json({ success: true, message, data });

const idParam = (req) => {
  if (!/^\d+$/.test(req.params.id)) {
    throw ApiError.badRequest("Mã tiêu chí không hợp lệ.");
  }
  return Number(req.params.id);
};

const createCriteriaController = (service) => ({
  getUnits: handleErrors(async (req, res) => ok(res, await service.getUnits())),

  getCategories: handleErrors(async (req, res) =>
    ok(res, await service.getCategories())
  ),

  list: handleErrors(async (req, res) => ok(res, await service.listCriteria())),

  get: handleErrors(async (req, res) =>
    ok(res, await service.getCriteria(idParam(req)))
  ),

  versions: handleErrors(async (req, res) =>
    ok(res, await service.listVersions(idParam(req)))
  ),

  create: handleErrors(async (req, res) => {
    const criteria = await service.createCriteria(req.body, actorCode(req.user));
    res.status(201);
    ok(res, criteria, "Đã thêm tiêu chí");
  }),

  update: handleErrors(async (req, res) => {
    const result = await service.updateCriteria(
      idParam(req),
      req.body,
      actorCode(req.user)
    );
    ok(
      res,
      result,
      result.versionCreated
        ? `Đã lưu phiên bản ${result.criteria.version_no}`
        : "Không có thay đổi"
    );
  }),

  setActive: handleErrors(async (req, res) => {
    const criteria = await service.setActive(
      idParam(req),
      req.body?.is_active,
      actorCode(req.user)
    );
    ok(res, criteria, criteria.is_active ? "Đã dùng lại tiêu chí" : "Đã ngưng tiêu chí");
  }),
});

module.exports = createCriteriaController;
