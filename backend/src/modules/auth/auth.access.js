// backend/src/modules/auth/auth.access.js
// Chốt quyền theo vai trò KSNB, khớp với những gì giao diện cho phép:
//   admin      : làm được mọi việc; là vai trò duy nhất được xoá đợt chấm điểm
//   supervisor : quản lý đợt, cấu hình tiêu chí; chấm điểm trong hạng mục được giao
//   supervised : khắc phục lỗi của bộ phận thuộc xưởng/phòng mình phụ trách
// Quyền đọc lại từ DB ở mỗi lần gọi, nên thu hồi là có hiệu lực ngay.
const ApiError = require("../../utils/ApiError");
const handleErrors = require("../../utils/handleErrors");

const ROLE = { ADMIN: 1, SUPERVISOR: 2, SUPERVISED: 3 };

// Chỉ nhận số hoặc chuỗi số: object/mảng sẽ bị mysql2 bung thành SQL khác.
const isId = (value) =>
  (typeof value === "number" || typeof value === "string") &&
  /^\d+$/.test(String(value));

const createAccess = (repository) => {
  // check(req) trả về true nếu được phép
  const guard = (check) =>
    handleErrors(async (req, res, next) => {
      if (!(await check(req))) {
        throw ApiError.forbidden("Bạn không có quyền thực hiện thao tác này.");
      }
      next();
    });

  const assertTarget = (target) => {
    if (![target.phaseId, target.departmentId, target.criterionId].every(isId)) {
      throw ApiError.badRequest("Thiếu hoặc sai mã đợt, bộ phận, tiêu chí.");
    }
  };

  // user = req.user { id_user, ma_nv, user_type }
  const canScore = async (user, target) => {
    assertTarget(target);
    const roles = await repository.findRolesFor(user);
    if (roles.includes(ROLE.ADMIN)) return true;
    return (
      roles.includes(ROLE.SUPERVISOR) &&
      repository.supervisesCriterion(user.id_user, target.criterionId)
    );
  };

  const canRemediate = async (user, target) => {
    assertTarget(target);
    const roles = await repository.findRolesFor(user);
    if (roles.includes(ROLE.ADMIN)) return true;
    return (
      roles.includes(ROLE.SUPERVISED) &&
      repository.belongsToDepartment(user, target.departmentId, target.phaseId)
    );
  };

  return {
    requireAdmin: guard(async (req) =>
      (await repository.findRolesFor(req.user)).includes(ROLE.ADMIN)
    ),

    requireSupervisor: guard(async (req) => {
      const roles = await repository.findRolesFor(req.user);
      if (roles.includes(ROLE.ADMIN)) return true;
      return (
        roles.includes(ROLE.SUPERVISOR) &&
        repository.supervisesAnyCategory(req.user.id_user)
      );
    }),

    // getTarget(req) → { phaseId, departmentId, criterionId }
    requireScorer: (getTarget) =>
      guard((req) => canScore(req.user, getTarget(req))),

    requireRemediator: (getTarget) =>
      guard((req) => canRemediate(req.user, getTarget(req))),

    // Ảnh khắc phục thuộc về bộ phận, ảnh vi phạm thuộc về người chấm
    requireImageOwner: (getTarget) =>
      guard((req) => {
        const target = getTarget(req);
        return target.isRemediation
          ? canRemediate(req.user, target)
          : canScore(req.user, target);
      }),
  };
};

module.exports = createAccess;
module.exports.ROLE = ROLE;
