// backend/src/modules/permissions/permissions.controller.js
const handleErrors = require("../../utils/handleErrors");

const ok = (res, data = null, message = "") =>
  res.json({ success: true, message, data });

const createPermissionsController = (service) => ({
  listUsers: handleErrors(async (req, res) => {
    ok(res, await service.listUsers());
  }),

  getOptions: handleErrors(async (req, res) => {
    ok(res, await service.getOptions());
  }),

  searchEmployees: handleErrors(async (req, res) => {
    ok(res, await service.searchEmployees(req.query.q));
  }),

  saveUser: handleErrors(async (req, res) => {
    await service.saveUser(
      req.user,
      req.params.userType,
      req.params.maNv,
      req.body
    );
    ok(res, null, "Đã lưu phân quyền");
  }),

  coverage: handleErrors(async (req, res) => {
    ok(res, await service.coverage());
  }),

  revokeUser: handleErrors(async (req, res) => {
    await service.revokeUser(req.user, req.params.userType, req.params.maNv);
    ok(res, null, "Đã thu hồi quyền");
  }),
});

module.exports = createPermissionsController;
