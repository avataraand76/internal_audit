// backend/src/modules/auth/index.js
const createAuthRepository = require("./auth.repository");
const createAuthService = require("./auth.service");
const createAuthController = require("./auth.controller");
const createAuthRoutes = require("./auth.routes");
const createAccess = require("./auth.access");
const { createAuthenticate, requireOwnUserId } = require("./auth.middleware");

// options.htsMode: phạm vi khắc phục theo phòng ban/bộ phận (cấu trúc mới, giai đoạn 4)
const createAuth = (pool, options = {}) => {
  const repository = createAuthRepository(pool, options);
  return {
    router: createAuthRoutes(
      createAuthController(createAuthService(repository))
    ),
    authenticate: createAuthenticate(repository),
    requireOwnUserId,
    findRolesFor: repository.findRolesFor,
    ...createAccess(repository),
  };
};

module.exports = createAuth;
