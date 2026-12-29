// frontend/src/components/daily/schedule.js
// Lịch chấm của checklist. Tên đồng bộ với backend/src/modules/daily/daily.checklist.js
import dayjs from "dayjs";

export const DAILY = "daily";
export const SESSION = "session";
export const SCHEDULE_OPTIONS = [
  { value: DAILY, label: "Hằng ngày" },
  { value: SESSION, label: "Theo đợt" },
];

// "2027-01-05" -> "Thứ ba, 05/01/2027"
export const formatDay = (date) => {
  const text = dayjs(date).format("dddd, DD/MM/YYYY");
  return text.charAt(0).toUpperCase() + text.slice(1);
};
