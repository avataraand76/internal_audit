// backend/src/modules/integration/integration.client.js
// KSNB gọi sang Tiện ích nội bộ.
const axios = require("axios");

const TIMEOUT = 10000;

// config: { apiUrl, apiKey }
const createTienIchClient = ({ apiUrl, apiKey }) => {
  // Đã xem xét xong điểm của một NLĐ: Tiện ích lấy lại điểm ngày đó. Lỗi thì throw, gửi lại không sao
  const sendReviewed = async ({ date, ma_nv }) => {
    if (!apiUrl || !apiKey) {
      throw new Error("Chưa đặt TIEN_ICH_API_URL, TRAT_TU_INTEGRATION_KEY trong .env");
    }
    let response;
    try {
      response = await axios.post(
        `${apiUrl}/api/integration/daily-scores/reviewed`,
        { date, ma_nv },
        {
          headers: { "x-api-key": apiKey },
          timeout: TIMEOUT,
          // Người dùng đang chờ: không tự thử lại, đã có nút gửi lại
          "axios-retry": { retries: 0 },
        }
      );
    } catch (error) {
      // Không đưa nguyên lỗi axios ra ngoài vì có kèm khoá trong header
      const status = error.response?.status;
      throw new Error(
        status
          ? `Tiện ích trả lỗi ${status}: ${error.response.data?.message || "không rõ lý do"}`
          : `Không kết nối được Tiện ích (${error.code || "lỗi mạng"})`
      );
    }
    if (response.data?.success === false) {
      throw new Error(`Tiện ích từ chối: ${response.data.message || "không rõ lý do"}`);
    }
  };

  return { sendReviewed };
};

module.exports = createTienIchClient;
