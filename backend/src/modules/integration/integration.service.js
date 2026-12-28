// backend/src/modules/integration/integration.service.js
// Điểm và tiền thưởng chấm hằng ngày cho hệ thống khác. CHỈ trả phiếu đã xác nhận, tính bằng cùng
// hàm với bảng điểm tháng nên hai nơi luôn ra một số.
// NLĐ xem điểm rồi đồng ý, hoặc không đồng ý kèm lý do; KSNB chỉ lưu lại, không tự đổi điểm.
const moment = require("moment");
const ApiError = require("../../utils/ApiError");
const { MAX_SCORE, scoreSheets } = require("../daily/daily.score");

const MAX_DAYS = 31;
const MAX_REASON = 1000;

const parseDay = (value, message) => {
  const day = moment(typeof value === "string" ? value : null, "YYYY-MM-DD", true);
  if (!day.isValid()) throw ApiError.badRequest(message);
  return day;
};

const parseMaNv = (value) => {
  if (typeof value !== "string" || !/^\w{1,20}$/.test(value.trim())) {
    throw ApiError.badRequest("ma_nv không hợp lệ.");
  }
  return value.trim();
};

const toItem = ({ sheet, ma_nv, ten_nv, score, bonus, leave, deductions, response }) => ({
  date: sheet.score_date,
  ma_nv,
  ten_nv,
  id_bo_phan: sheet.id_bo_phan,
  ten_bo_phan: sheet.ten_bo_phan,
  score,
  bonus,
  leave,
  deductions,
  response,
});

const createIntegrationService = (repository) => {
  // Điểm trong các phiếu đã xác nhận, kèm response = phản hồi mới nhất của NLĐ (null = chưa có).
  // maNv bỏ trống = mọi NLĐ
  const loadScores = async (from, to, maNv) => {
    const sheets = await repository.findConfirmedSheets(from, to, { maNv });
    const ids = sheets.map((sheet) => sheet.id_sheet);
    const [workers, failures, responses] = await Promise.all([
      repository.findWorkersOfSheets(ids),
      repository.findFailures(ids),
      repository.findResponses(ids),
    ]);
    const responseOf = new Map(
      responses.map(({ id_sheet, ma_nv, agreed, reason, at }) => [
        `${id_sheet}|${ma_nv}`,
        { agreed: Number(agreed) === 1, reason, at },
      ])
    );
    return scoreSheets(
      sheets,
      maNv ? workers.filter((worker) => worker.ma_nv === maNv) : workers,
      failures
    ).map((row) => ({
      ...row,
      response: responseOf.get(`${row.sheet.id_sheet}|${row.ma_nv}`) || null,
    }));
  };

  // query: { date } hoặc { from, to }, thêm ma_nv nếu chỉ lấy một người
  const listDailyScores = async ({ date, from = date, to = date, ma_nv: rawMaNv }) => {
    const message = "Cần date, hoặc from và to, dạng YYYY-MM-DD.";
    const [first, last] = [parseDay(from, message), parseDay(to, message)];
    if (last.isBefore(first)) throw ApiError.badRequest("to phải từ ngày from trở đi.");
    if (last.diff(first, "days") >= MAX_DAYS) {
      throw ApiError.badRequest(`Mỗi lần lấy tối đa ${MAX_DAYS} ngày.`);
    }
    // Gửi ma_nv rỗng là lỗi bên gọi, không được hiểu thành "lấy mọi người"
    const maNv = rawMaNv === undefined ? null : parseMaNv(rawMaNv);
    return {
      from,
      to,
      max_score: MAX_SCORE,
      items: (await loadScores(from, to, maNv))
        .map(toItem)
        .sort((a, b) => a.date.localeCompare(b.date) || a.ma_nv.localeCompare(b.ma_nv)),
    };
  };

  // body: { date, ma_nv, agreed, reason }. Gửi lại được, lần sau thay lần trước.
  const respond = async (body) => {
    const { date, ma_nv: rawMaNv, agreed, reason: rawReason } = body || {};
    parseDay(date, "Cần date dạng YYYY-MM-DD.");
    const maNv = parseMaNv(rawMaNv);
    if (typeof agreed !== "boolean") throw ApiError.badRequest("agreed phải là true hoặc false.");
    const reason = typeof rawReason === "string" ? rawReason.trim() : "";
    if (!agreed && !reason) throw ApiError.badRequest("Vui lòng nhập nội dung không đồng ý.");
    if (reason.length > MAX_REASON) {
      throw ApiError.badRequest(`Nội dung không đồng ý tối đa ${MAX_REASON} ký tự.`);
    }

    const [row] = await loadScores(date, date, maNv);
    if (!row) throw ApiError.notFound("Ngày này chưa có điểm được xác nhận.");
    if (row.leave) throw ApiError.badRequest("Ngày này nghỉ nên không có điểm để phản hồi.");
    const { score, bonus } = row;
    const saved = await repository.insertResponse(row.sheet, {
      maNv, score, bonus, agreed, reason: agreed ? null : reason,
    });
    if (!saved) throw ApiError.conflict("Điểm vừa được KSNB thay đổi. Vui lòng xem lại điểm.");
    return toItem((await loadScores(date, date, maNv))[0] || row);
  };

  return { listDailyScores, respond };
};

module.exports = createIntegrationService;
