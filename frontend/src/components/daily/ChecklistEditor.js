// frontend/src/components/daily/ChecklistEditor.js
// Thông tin, phạm vi áp dụng, các nhóm áp dụng và nhóm tiêu chí của một checklist. Sửa trên bản nháp, bấm Lưu mới
// gửi cả checklist lên máy chủ: mỗi lần lưu là một phiên bản.
import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Form, Input, Modal, Radio, Switch, message } from "antd";
import { HistoryOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import ScopeSummary from "../criteriaV2/ScopeSummary";
import ScopeTree from "../criteriaV2/ScopeTree";
import { pruneScope } from "../criteriaV2/scope";
import { apiErrorMessage } from "../criteriaV2/labels";
import ChecklistGroups from "./ChecklistGroups";
import { toDraft, toPayload } from "./checklistDraft";
import { DAILY, SESSION } from "./schedule";

const staleNames = (stale) =>
  [...stale.phongBan, ...stale.boPhan].map((item) => item.name).join(", ");

// checklist: EMPTY_CHECKLIST khi tạo mới. Nơi dùng phải đổi `key` khi chọn checklist khác hoặc khi
// có phiên bản mới để bắt đầu lại từ dữ liệu trên máy chủ.
const ChecklistEditor = ({
  checklist,
  units,
  maxScore,
  defaultDeduct,
  onDirty,
  onSaved,
  onDiscard,
  onToggle,
  onHistory,
  onPointsSaved,
  onToggleGroup,
}) => {
  const [draft, setDraft] = useState(() => toDraft(checklist));
  const [scopeForm, setScopeForm] = useState(null); // null = đóng
  const [saving, setSaving] = useState(false);
  const isNew = !checklist.id_checklist;

  const change = (patch) => setDraft((prev) => ({ ...prev, ...patch }));
  const dirty = useMemo(
    () =>
      JSON.stringify(toPayload(draft)) !== JSON.stringify(toPayload(toDraft(checklist))),
    [draft, checklist]
  );
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  const missing = [
    !draft.name_checklist.trim() && "tên checklist",
    !draft.phong_ban_ids.length && "phạm vi áp dụng",
  ].filter(Boolean);

  const save = async () => {
    setSaving(true);
    try {
      const url = `${API_URL}/daily/checklists`;
      const response = isNew
        ? await axios.post(url, toPayload(draft))
        : await axios.put(`${url}/${checklist.id_checklist}`, {
            ...toPayload(draft),
            version_no: checklist.version_no,
          });
      const { data, message: text } = response.data;
      message[isNew || data.version_no ? "success" : "info"](text);
      await onSaved(isNew ? data.id_checklist : checklist.id_checklist);
    } catch (err) {
      message.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setDraft(toDraft(checklist));
    onDiscard();
  };

  return (
    <div className="tw-flex tw-flex-col tw-gap-3">
      <Card
        size="small"
        title={isNew ? "Checklist mới" : `Thông tin checklist (phiên bản ${checklist.version_no})`}
        extra={
          !isNew && (
            <div className="tw-flex tw-items-center tw-gap-3">
              <label className="tw-flex tw-items-center tw-gap-2">
                <Switch
                  size="small"
                  checked={checklist.is_active}
                  onChange={() => onToggle(checklist)}
                />
                {checklist.is_active ? "Đang dùng" : "Đã ngưng"}
              </label>
              <Button icon={<HistoryOutlined />} onClick={() => onHistory(checklist)}>
                Lịch sử
              </Button>
            </div>
          )
        }
      >
        {checklist.stale && (
          <Alert
            type="warning"
            showIcon
            className="tw-mb-3"
            message={`Đã ngưng trên Hi-TimeSheet: ${staleNames(checklist.stale)}. ${
              checklist.stale.noUnits
                ? "Checklist không còn bộ phận nào để chấm, hãy chọn lại phạm vi."
                : "Hãy kiểm tra lại phạm vi."
            }`}
          />
        )}
        <Form layout="vertical" requiredMark={false}>
          <Form.Item label="Tên checklist" htmlFor="checklist-name">
            <Input
              id="checklist-name"
              maxLength={255}
              placeholder="Ví dụ: Khu vực đầu chuyền may"
              value={draft.name_checklist}
              onChange={(e) => change({ name_checklist: e.target.value })}
            />
          </Form.Item>
          <Form.Item label="Mô tả" htmlFor="checklist-description">
            <Input.TextArea
              id="checklist-description"
              autoSize={{ minRows: 1, maxRows: 5 }}
              value={draft.description}
              onChange={(e) => change({ description: e.target.value })}
            />
          </Form.Item>
          <Form.Item label="Lịch chấm">
            <Radio.Group
              className="!tw-flex tw-flex-col tw-gap-1"
              value={draft.schedule}
              onChange={(e) => change({ schedule: e.target.value })}
            >
              <Radio value={DAILY}>
                Hằng ngày <span className="tw-text-gray-500">(ngày làm việc nào cũng chấm)</span>
              </Radio>
              <Radio value={SESSION}>
                Theo đợt{" "}
                <span className="tw-text-gray-500">
                  (chỉ chấm những ngày được mở ở trang Chấm điểm hằng ngày, thẻ Lịch chấm)
                </span>
              </Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item label="Phạm vi áp dụng" className="!tw-mb-0">
            <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
              <ScopeSummary
                scope={draft}
                index={units.index}
                fallbackNames={
                  checklist.stale && {
                    phongBan: Object.fromEntries(
                      checklist.stale.phongBan.map((pb) => [pb.id, pb.name])
                    ),
                  }
                }
              />
              <Button size="small" onClick={() => setScopeForm(pruneScope(draft, units.index))}>
                Chọn phòng ban, bộ phận
              </Button>
            </div>
          </Form.Item>
        </Form>
      </Card>

      <ChecklistGroups
        scope={draft}
        audiences={draft.audiences}
        groups={draft.groups}
        savedGroups={checklist.groups}
        maxScore={maxScore}
        defaultDeduct={defaultDeduct}
        onChange={change}
        onPointsSaved={onPointsSaved}
        onToggleGroup={onToggleGroup}
      />

      {/* pr-72px: chừa chỗ cho nút "lên đầu trang" nổi ở góc phải */}
      {(dirty || isNew) && (
        <div className="tw-sticky tw-bottom-0 tw-z-10 tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-2 tw-bg-white tw-border tw-border-solid tw-border-gray-200 tw-rounded-lg tw-p-3 tw-pr-[72px] tw-shadow-md">
          <span className="tw-flex-1 tw-min-w-[200px] tw-text-gray-600">
            {missing.length
              ? `Còn thiếu ${missing.join(" và ")}.`
              : "Có thay đổi chưa lưu. Chỉ áp dụng cho phiếu mở sau khi lưu."}
          </span>
          <Button disabled={saving} onClick={discard}>
            {isNew ? "Hủy" : "Bỏ thay đổi"}
          </Button>
          <Button type="primary" loading={saving} disabled={missing.length > 0} onClick={save}>
            {isNew ? "Tạo checklist" : "Lưu"}
          </Button>
        </div>
      )}

      <Modal
        open={Boolean(scopeForm)}
        title="Phạm vi áp dụng"
        okText="Xong"
        cancelText="Hủy"
        width={640}
        destroyOnClose
        okButtonProps={{ disabled: !scopeForm?.phong_ban_ids.length }}
        onOk={() => {
          change(scopeForm);
          setScopeForm(null);
        }}
        onCancel={() => setScopeForm(null)}
      >
        {scopeForm && (
          <ScopeTree
            companies={units.companies}
            index={units.index}
            value={scopeForm}
            onChange={setScopeForm}
          />
        )}
      </Modal>
    </div>
  );
};

export default ChecklistEditor;
