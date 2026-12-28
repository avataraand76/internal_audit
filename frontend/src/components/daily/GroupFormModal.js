// frontend/src/components/daily/GroupFormModal.js
// Thêm nhóm tiêu chí hoặc đổi tên, đối tượng áp dụng của nhóm trong bản đang sửa. Điểm trừ chỉ nhập khi nhóm chưa lưu;
// nhóm đã lưu thì đổi điểm trừ ở GroupPointsModal vì có ngày áp dụng.
import React, { useEffect, useState } from "react";
import { Form, Input, InputNumber, Modal, Select } from "antd";
import { ROLE_OPTIONS, sortRoles } from "./roles";

// editing: null = đóng; {} = thêm mới; nhóm = đang sửa
const GroupFormModal = ({ editing, maxScore, defaultDeduct, onClose, onSubmit }) => {
  const [name, setName] = useState("");
  const [roles, setRoles] = useState([]);
  const [points, setPoints] = useState(defaultDeduct);
  const isSaved = Boolean(editing?.id_group);

  useEffect(() => {
    if (!editing) return;
    setName(editing.name_group || "");
    setRoles(editing.roles || []);
    setPoints(editing.deduct_points ?? defaultDeduct);
  }, [editing, defaultDeduct]);

  const valid = name.trim() && (isSaved || typeof points === "number");
  const submit = () => {
    if (!valid) return;
    onSubmit({
      name_group: name.trim(),
      roles: sortRoles(roles),
      ...(isSaved ? {} : { deduct_points: points }),
    });
  };

  return (
    <Modal
      open={Boolean(editing)}
      title={editing?.key ? "Sửa nhóm tiêu chí" : "Thêm nhóm tiêu chí"}
      okText={editing?.key ? "Xong" : "Thêm nhóm"}
      cancelText="Hủy"
      okButtonProps={{ disabled: !valid }}
      onOk={submit}
      onCancel={onClose}
    >
      <Form layout="vertical" requiredMark={false} onFinish={submit}>
        <Form.Item label="Tên nhóm" htmlFor="group-name">
          <Input
            id="group-name"
            maxLength={255}
            placeholder="Ví dụ: An toàn lao động"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Form.Item>
        <Form.Item
          label="Đối tượng áp dụng"
          htmlFor="group-roles"
          extra="Để trống là mọi người. Quản đốc chỉ có trong phiếu của bộ phận Quản lý xưởng. Nhóm không có công nhân thì chỉ kiểm soát viên và admin chấm."
        >
          <Select
            id="group-roles"
            mode="multiple"
            allowClear
            showSearch={false}
            placeholder="Mọi người"
            options={ROLE_OPTIONS}
            value={roles}
            onChange={setRoles}
          />
        </Form.Item>
        {!isSaved && (
          <Form.Item
            label="Điểm trừ"
            htmlFor="group-new-points"
            extra="Không đạt một hay nhiều tiêu chí trong nhóm đều trừ điểm của cả nhóm, một lần."
          >
            <InputNumber
              id="group-new-points"
              className="!tw-w-[170px]"
              min={0}
              max={maxScore}
              step={0.5}
              addonAfter="điểm"
              value={points}
              onChange={setPoints}
            />
          </Form.Item>
        )}
        {/* Nhấn Enter trong ô tên là lưu */}
        <button type="submit" hidden />
      </Form>
    </Modal>
  );
};

export default GroupFormModal;
