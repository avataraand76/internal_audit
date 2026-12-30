// frontend/src/components/daily/CriterionFormModal.js
// Thêm / sửa một tiêu chí trong bản đang sửa của checklist, chọn được nhóm khác để chuyển sang.
import React, { useEffect, useState } from "react";
import { Alert, Button, Form, Input, Modal, Select } from "antd";
import { DescriptionField, NameField } from "../criteria/CriteriaFields";
import { CriterionItemsField } from "./CriterionItems";
import {
  MAX_FAIL_TEXT,
  MAX_ITEMS,
  failTextOf,
  newKey,
  parseLines,
  toItemRows,
} from "./checklistDraft";

const MAX_NAME = 255;
// rows: mục con kèm câu khi không đạt (toItemRows)
const EMPTY = { name_criteria: "", fail_text: "", description: "", rows: [] };
const toForm = ({ items, item_fail_texts, ...criterion }) => ({
  ...criterion,
  rows: toItemRows({ items, item_fail_texts }),
});
const oneLine = (value) => value.trim().replace(/\s+/g, " ");

// target: null = đóng; { groupKey, criterion } với criterion = null khi thêm mới
const CriterionFormModal = ({
  target,
  audiences,
  groups,
  onClose,
  onSubmit,
}) => {
  const [form, setForm] = useState(EMPTY);
  const [groupKey, setGroupKey] = useState(null);
  const editing = target?.criterion;

  useEffect(() => {
    if (!target) return;
    setForm(target.criterion ? toForm(target.criterion) : EMPTY);
    setGroupKey(target.groupKey);
  }, [target]);

  const change = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const name = form.name_criteria.trim();
  const rows = form.rows.filter((row) => row.item.trim());
  const items = rows.map((row) => row.item.trim());
  const problem =
    (name.length > MAX_NAME && `Tên tiêu chí tối đa ${MAX_NAME} ký tự.`) ||
    (items.some((item) => item.length > MAX_NAME) &&
      `Mỗi mục con tối đa ${MAX_NAME} ký tự.`) ||
    (items.length > MAX_ITEMS && `Mỗi tiêu chí tối đa ${MAX_ITEMS} mục con.`);
  const valid = name && !problem;

  // Dán cả câu hỏi kèm các mục: dòng đầu là tên, các dòng sau là mục con
  const pasteName = (event) => {
    const [first, ...rest] = parseLines(event.clipboardData.getData("text"));
    if (!rest.length || name) return;
    event.preventDefault();
    change({
      name_criteria: first,
      rows: [...rows, ...rest.map((item) => ({ item, failText: null }))],
    });
  };

  const submit = () => {
    const { rows: _, ...values } = form;
    onSubmit(groupKey, {
      ...values,
      key: editing?.key || newKey(),
      name_criteria: name,
      fail_text: oneLine(form.fail_text),
      description: form.description.trim(),
      items,
      item_fail_texts: rows.map((row) => oneLine(failTextOf(row))),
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
            options={audiences
              .map((audience) => ({
                label: audience.name_audience,
                options: groups.flatMap((group, i) =>
                  group.audienceKey === audience.key
                    ? [
                        {
                          value: group.key,
                          label: `${i + 1}. ${group.name_group}`,
                        },
                      ]
                    : []
                ),
              }))
              .filter((item) => item.options.length)}
          />
        </Form.Item>
        <div onPaste={pasteName}>
          <NameField
            idPrefix="daily"
            value={form.name_criteria}
            onChange={change}
          />
        </div>
        <Form.Item
          label="Câu ghi chú nội dung thực hiện chưa tốt"
          htmlFor="daily-fail-text"
          extra="NLĐ sẽ thấy ghi chú này khi xác nhận lương ngày. Để trống sẽ gửi theo tên tiêu chí."
        >
          <Input.TextArea
            id="daily-fail-text"
            autoSize={{ minRows: 2, maxRows: 5 }}
            maxLength={MAX_FAIL_TEXT}
            placeholder="Ví dụ: Công nhân không tắt máy khi rời vị trí làm việc"
            value={form.fail_text}
            onChange={(e) => change({ fail_text: e.target.value })}
          />
        </Form.Item>
        <CriterionItemsField
          rows={form.rows}
          onChange={(next) => change({ rows: next })}
        />
        <DescriptionField
          idPrefix="daily"
          value={form.description}
          onChange={change}
        />
        {problem && <Alert type="error" showIcon message={problem} />}
      </Form>
    </Modal>
  );
};

export default CriterionFormModal;
