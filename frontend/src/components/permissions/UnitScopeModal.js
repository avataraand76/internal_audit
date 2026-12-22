// frontend/src/components/permissions/UnitScopeModal.js
// Chế độ test: phân công khắc phục (tay) theo phòng ban / bộ phận Hi-TimeSheet.
// user = null: phân công cho nhân viên mới (chọn trong Hi-TimeSheet, không cần tài khoản KSNB).
// Phần tự động (người phụ trách trên Hi-TimeSheet) chỉ hiển thị, không sửa ở đây.
import React, { useEffect, useState } from "react";
import { Alert, Modal, message } from "antd";
import axios from "axios";
import API_URL from "../../data/api";
import ScopeTree from "../criteriaV2/ScopeTree";
import ScopeSummary from "../criteriaV2/ScopeSummary";
import { pruneScope } from "../criteriaV2/scope";
import { EmployeeSelect, employeeText } from "./PermissionModal";
import { apiErrorMessage } from "./roles";

const EMPTY = { phong_ban_ids: [], bo_phan_ids: [] };

const UnitScopeModal = ({ open, user, users, units, onClose, onSaved }) => {
  const [target, setTarget] = useState(null);
  const [scope, setScope] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTarget(user || null);
    setScope(user?.unit && units ? pruneScope(user.unit, units.index) : EMPTY);
  }, [open, user, units]);

  // Chọn nhân viên mới: người đã có trong danh sách thì nạp phân công hiện tại
  const handleEmployee = (employee) => {
    const existing = users.find(
      (item) => item.user_type === "VLH" && item.ma_nv === employee.ma_nv
    );
    setTarget(existing || { ...employee, user_type: "VLH" });
    setScope(existing?.unit && units ? pruneScope(existing.unit, units.index) : EMPTY);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await axios.put(
        `${API_URL}/permissions/units/${target.user_type || "VLH"}/${encodeURIComponent(
          target.ma_nv
        )}`,
        scope
      );
      message.success("Đã lưu phân công khắc phục");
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
      title={
        user
          ? `Phân công khắc phục · ${user.ma_nv} - ${user.ten_nv}`
          : "Phân công khắc phục"
      }
      okText="Lưu"
      cancelText="Hủy"
      width={680}
      destroyOnClose
      confirmLoading={saving}
      okButtonProps={{ disabled: !target || !scope.phong_ban_ids.length }}
      onOk={handleSave}
      onCancel={saving ? undefined : onClose}
    >
      <div className="tw-flex tw-flex-col tw-gap-3">
        {!user && (
          <div>
            <label htmlFor="permission-employee" className="tw-block tw-mb-1">
              Nhân viên <span className="text-danger">*</span>
            </label>
            <EmployeeSelect value={target} onChange={handleEmployee} />
            {target && (
              <div className="tw-text-sm tw-text-gray-500 tw-mt-1">
                {employeeText(target)}
              </div>
            )}
          </div>
        )}
        {target?.autoUnit && units && (
          <div>
            <div className="tw-text-sm tw-text-gray-500 tw-mb-1">
              Đang phụ trách trên Hi-TimeSheet (tự động):
            </div>
            <ScopeSummary
              scope={target.autoUnit}
              index={units.index}
              max={10}
            />
          </div>
        )}
        <Alert
          type="info"
          showIcon
          message="Người được phân công tải được ảnh khắc phục và xem lỗi của các bộ phận được chọn, cộng thêm phần đang phụ trách trên Hi-TimeSheet."
        />
        {units && (
          <ScopeTree
            companies={units.companies}
            index={units.index}
            value={scope}
            onChange={setScope}
            locked={target?.autoUnit}
          />
        )}
      </div>
    </Modal>
  );
};

export default UnitScopeModal;
