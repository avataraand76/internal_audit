// frontend/src/components/daily/AreaMap.js
// Sơ đồ một xưởng may trên màn hình rộng, bố cục theo sheet "Kiểm tra hàng ngày" của KSNB: khu vực
// của chuyền là bảng (hàng = khu vực, cột = chuyền), khu vực chung nằm xung quanh. Khu vực có đợt
// chấm trong ngày tô xanh, khu vực không chấm thì mờ, viền nét đứt.
import React from "react";
import { CheckCircleFilled } from "@ant-design/icons";
import { statusOf } from "./UnitList";
import { disabledText, failureText, failuresIn, isLine, lineName } from "./areas";

const TILE =
  "tw-flex tw-flex-col tw-items-center tw-justify-center tw-text-center tw-rounded-lg tw-border tw-border-solid tw-p-2 tw-text-sm tw-leading-snug tw-text-gray-900";
const OFF = "tw-border-gray-300 !tw-border-dashed tw-bg-gray-50 !tw-text-gray-500";
const SESSION = "tw-border-blue-400 tw-bg-blue-50";
const PLAIN = "tw-border-gray-300 tw-bg-white";
const toneOf = (failures, disabled, isSession) => {
  if (disabled) return `${OFF} tw-cursor-not-allowed`;
  if (failures > 0) return "tw-border-red-400 tw-bg-red-50 tw-cursor-pointer hover:tw-shadow-md";
  return `${isSession ? SESSION : PLAIN} tw-cursor-pointer hover:tw-border-blue-500`;
};

// Vị trí khu vực chung: [cột đầu, số cột, hàng đầu, số hàng]; cột tính theo số chuyền n
const PLACES = {
  1: () => [1, 1, 1, 7],
  2: (n) => [2, n + 2, 1, 1],
  4: (n) => [2, n + 1, 4, 1],
  7: (n) => [2, n + 1, 7, 1],
  8: (n) => [n + 3, 1, 7, 1],
  9: (n) => [n + 3, 1, 6, 1],
  10: (n) => [n + 3, 1, 2, 4],
  11: (n) => [n + 4, 1, 1, 1],
  12: (n) => [n + 4, 1, 2, 3],
  13: (n) => [n + 4, 1, 5, 3],
};
const LINE_ROWS = { 3: 3, 5: 5, 6: 6 };

// Cột bên trái, bên phải và các hàng không còn khu vực nào thì thu lại
const gridOf = (areas, n) => {
  const shown = new Set(areas.map((area) => area.no));
  const width = (size, numbers) => (numbers.some((no) => shown.has(no)) ? size : "0px");
  const height = (numbers) =>
    numbers.some((no) => shown.has(no)) ? "minmax(56px, auto)" : "auto";
  return {
    gridTemplateColumns: [
      width("130px", [1]),
      "100px",
      `repeat(${n}, minmax(48px, 1fr))`,
      width("130px", [8, 9, 10]),
      width("130px", [11, 12, 13]),
    ].join(" "),
    gridTemplateRows: [
      height([2, 11]), "auto", height([3]), height([4]), height([5]), height([6, 9]), height([7, 8]),
    ].join(" "),
  };
};

const place = ([column, columns, row, rows]) => ({
  gridColumn: `${column} / span ${columns}`,
  gridRow: `${row} / span ${rows}`,
});

// onArea(area): mở khu vực chung; onUnit(unit, idChecklist): mở phiếu, idChecklist = null là cả phiếu
const AreaMap = ({ areas, units, isToday, onArea, onUnit }) => {
  const lines = units.filter(isLine);
  // Không có chuyền nào (vd chỉ phụ trách bộ phận khác) thì vẫn giữ một cột trống cho đúng khung
  const n = Math.max(1, lines.length);
  return (
    <div className="tw-overflow-x-auto">
      <div
        className="tw-grid tw-gap-1.5"
        style={gridOf(areas, n)}
      >
        {lines.map((unit, i) => (
          <button
            key={unit.id_bo_phan}
            type="button"
            style={place([i + 3, 1, 2, 1])}
            aria-label={`Mở cả phiếu ${unit.ten_bo_phan}, ${statusOf(unit)[1]}`}
            title={`Mở cả phiếu ${unit.ten_bo_phan} (${statusOf(unit)[1]})`}
            className="tw-border-0 tw-bg-transparent tw-cursor-pointer tw-px-0 tw-py-1 tw-text-sm tw-font-semibold tw-text-gray-900 hover:tw-text-blue-600"
            onClick={() => onUnit(unit, null)}
          >
            {lineName(unit)}
            {/* Xanh lá: đã chốt điểm; xanh dương: mới có một bên khoá */}
            {(unit.self_locked || unit.audit_locked) && (
              <CheckCircleFilled
                className={`tw-ml-1 ${unit.confirmed ? "tw-text-green-600" : "tw-text-blue-500"}`}
              />
            )}
          </button>
        ))}
        {areas.map((area) => {
          if (!area.perLine) {
            const disabled = !area.units.length;
            return (
              <button
                key={area.no}
                type="button"
                disabled={disabled}
                style={place(PLACES[area.no](n))}
                className={`${TILE} ${toneOf(area.failures, disabled, area.isSession)}`}
                onClick={() => onArea(area)}
              >
                <span>
                  {area.no}. {area.name}
                </span>
                {disabled && <span className="tw-text-xs">{disabledText(area, isToday)}</span>}
                {area.failures > 0 && (
                  <span className="tw-font-semibold tw-text-red-600">{failureText(area)}</span>
                )}
              </button>
            );
          }
          const row = LINE_ROWS[area.no];
          return (
            <React.Fragment key={area.no}>
              <div
                style={place([2, 1, row, 1])}
                className="tw-flex tw-items-center tw-text-sm tw-font-semibold"
              >
                {area.no}. {area.name}
              </div>
              {lines.map((unit, i) => {
                const failures = failuresIn(unit, area.idChecklist);
                const disabled = failures === null;
                return (
                  <button
                    key={unit.id_bo_phan}
                    type="button"
                    disabled={disabled}
                    style={place([i + 3, 1, row, 1])}
                    aria-label={`${area.name}, ${unit.ten_bo_phan}: ${
                      disabled ? disabledText(area, isToday, true) : `${failures} lỗi`
                    }`}
                    title={disabled ? disabledText(area, isToday, true) : undefined}
                    className={`${TILE} ${toneOf(failures, disabled, area.isSession)}`}
                    onClick={() => onUnit(unit, area.idChecklist)}
                  >
                    {failures > 0 ? (
                      <span className="tw-font-semibold tw-text-red-600">{failures} lỗi</span>
                    ) : (
                      <span className="tw-text-gray-400">{disabled ? "–" : "Chấm"}</span>
                    )}
                  </button>
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
      {areas.some((area) => area.isSession || area.closed) && (
        <div className="tw-flex tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-mt-3 tw-text-sm tw-text-gray-600">
          {[
            [PLAIN, "Chấm hằng ngày"],
            [SESSION, `Đợt chấm ${isToday ? "hôm nay" : "trong ngày"}`],
            [OFF, `Không chấm ${isToday ? "hôm nay" : "ngày này"}`],
          ].map(([tone, label]) => (
            <span key={label} className="tw-inline-flex tw-items-center tw-gap-1.5">
              <span className={`tw-w-4 tw-h-4 tw-rounded tw-border tw-border-solid ${tone}`} />
              {label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export default AreaMap;
