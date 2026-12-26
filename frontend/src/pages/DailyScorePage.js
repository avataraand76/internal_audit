// frontend/src/pages/DailyScorePage.js
// Chấm điểm cá nhân NLĐ hằng ngày (chỉ khi backend chạy bảng test).
// Trạng thái nằm trên URL (?tab=&date=&month=&bp=&nv=) để nút Back và tải lại trang giữ đúng chỗ.
import React, { useCallback, useEffect, useState } from "react";
import { Alert, DatePicker, Spin, Tabs, Tag } from "antd";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import dayjs from "dayjs";
import moment from "moment";
import API_URL from "../data/api";
import DailyCriteria from "../components/daily/DailyCriteria";
// TẠM ẨN KHẮC PHỤC
// import PendingList from "../components/daily/PendingList";
import ScoreSheet from "../components/daily/ScoreSheet";
import {
  MonthPicker,
  ScoreTableUnits,
  UnitScoreTable,
} from "../components/daily/ScoreTable";
import UnitList from "../components/daily/UnitList";
import { apiErrorMessage } from "../components/criteriaV2/labels";
import { getSession } from "../utils/session";

const DailyUnits = ({ date, onSelect }) => {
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
  return <UnitList data={data} onSelect={onSelect} />;
};

const DailyScorePage = () => {
  const [params, setParams] = useSearchParams();
  const [isSupervisor, setIsSupervisor] = useState(false);
  const today = moment().format("YYYY-MM-DD");
  const date = params.get("date") || today;
  const idBoPhan = Number(params.get("bp")) || null;
  const maNv = params.get("nv");
  // TẠM ẨN KHẮC PHỤC: link cũ ?tab=pending mở thẻ Chấm điểm
  // const tab = params.get("tab") || "score";
  const tab = ["criteria", "table"].includes(params.get("tab"))
    ? params.get("tab")
    : "score";
  const thisMonth = today.slice(0, 7);
  const month = params.get("month") || thisMonth;

  useEffect(() => {
    axios
      .get(`${API_URL}/check-supervisor/${getSession()?.id_user}`)
      .then((response) => setIsSupervisor(Boolean(response.data.isSupervisor)))
      .catch(() => setIsSupervisor(false));
  }, []);

  const go = useCallback(
    (next, options) =>
      setParams(
        Object.fromEntries(Object.entries(next).filter(([, value]) => value)),
        options
      ),
    [setParams]
  );
  const dateParam = date === today ? null : date;
  const goTable = (nextMonth, bp) =>
    go({ tab: "table", month: nextMonth === thisMonth ? null : nextMonth, bp });

  // Đang mở một bộ phận: chỉ hiện phiếu, ẩn tựa trang và các thẻ
  if (idBoPhan && tab === "score") {
    return (
      <ScoreSheet
        idBoPhan={idBoPhan}
        date={date}
        maNv={maNv}
        onSelectWorker={(nv, options) =>
          go({ date: dateParam, bp: idBoPhan, nv }, options)
        }
        onBack={() => go({ date: dateParam })}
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
          Chấm điểm hằng ngày <Tag color="volcano">TEST</Tag>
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
              go({ date: next === today ? null : next });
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
                onSelect={(bp) => go({ date: dateParam, bp })}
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
          ...(isSupervisor
            ? [
                {
                  key: "criteria",
                  label: "Tiêu chí cá nhân",
                  children: <DailyCriteria />,
                },
              ]
            : []),
        ]}
      />
    </>
  );
};

export default DailyScorePage;
