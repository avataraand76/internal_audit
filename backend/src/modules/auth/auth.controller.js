// backend/src/modules/auth/auth.controller.js
const handleErrors = require("../../utils/handleErrors");

const createAuthController = (service) => ({
  login: handleErrors(async (req, res) => {
    const { username, password } = req.body || {};
    const data = await service.login(username, password);
    res.json({ success: true, message: "Đăng nhập thành công", data });
  }),
});

module.exports = createAuthController;
