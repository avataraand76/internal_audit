// frontend/src/pages/PermissionsPage.js
// Khai báo phân quyền KSNB (chỉ admin): người VLH lấy từ Hi-TimeSheet,
// người Công Tiến khai báo tay kèm mật khẩu.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Result,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Tooltip,
  message,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import axios from "axios";
import API_URL from "../data/api";
import PermissionModal from "../components/permissions/PermissionModal";
import UnitScopeModal from "../components/permissions/UnitScopeModal";
import ScopeSummary from "../components/criteriaV2/ScopeSummary";
import { indexUnits } from "../components/criteriaV2/scope";
import {
  ROLES,
  USER_TYPES,
  apiErrorMessage,
  isSameUser,
  userKey,
  userPath,
} from "../components/permissions/roles";
import { useIsMobile } from "../hooks/useMediaQuery";
import { getSession } from "../utils/session";

// Bỏ dấu tiếng Việt để tìm "tuan" vẫn ra "TUẤN"
const normalize = (text) =>
  (text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

const PermissionsPage = () => {
  const isMobile = useIsMobile();
  const currentUser = useMemo(() => getSession(), []);
  const [users, setUsers] = useState([]);
  const [options, setOptions] = useState({ categories: [], workshops: [] });
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [modal, setModal] = useState({ open: false, editing: null });
  // Chế độ test: phân công khắc phục (user = null: phân công cho nhân viên mới)
  const [unitModal, setUnitModal] = useState({ open: false, user: null });
  // Chế độ test: bộ phận có tiêu chí áp dụng nhưng chưa có người khắc phục
  const [uncovered, setUncovered] = useState([]);
  const testMode = Boolean(options.testMode);
  const units = useMemo(
    () =>
      options.units
        ? { companies: options.units, index: indexUnits(options.units) }
        : null,
    [options.units]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [usersResponse, optionsResponse] = await Promise.all([
        axios.get(`${API_URL}/permissions/users`),
        axios.get(`${API_URL}/permissions/options`),
      ]);
      setUsers(usersResponse.data.data);
      setOptions(optionsResponse.data.data);
      if (optionsResponse.data.data.testMode) {
        const coverageResponse = await axios.get(
          `${API_URL}/permissions/coverage`
        );
        setUncovered(coverageResponse.data.data);
      }
    } catch (error) {
      if (error.response?.status === 403) setForbidden(true);
      else message.error(apiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredUsers = useMemo(() => {
    const search = normalize(keyword.trim());
    return users.filter(
      (user) =>
        (roleFilter === "all" || user.role === roleFilter) &&
        (typeFilter === "all" || user.user_type === typeFilter) &&
        normalize(
          [user.ma_nv, user.ten_nv, user.ten_bo_phan, user.ten_phong_ban].join(
            " "
          )
        ).includes(search)
    );
  }, [users, keyword, roleFilter, typeFilter]);

  // Xưởng/phòng chưa có ai đăng nhập được để tải ảnh khắc phục
  const uncoveredWorkshops = useMemo(() => {
    if (testMode) {
      return uncovered.map((item) => ({
        id: item.id,
        name: item.boPhan
          ? `${item.name}: ${item.boPhan.join(", ")}`
          : item.name,
      }));
    }
    const covered = new Set(
      users
        .filter((user) => user.is_working)
        .flatMap((user) => user.workshopIds)
    );
    return options.workshops.filter((workshop) => !covered.has(workshop.id));
  }, [users, options, testMode, uncovered]);

  const handleRevoke = (user) => {
    Modal.confirm({
      title: "Thu hồi quyền",
      content: `${user.ma_nv} - ${user.ten_nv} sẽ không đăng nhập được KSNB nữa. Lịch sử chấm điểm vẫn được giữ.`,
      okText: "Thu hồi",
      cancelText: "Hủy",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await axios.delete(`${API_URL}${userPath(user)}`);
          message.success("Đã thu hồi quyền");
          await load();
        } catch (error) {
          message.error(apiErrorMessage(error));
        }
      },
    });
  };

  const handleRemoveUnit = (user) => {
    Modal.confirm({
      title: "Bỏ phân công khắc phục",
      content: `${user.ma_nv} - ${user.ten_nv} sẽ không còn phạm vi được phân công.${
        user.autoUnit ? " Phần đang phụ trách trên Hi-TimeSheet vẫn giữ." : ""
      }`,
      okText: "Bỏ phân công",
      cancelText: "Hủy",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await axios.delete(
            `${API_URL}/permissions/units/${user.user_type}/${encodeURIComponent(user.ma_nv)}`
          );
          message.success("Đã bỏ phân công khắc phục");
          await load();
        } catch (error) {
          message.error(apiErrorMessage(error));
        }
      },
    });
  };

  const renderRole = (role) => (
    <Tag color={ROLES[role]?.color} className="!tw-m-0">
      {ROLES[role]?.label || "Không rõ"}
    </Tag>
  );

  const renderType = (type) => (
    <Tooltip title={USER_TYPES[type]?.description}>
      <Tag color={USER_TYPES[type]?.color} className="!tw-m-0">
        {USER_TYPES[type]?.label || type}
      </Tag>
    </Tooltip>
  );

  const renderScope = (user) => {
    if (user.role === "admin") return "Toàn bộ";
    if (testMode && user.role === "supervised" && units) {
      if (!user.autoUnit && !user.unit) {
        return <span className="text-danger">Chưa có phạm vi</span>;
      }
      return (
        <div className="tw-flex tw-flex-col tw-gap-1">
          {user.autoUnit && (
            <div className="tw-flex tw-gap-2">
              <Tooltip title="Người phụ trách trên Hi-TimeSheet, cập nhật tự động">
                <span className="tw-text-xs tw-text-gray-500 tw-whitespace-nowrap tw-pt-0.5">
                  Hi-TimeSheet
                </span>
              </Tooltip>
              <ScopeSummary scope={user.autoUnit} index={units.index} max={4} />
            </div>
          )}
          {user.unit && (
            <div className="tw-flex tw-gap-2">
              <span className="tw-text-xs tw-text-gray-500 tw-whitespace-nowrap tw-pt-0.5">
                Phân công
              </span>
              <ScopeSummary scope={user.unit} index={units.index} max={4} />
            </div>
          )}
        </div>
      );
    }
    const isSupervisor = user.role === "supervisor";
    const source = isSupervisor ? options.categories : options.workshops;
    const ids = isSupervisor ? user.categoryIds : user.workshopIds;
    if (!ids.length) return <span className="text-danger">Chưa chọn</span>;
    if (ids.length === source.length) {
      return isSupervisor ? "Tất cả hạng mục" : "Tất cả xưởng/phòng";
    }
    return (
      <div className="tw-flex tw-flex-wrap tw-gap-1">
        {source
          .filter((item) => ids.includes(item.id))
          .map((item) => (
            <Tag key={item.id} className="!tw-m-0">
              {item.name}
            </Tag>
          ))}
      </div>
    );
  };

  const renderName = (user) => (
    <div>
      <div>
        {user.ten_nv}{" "}
        {!user.is_working && (
          <Tooltip title="Đã nghỉ việc hoặc ngưng hoạt động trên Hi-TimeSheet nên không đăng nhập được">
            <Tag>Nghỉ việc</Tag>
          </Tooltip>
        )}
        {user.has_account === false && (
          <Tooltip title="Đăng nhập bằng tài khoản Hi-TimeSheet, không cần tài khoản KSNB">
            <Tag color="cyan">Tự động</Tag>
          </Tooltip>
        )}
      </div>
      {user.user_type === "VLH" &&
        normalize(user.ksnb_name) !== normalize(user.ten_nv) && (
          <div className="tw-text-sm tw-text-orange-500">
            Tên đang lưu ở KSNB: {user.ksnb_name || "(trống)"}
          </div>
        )}
    </div>
  );

  const renderActions = (user) => {
    const isSelf = isSameUser(user, currentUser);
    if (testMode) {
      const canEditUnit = user.role === "supervised" && user.is_working;
      return (
        <Space>
          <Tooltip
            title={
              canEditUnit
                ? "Phân công khắc phục"
                : user.is_working
                  ? "Admin và Kiểm soát viên đã xem được mọi bộ phận"
                  : "Nhân viên đã nghỉ việc"
            }
          >
            <Button
              icon={<EditOutlined />}
              aria-label={`Phân công khắc phục ${user.ten_nv}`}
              disabled={!canEditUnit}
              onClick={() => setUnitModal({ open: true, user })}
            />
          </Tooltip>
          {(user.unit || user.has_manual_unit) && (
            <Tooltip title="Bỏ phân công (giữ phần tự động từ Hi-TimeSheet)">
              <Button
                danger
                icon={<DeleteOutlined />}
                aria-label={`Bỏ phân công ${user.ten_nv}`}
                onClick={() => handleRemoveUnit(user)}
              />
            </Tooltip>
          )}
        </Space>
      );
    }
    return (
      <Space>
        <Tooltip title={user.is_working ? "Sửa" : "Nhân viên đã nghỉ việc"}>
          <Button
            icon={<EditOutlined />}
            aria-label={`Sửa quyền ${user.ten_nv}`}
            disabled={!user.is_working}
            onClick={() => setModal({ open: true, editing: user })}
          />
        </Tooltip>
        <Tooltip
          title={
            isSelf ? "Không thể tự thu hồi quyền của mình" : "Thu hồi quyền"
          }
        >
          <Button
            danger
            icon={<DeleteOutlined />}
            aria-label={`Thu hồi quyền ${user.ten_nv}`}
            disabled={isSelf}
            onClick={() => handleRevoke(user)}
          />
        </Tooltip>
      </Space>
    );
  };

  const columns = [
    { title: "Mã NV", dataIndex: "ma_nv", width: 90 },
    {
      title: "Cty",
      dataIndex: "user_type",
      width: 110,
      render: renderType,
    },
    {
      title: "Họ tên",
      key: "name",
      width: 260,
      render: (_, user) => renderName(user),
    },
    {
      title: "Bộ phận",
      key: "department",
      width: 200,
      render: (_, user) => user.ten_bo_phan || user.ten_phong_ban,
    },
    { title: "Vai trò", dataIndex: "role", width: 110, render: renderRole },
    {
      title: "Phạm vi phụ trách",
      key: "scope",
      render: (_, user) => renderScope(user),
    },
    {
      title: "Thao tác",
      key: "actions",
      width: 110,
      render: (_, user) => renderActions(user),
    },
  ];

  if (forbidden) {
    return (
      <Result
        status="403"
        title="Không có quyền truy cập"
        subTitle="Chỉ Admin mới được khai báo phân quyền."
      />
    );
  }

  const emptyText = <Empty description="Không có nhân viên nào" />;

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-mb-4">
        <h2 className="tw-text-xl tw-font-bold tw-m-0">Phân quyền</h2>
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <Input
            allowClear
            className="!tw-w-[260px]"
            prefix={<SearchOutlined className="tw-text-gray-400" />}
            placeholder="Tìm mã, họ tên, bộ phận"
            aria-label="Tìm mã, họ tên, bộ phận"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <Select
            aria-label="Loại người dùng"
            className="tw-w-[150px]"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: "all", label: "Tất cả cty" },
              ...Object.entries(USER_TYPES).map(([value, item]) => ({
                value,
                label: item.label,
              })),
            ]}
          />
          <Select
            aria-label="Vai trò"
            className="tw-w-[150px]"
            value={roleFilter}
            onChange={setRoleFilter}
            options={[
              { value: "all", label: "Tất cả vai trò" },
              ...Object.entries(ROLES).map(([value, item]) => ({
                value,
                label: item.label,
              })),
            ]}
          />
          {testMode ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setUnitModal({ open: true, user: null })}
            >
              Phân công khắc phục
            </Button>
          ) : (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setModal({ open: true, editing: null })}
            >
              Thêm phân quyền
            </Button>
          )}
        </div>
      </div>

      {testMode && (
        <Alert
          type="info"
          showIcon
          className="tw-mb-4"
          message="Chế độ test: người phụ trách phòng ban / bộ phận trên Hi-TimeSheet tự động được quyền khắc phục phần mình phụ trách. Có thể phân công thêm cho người khác. Thêm tài khoản, đổi vai trò, thu hồi quyền làm trên hệ thống chính thức."
        />
      )}

      {!loading && uncoveredWorkshops.length > 0 && (
        <Alert
          type="warning"
          showIcon
          className="tw-mb-4"
          message={`Chưa có người phụ trách khắc phục: ${uncoveredWorkshops
            .map((workshop) => workshop.name)
            .join("; ")}`}
        />
      )}

      {isMobile ? (
        <Spin spinning={loading}>
          <div className="tw-flex tw-flex-col tw-gap-3">
            {filteredUsers.length === 0 && <Card>{emptyText}</Card>}
            {filteredUsers.map((user) => (
              <Card key={userKey(user)} size="small">
                <div className="tw-flex tw-justify-between tw-gap-2">
                  <div className="tw-min-w-0">
                    <div className="tw-text-sm tw-text-gray-500">
                      {[user.ma_nv, user.ten_bo_phan || user.ten_phong_ban]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    <div className="tw-font-semibold">{renderName(user)}</div>
                  </div>
                  <div className="tw-flex tw-flex-col tw-items-end tw-gap-1">
                    {renderRole(user.role)}
                    {renderType(user.user_type)}
                  </div>
                </div>
                <div className="tw-my-2 tw-text-sm">{renderScope(user)}</div>
                {renderActions(user)}
              </Card>
            ))}
          </div>
        </Spin>
      ) : (
        <Table
          rowKey={userKey}
          columns={columns}
          dataSource={filteredUsers}
          loading={loading}
          scroll={{ x: 1000 }}
          pagination={{
            pageSize: 20,
            showSizeChanger: false,
            hideOnSinglePage: true,
          }}
          locale={{ emptyText }}
        />
      )}

      <UnitScopeModal
        open={unitModal.open}
        user={unitModal.user}
        users={users}
        units={units}
        onClose={() => setUnitModal({ open: false, user: null })}
        onSaved={() => {
          setUnitModal({ open: false, user: null });
          load();
        }}
      />
      <PermissionModal
        open={modal.open}
        editing={modal.editing}
        users={users}
        options={options}
        currentUser={currentUser}
        onClose={() => setModal((prev) => ({ ...prev, open: false }))}
        onSaved={() => {
          setModal((prev) => ({ ...prev, open: false }));
          load();
        }}
      />
    </>
  );
};

export default PermissionsPage;
