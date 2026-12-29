// backend/src/modules/integration/integration.rejection.js
// NLĐ không đồng ý điểm trên Tiện ích nội bộ: báo cho tổ trưởng của bộ phận đã chấm và KSNB.
const moment = require("moment");

const createRejectionNotifier = ({ notifications, userUnits }) =>
  // item: điểm bị từ chối như trong integration.service (sheet, ma_nv, ten_nv, score); reason: lý do
  async ({ sheet, ma_nv: maNv, ten_nv: tenNv, score }, reason) => {
    const [leaders, managers] = await Promise.all([
      userUnits.findLeadersOf(sheet.id_phong_ban, sheet.id_bo_phan),
      notifications.findManagers(),
    ]);
    // Tổ trưởng không đồng ý điểm của chính mình thì không tự nhận thông báo
    const recipients = [...leaders, ...managers].filter(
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
