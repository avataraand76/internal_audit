// frontend/src/components/daily/AudienceFormModal.js
// Thêm, đổi tên hoặc chọn lại chức vụ của một nhóm áp dụng trong bản đang sửa.
import React, { useEffect, useState } from "react";
import { Checkbox, Form, Input, Modal } from "antd";
import { ROLE_OPTIONS, sortRoles } from "./audiences";

// editing: null = đóng; {} = thêm mới; nhóm áp dụng = đang sửa
const AudienceFormModal = ({ editing, onClose, onSubmit }) => {
  const [name, setName] = useState("");
  const [roles, setRoles] = useState([]);
  const isEditing = Boolean(editing?.key);

  useEffect(() => {
    if (!editing) return;
    setName(editing.name_audience || "");
    setRoles(editing.roles || []);
  }, [editing]);

  // Tính từ giá trị mới nhất: Checkbox.Group tính từ lần vẽ trước nên tick nhanh bị mất
  const toggleRole = (role) =>
    setRoles((prev) => (prev.includes(role) ? prev.filter((x) => x !== role) : [...prev, role]));

  const valid = Boolean(name.trim()) && roles.length > 0;
  const submit = () => {
    if (valid) onSubmit({ name_audience: name.trim(), roles: sortRoles(roles) });
  };

  return (
    <Modal
      open={Boolean(editing)}
      title={isEditing ? "Sửa nhóm áp dụng" : "Thêm nhóm áp dụng"}
      okText={isEditing ? "Xong" : "Thêm nhóm áp dụng"}
      cancelText="Hủy"
      okButtonProps={{ disabled: !valid }}
      onOk={submit}
      onCancel={onClose}
    >
      <Form layout="vertical" requiredMark={false} onFinish={submit}>
        <Form.Item label="Tên nhóm áp dụng" htmlFor="audience-name">
          <Input
            id="audience-name"
            maxLength={255}
            placeholder="Ví dụ: Tổ trưởng / quản lý"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Form.Item>
        <Form.Item label="Áp dụng cho" className="!tw-mb-0">
          <div className="tw-grid tw-grid-cols-2 sm:tw-grid-cols-3 tw-gap-2">
            {ROLE_OPTIONS.map(({ value, label }) => (
              <Checkbox
                key={value}
                checked={roles.includes(value)}
                onChange={() => toggleRole(value)}
              >
                {label}
              </Checkbox>
            ))}
          </div>
        </Form.Item>
        {/* Nhấn Enter trong ô tên là lưu */}
        <button type="submit" hidden />
      </Form>
    </Modal>
  );
};

export default AudienceFormModal;
