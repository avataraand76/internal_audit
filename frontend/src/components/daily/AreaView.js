// frontend/src/components/daily/AreaView.js
// Chọn chỗ chấm theo khu vực, cho người đi kiểm tra cả xưởng (kiểm soát viên, admin). Màn hình rộng
// hiện sơ đồ, màn hình hẹp hiện danh sách theo thứ tự đi kiểm tra. Lỗi vẫn ghi vào phiếu của bộ phận.
import React, { useState } from "react";
import { Modal, Segmented, Tag } from "antd";
import { CheckCircleFilled, RightOutlined } from "@ant-design/icons";
import { useIsMobile, useMediaQuery } from "../../hooks/useMediaQuery";
import AreaMap from "./AreaMap";
import UnitList, { statusOf } from "./UnitList";
import { buildAreas, disabledText, failureText, failuresIn, isLine } from "./areas";

const Row = ({ number, title, note, tag, failures, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`tw-flex tw-items-center tw-gap-3 tw-w-full tw-text-left tw-text-gray-900 tw-border tw-border-solid tw-border-gray-200 tw-rounded-lg tw-p-3 ${
      disabled
        ? "tw-bg-gray-50 !tw-text-gray-400 tw-cursor-not-allowed"
        : "tw-bg-white tw-cursor-pointer hover:tw-border-blue-500"
    }`}
  >
    {number && <span className="tw-w-5 tw-shrink-0 tw-text-gray-500">{number}</span>}
    <span className="tw-flex-1 tw-min-w-0 tw-break-words">
      <span className="tw-block tw-font-semibold">{title}</span>
      {note && <span className="tw-block tw-text-sm tw-text-gray-500">{note}</span>}
    </span>
    {tag && (
      <Tag color="blue" className="!tw-m-0">
        {tag}
      </Tag>
    )}
    {failures && (
      <Tag color="red" className="!tw-m-0">
        {failures}
      </Tag>
    )}
    {!disabled && <RightOutlined className="tw-text-gray-400" />}
  </button>
);

const noteOf = (area, isToday) => {
  const { units } = area;
  if (!units.length) return disabledText(area, isToday);
  return units.length > 1 ? `Chọn 1 trong ${units.length} bộ phận` : units[0].ten_bo_phan;
};

// idPhongBan: xưởng đang xem, null = xưởng đầu tiên. onSelect(idBoPhan, idChecklist)
const AreaView = ({ data, idPhongBan, onPhongBan, onSelect }) => {
  const [picking, setPicking] = useState({ area: null, open: false });
  // Đủ chỗ cho xưởng 10 chuyền mà không phải cuộn ngang, kể cả khi đang mở menu bên trái
  const isWide = useMediaQuery("(min-width: 1350px)");
  const isMobile = useIsMobile();

  // Xưởng chỉ có checklist theo đợt mà ngày này không chấm thì không có bộ phận nào, vẫn hiện
  const workshops = new Map();
  [...data.units, ...data.sessions].forEach(({ id_phong_ban: id, ten_phong_ban: name }) => {
    if (!workshops.has(id)) workshops.set(id, { name, units: [] });
  });
  data.units.forEach((unit) => workshops.get(unit.id_phong_ban).units.push(unit));
  const current = workshops.has(idPhongBan) ? idPhongBan : [...workshops.keys()][0];
  const { units } = workshops.get(current);
  const { areas, others } = buildAreas(
    units,
    data.sessions.filter((session) => session.id_phong_ban === current)
  );
  const showMap = isWide && areas.length > 0;

  const openUnit = (unit, idChecklist) => onSelect(unit.id_bo_phan, idChecklist);
  const openArea = (area) => {
    if (area.units.length === 1) openUnit(area.units[0], area.idChecklist);
    else setPicking({ area, open: true });
  };
  const renderArea = (area) => (
    <Row
      key={area.no || area.idChecklist}
      number={area.no}
      title={area.name}
      note={noteOf(area, data.is_today)}
      tag={area.isSession && area.units.length > 0 && "Đợt chấm"}
      failures={failureText(area)}
      disabled={!area.units.length}
      onClick={() => openArea(area)}
    />
  );

  // Trên sơ đồ, bộ phận không phải chuyền chỉ có mặt ở khu vực chung nên cần chỗ riêng để mở
  const offMap = units.filter((unit) => !isLine(unit));
  // Chuyền trước, bộ phận khác sau
  const choices = [...(picking.area?.units || [])].sort((a, b) => isLine(b) - isLine(a));

  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      {workshops.size > 1 && (
        <div className="tw-overflow-x-auto">
          <Segmented
            aria-label="Chọn xưởng"
            // Điện thoại: 4 xưởng vừa một hàng
            block={isMobile && workshops.size <= 4}
            className="[&_.ant-segmented-item-label]:!tw-px-1.5 md:[&_.ant-segmented-item-label]:!tw-px-3"
            value={current}
            onChange={onPhongBan}
            options={[...workshops].map(([id, { name }]) => ({ value: id, label: name }))}
          />
        </div>
      )}

      {showMap ? (
        <AreaMap
          areas={areas}
          units={units}
          isToday={data.is_today}
          onArea={openArea}
          onUnit={openUnit}
        />
      ) : (
        areas.length > 0 && <div className="tw-flex tw-flex-col tw-gap-2">{areas.map(renderArea)}</div>
      )}

      {others.length > 0 && (
        <section>
          <h3 className="tw-text-base tw-font-semibold tw-mb-2">
            {areas.length ? "Checklist khác" : "Checklist"}
          </h3>
          <div className="tw-flex tw-flex-col tw-gap-2">{others.map(renderArea)}</div>
        </section>
      )}

      {showMap && offMap.length > 0 && (
        <UnitList
          data={{ ...data, units: offMap }}
          title="Bộ phận khác"
          onSelect={(id) => onSelect(id, null)}
        />
      )}

      <Modal
        open={picking.open}
        title={picking.area?.name}
        footer={null}
        onCancel={() => setPicking((prev) => ({ ...prev, open: false }))}
      >
        <div className="tw-flex tw-flex-col tw-gap-2">
          {choices.map((unit) => {
            const failures = failuresIn(unit, picking.area.idChecklist);
            return (
              <Row
                key={unit.id_bo_phan}
                title={unit.ten_bo_phan}
                note={
                  (unit.self_locked || unit.audit_locked) && (
                    <>
                      <CheckCircleFilled
                        className={unit.confirmed ? "tw-text-green-600" : "tw-text-blue-500"}
                      />{" "}
                      {statusOf(unit)[1]}
                    </>
                  )
                }
                failures={failures > 0 && `${failures} lỗi`}
                onClick={() => openUnit(unit, picking.area.idChecklist)}
              />
            );
          })}
        </div>
      </Modal>
    </div>
  );
};

export default AreaView;
