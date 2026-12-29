// frontend/src/components/daily/OpenDaysModal.js
// Mở ngày chấm cho checklist theo đợt: chọn nhiều ngày, nhiều checklist, nhiều xưởng một lần.
import React, { useEffect, useState } from "react";
import { Alert, Button, Checkbox, DatePicker, Empty, Form, Modal, Spin, message } from "antd";
import axios from "axios";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";

const FORMAT = "YYYY-MM-DD";

// Phòng ban của các checklist đang chọn, bỏ trùng
const phongBanOf = (checklists) => [
  ...new Map(checklists.flatMap((c) => c.phong_ban).map((pb) => [pb.id, pb])).values(),
];

const OpenDaysModal = ({ open, onClose, onOpened }) => {
  const [data, setData] = useState(null); // { today, checklists, days }
  const [error, setError] = useState("");
  const [dates, setDates] = useState([]);
  const [chosen, setChosen] = useState([]); // id checklist
  const [skipped, setSkipped] = useState([]); // id phòng ban bỏ chọn, mặc định chọn hết
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setData(null);
    setError("");
    setDates([]);
    setChosen([]);
    setSkipped([]);
    axios
      .get(`${API_URL}/daily/days`)
      .then((response) => active && setData(response.data.data))
      .catch((err) => active && setError(apiErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [open]);

  const checklists = data?.checklists || [];
  const phongBan = phongBanOf(
    chosen.length ? checklists.filter((c) => chosen.includes(c.id_checklist)) : checklists
  );
  const phongBanIds = phongBan.map((pb) => pb.id).filter((id) => !skipped.includes(id));
  const problem =
    (!dates.length && "Chọn ngày chấm.") ||
    (!chosen.length && "Chọn checklist.") ||
    (!phongBanIds.length && "Chọn phòng ban.");

  const save = async () => {
    setSaving(true);
    try {
      const response = await axios.post(`${API_URL}/daily/days`, {
        dates: dates.map((date) => date.format(FORMAT)),
        id_checklists: chosen,
        phong_ban_ids: phongBanIds,
      });
      message.success(response.data.message);
      onClose();
      onOpened();
    } catch (err) {
      message.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const renderForm = () => {
    if (error) return <Alert type="error" showIcon message={error} />;
    if (!data) return <Spin className="tw-block tw-my-6" />;
    if (!checklists.length) {
      return (
        <Empty description="Chưa có checklist nào chấm theo đợt. Chọn lịch chấm ở trang Cấu hình tiêu chí, thẻ Tiêu chí cá nhân." />
      );
    }
    return (
      <Form layout="vertical" requiredMark={false}>
        <Form.Item
          label="Ngày chấm"
          extra="Chọn được nhiều ngày. Chủ nhật và ngày nghỉ không mở được."
        >
          <DatePicker
            multiple
            className="tw-w-full"
            format="DD/MM/YYYY"
            placeholder="Chọn ngày"
            disabledDate={(date) => date.format(FORMAT) < data.today || date.day() === 0}
            value={dates}
            onChange={(value) => setDates(value || [])}
          />
        </Form.Item>
        <Form.Item label="Checklist theo đợt">
          <Checkbox.Group
            className="!tw-flex tw-flex-col tw-gap-2"
            value={chosen}
            onChange={setChosen}
            options={checklists.map((c) => ({ value: c.id_checklist, label: c.name_checklist }))}
          />
        </Form.Item>
        <Form.Item label="Phòng ban" className="!tw-mb-0">
          <Checkbox.Group
            className="tw-gap-y-2"
            value={phongBanIds}
            onChange={(ids) =>
              setSkipped((prev) => [
                ...prev.filter((id) => !phongBan.some((pb) => pb.id === id)),
                ...phongBan.map((pb) => pb.id).filter((id) => !ids.includes(id)),
              ])
            }
            options={phongBan.map((pb) => ({ value: pb.id, label: pb.name }))}
          />
        </Form.Item>
      </Form>
    );
  };

  return (
    <Modal
      open={open}
      title="Mở ngày chấm"
      closable={!saving}
      maskClosable={!dates.length && !chosen.length}
      onCancel={saving ? undefined : onClose}
      footer={
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-2">
          {checklists.length > 0 && problem && (
            <span className="tw-flex-1 tw-text-left tw-text-gray-500">{problem}</span>
          )}
          <Button onClick={onClose} disabled={saving}>
            {checklists.length ? "Hủy" : "Đóng"}
          </Button>
          {checklists.length > 0 && (
            <Button type="primary" loading={saving} disabled={Boolean(problem)} onClick={save}>
              {dates.length ? `Mở ${dates.length} ngày chấm` : "Mở ngày chấm"}
            </Button>
          )}
        </div>
      }
    >
      {renderForm()}
    </Modal>
  );
};

export default OpenDaysModal;
