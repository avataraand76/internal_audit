// frontend/src/components/daily/RateModal.js
// Khung chung của "Điểm trừ theo hạng mục" và "Mức thưởng": ngày áp dụng, lịch các mức sắp áp dụng.
// Mỗi ngày áp dụng là một bộ mức đầy đủ, dùng tới khi có bộ mới hơn. Sớm nhất là ngày mai.
import React, { useEffect, useMemo, useState } from "react";
import { Button, DatePicker, Modal, Popconfirm, message } from "antd";
import axios from "axios";
import dayjs from "dayjs";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";

const ISO = "YYYY-MM-DD";
const formatDate = (iso) => dayjs(iso).format("DD/MM/YYYY");
const tomorrow = () => dayjs().add(1, "day").format(ISO);

// Bộ mức dùng cho ngày `date`; sets xếp theo ngày tăng dần
const setOn = (sets, date) => sets.filter((set) => set.effective_from <= date).pop();

// sets: [{ effective_from, values }], bộ đầu là đang áp dụng
// toForm(values) → dữ liệu ô nhập; toValues(form) → values, hoặc null khi còn thiếu
// describe(values, valuesTrước) → nội dung một dòng trong lịch; children(form, setForm) → ô nhập
const RateModal = ({
  open, title, hint, path, sets, toForm, toValues, describe, children, onClose, onSaved,
}) => {
  const [date, setDate] = useState(tomorrow);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const base = useMemo(() => toForm(setOn(sets, date)?.values || []), [sets, date, toForm]);
  const current = form || base; // form = null: chưa sửa gì, hiện mức của ngày đang chọn
  const values = toValues(current);
  const changed = JSON.stringify(values) !== JSON.stringify(toValues(base));

  useEffect(() => {
    if (!open) return;
    setDate(tomorrow());
    setForm(null);
  }, [open]);

  const today = dayjs().format(ISO);
  const active = setOn(sets, today);
  const upcoming = sets.filter((set) => set.effective_from > today);
  const replaced = upcoming.some((set) => set.effective_from === date);
  const next = upcoming.find((set) => set.effective_from > date);

  const showDate = (value) => {
    setDate(value);
    setForm(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const response = await axios.put(`${API_URL}/daily/${path}`, {
        effective_from: date,
        values,
      });
      message.success(`Đã lưu, áp dụng từ ${formatDate(date)}`);
      onSaved(response.data.data);
      onClose();
    } catch (err) {
      message.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const cancelSchedule = async (value) => {
    try {
      const response = await axios.delete(`${API_URL}/daily/${path}/${value}`);
      message.success(`Đã huỷ mức áp dụng từ ${formatDate(value)}`);
      onSaved(response.data.data);
    } catch (err) {
      message.error(apiErrorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      title={title}
      okText="Lưu"
      cancelText="Hủy"
      confirmLoading={saving}
      okButtonProps={{ disabled: !values || !changed }}
      onOk={save}
      onCancel={saving ? undefined : onClose}
    >
      <div className="tw-text-gray-500 tw-mb-4">{hint}</div>

      <div className="tw-rounded-md tw-bg-gray-50 tw-px-3 tw-py-2 tw-mb-4 tw-flex tw-flex-col tw-gap-2 tw-text-sm">
        {active && (
          <div>
            <div className="tw-font-medium">Đang áp dụng</div>
            <div className="tw-text-gray-600">{describe(active.values)}</div>
          </div>
        )}
        {upcoming.map((set) => (
          <div key={set.effective_from} className="tw-flex tw-items-start tw-gap-1">
            <div className="tw-flex-1 tw-min-w-0">
              <div className="tw-font-medium tw-text-blue-600">
                Từ {formatDate(set.effective_from)}
              </div>
              <div className="tw-text-gray-600">
                {describe(set.values, sets[sets.indexOf(set) - 1]?.values)}
              </div>
            </div>
            <Button size="small" type="link" onClick={() => showDate(set.effective_from)}>
              Sửa
            </Button>
            <Popconfirm
              title={`Huỷ mức áp dụng từ ${formatDate(set.effective_from)}?`}
              okText="Huỷ mức này"
              cancelText="Không"
              okButtonProps={{ danger: true }}
              onConfirm={() => cancelSchedule(set.effective_from)}
            >
              <Button size="small" type="link" danger>
                Huỷ
              </Button>
            </Popconfirm>
          </div>
        ))}
      </div>

      <div className="tw-flex tw-items-center tw-justify-between tw-gap-3 tw-mb-1">
        <label htmlFor={`${path}-date`} className="tw-font-medium">
          Áp dụng từ ngày
        </label>
        <DatePicker
          id={`${path}-date`}
          className="tw-w-[170px]"
          format="DD/MM/YYYY"
          allowClear={false}
          minDate={dayjs(tomorrow())}
          value={dayjs(date)}
          // Đang sửa dở thì giữ số đã nhập; chưa sửa thì hiện mức của ngày vừa chọn
          onChange={(value) => {
            if (!changed) setForm(null);
            setDate(value.format(ISO));
          }}
        />
      </div>
      <div className="tw-text-gray-500 tw-text-sm tw-mb-4">
        {replaced && "Ngày này đã có mức lên lịch, lưu sẽ thay mức đó. "}
        {next && `Dùng tới hết ${formatDate(dayjs(next.effective_from).subtract(1, "day"))}, sau đó theo mức đã lên lịch.`}
      </div>

      {children(current, setForm)}
    </Modal>
  );
};

export default RateModal;
