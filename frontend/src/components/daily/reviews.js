// frontend/src/components/daily/reviews.js
// Xem xét lại khi NLĐ không đồng ý điểm (backend: daily.review.js). sheet.reviews: các lượt chưa xong.
const criterionId = (id) => `tieu-chi-${id}`;
const reviewId = (maNv) => `xem-xet-${maNv}`;
export const anchors = { criterion: criterionId, review: reviewId };

// Cuộn tới một thẻ và nháy viền cam để nhận ra
const show = (element) => {
  if (!element) return false;
  element.scrollIntoView({ block: "center", behavior: "smooth" });
  element.animate?.(
    [{ boxShadow: "0 0 0 4px #fa8c16" }, { boxShadow: "0 0 0 4px transparent" }],
    { duration: 700, iterations: 3 }
  );
  return true;
};
export const showCriterion = (id) => show(document.getElementById(criterionId(id)));
// Tới câu đầu tiên làm người này bị trừ điểm; không còn câu nào thì tới khung xem xét
export const showReview = (review) => {
  if (!review.criteria.some(showCriterion)) show(document.getElementById(reviewId(review.ma_nv)));
};

// KSNB xem xét cho tổ trưởng bị trừ vì KSNB chấm Không: đổi được các câu đó thành Có
export const answersInReview = (sheet) =>
  new Set(
    sheet.side === "audit"
      ? sheet.reviews
          .filter((review) => review.can_edit)
          .flatMap(
            (review) => sheet.workers.find((w) => w.ma_nv === review.ma_nv)?.audit_failed || []
          )
      : []
  );
