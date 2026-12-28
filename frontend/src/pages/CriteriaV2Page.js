// frontend/src/pages/CriteriaV2Page.js
// Cấu hình tiêu chí (chỉ có ở cấu trúc mới): tiêu chí phòng ban / bộ phận chấm theo đợt và checklist
// cá nhân chấm hằng ngày. Thẻ đang mở nằm trên URL (?tab=daily).
import React, { useEffect, useState } from "react";
import { Spin, Tabs } from "antd";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import API_URL from "../data/api";
import UnitCriteria from "../components/criteriaV2/UnitCriteria";
import DailyChecklists from "../components/daily/DailyChecklists";
import { getSession } from "../utils/session";

const CriteriaV2Page = () => {
  const [params, setParams] = useSearchParams();
  const [canEdit, setCanEdit] = useState(null); // null = đang kiểm tra quyền

  useEffect(() => {
    axios
      .get(`${API_URL}/check-supervisor/${getSession()?.id_user}`)
      .then(({ data }) => setCanEdit(Boolean(data?.isSupervisor || data?.isAdmin)))
      .catch(() => setCanEdit(false));
  }, []);

  if (canEdit === null) return <Spin className="tw-block tw-my-10" />;

  return (
    <>
      <h2 className="tw-text-xl tw-font-bold tw-m-0 tw-mb-1">Cấu hình tiêu chí</h2>
      <Tabs
        activeKey={canEdit && params.get("tab") === "daily" ? "daily" : "unit"}
        onChange={(key) => setParams(key === "daily" ? { tab: key } : {})}
        items={[
          {
            key: "unit",
            label: "Tiêu chí phòng ban / bộ phận",
            children: <UnitCriteria canEdit={canEdit} />,
          },
          // Chỉ admin / kiểm soát viên
          ...(canEdit
            ? [{ key: "daily", label: "Tiêu chí cá nhân", children: <DailyChecklists /> }]
            : []),
        ]}
      />
    </>
  );
};

export default CriteriaV2Page;
