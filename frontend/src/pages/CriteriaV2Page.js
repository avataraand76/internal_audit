// frontend/src/pages/CriteriaV2Page.js
// Cấu hình tiêu chí - giai đoạn 1 (chỉ khi backend chạy bảng test).
// Tiêu chí áp dụng theo phòng ban / bộ phận Hi-TimeSheet, mỗi lần sửa lưu một phiên bản.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  Tooltip,
  message,
} from "antd";
import {
  EditOutlined,
  HistoryOutlined,
  PlusOutlined,
  SearchOutlined,
  StarFilled,
} from "@ant-design/icons";
import axios from "axios";
import API_URL from "../data/api";
import CriteriaFormModal from "../components/criteriaV2/CriteriaFormModal";
import ScopeSummary from "../components/criteriaV2/ScopeSummary";
import VersionDrawer from "../components/criteriaV2/VersionDrawer";
import { indexUnits } from "../components/criteriaV2/scope";
import { FAILING_TYPES, apiErrorMessage } from "../components/criteriaV2/labels";
import { useIsMobile } from "../hooks/useMediaQuery";
import { getSession } from "../utils/session";

const normalize = (text) =>
  (text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

const STATUS_OPTIONS = [
  { value: "active", label: "Đang dùng" },
  { value: "inactive", label: "Đã ngưng" },
  { value: "no_scope", label: "Chưa có phạm vi" },
  { value: "stale", label: "Đơn vị đã ngưng" },
  { value: "all", label: "Tất cả" },
];

// Tên phòng ban đã ngưng (không còn trong cây đơn vị) để hiển thị phạm vi
const staleFallback = (item) =>
  item.stale && {
    phongBan: Object.fromEntries(item.stale.phongBan.map((pb) => [pb.id, pb.name])),
  };

const CriteriaV2Page = () => {
  const isMobile = useIsMobile();
  const [criteria, setCriteria] = useState([]);
  const [categories, setCategories] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [unitFilter, setUnitFilter] = useState(null);
  const [modal, setModal] = useState({ open: false, editing: null });
  const [historyOf, setHistoryOf] = useState(null);
  const [canEdit, setCanEdit] = useState(false);

  const units = useMemo(() => ({ companies, index: indexUnits(companies) }), [companies]);

  const loadCriteria = useCallback(async () => {
    const response = await axios.get(`${API_URL}/v2/criteria`);
    setCriteria(response.data.data);
  }, []);

  useEffect(() => {
    const userId = getSession()?.id_user;
    (async () => {
      try {
        const [unitsRes, categoriesRes, supervisorRes] = await Promise.all([
          axios.get(`${API_URL}/v2/criteria/units`),
          axios.get(`${API_URL}/v2/criteria/categories`),
          axios.get(`${API_URL}/check-supervisor/${userId}`),
          loadCriteria(),
        ]);
        setCompanies(unitsRes.data.data);
        setCategories(categoriesRes.data.data);
        setCanEdit(Boolean(supervisorRes.data?.isSupervisor || supervisorRes.data?.isAdmin));
      } catch (error) {
        message.error(apiErrorMessage(error));
      } finally {
        setLoading(false);
      }
    })();
  }, [loadCriteria]);

  const unitOptions = useMemo(
    () =>
      companies.map((company) => ({
        label: company.name,
        options: company.phongBan.map((pb) => ({ value: pb.id, label: pb.name })),
      })),
    [companies]
  );

  const filtered = useMemo(() => {
    const search = normalize(keyword.trim());
    return criteria.filter((item) => {
      if (categoryFilter !== "all" && item.id_category !== categoryFilter) return false;
      if (statusFilter === "active" && !item.is_active) return false;
      if (statusFilter === "inactive" && item.is_active) return false;
      if (statusFilter === "no_scope" && item.phong_ban_ids.length) return false;
      if (statusFilter === "stale" && !(item.is_active && item.stale)) return false;
      if (unitFilter && !item.phong_ban_ids.includes(unitFilter)) return false;
      return normalize(`${item.codename} ${item.name_criteria} ${item.description}`).includes(
        search
      );
    });
  }, [criteria, keyword, categoryFilter, statusFilter, unitFilter]);

  const toggleActive = (item) => {
    const next = !item.is_active;
    if (next && !item.phong_ban_ids.length) {
      message.warning("Tiêu chí chưa có phạm vi áp dụng. Hãy sửa và chọn phạm vi trước.");
      return;
    }
    Modal.confirm({
      title: next ? "Dùng lại tiêu chí" : "Ngưng tiêu chí",
      content: next
        ? `${item.codename} sẽ được đưa vào các đợt chấm điểm tạo sau.`
        : `${item.codename} sẽ không có trong các đợt chấm điểm tạo sau. Đợt đã tạo không bị ảnh hưởng.`,
      okText: next ? "Dùng lại" : "Ngưng",
      cancelText: "Hủy",
      okButtonProps: { danger: !next },
      onOk: async () => {
        try {
          const response = await axios.patch(
            `${API_URL}/v2/criteria/${item.id_criteria}/active`,
            { is_active: next }
          );
          message.success(response.data.message);
          await loadCriteria();
        } catch (error) {
          message.error(apiErrorMessage(error));
        }
      },
    });
  };

  const renderFailing = (item) => (
    <Space size={4} wrap>
      <Tag color={FAILING_TYPES[item.failing_point_type]?.color} className="!tw-m-0">
        {FAILING_TYPES[item.failing_point_type]?.label}
      </Tag>
      {item.red_star === 1 && (
        <Tooltip title="Sao đỏ">
          <StarFilled className="tw-text-red-500" />
        </Tooltip>
      )}
    </Space>
  );

  const renderActions = (item) => (
    <Space>
      {canEdit && (
        <Tooltip title="Sửa">
          <Button
            icon={<EditOutlined />}
            aria-label={`Sửa ${item.codename}`}
            onClick={() => setModal({ open: true, editing: item })}
          />
        </Tooltip>
      )}
      <Tooltip title="Lịch sử phiên bản">
        <Button
          icon={<HistoryOutlined />}
          aria-label={`Lịch sử phiên bản ${item.codename}`}
          onClick={() => setHistoryOf(item)}
        />
      </Tooltip>
    </Space>
  );

  const columns = [
    { title: "Mã", dataIndex: "codename", width: 100, fixed: "left" },
    {
      title: "Tiêu chí",
      key: "name",
      render: (_, item) => (
        <div>
          <div className="tw-font-medium">{item.name_criteria}</div>
          <div className="tw-text-sm tw-text-gray-500 tw-line-clamp-2">{item.description}</div>
        </div>
      ),
    },
    { title: "Hạng mục", dataIndex: "name_category", width: 150 },
    { title: "Loại", key: "failing", width: 150, render: (_, item) => renderFailing(item) },
    {
      title: "Phạm vi áp dụng",
      key: "scope",
      width: 420,
      render: (_, item) => (
        <ScopeSummary
          scope={item}
          index={units.index}
          fallbackNames={staleFallback(item)}
          max={4}
        />
      ),
    },
    {
      title: "Phiên bản",
      dataIndex: "version_no",
      width: 90,
      align: "center",
      render: (value) => (value ? `v${value}` : "—"),
    },
    {
      title: "Đang dùng",
      key: "active",
      width: 100,
      align: "center",
      render: (_, item) => (
        <Switch
          checked={item.is_active}
          disabled={!canEdit}
          aria-label={`Đang dùng ${item.codename}`}
          onChange={() => toggleActive(item)}
        />
      ),
    },
    { title: "", key: "actions", width: 110, render: (_, item) => renderActions(item) },
  ];

  const noScopeCount = criteria.filter((item) => !item.phong_ban_ids.length).length;
  const staleItems = criteria.filter((item) => item.is_active && item.stale);
  const noUnitsCount = staleItems.filter((item) => item.stale.noUnits).length;
  const emptyText = <Empty description="Không có tiêu chí nào" />;

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-mb-4">
        <div>
          <h2 className="tw-text-xl tw-font-bold tw-m-0">
            Cấu hình tiêu chí <Tag color="volcano">TEST</Tag>
          </h2>
          <div className="tw-text-gray-500">
            Áp dụng theo phòng ban / bộ phận Hi-TimeSheet. Mỗi lần sửa lưu một phiên bản.
          </div>
        </div>
        {canEdit && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setModal({ open: true, editing: null })}
          >
            Thêm tiêu chí
          </Button>
        )}
      </div>

      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-4">
        <Input
          allowClear
          className="!tw-w-[260px]"
          prefix={<SearchOutlined className="tw-text-gray-400" />}
          placeholder="Tìm mã, tên, mô tả"
          aria-label="Tìm mã, tên, mô tả"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <Select
          aria-label="Hạng mục"
          className="tw-w-[180px]"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: "all", label: "Tất cả hạng mục" },
            ...categories.map((category) => ({ value: category.id, label: category.name })),
          ]}
        />
        <Select
          aria-label="Phòng ban áp dụng"
          className="tw-w-[220px]"
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Lọc theo phòng ban"
          value={unitFilter}
          onChange={setUnitFilter}
          options={unitOptions}
        />
        <Select
          aria-label="Trạng thái"
          className="tw-w-[160px]"
          value={statusFilter}
          onChange={setStatusFilter}
          options={STATUS_OPTIONS}
        />
        <span className="tw-text-gray-500 tw-text-sm">{filtered.length} tiêu chí</span>
      </div>

      {!loading && noScopeCount > 0 && (
        <Alert
          type="warning"
          showIcon
          className="tw-mb-4"
          message={`${noScopeCount} tiêu chí chưa có phạm vi áp dụng nên đang ngưng. Chọn phạm vi để dùng lại.`}
          action={
            <Button size="small" onClick={() => setStatusFilter("no_scope")}>
              Xem
            </Button>
          }
        />
      )}

      {!loading && staleItems.length > 0 && (
        <Alert
          type="warning"
          showIcon
          className="tw-mb-4"
          message={`${staleItems.length} tiêu chí đang gán vào phòng ban / bộ phận đã ngưng trên Hi-TimeSheet${
            noUnitsCount ? `, trong đó ${noUnitsCount} tiêu chí không còn bộ phận nào để chấm` : ""
          }. Hãy sửa và chọn lại phạm vi.`}
          action={
            <Button size="small" onClick={() => setStatusFilter("stale")}>
              Xem
            </Button>
          }
        />
      )}

      {isMobile ? (
        <Spin spinning={loading}>
          <div className="tw-flex tw-flex-col tw-gap-3">
            {filtered.length === 0 && <Card>{emptyText}</Card>}
            {filtered.map((item) => (
              <Card key={item.id_criteria} size="small">
                <div className="tw-flex tw-justify-between tw-gap-2">
                  <div className="tw-min-w-0">
                    <div className="tw-text-sm tw-text-gray-500">
                      {item.codename} · {item.name_category} ·{" "}
                      {item.version_no ? `v${item.version_no}` : "—"}
                    </div>
                    <div className="tw-font-semibold">{item.name_criteria}</div>
                  </div>
                  <Switch
                    checked={item.is_active}
                    disabled={!canEdit}
                    aria-label={`Đang dùng ${item.codename}`}
                    onChange={() => toggleActive(item)}
                  />
                </div>
                <div className="tw-text-sm tw-text-gray-500 tw-my-1">{item.description}</div>
                <div className="tw-my-2">{renderFailing(item)}</div>
                <div className="tw-mb-2">
                  <ScopeSummary
                    scope={item}
                    index={units.index}
                    fallbackNames={staleFallback(item)}
                    max={4}
                  />
                </div>
                {renderActions(item)}
              </Card>
            ))}
          </div>
        </Spin>
      ) : (
        <Table
          rowKey="id_criteria"
          columns={columns}
          dataSource={filtered}
          loading={loading}
          scroll={{ x: 1300 }}
          pagination={{ pageSize: 20, showSizeChanger: false, hideOnSinglePage: true }}
          locale={{ emptyText }}
        />
      )}

      <CriteriaFormModal
        open={modal.open}
        editing={modal.editing}
        categories={categories}
        units={units}
        onClose={() => setModal((prev) => ({ ...prev, open: false }))}
        onSaved={async () => {
          setModal((prev) => ({ ...prev, open: false }));
          await loadCriteria();
        }}
      />
      <VersionDrawer
        criteria={historyOf}
        categories={categories}
        units={units}
        onClose={() => setHistoryOf(null)}
      />
    </>
  );
};

export default CriteriaV2Page;
