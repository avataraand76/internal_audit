// frontend/src/components/daily/AudiencePreviewModal.js
// Xem trước những người thuộc một nhóm áp dụng, theo phạm vi và chức vụ đang sửa (kể cả chưa lưu).
import React, { useEffect, useState } from "react";
import { Alert, Button, Input, Modal, Select, Table } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";
import { ROLE_OPTIONS, describeRoles } from "./audiences";
import { normalize } from "./format";
import useModalLayout from "./useModalLayout";

const ALL = "all";
const labelOf = (role) =>
  ROLE_OPTIONS.find((item) => item.value === role)?.label;

const COLUMNS = [
  { title: "Mã NV", dataIndex: "ma_nv", width: 80 },
  { title: "Họ tên", dataIndex: "ten_nv" },
  { title: "Chức vụ", dataIndex: "role", width: 100, render: labelOf },
  {
    title: "Phòng ban / bộ phận",
    key: "unit",
    width: "38%",
    render: (_, person) => `${person.ten_phong_ban} / ${person.ten_bo_phan}`,
  },
];

// audience: nhóm áp dụng đang xem, null = đóng; scope: { phong_ban_ids, bo_phan_ids }
const AudiencePreviewModal = ({ audience, scope, onClose }) => {
  const [people, setPeople] = useState(null); // null = đang tải
  const [error, setError] = useState("");
  const [keyword, setKeyword] = useState("");
  const [role, setRole] = useState(ALL);
  const [page, setPage] = useState(1);
  const layout = useModalLayout();
  const { phong_ban_ids: phongBanIds, bo_phan_ids: boPhanIds } = scope;

  useEffect(() => {
    if (!audience) return undefined;
    let active = true;
    setPeople(null);
    setError("");
    setKeyword("");
    setRole(ALL);
    setPage(1);
    axios
      .post(`${API_URL}/daily/audience-preview`, {
        phong_ban_ids: phongBanIds,
        bo_phan_ids: boPhanIds,
        roles: audience.roles,
      })
      .then((response) => active && setPeople(response.data.data))
      .catch((err) => {
        if (!active) return;
        setError(apiErrorMessage(err));
        setPeople([]);
      });
    return () => {
      active = false;
    };
  }, [audience, phongBanIds, boPhanIds]);

  const all = people || [];
  const search = normalize(keyword.trim());
  const shown = all.filter(
    (person) =>
      (role === ALL || person.role === role) &&
      normalize(
        `${person.ma_nv} ${person.ten_nv} ${person.ten_bo_phan} ${person.ten_phong_ban}`
      ).includes(search)
  );
  const roles = audience?.roles || [];

  return (
    <Modal
      {...layout}
      width={720}
      open={Boolean(audience)}
      title={
        // pr-6: tên dài không đè lên nút đóng
        <div className="tw-pr-6">
          Danh sách áp dụng: {audience?.name_audience}
        </div>
      }
      footer={<Button onClick={onClose}>Đóng</Button>}
      onCancel={onClose}
    >
      <div className="tw-text-gray-500 tw-mb-3">
        {describeRoles(roles)} trong phạm vi áp dụng đang chọn, theo
        Hi-TimeSheet hiện tại.
      </div>
      {error ? (
        <Alert type="error" showIcon message={error} />
      ) : (
        <>
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-3">
            <Input
              allowClear
              className="!tw-w-full sm:!tw-w-[300px]"
              prefix={<SearchOutlined className="tw-text-gray-400" />}
              placeholder="Tìm mã, tên, bộ phận"
              aria-label="Tìm mã, tên, bộ phận"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
            />
            {roles.length > 1 && (
              <Select
                className="tw-w-full sm:tw-w-[200px]"
                aria-label="Lọc theo chức vụ"
                value={role}
                onChange={(value) => {
                  setRole(value);
                  setPage(1);
                }}
                options={[
                  { value: ALL, label: `Mọi chức vụ (${all.length})` },
                  ...roles.map((value) => ({
                    value,
                    label: `${labelOf(value)} (${
                      all.filter((person) => person.role === value).length
                    })`,
                  })),
                ]}
              />
            )}
            {people && (
              <span
                className="tw-font-semibold sm:tw-ml-auto"
                aria-live="polite"
              >
                {shown.length} người
              </span>
            )}
          </div>
          <Table
            size="small"
            rowKey="ma_nv"
            loading={!people}
            columns={COLUMNS}
            dataSource={shown}
            locale={{ emptyText: people ? "Không có ai" : "Đang tải" }}
            pagination={{
              current: page,
              pageSize: 50,
              showSizeChanger: false,
              hideOnSinglePage: true,
              onChange: setPage,
            }}
          />
        </>
      )}
    </Modal>
  );
};

export default AudiencePreviewModal;
