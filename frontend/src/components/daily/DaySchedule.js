// frontend/src/components/daily/DaySchedule.js
// Lịch chấm của các checklist theo đợt (kiểm soát viên, admin): ngày đã mở, mở thêm, huỷ ngày chưa
// chấm. Checklist chấm hằng ngày không có ở đây.
import React, { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Collapse, Empty, Modal, Spin, Tag, message } from "antd";
import { CalendarOutlined } from "@ant-design/icons";
import axios from "axios";
import dayjs from "dayjs";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";
import OpenDaysModal from "./OpenDaysModal";
import { formatDay } from "./schedule";

// [[ngày, [các checklist của ngày]]]
const byDate = (days) => {
  const dates = new Map();
  days.forEach((day) => {
    if (!dates.has(day.date)) dates.set(day.date, []);
    dates.get(day.date).push(day);
  });
  return [...dates];
};

// onCancel(day, phongBan): huỷ ở các phòng ban này; bỏ trống = chỉ xem
const DayRow = ({ day, onCancel }) => (
  <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-py-2 tw-border-0 tw-border-t tw-border-solid tw-border-gray-100 first:tw-border-t-0">
    <div className="tw-flex-1 tw-min-w-[220px] tw-break-words">{day.name_checklist}</div>
    <div className="tw-flex tw-flex-wrap tw-gap-1">
      {day.phong_ban.map((pb) => (
        <Tag
          key={pb.id}
          className="!tw-m-0"
          // Chỉ còn một phòng ban thì dùng nút Hủy
          closable={Boolean(onCancel) && day.phong_ban.length > 1}
          closeIcon={<span aria-label={`Hủy ở ${pb.name}`}>×</span>}
          onClose={(event) => {
            event.preventDefault(); // chỉ bỏ sau khi máy chủ huỷ xong
            onCancel(day, [pb]);
          }}
        >
          {pb.name}
        </Tag>
      ))}
    </div>
    {onCancel && (
      <Button size="small" danger onClick={() => onCancel(day, day.phong_ban)}>
        Hủy
      </Button>
    )}
  </div>
);

const DaySchedule = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/daily/days`);
      setData(response.data.data);
      setError("");
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <Alert type="error" showIcon message={error} />;
  if (!data) return <Spin className="tw-block tw-my-10" />;

  const cancel = (day, phongBan) =>
    Modal.confirm({
      title: "Hủy ngày chấm?",
      content: `${day.name_checklist}, ${dayjs(day.date).format("DD/MM/YYYY")}: ${phongBan
        .map((pb) => pb.name)
        .join(", ")}.`,
      okText: "Hủy ngày chấm",
      cancelText: "Không",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const response = await axios.delete(
            `${API_URL}/daily/days/${day.date}/${day.id_checklist}`,
            { params: { pb: phongBan.map((pb) => pb.id).join(",") } }
          );
          message.success(response.data.message);
        } catch (err) {
          message.error(apiErrorMessage(err));
        }
        await load();
      },
    });

  const upcoming = byDate(data.days.filter((day) => day.date >= data.today));
  const past = byDate(data.days.filter((day) => day.date < data.today)).reverse();
  const renderDate = ([date, days], onCancel) => (
    <Card
      key={date}
      size="small"
      title={formatDay(date)}
      extra={date === data.today && <Tag color="blue">Hôm nay</Tag>}
    >
      {days.map((day) => (
        <DayRow key={day.id_checklist} day={day} onCancel={onCancel} />
      ))}
    </Card>
  );

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-mb-4">
        <div className="tw-text-gray-500">
          Checklist theo đợt chỉ chấm vào những ngày được mở ở đây. Checklist hằng ngày không cần mở.
        </div>
        <Button type="primary" icon={<CalendarOutlined />} onClick={() => setOpening(true)}>
          Mở ngày chấm
        </Button>
      </div>
      <div className="tw-flex tw-flex-col tw-gap-3">
        {upcoming.length ? (
          upcoming.map((item) => renderDate(item, cancel))
        ) : (
          <Empty description="Chưa mở ngày chấm nào từ hôm nay trở đi" />
        )}
        {past.length > 0 && (
          <Collapse
            items={[
              {
                key: "past",
                label: `Đã qua (${past.length} ngày trong 60 ngày gần đây)`,
                children: (
                  <div className="tw-flex tw-flex-col tw-gap-3">
                    {past.map((item) => renderDate(item))}
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>
      <OpenDaysModal open={opening} onClose={() => setOpening(false)} onOpened={load} />
    </>
  );
};

export default DaySchedule;
