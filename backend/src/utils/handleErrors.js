// backend/src/utils/handleErrors.js
// Bọc handler async: ApiError trả đúng mã và thông báo, lỗi khác chỉ ghi log ở
// server để không lộ câu SQL hay đường dẫn file.
const ApiError = require("./ApiError");

const handleErrors = (handler) => async (req, res, next) => {
  try {
    await handler(req, res, next);
  } catch (error) {
    const isKnown = error instanceof ApiError;
    if (!isKnown) console.error(`Error in ${req.method} ${req.path}:`, error);
    res.status(isKnown ? error.status : 500).json({
      success: false,
      message: isKnown ? error.message : "Lỗi máy chủ. Vui lòng thử lại sau.",
      data: null,
    });
  }
};

module.exports = handleErrors;
