// frontend/src/components/daily/CriterionFormModal.js
// Thêm / sửa một tiêu chí trong bản đang sửa của checklist, chọn được nhóm khác để chuyển sang.
import React, { useEffect, useState } from "react";
import { Alert, Button, Form, Modal, Select } from "antd";
import { DescriptionField, NameField } from "../criteria/CriteriaFields";
import { CriterionItemsField } from "./CriterionItems";
import { MAX_ITEMS, newKey, parseLines } from "./checklistDraft";

const MAX_NAME = 255;
const EMPTY = { name_criteria: "", description: "", items: [] };

// target: null = đóng; { groupKey, criterion } với criterion = null khi thêm mới
const CriterionFormModal = ({ target, groups, onClose, onSubmit }) => {
  const [form, setForm] = useState(EMPTY);
  const [groupKey, setGroupKey] = useState(null);
  const editing = target?.criterion;

  useEffect(() => {
    if (!target) return;
    setForm(target.criterion || EMPTY);
    setGroupKey(target.groupKey);
  }, [target]);

  const change = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const name = form.name_criteria.trim();
  const items = form.items.map((item) => item.trim()).filter(Boolean);
  const problem =
    (name.length > MAX_NAME && `Tên tiêu chí tối đa ${MAX_NAME} ký tự.`) ||
    (items.some((item) => item.length > MAX_NAME) && `Mỗi mục con tối đa ${MAX_NAME} ký tự.`) ||
    (items.length > MAX_ITEMS && `Mỗi tiêu chí tối đa ${MAX_ITEMS} mục con.`);
  const valid = name && !problem;

  // Dán cả câu hỏi kèm các mục: dòng đầu là tên, các dòng sau là mục con
  const pasteName = (event) => {
    const [first, ...rest] = parseLines(event.clipboardData.getData("text"));
    if (!rest.length || name) return;
    event.preventDefault();
    change({ name_criteria: first, items: [...items, ...rest] });
  };

  const submit = () => {
    onSubmit(groupKey, {
      ...form,
      key: editing?.key || newKey(),
      name_criteria: name,
      description: form.description.trim(),
      items,
    });
  };

  return (
    <Modal
      open={Boolean(target)}
      title={editing ? "Sửa tiêu chí" : "Thêm tiêu chí"}
      width={640}
      onCancel={onClose}
      footer={[
        <Button key="cancel" onClick={onClose}>
          Hủy
        </Button>,
        !editing && (
          <Button
            key="more"
            disabled={!valid}
            onClick={() => {
              submit();
              setForm(EMPTY);
            }}
          >
            Thêm và nhập tiếp
          </Button>
        ),
        <Button
          key="ok"
          type="primary"
          disabled={!valid}
          onClick={() => {
            submit();
            onClose();
          }}
        >
          {editing ? "Xong" : "Thêm"}
        </Button>,
      ]}
    >
      <Form layout="vertical" requiredMark={false}>
        <Form.Item label="Nhóm tiêu chí" htmlFor="daily-group">
          <Select
            id="daily-group"
            value={groupKey}
            onChange={setGroupKey}
            options={groups.map((group, i) => ({
              value: group.key,
              label: `${i + 1}. ${group.name_group}`,
            }))}
          />
        </Form.Item>
        <div onPaste={pasteName}>
          <NameField idPrefix="daily" value={form.name_criteria} onChange={change} />
        </div>
        <CriterionItemsField items={form.items} onChange={(next) => change({ items: next })} />
        <DescriptionField idPrefix="daily" value={form.description} onChange={change} />
        {problem && <Alert type="error" showIcon message={problem} />}
      </Form>
    </Modal>
  );
};

export default CriterionFormModal;
