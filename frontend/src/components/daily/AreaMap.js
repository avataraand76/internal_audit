// frontend/src/components/daily/AreaMap.js
// Sơ đồ một xưởng may trên màn hình rộng, bố cục theo sheet "Kiểm tra hàng ngày" của KSNB: khu vực
// của chuyền là bảng (hàng = khu vực, cột = chuyền), khu vực chung nằm xung quanh.
import React from "react";
import { CheckCircleFilled } from "@ant-design/icons";
import { failureText, failuresIn, isLine, lineName } from "./areas";

const TILE =
  "tw-flex tw-flex-col tw-items-center tw-justify-center tw-text-center tw-rounded-lg tw-border tw-border-solid tw-p-2 tw-text-sm tw-leading-snug tw-text-gray-900";
const toneOf = (failures, disabled) => {
  if (disabled) return "tw-border-gray-200 tw-bg-gray-50 !tw-text-gray-400 tw-cursor-not-allowed";
  return failures > 0
    ? "tw-border-red-400 tw-bg-red-50 tw-cursor-pointer hover:tw-shadow-md"
    : "tw-border-gray-300 tw-bg-white tw-cursor-pointer hover:tw-border-blue-500";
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

const place = ([column, columns, row, rows]) => ({
  gridColumn: `${column} / span ${columns}`,
  gridRow: `${row} / span ${rows}`,
});

// onArea(area): mở khu vực chung; onUnit(unit, idChecklist): mở phiếu, idChecklist = null là cả phiếu
const AreaMap = ({ areas, units, onArea, onUnit }) => {
  const lines = units.filter(isLine);
  // Không có chuyền nào (vd chỉ phụ trách bộ phận khác) thì vẫn giữ một cột trống cho đúng khung
  const n = Math.max(1, lines.length);
  return (
    <div className="tw-overflow-x-auto">
      <div
        className="tw-grid tw-gap-1.5"
        style={{
          gridTemplateColumns: `130px 100px repeat(${n}, minmax(48px, 1fr)) 130px 130px`,
          gridTemplateRows: "minmax(56px, auto) auto repeat(5, minmax(56px, auto))",
        }}
      >
        {lines.map((unit, i) => (
          <button
            key={unit.id_bo_phan}
            type="button"
            style={place([i + 3, 1, 2, 1])}
            aria-label={`Mở cả phiếu ${unit.ten_bo_phan}${unit.confirmed ? ", đã xác nhận" : ""}`}
            title={`Mở cả phiếu ${unit.ten_bo_phan}`}
            className="tw-border-0 tw-bg-transparent tw-cursor-pointer tw-px-0 tw-py-1 tw-text-sm tw-font-semibold tw-text-gray-900 hover:tw-text-blue-600"
            onClick={() => onUnit(unit, null)}
          >
            {lineName(unit)}
            {unit.confirmed && <CheckCircleFilled className="tw-ml-1 tw-text-green-600" />}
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
                title={disabled ? "Không có người thuộc đối tượng áp dụng" : undefined}
                style={place(PLACES[area.no](n))}
                className={`${TILE} ${toneOf(area.failures, disabled)}`}
                onClick={() => onArea(area)}
              >
                <span>
                  {area.no}. {area.name}
                </span>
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
                      disabled ? "không có người thuộc đối tượng áp dụng" : `${failures} lỗi`
                    }`}
                    title={disabled ? "Không có người thuộc đối tượng áp dụng" : undefined}
                    className={`${TILE} ${toneOf(failures, disabled)}`}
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
    </div>
  );
};

export default AreaMap;
