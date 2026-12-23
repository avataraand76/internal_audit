// frontend/src/components/criteriaV2/VersionDrawer.js
// Lịch sử phiên bản của một tiêu chí, mới nhất trước, đánh dấu trường đã đổi.
// Dùng cho tiêu chí bộ phận và tiêu chí cá nhân (không có điểm liệt); versionsUrl: API lịch sử.
import React, { useEffect, useState } from "react";
import { Descriptions, Drawer, Empty, Spin, Tag, Timeline, message } from "antd";
import { StarFilled } from "@ant-design/icons";
import axios from "axios";
import dayjs from "dayjs";
import API_URL from "../../data/api";
import ScopeSummary from "./ScopeSummary";
import { FAILING_TYPES, FIELD_LABELS, apiErrorMessage } from "./labels";

const actorText = (version) => {
  if (version.created_by === "SEED") return "Khởi tạo từ dữ liệu cũ";
  if (version.created_by === "MAU") return "Dữ liệu mẫu";
  return [version.created_by, version.created_by_name].filter(Boolean).join(" - ");
};

const VersionDrawer = ({ criteria, versionsUrl, categories, units, onClose }) => {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!criteria) return undefined;
    let active = true;
    setData(null);
    axios
      .get(`${API_URL}${versionsUrl}`)
      .then((response) => active && setData(response.data.data))
      .catch((error) => {
        message.error(apiErrorMessage(error));
        if (active) setData({ versions: [], unitNames: {} });
      });
    return () => {
      active = false;
    };
  }, [criteria, versionsUrl]);

  const categoryName = (id) => categories.find((item) => item.id === id)?.name || id;

  const renderVersion = (version, isCurrent) => {
    const changed = new Set(version.changed);
    const mark = (key) => (changed.has(key) ? "tw-bg-yellow-50" : undefined);
    const d = version.data;
    return (
      <div>
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-1">
          <span className="tw-font-semibold">Phiên bản {version.version_no}</span>
          {isCurrent && <Tag color="green">Hiện tại</Tag>}
          <span className="tw-text-sm tw-text-gray-500">
            {dayjs(version.created_at).format("DD/MM/YYYY HH:mm")} · {actorText(version)}
          </span>
        </div>
        {version.changed.length > 0 && (
          <div className="tw-text-sm tw-mb-2">
            Đã đổi:{" "}
            {[...new Set(version.changed.map((key) => FIELD_LABELS[key]))].join(", ")}
          </div>
        )}
        <Descriptions
          size="small"
          column={1}
          bordered
          styles={{ label: { width: 96, whiteSpace: "nowrap" } }}
        >
          <Descriptions.Item label="Mã" className={mark("codename")}>
            {d.codename}
          </Descriptions.Item>
          <Descriptions.Item label="Hạng mục" className={mark("id_category")}>
            {categoryName(d.id_category)}
          </Descriptions.Item>
          <Descriptions.Item label="Tên" className={mark("name_criteria")}>
            {d.name_criteria}
          </Descriptions.Item>
          <Descriptions.Item label="Mô tả" className={mark("description")}>
            <span className="tw-whitespace-pre-wrap">{d.description || "—"}</span>
          </Descriptions.Item>
          {d.failing_point_type !== undefined && (
            <Descriptions.Item
              label="Điểm liệt"
              className={mark("failing_point_type") || mark("red_star")}
            >
              {FAILING_TYPES[d.failing_point_type]?.label}
              {d.red_star ? (
                <span className="tw-ml-2 tw-text-red-500">
                  <StarFilled /> Sao đỏ
                </span>
              ) : null}
            </Descriptions.Item>
          )}
          <Descriptions.Item
            label="Phạm vi"
            className={mark("phong_ban_ids") || mark("bo_phan_ids")}
          >
            <ScopeSummary
              scope={{ phong_ban_ids: d.phong_ban_ids || [], bo_phan_ids: d.bo_phan_ids || [] }}
              index={units.index}
              fallbackNames={data?.unitNames}
              max={40}
            />
          </Descriptions.Item>
        </Descriptions>
      </div>
    );
  };

  return (
    <Drawer
      open={Boolean(criteria)}
      onClose={onClose}
      width={640}
      title={criteria ? `Lịch sử phiên bản · ${criteria.codename}` : ""}
    >
      {!data ? (
        <div className="tw-text-center tw-py-10">
          <Spin />
        </div>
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

export default VersionDrawer;
