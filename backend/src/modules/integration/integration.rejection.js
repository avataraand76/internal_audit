// backend/src/modules/integration/integration.rejection.js
// NLĐ không đồng ý điểm trên Tiện ích nội bộ: báo cho bên phải xem xét lại (sidesFor ở
// daily.review.js). Hiện là người phụ trách bộ phận đã chấm; KSNB và admin chỉ nhận khi chính người phụ trách,
// tổ trưởng, quản lý không đồng ý điểm của mình.
const moment = require("moment");
const { SELF, AUDIT } = require("../daily/daily.answers");
const { sidesFor } = require("../daily/daily.review");

const createRejectionNotifier = ({ notifications, userUnits }) =>
  // item: điểm bị từ chối như trong integration.service (sheet, ma_nv, ten_nv, role, score); reason: lý do
  async ({ sheet, ma_nv: maNv, ten_nv: tenNv, role, score }, reason) => {
    const leaders = await userUnits.findLeadersOf(sheet.id_phong_ban, sheet.id_bo_phan);
    const sides = sidesFor({ ma_nv: maNv, role }, leaders);
    // Không tự nhận thông báo về điểm của chính mình
    const recipients = [
      ...(sides.includes(SELF) ? leaders : []),
      ...(sides.includes(AUDIT) ? await notifications.findManagers() : []),
    ].filter(
      (user) => !(user.user_type === "VLH" && user.ma_nv === maNv)
    );
    await notifications.notify(
      recipients,
      {
        title: `Không đồng ý điểm ngày ${moment(sheet.score_date, "YYYY-MM-DD").format("DD/MM")}`,
        body: `${maNv} - ${tenNv} (${sheet.ten_bo_phan}), ${String(score).replace(".", ",")} điểm. Lý do: ${reason}`,
        url: `/daily-score?date=${sheet.score_date}&bp=${sheet.id_bo_phan}&xl=${maNv}`,
      },
      maNv
    );
  };

module.exports = createRejectionNotifier;
