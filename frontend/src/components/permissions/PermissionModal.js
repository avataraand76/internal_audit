// frontend/src/components/permissions/PermissionModal.js
import React, { useEffect, useRef, useState } from "react";
import { Button, Input, Modal, Radio, Select, Spin, message } from "antd";
import axios from "axios";
import API_URL from "../../data/api";
import ScopeTree from "../criteriaV2/ScopeTree";
import ScopeSummary from "../criteriaV2/ScopeSummary";
import { pruneScope } from "../criteriaV2/scope";
import {
  ROLES,
  USER_TYPES,
  apiErrorMessage,
  isSameUser,
  userPath,
} from "./roles";

const SEARCH_DELAY = 300;
const MIN_PASSWORD = 6;
const EMPTY_CT = { ma_nv: "", ten_nv: "", password: "" };
const EMPTY_UNIT = { phong_ban_ids: [], bo_phan_ids: [] };

const employeeText = (employee) =>
  [employee.ma_nv, employee.ten_nv, employee.ten_bo_phan]
    .filter(Boolean)
    .join(" - ");

// Ô chọn nhân viên, tìm trực tiếp trong dữ liệu Hi-TimeSheet
const EmployeeSelect = ({ value, onChange }) => {
  const [employees, setEmployees] = useState([]);
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = keyword.trim();
    if (q.length < 2) {
      setEmployees([]);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const response = await axios.get(`${API_URL}/permissions/employees`, {
          params: { q },
        });
        if (!cancelled) setEmployees(response.data.data);
      } catch (error) {
        if (!cancelled) message.error(apiErrorMessage(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, SEARCH_DELAY);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [keyword]);

  let emptyText = "Nhập ít nhất 2 ký tự để tìm";
  if (loading) emptyText = <Spin size="small" />;
  else if (keyword.trim().length >= 2) emptyText = "Không tìm thấy nhân viên";

  return (
    <Select
      id="permission-employee"
      className="tw-w-full"
      showSearch
      filterOption={false}
      placeholder="Nhập mã nhân viên hoặc họ tên"
      notFoundContent={emptyText}
      onSearch={setKeyword}
      value={value ? { value: value.ma_nv, label: employeeText(value) } : null}
      labelInValue
      onChange={(option) =>
        onChange(employees.find((item) => item.ma_nv === option.value))
      }
      options={employees.map((employee) => ({
        value: employee.ma_nv,
        label: employeeText(employee),
      }))}
    />
  );
};

const ScopeSelect = ({ id, label, options, value, onChange }) => {
  const allIds = options.map((option) => option.id);
  const isAllSelected = value.length === allIds.length;

  return (
    <div>
      <div className="tw-flex tw-items-center tw-justify-between">
        <label htmlFor={id}>
          {label} <span className="text-danger">*</span>
        </label>
        <Button
          type="link"
          size="small"
          className="!tw-px-0"
          onClick={() => onChange(isAllSelected ? [] : allIds)}
        >
          {isAllSelected ? "Bỏ chọn tất cả" : "Chọn tất cả"}
        </Button>
      </div>
      <Select
        id={id}
        mode="multiple"
        allowClear
        className="tw-w-full"
        placeholder="Chọn một hoặc nhiều"
        optionFilterProp="label"
        options={options.map((option) => ({
          value: option.id,
          label: option.name,
        }))}
        value={value}
        onChange={onChange}
      />
    </div>
  );
};

// Tài khoản Công Tiến: mã, họ tên, mật khẩu đăng nhập KSNB
const CongTienFields = ({ value, onChange, isEditing, passwordOptional }) => {
  const set = (field) => (e) => onChange({ ...value, [field]: e.target.value });
  return (
    <div className="tw-flex tw-flex-col tw-gap-3">
      <div className="tw-flex tw-gap-3">
        <div className="tw-w-[120px]">
          <label htmlFor="ct-ma-nv" className="tw-block tw-mb-1">
            Mã NV <span className="text-danger">*</span>
          </label>
          <Input
            id="ct-ma-nv"
            maxLength={5}
            inputMode="numeric"
            disabled={isEditing}
            value={value.ma_nv}
            onChange={(e) =>
              onChange({ ...value, ma_nv: e.target.value.replace(/\D/g, "") })
            }
          />
        </div>
        <div className="tw-flex-1">
          <label htmlFor="ct-ten-nv" className="tw-block tw-mb-1">
            Họ tên <span className="text-danger">*</span>
          </label>
          <Input
            id="ct-ten-nv"
            maxLength={50}
            value={value.ten_nv}
            onChange={set("ten_nv")}
          />
        </div>
      </div>
      <div>
        <label htmlFor="ct-password" className="tw-block tw-mb-1">
          Mật khẩu {!passwordOptional && <span className="text-danger">*</span>}
        </label>
        <Input.Password
          id="ct-password"
          autoComplete="new-password"
          placeholder={
            passwordOptional
              ? "Để trống nếu giữ mật khẩu cũ"
              : `Tối thiểu ${MIN_PASSWORD} ký tự`
          }
          value={value.password}
          onChange={set("password")}
        />
      </div>
    </div>
  );
};

// Phạm vi khắc phục theo phòng ban / bộ phận Hi-TimeSheet: phần tự động (người phụ trách trên
// Hi-TimeSheet) chỉ hiển thị, phần phân công thêm thì chọn trên cây.
const UnitFields = ({ units, autoUnit, value, onChange }) => (
  <div className="tw-flex tw-flex-col tw-gap-2">
    {autoUnit && (
      <div>
        <div className="tw-text-sm tw-text-gray-500 tw-mb-1">
          Đang phụ trách trên Hi-TimeSheet (tự động):
        </div>
        <ScopeSummary scope={autoUnit} index={units.index} max={10} />
      </div>
    )}
    <div>
      {autoUnit ? (
        "Phân công thêm"
      ) : (
        <>
          Phòng ban / bộ phận phụ trách <span className="text-danger">*</span>
        </>
      )}
    </div>
    <ScopeTree
      companies={units.companies}
      index={units.index}
      value={value}
      onChange={onChange}
      locked={autoUnit}
    />
  </div>
);

// editing = null: thêm mới; ngược lại là dòng đang sửa.
// units: cây phòng ban / bộ phận Hi-TimeSheet; null (cấu trúc cũ) thì chọn theo xưởng/phòng.
const PermissionModal = ({
  open,
  editing,
  users,
  options,
  units,
  currentUser,
  onClose,
  onSaved,
}) => {
  const [userType, setUserType] = useState("VLH");
  const [employee, setEmployee] = useState(null);
  const [ctAccount, setCtAccount] = useState(EMPTY_CT);
  const [role, setRole] = useState("supervised");
  const [categoryIds, setCategoryIds] = useState([]);
  const [workshopIds, setWorkshopIds] = useState([]);
  const [unit, setUnit] = useState(EMPTY_UNIT);
  const [saving, setSaving] = useState(false);
  const usersRef = useRef(users);
  usersRef.current = users;
  const unitsRef = useRef(units);
  unitsRef.current = units;

  const fillAccess = (user) => {
    setRole(user?.role || "supervised");
    setCategoryIds(user?.categoryIds || []);
    setWorkshopIds(user?.workshopIds || []);
    setUnit(
      user?.unit && unitsRef.current
        ? pruneScope(user.unit, unitsRef.current.index)
        : EMPTY_UNIT
    );
  };

  useEffect(() => {
    if (!open) return;
    setUserType(editing?.user_type || "VLH");
    setEmployee(editing?.user_type === "VLH" ? editing : null);
    setCtAccount(
      editing?.user_type === "CT"
        ? { ma_nv: editing.ma_nv, ten_nv: editing.ten_nv || "", password: "" }
        : EMPTY_CT
    );
    fillAccess(editing);
  }, [open, editing]);

  const handleEmployeeChange = (selected) => {
    // Người đã có quyền thì nạp quyền hiện tại để không ghi đè nhầm
    const existing = usersRef.current.find((user) =>
      isSameUser(user, { ...selected, user_type: "VLH" })
    );
    setEmployee(existing || selected);
    if (existing) {
      fillAccess(existing);
      message.info("Nhân viên này đã có quyền, bạn đang sửa quyền hiện tại.");
    }
  };

  const target =
    userType === "VLH"
      ? employee && { ...employee, user_type: "VLH" }
      : { ...ctAccount, user_type: "CT" };
  const existingCt =
    userType === "CT" &&
    !editing &&
    users.find((user) => isSameUser(user, target));
  const isEditingCt = Boolean(editing) || Boolean(existingCt);

  const isSelf = isSameUser(target, currentUser);
  const isAccountValid =
    userType === "VLH"
      ? Boolean(employee)
      : ctAccount.ma_nv.length > 0 &&
        ctAccount.ten_nv.trim().length > 0 &&
        (ctAccount.password
          ? ctAccount.password.length >= MIN_PASSWORD
          : isEditingCt);
  const byUnit = role === "supervised" && Boolean(units);
  const autoUnit = userType === "VLH" ? employee?.autoUnit : null;
  const hasRemediationScope = byUnit
    ? unit.phong_ban_ids.length > 0 || Boolean(autoUnit)
    : workshopIds.length > 0;
  const isValid =
    isAccountValid &&
    (role === "admin" ||
      (role === "supervisor" && categoryIds.length > 0) ||
      (role === "supervised" && hasRemediationScope));

  const handleSave = async () => {
    setSaving(true);
    try {
      const body = { role, categoryIds, workshopIds, unit };
      if (userType === "CT") {
        body.ten_nv = ctAccount.ten_nv.trim();
        if (ctAccount.password) body.password = ctAccount.password;
      }
      await axios.put(`${API_URL}${userPath(target)}`, body);
      message.success("Đã lưu phân quyền");
      onSaved();
    } catch (error) {
      message.error(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={editing ? "Sửa phân quyền" : "Thêm phân quyền"}
      okText="Lưu"
      cancelText="Hủy"
      width={byUnit ? 680 : 560}
      destroyOnClose
      confirmLoading={saving}
      okButtonProps={{ disabled: !isValid }}
      onOk={handleSave}
      onCancel={saving ? undefined : onClose}
    >
      <div className="tw-flex tw-flex-col tw-gap-4 tw-py-2">
        <div>
          <div className="tw-mb-1">Loại người dùng</div>
          <Radio.Group
            value={userType}
            disabled={Boolean(editing)}
            onChange={(e) => {
              setUserType(e.target.value);
              setEmployee(null);
              setCtAccount(EMPTY_CT);
              fillAccess(null);
            }}
          >
            {Object.entries(USER_TYPES).map(([value, item]) => (
              <Radio key={value} value={value}>
                {item.label}
              </Radio>
            ))}
          </Radio.Group>
          <div className="tw-text-sm tw-text-gray-500 tw-mt-1">
            {USER_TYPES[userType].description}.
          </div>
        </div>

        {userType === "VLH" ? (
          <div>
            <label htmlFor="permission-employee" className="tw-block tw-mb-1">
              Nhân viên {!editing && <span className="text-danger">*</span>}
            </label>
            {editing ? (
              <div className="tw-font-semibold">{employeeText(editing)}</div>
            ) : (
              <EmployeeSelect value={employee} onChange={handleEmployeeChange} />
            )}
          </div>
        ) : (
          <>
            <CongTienFields
              value={ctAccount}
              onChange={setCtAccount}
              isEditing={Boolean(editing)}
              passwordOptional={isEditingCt}
            />
            {existingCt && (
              <div className="tw-text-sm tw-text-orange-500 -tw-mt-2">
                Mã này đã có tài khoản Công Tiến ({existingCt.ten_nv}). Lưu sẽ
                ghi đè họ tên và quyền hiện tại.
              </div>
            )}
          </>
        )}

        <div>
          <div className="tw-mb-1">Vai trò</div>
          <Radio.Group
            value={role}
            onChange={(e) => setRole(e.target.value)}
            // Không cho tự hạ quyền, tránh hệ thống không còn admin nào
            disabled={isSelf}
            className="tw-flex tw-flex-col tw-gap-2"
          >
            {Object.entries(ROLES).map(([value, item]) => (
              <Radio key={value} value={value}>
                <span className="tw-font-medium">{item.label}</span>
                <span className="tw-block tw-text-sm tw-text-gray-500">
                  {item.description}
                </span>
              </Radio>
            ))}
          </Radio.Group>
          {isSelf && (
            <div className="tw-text-sm tw-text-gray-500 tw-mt-2">
              Bạn không thể tự đổi vai trò của mình.
            </div>
          )}
        </div>

        {role === "supervisor" && (
          <ScopeSelect
            id="permission-categories"
            label="Hạng mục được chấm"
            options={options.categories}
            value={categoryIds}
            onChange={setCategoryIds}
          />
        )}
        {byUnit && (
          <UnitFields
            units={units}
            autoUnit={autoUnit}
            value={unit}
            onChange={setUnit}
          />
        )}
        {role === "supervised" && !byUnit && (
          <ScopeSelect
            id="permission-workshops"
            label="Xưởng/phòng phụ trách"
            options={options.workshops}
            value={workshopIds}
            onChange={setWorkshopIds}
          />
        )}
      </div>
    </Modal>
  );
};

export default PermissionModal;
