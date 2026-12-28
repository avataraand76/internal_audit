// frontend/src/components/daily/PendingList.js
// Lỗi cá nhân chưa khắc phục trong 90 ngày gần nhất, thuộc phạm vi của người xem.
import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Empty, Spin } from "antd";
import axios from "axios";
import moment from "moment";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";
import ViolationModal from "./ViolationModal";

const PendingList = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/daily/violations/pending`);
      setData(response.data.data);
      setError("");
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <Alert type="error" showIcon message={error} />;
  if (!data) return <Spin className="tw-block tw-my-10" />;
  if (!data.violations.length) return <Empty description="Không có lỗi nào chờ khắc phục" />;

  // Ảnh vừa xoá làm lỗi đổi nội dung: lấy bản mới nhất, không có thì giữ bản đang mở
  const violation =
    selected && (data.violations.find((v) => v.id_violation === selected.id_violation) || selected);

  return (
    <>
      <div className="tw-flex tw-flex-col tw-gap-2">
        {data.violations.map((v) => (
          <div
            key={v.id_violation}
            className="tw-flex tw-items-center tw-justify-between tw-gap-3 tw-bg-white tw-border tw-border-solid tw-border-gray-200 tw-rounded-lg tw-p-3"
          >
            <div className="tw-min-w-0">
              <div className="tw-text-sm tw-text-gray-500">
                {moment(v.score_date).format("DD/MM/YYYY")} · {v.ten_phong_ban} · {v.ten_bo_phan}
              </div>
              <div className="tw-font-semibold">
                {v.ma_nv} - {v.ten_nv}
              </div>
              <div className="tw-text-red-600">
                {v.criterion?.codename} {v.criterion?.name}
              </div>
              {v.failed_items.length > 0 && (
                <div className="tw-text-sm">Mục không đạt: {v.failed_items.join(", ")}</div>
              )}
              {v.note && <div className="tw-text-sm">{v.note}</div>}
            </div>
            <Button type={data.can_remediate ? "primary" : "default"} onClick={() => setSelected(v)}>
              {data.can_remediate ? "Khắc phục" : "Xem"}
            </Button>
          </div>
        ))}
      </div>
      <ViolationModal
        target={
          violation && {
            worker: { ma_nv: violation.ma_nv, ten_nv: violation.ten_nv },
            criterion: violation.criterion,
            violation,
          }
        }
        canEdit={false}
        canRemediate={data.can_remediate}
        onClose={() => setSelected(null)}
        onChanged={load}
      />
    </>
  );
};

export default PendingList;
