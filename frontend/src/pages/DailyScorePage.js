// frontend/src/pages/DailyScorePage.js
// Chấm điểm cá nhân NLĐ hằng ngày (chỉ có ở cấu trúc mới).
// Trạng thái nằm trên URL (?tab=&date=&month=&by=&pb=&bp=&cl=&view=&nv=) để nút Back và tải lại trang giữ đúng chỗ.
import React, { useCallback, useEffect, useState } from "react";
import { Alert, DatePicker, Segmented, Spin, Tabs } from "antd";
import { Navigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import dayjs from "dayjs";
import moment from "moment";
import API_URL from "../data/api";
// TẠM ẨN KHẮC PHỤC
// import PendingList from "../components/daily/PendingList";
import AreaView from "../components/daily/AreaView";
import ScoreSheet from "../components/daily/ScoreSheet";
import {
  MonthPicker,
  ScoreTableUnits,
  UnitScoreTable,
} from "../components/daily/ScoreTable";
import UnitList from "../components/daily/UnitList";
import { apiErrorMessage } from "../components/criteriaV2/labels";

// Kiểm soát viên, admin: chọn theo khu vực (mặc định) hoặc theo bộ phận. Người phụ trách: chỉ có thẻ
// bộ phận. onSelect(idBoPhan, idChecklist)
const DailyUnits = ({ date, by, idPhongBan, onBy, onPhongBan, onSelect }) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    axios
      .get(`${API_URL}/daily/units`, { params: { date } })
      .then((response) => active && setData(response.data.data))
      .catch((err) => active && setError(apiErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [date]);

  if (error) return <Alert type="error" showIcon message={error} />;
  if (!data) return <Spin className="tw-block tw-my-10" />;
  const cards = <UnitList data={data} onSelect={(id) => onSelect(id, null)} />;
  if (!data.is_manager || !data.units.length) return cards;
  const isByUnit = by === "unit";
  return (
    <>
      <Segmented
        aria-label="Cách chọn chỗ chấm"
        className="tw-mb-4"
        value={isByUnit ? "unit" : "area"}
        onChange={(value) => onBy(value === "unit" ? value : null)}
        options={[
          { value: "area", label: "Theo khu vực" },
          { value: "unit", label: "Theo bộ phận" },
        ]}
      />
      {isByUnit ? (
        cards
      ) : (
        <AreaView
          data={data}
          idPhongBan={idPhongBan}
          onPhongBan={onPhongBan}
          onSelect={onSelect}
        />
      )}
    </>
  );
};

const DailyScorePage = () => {
  const [params, setParams] = useSearchParams();
  const today = moment().format("YYYY-MM-DD");
  const date = params.get("date") || today;
  const idBoPhan = Number(params.get("bp")) || null;
  const maNv = params.get("nv");
  // Cách chọn chỗ chấm, xưởng và checklist đã chọn: giữ lại để quay về đúng chỗ
  const by = params.get("by");
  const idPhongBan = Number(params.get("pb")) || null;
  const idChecklist = Number(params.get("cl")) || null;
  // Đang mở một người thì quay lại danh sách NLĐ
  const view = maNv || params.get("view") === "workers" ? "workers" : "criteria";
  // TẠM ẨN KHẮC PHỤC: link cũ ?tab=pending mở thẻ Chấm điểm
  // const tab = params.get("tab") || "score";
  const tab = params.get("tab") === "table" ? "table" : "score";
  const thisMonth = today.slice(0, 7);
  const month = params.get("month") || thisMonth;

  const go = useCallback(
    (next, options) =>
      setParams(
        Object.fromEntries(Object.entries(next).filter(([, value]) => value)),
        options
      ),
    [setParams]
  );
  const dateParam = date === today ? null : date;
  const goScore = (next, options) =>
    go({ date: dateParam, by, pb: idPhongBan, ...next }, options);
  const goSheet = (next, options) =>
    goScore({ bp: idBoPhan, cl: idChecklist, ...next }, options);
  const goTable = (nextMonth, bp) =>
    go({ tab: "table", month: nextMonth === thisMonth ? null : nextMonth, bp });

  // Link cũ: tiêu chí cá nhân đã chuyển sang trang Cấu hình tiêu chí
  if (params.get("tab") === "criteria") {
    return <Navigate to="/criteria-config?tab=daily" replace />;
  }

  // Đang mở một bộ phận: chỉ hiện phiếu, ẩn tựa trang và các thẻ
  if (idBoPhan && tab === "score") {
    return (
      <ScoreSheet
        idBoPhan={idBoPhan}
        date={date}
        view={view}
        maNv={maNv}
        idChecklist={idChecklist}
        onShowAll={() => goSheet({ cl: null }, { replace: true })}
        onView={(next) =>
          goSheet({ view: next === "workers" && next }, { replace: true })
        }
        onSelectWorker={(nv, options) =>
          goSheet({ view: "workers", nv }, options)
        }
        onBack={() => goScore({})}
      />
    );
  }

  if (idBoPhan && tab === "table") {
    return (
      <UnitScoreTable
        idBoPhan={idBoPhan}
        month={month}
        onMonth={(next) => goTable(next, idBoPhan)}
        onBack={() => goTable(month)}
      />
    );
  }

  return (
    <>
      {/* min-h: ẩn ô ngày thì các thẻ bên dưới không bị xê dịch */}
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-mb-1 tw-min-h-[32px]">
        <h2 className="tw-text-xl tw-font-bold tw-m-0">
          Chấm điểm hằng ngày
        </h2>
        {tab === "score" && (
          <DatePicker
            aria-label="Ngày chấm điểm"
            className="tw-w-[170px]"
            format="DD/MM/YYYY"
            allowClear={false}
            maxDate={dayjs(today)}
            value={dayjs(date)}
            onChange={(value) => {
              const next = value.format("YYYY-MM-DD");
              goScore({ date: next === today ? null : next });
            }}
          />
        )}
        {tab === "table" && (
          <MonthPicker month={month} onChange={(next) => goTable(next)} />
        )}
      </div>
      <Tabs
        activeKey={tab}
        onChange={(key) => go({ tab: key === "score" ? null : key })}
        destroyInactiveTabPane
        items={[
          {
            key: "score",
            label: "Chấm điểm",
            children: (
              <DailyUnits
                date={date}
                by={by}
                idPhongBan={idPhongBan}
                onBy={(next) => goScore({ by: next }, { replace: true })}
                onPhongBan={(pb) => goScore({ pb }, { replace: true })}
                onSelect={(bp, cl) => goScore({ bp, cl })}
              />
            ),
          },
          {
            key: "table",
            label: "Bảng điểm",
            children: (
              <ScoreTableUnits
                month={month}
                onSelect={(bp) => goTable(month, bp)}
              />
            ),
          },
          // TẠM ẨN KHẮC PHỤC
          // {
          //   key: "pending",
          //   label: "Chưa khắc phục",
          //   children: <PendingList />,
          // },
        ]}
      />
    </>
  );
};

export default DailyScorePage;
