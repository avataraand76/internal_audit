// frontend/src/components/criteriaV2/CriteriaFormModal.js
// Thêm / sửa tiêu chí kèm phạm vi áp dụng. Sửa = tạo phiên bản mới (nếu có thay đổi),
// chỉ áp dụng cho đợt chấm điểm tạo sau.
import React, { useEffect, useState } from "react";
import { Alert, Form, Modal, Select, Tabs, message } from "antd";
import axios from "axios";
import API_URL from "../../data/api";
import {
  CodenameField,
  DescriptionField,
  FailingPointFields,
  NameField,
} from "../criteria/CriteriaFields";
import ScopeTree from "./ScopeTree";
import { pruneScope } from "./scope";
import { apiErrorMessage } from "./labels";

const EMPTY = {
  codename: "",
  name_criteria: "",
  description: "",
  failing_point_type: 0,
  red_star: 0,
  id_category: null,
  phong_ban_ids: [],
  bo_phan_ids: [],
};

const pickForm = (criteria) =>
  Object.fromEntries(Object.keys(EMPTY).map((key) => [key, criteria?.[key] ?? EMPTY[key]]));

const staleNames = (stale) =>
  [...stale.phongBan, ...stale.boPhan].map((item) => item.name).join(", ");

const CriteriaFormModal = ({ open, editing, categories, units, onClose, onSaved }) => {
  const [form, setForm] = useState(EMPTY);
  const [tab, setTab] = useState("info");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      const next = pickForm(editing);
      // Bỏ sẵn đơn vị đã ngưng trên Hi-TimeSheet để người sửa chọn lại
      setForm(editing?.stale ? { ...next, ...pruneScope(next, units.index) } : next);
      setTab(editing?.stale ? "scope" : "info");
    }
  }, [open, editing, units.index]);

  const change = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const missingInfo = !form.codename.trim() || !form.name_criteria.trim() || !form.id_category;
  const missingScope = !form.phong_ban_ids.length;

  const handleSave = async () => {
    if (missingInfo) return setTab("info");
    if (missingScope) return setTab("scope");
    setSaving(true);
    try {
      const response = editing
        ? await axios.put(`${API_URL}/v2/criteria/${editing.id_criteria}`, form)
        : await axios.post(`${API_URL}/v2/criteria`, form);
      const result = response.data;
      if (editing && !result.data.versionCreated) message.info(result.message);
      else message.success(result.message);
      onSaved();
    } catch (error) {
      message.error(apiErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const id = editing ? "edit-v2" : "new-v2";

  return (
    <Modal
      open={open}
      title={
        editing ? `Sửa tiêu chí ${editing.codename} (đang ở phiên bản ${editing.version_no})` : "Thêm tiêu chí"
      }
      okText={editing ? "Lưu phiên bản mới" : "Thêm"}
      cancelText="Hủy"
      width={720}
      destroyOnClose
      confirmLoading={saving}
      onOk={handleSave}
      onCancel={saving ? undefined : onClose}
    >
      {editing && (
        <Alert
          type="info"
          showIcon
          className="tw-mb-3"
          message="Thay đổi chỉ áp dụng cho các đợt chấm điểm tạo sau khi lưu. Đợt đã tạo và báo cáo cũ giữ nguyên phiên bản cũ."
        />
      )}
      {editing?.stale && (
        <Alert
          type="warning"
          showIcon
          className="tw-mb-3"
          message={`Đã ngưng trên Hi-TimeSheet, sẽ bỏ khỏi phạm vi khi lưu: ${staleNames(editing.stale)}`}
        />
      )}
      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: "info",
            label: (
              <span className={missingInfo ? "tw-text-red-500" : undefined}>
                Thông tin
              </span>
            ),
            children: (
              <Form layout="vertical" requiredMark={false}>
                <div className="tw-grid tw-grid-cols-1 sm:tw-grid-cols-[180px_1fr] tw-gap-x-3">
                  <CodenameField
                    idPrefix={id}
                    value={form.codename}
                    onChange={change}
                    required
                  />
                  <Form.Item label="Hạng mục" htmlFor={`${id}-category`} required>
                    <Select
                      id={`${id}-category`}
                      placeholder="Chọn hạng mục"
                      value={form.id_category}
                      onChange={(value) => change({ id_category: value })}
                      options={categories.map((category) => ({
                        value: category.id,
                        label: category.name,
                      }))}
                    />
                  </Form.Item>
                </div>
                <NameField idPrefix={id} value={form.name_criteria} onChange={change} required />
                <DescriptionField idPrefix={id} value={form.description} onChange={change} />
                <FailingPointFields
                  idPrefix={id}
                  failingPointType={form.failing_point_type}
                  redStar={Boolean(form.red_star)}
                  onChange={change}
                />
              </Form>
            ),
          },
          {
            key: "scope",
            label: (
              <span className={missingScope ? "tw-text-red-500" : undefined}>
                Phạm vi áp dụng ({form.phong_ban_ids.length})
              </span>
            ),
            children: (
              <ScopeTree
                companies={units.companies}
                index={units.index}
                value={{ phong_ban_ids: form.phong_ban_ids, bo_phan_ids: form.bo_phan_ids }}
                onChange={change}
              />
            ),
          },
        ]}
      />
    </Modal>
  );
};

export default CriteriaFormModal;
