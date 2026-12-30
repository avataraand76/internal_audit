// backend/src/modules/daily/daily.review.js
// Xem xét lại khi NLĐ không đồng ý điểm (gửi từ Tiện ích nội bộ):
// - Mỗi người từ chối là một lượt riêng, là phản hồi mới nhất của họ ở phiếu đó.
// - Trong lúc xem xét, bên chưa chốt sửa, bỏ được lỗi của đúng người đó dù phiếu đã khoá.
// - Mỗi bên được chấm (SCORE_SIDES ở daily.answers.js, tạm thời chỉ có người phụ trách) chốt riêng, bên nào
//   trước cũng được. Đủ các bên thì báo sang Tiện ích. Tổ trưởng, quản lý hoặc chính người phụ trách từ chối thì chỉ cần kiểm soát viên chốt.
const ApiError = require("../../utils/ApiError");
const { AUDIT, AUDIT_DEDUCTS_LEADERS, SCORE_SIDES, sideOf } = require("./daily.answers");
const { isFinal, SIDES } = require("./daily.locks");
const { isLeader } = require("./daily.roles");

// v: lỗi kèm phản hồi đang xem xét của người bị ghi (daily.repository.js). Bên này còn sửa được không
const isReviewing = (v, access) =>
  Boolean(v.id_review) && !v.reviewed_at && !v[`${sideOf(access)}_reviewed_at`];

// Các bên phải chốt, tuỳ người từ chối; cũng là các bên nhận thông báo (integration.rejection.js).
// worker: { ma_nv, role }; leaders: người phụ trách bộ phận
const sidesFor = (worker, leaders) =>
  isLeader(worker.role) ||
  leaders.some((user) => user.user_type === "VLH" && user.ma_nv === worker.ma_nv)
    ? [AUDIT]
    : SCORE_SIDES;

// client: { sendReviewed({ date, ma_nv }) } báo sang Tiện ích, lỗi thì throw
const createReviews = ({ repository, userUnits, client, accessOf, assertCanSee, canScoreWorker }) => {
  // Kiểm soát viên chốt được cả khi chỉ xem (SCORE_SIDES), nếu không thì tổ trưởng từ chối không ai chốt
  const canReview = (access, user, worker) => access.isManager || canScoreWorker(access, user, worker);

  // Các lượt chưa hoàn tất của một phiếu, để hiện trên phiếu; hoàn tất rồi thì không hiện nữa, kể cả khi chưa
  // báo được sang Tiện ích. workers: NLĐ của phiếu kèm audit_failed
  const list = async (sheet, workers, violations, access, user) => {
    const rows = await repository.findReviews(repository.db, sheet.id_sheet);
    if (!rows.length) return [];
    const leaders = await userUnits.findLeadersOf(sheet.id_phong_ban, sheet.id_bo_phan);
    const side = sideOf(access);
    return rows.flatMap((row) => {
      const worker = workers.find((w) => w.ma_nv === row.ma_nv);
      if (!worker || row.reviewed_at) return [];
      const sides = sidesFor(worker, leaders);
      const isMyTurn =
        sides.includes(side) && !row[`${side}_reviewed_at`] &&
        canReview(access, user, worker);
      return [
        {
          ma_nv: row.ma_nv,
          ten_nv: worker.ten_nv,
          reason: row.reason,
          at: row.at,
          sides,
          done: Object.fromEntries(SIDES.map((s) => [s, Boolean(row[`${s}_reviewed_at`])])),
          // Tiêu chí đang làm người này bị trừ điểm
          criteria: [
            ...violations.filter((v) => v.ma_nv === row.ma_nv).map((v) => v.id_daily_criteria),
            ...(worker.audit_failed || []),
          ],
          can_edit: isMyTurn,
          can_close: isMyTurn && isFinal(sheet),
        },
      ];
    });
  };

  // → true nếu Tiện ích đã nhận
  const send = async (review, date) => {
    try {
      await client.sendReviewed({ date, ma_nv: review.ma_nv });
    } catch (error) {
      console.error("Lỗi báo kết quả xem xét sang Tiện ích:", error.message);
      await repository.markReviewSent(review.id_response, error.message.slice(0, 500));
      return false;
    }
    await repository.markReviewSent(review.id_response, null);
    return true;
  };

  // Chốt phần của bên đang bấm, hoặc báo lại sang Tiện ích nếu hai bên đã chốt mà gửi lỗi
  // → { is_done: đủ các bên, is_sent: Tiện ích đã nhận }
  const close = async (user, { date, idBoPhan, maNv }, actor) => {
    const access = await accessOf(user);
    const sheet = await repository.findSheet(repository.db, date, idBoPhan);
    if (!sheet) throw ApiError.notFound("Không tìm thấy phiếu này.");
    assertCanSee(access, sheet.id_phong_ban, idBoPhan);
    const side = sideOf(access);
    const leaders = await userUnits.findLeadersOf(sheet.id_phong_ban, idBoPhan);

    const review = await repository.inTransaction(async (conn) => {
      await repository.lockSheet(conn, sheet.id_sheet);
      const current = await repository.findSheet(conn, date, idBoPhan);
      if (!isFinal(current)) {
        throw ApiError.conflict("Phiếu đang mở khoá. Phiếu phải được khoá lại thì mới hoàn tất xem xét được.");
      }
      const row = (await repository.findReviews(conn, sheet.id_sheet)).find((r) => r.ma_nv === maNv);
      if (!row) throw ApiError.conflict("Lượt xem xét này đã xong. Vui lòng tải lại trang.");
      if (row.reviewed_at) return { ...row, is_done: true };

      const worker = (await repository.findSheetWorkers(conn, sheet.id_sheet)).find(
        (w) => w.ma_nv === maNv
      );
      const sides = worker ? sidesFor(worker, leaders) : SCORE_SIDES;
      if (!sides.includes(side) || !worker || !canReview(access, user, worker)) {
        throw ApiError.forbidden(
          `Lượt xem xét này do ${sides.includes(AUDIT) ? "kiểm soát viên" : "tổ trưởng"} hoàn tất.`
        );
      }
      if (row[`${side}_reviewed_at`]) throw ApiError.conflict("Bạn đã hoàn tất phần này rồi.");
      const isDone = sides.every((s) => s === side || row[`${s}_reviewed_at`]);
      await repository.closeReview(conn, row.id_response, side, isDone, actor);
      return { ...row, is_done: isDone };
    });
    return { is_done: review.is_done, is_sent: review.is_done && (await send(review, date)) };
  };

  // Kiểm soát viên đổi câu trả lời Không thành Có khi đang xem xét cho tổ trưởng bị trừ vì câu đó
  const canChangeAnswer = async (conn, sheet, access, answers) => {
    if (!AUDIT_DEDUCTS_LEADERS || !access.isManager || !answers.every((a) => a.isYes)) return false;
    const [rows, workers] = await Promise.all([
      repository.findReviews(conn, sheet.id_sheet),
      repository.findSheetWorkers(conn, sheet.id_sheet),
    ]);
    return rows.some(
      (row) =>
        !row.reviewed_at &&
        !row[`${AUDIT}_reviewed_at`] &&
        workers.some((w) => w.ma_nv === row.ma_nv && w.role === "to_truong")
    );
  };

  return { list, close, canChangeAnswer };
};

module.exports = { createReviews, isReviewing, sidesFor };
