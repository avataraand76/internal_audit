// frontend/src/components/daily/ChecklistHistory.js
// Lịch sử phiên bản của một checklist, mới nhất trước: ai sửa, sửa gì, nội dung của bản đó.
import React, { useEffect, useState } from "react";
import { Collapse, Drawer, Empty, Spin, Tag, Timeline, message } from "antd";
import axios from "axios";
import dayjs from "dayjs";
import API_URL from "../../data/api";
import ScopeSummary from "../criteriaV2/ScopeSummary";
import { CriterionItemList } from "./CriterionItems";
import { actorText, apiErrorMessage } from "../criteriaV2/labels";

const ChecklistHistory = ({ checklist, units, onClose }) => {
  const [data, setData] = useState(null);
  const id = checklist?.id_checklist;

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    setData(null);
    axios
      .get(`${API_URL}/daily/checklists/${id}/versions`)
      .then((response) => active && setData(response.data.data))
      .catch((error) => {
        message.error(apiErrorMessage(error));
        if (active) setData({ versions: [], unitNames: {} });
      });
    return () => {
      active = false;
    };
  }, [id]);

  const renderContent = (content) => (
    <div className="tw-flex tw-flex-col tw-gap-3">
      <div>
        <div className="tw-font-semibold">{content.name_checklist}</div>
        {content.description && (
          <div className="tw-text-gray-500 tw-whitespace-pre-wrap">{content.description}</div>
        )}
      </div>
      <ScopeSummary
        scope={content}
        index={units.index}
        fallbackNames={data?.unitNames}
        max={40}
      />
      {content.groups.map((group, i) => (
        <div key={group.id_group}>
          <div className="tw-font-medium">
            {i + 1}. {group.name_group}
          </div>
          {group.criteria.map((c) => (
            <div key={c.id_daily_criteria} className="tw-text-sm tw-mt-1">
              <span className="tw-font-medium">{c.codename}</span> {c.name_criteria}
              {c.description && (
                <div className="tw-text-gray-500 tw-whitespace-pre-wrap">{c.description}</div>
              )}
              <CriterionItemList items={c.items} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );

  const renderVersion = (version, isCurrent) => (
    <div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-1">
        <span className="tw-font-semibold">Phiên bản {version.version_no}</span>
        {isCurrent && <Tag color="green">Hiện tại</Tag>}
        <span className="tw-text-sm tw-text-gray-500">
          {dayjs(version.created_at).format("DD/MM/YYYY HH:mm")} · {actorText(version)}
        </span>
      </div>
      {version.changes.length > 0 && (
        <ul className="tw-my-1 tw-pl-5 tw-text-sm">
          {version.changes.map((change, i) => (
            <li key={i}>{change}</li>
          ))}
        </ul>
      )}
      <Collapse
        size="small"
        items={[
          { key: "content", label: "Nội dung phiên bản", children: renderContent(version.data) },
        ]}
      />
    </div>
  );

  return (
    <Drawer
      open={Boolean(checklist)}
      onClose={onClose}
      width={640}
      title={checklist ? `Lịch sử phiên bản · ${checklist.name_checklist}` : ""}
    >
      {!data ? (
        <Spin className="tw-block tw-my-10" />
      ) : data.versions.length ? (
        <Timeline
          items={data.versions.map((version, i) => ({
            color: i === 0 ? "green" : "gray",
            children: renderVersion(version, i === 0),
          }))}
        />
      ) : (
        <Empty description="Chưa có phiên bản" />
      )}
    </Drawer>
  );
};

export default ChecklistHistory;
