// backend/src/modules/daily/daily.common.js
// Hàm nhỏ dùng chung trong module chấm điểm hằng ngày (không SQL).
const moment = require("moment");
const ApiError = require("../../utils/ApiError");
const { MAX_SCORE } = require("./daily.score");

const today = () => moment().format("YYYY-MM-DD");
const text = (value) => (typeof value === "string" ? value.trim() : "");
const isDate = (value) =>
  typeof value === "string" && moment(value, "YYYY-MM-DD", true).isValid();

const isPoints = (value) =>
  typeof value === "number" &&
  value >= 0 &&
  value <= MAX_SCORE &&
  Number.isInteger(value * 2);
const POINTS_RULE = `từ 0 đến ${MAX_SCORE}, chẵn hoặc lẻ 0,5`;

// Ngày áp dụng mức mới. Sớm nhất là ngày mai: hôm nay có thể đã có bộ phận chấm xong theo mức cũ
const parseEffectiveFrom = (value) => {
  if (!isDate(value)) throw ApiError.badRequest("Ngày áp dụng không hợp lệ.");
  if (value <= today()) {
    throw ApiError.badRequest("Ngày áp dụng phải từ ngày mai trở đi.");
  }
  return value;
};

module.exports = { today, text, isDate, isPoints, POINTS_RULE, parseEffectiveFrom };
