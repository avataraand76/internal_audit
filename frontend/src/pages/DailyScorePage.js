// frontend/src/pages/DailyScorePage.js
// Chấm điểm cá nhân NLĐ hằng ngày (chỉ khi backend chạy bảng test).
// Trạng thái nằm trên URL (?tab=&date=&bp=) để nút Back và tải lại trang giữ đúng chỗ.
import React, { useCallback, useEffect, useState } from "react";
import { Alert, Input, Spin, Tabs, Tag } from "antd";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import moment from "moment";
import API_URL from "../data/api";
import DailyCriteria from "../components/daily/DailyCriteria";
import PendingList from "../components/daily/PendingList";
import ScoreSheet from "../components/daily/ScoreSheet";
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
  const tab = params.get("tab") || "score";

  useEffect(() => {
    axios
      .get(`${API_URL}/check-supervisor/${getSession()?.id_user}`)
      .then((response) => setIsSupervisor(Boolean(response.data.isSupervisor)))
      .catch(() => setIsSupervisor(false));
  }, []);

  const go = useCallback(
    (next) =>
      setParams(
        Object.fromEntries(Object.entries(next).filter(([, value]) => value))
      ),
    [setParams]
  );
  const dateParam = date === today ? null : date;

  const score = idBoPhan ? (
    <ScoreSheet
      idBoPhan={idBoPhan}
      date={date}
      onBack={() => go({ date: dateParam })}
    />
  ) : (
    <>
      <div className="tw-flex tw-items-center tw-gap-2 tw-mb-4">
        <label htmlFor="daily-date">Ngày</label>
        <Input
          id="daily-date"
          type="date"
          className="!tw-w-[170px]"
          max={today}
          value={date}
          onChange={(e) =>
            go({ date: e.target.value === today ? null : e.target.value })
          }
        />
      </div>
      <DailyUnits date={date} onSelect={(bp) => go({ date: dateParam, bp })} />
    </>
  );

  return (
    <>
      <h2 className="tw-text-xl tw-font-bold tw-mb-1">
        Chấm điểm hằng ngày <Tag color="volcano">TEST</Tag>
      </h2>
      <div className="tw-text-gray-500 tw-mb-2">
        Chấm điểm NLĐ của các bộ phận có tiêu chí cá nhân.
      </div>
      <Tabs
        activeKey={tab}
        onChange={(key) => go({ tab: key === "score" ? null : key })}
        destroyInactiveTabPane
        items={[
          { key: "score", label: "Chấm điểm", children: score },
          {
            key: "pending",
            label: "Chưa khắc phục",
            children: <PendingList />,
          },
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
