// backend/src/modules/phases/phases.controller.js
// Trả ĐÚNG định dạng của các API cũ cùng đường dẫn (không bọc { success, data }),
// vì trang Quản lý đợt / Chấm điểm hiện có gọi thẳng các API này.
const ApiError = require("../../utils/ApiError");
const handleErrors = require("../../utils/handleErrors");
const { actorCode } = require("../auth/auth.token");

const toId = (value, label) => {
  if (!/^\d+$/.test(String(value ?? ""))) throw ApiError.badRequest(`${label} không hợp lệ.`);
  return Number(value);
};
const optionalPhase = (req) =>
  req.query.phaseId && /^\d+$/.test(req.query.phaseId) ? Number(req.query.phaseId) : null;

const createPhasesController = (service) => ({
  // Luôn trả cho người đang đăng nhập (router không có chốt app.param("userId"))
  checkSupervised: handleErrors(async (req, res) => {
    res.json({ isSupervised: await service.isSupervised(req.user) });
  }),

  createPhase: handleErrors(async (req, res) => {
    const phase = await service.createPhase(req.body, actorCode(req.user));
    res.status(201).json(phase);
  }),

  deletePhase: handleErrors(async (req, res) => {
    const removed = await service.deletePhase(toId(req.params.id, "Mã đợt"));
    if (!removed) throw ApiError.notFound("Không tìm thấy đợt.");
    res.json({ message: "Phase deleted successfully" });
  }),

  userWorkshops: handleErrors(async (req, res) => {
    res.json(await service.userWorkshops(req.user, optionalPhase(req)));
  }),

  allWorkshops: handleErrors(async (req, res) => {
    res.json(await service.allWorkshops(optionalPhase(req)));
  }),

  scorerCategories: handleErrors(async (req, res) => {
    res.json(
      await service.scorerCategories(
        req.user.id_user,
        toId(req.params.departmentId, "Mã bộ phận"),
        optionalPhase(req)
      )
    );
  }),

  supervisedCategories: handleErrors(async (req, res) => {
    res.json(
      await service.supervisedCategories(
        req.user,
        toId(req.params.departmentId, "Mã bộ phận"),
        optionalPhase(req)
      )
    );
  }),

  totalCriteria: handleErrors(async (req, res) => {
    res.json(
      await service.totalCriteria(toId(req.params.departmentId, "Mã bộ phận"), optionalPhase(req))
    );
  }),

  totalPoint: handleErrors(async (req, res) => {
    res.json(
      await service.totalPoint(
        toId(req.params.phaseId, "Mã đợt"),
        toId(req.params.departmentId, "Mã bộ phận"),
        actorCode(req.user)
      )
    );
  }),

  savePhaseDetail: handleErrors(async (req, res) => {
    const { created, ...result } = await service.savePhaseDetail(
      req.body,
      req.user,
      actorCode(req.user)
    );
    res.status(created ? 201 : 200).json(result);
  }),

  knockouts: handleErrors(async (req, res) => {
    res.json(
      await service.knockouts(
        toId(req.params.phaseId, "Mã đợt"),
        toId(req.params.departmentId, "Mã bộ phận")
      )
    );
  }),

  inactiveDepartments: handleErrors(async (req, res) => {
    res.json(await service.inactiveDepartments(toId(req.params.phaseId, "Mã đợt")));
  }),

  setInactiveDepartments: handleErrors(async (req, res) => {
    await service.setInactiveDepartments(
      toId(req.params.phaseId, "Mã đợt"),
      req.body?.inactiveDepartments,
      actorCode(req.user)
    );
    res.json({ message: "Inactive departments updated successfully" });
  }),

  failedLog: handleErrors(async (req, res) => {
    res.json(await service.failedLog(toId(req.params.phaseId, "Mã đợt")));
  }),

  pendingRemediation: handleErrors(async (req, res) => {
    res.json(await service.pendingRemediation(req.user));
  }),
});

module.exports = createPhasesController;
