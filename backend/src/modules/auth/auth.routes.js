// backend/src/modules/auth/auth.routes.js
const express = require("express");

const createAuthRoutes = (controller) => {
  const router = express.Router();
  router.post("/login", controller.login);
  return router;
};

module.exports = createAuthRoutes;
