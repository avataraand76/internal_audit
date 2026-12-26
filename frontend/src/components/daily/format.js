// frontend/src/components/daily/format.js
// 7.5 -> "7,5"
export const formatPoints = (value) => String(value).replace(".", ",");

// 8000 -> "8.000đ"
export const formatMoney = (value) => `${Number(value).toLocaleString("vi-VN")}đ`;

// Các mức thưởng (đã sắp điểm giảm dần) -> "Từ 8 điểm: 8.000đ · Từ 5 điểm: 6.000đ · Dưới 5 điểm: không thưởng"
export const describeBands = (bands) => {
  const sorted = [...bands].sort((a, b) => b.min_score - a.min_score);
  const lowest = sorted[sorted.length - 1];
  return [
    ...sorted.map((band) => `Từ ${formatPoints(band.min_score)} điểm: ${formatMoney(band.amount)}`),
    ...(lowest?.min_score > 0 ? [`Dưới ${formatPoints(lowest.min_score)} điểm: không thưởng`] : []),
  ].join(" · ");
};

// Bỏ dấu, chữ thường: để tìm kiếm
export const normalize = (text) =>
  (text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
