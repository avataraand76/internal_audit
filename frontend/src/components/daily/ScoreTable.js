// frontend/src/components/daily/ScoreTable.js
// Bảng điểm theo tháng: thẻ các bộ phận, và bảng điểm + tiền thưởng của từng NLĐ khi mở một bộ
// phận. Chỉ tính những ngày bộ phận đã xác nhận phiếu điểm.
import React, { useEffect, useRef, useState } from "react";
import { Alert, Button, DatePicker, Empty, Input, Spin, Table, Tooltip } from "antd";
import { ArrowLeftOutlined, SearchOutlined } from "@ant-design/icons";
import axios from "axios";
import dayjs from "dayjs";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";
import { useIsMobile } from "../../hooks/useMediaQuery";
import UnitCards from "./UnitCards";
import { formatMoney, formatPoints, normalize } from "./format";

const useScoreTable = (path, month) => {
  const [state, setState] = useState({ data: null, error: "" });
  useEffect(() => {
    let active = true;
    setState({ data: null, error: "" });
    axios
      .get(`${API_URL}/daily/score-table${path}`, { params: { month } })
      .then((response) => active && setState({ data: response.data.data, error: "" }))
      .catch((err) => active && setState({ data: null, error: apiErrorMessage(err) }));
    return () => {
      active = false;
    };
  }, [path, month]);
  return state;
};

// month: "YYYY-MM"
export const MonthPicker = ({ month, onChange }) => (
  <DatePicker
    picker="month"
    aria-label="Tháng của bảng điểm"
    className="tw-w-[170px]"
    format="MM/YYYY"
    allowClear={false}
    maxDate={dayjs()}
    value={dayjs(`${month}-01`)}
    onChange={(value) => onChange(value.format("YYYY-MM"))}
  />
);

export const ScoreTableUnits = ({ month, onSelect }) => {
  const { data, error } = useScoreTable("", month);
  if (error) return <Alert type="error" showIcon message={error} />;
  if (!data) return <Spin className="tw-block tw-my-10" />;
  if (!data.units.length) {
    return <Empty description="Tháng này chưa có phiếu điểm nào được xác nhận" />;
  }
  return (
    <UnitCards
      units={data.units}
      note={(units) =>
        `tiền thưởng ${formatMoney(units.reduce((sum, unit) => sum + unit.bonus, 0))}`
      }
      tag={(unit) => <span className="tw-font-semibold">{formatMoney(unit.bonus)}</span>}
      info={(unit) => `Đã xác nhận ${unit.confirmed_days} ngày`}
      onSelect={onSelect}
    />
  );
};

const DayCell = ({ day, maxScore }) => {
  if (!day) return null;
  if (day.leave) {
    return (
      <Tooltip title={day.leave}>
        <span className="tw-text-gray-400">{day.leave.split(" - ")[0]}</span>
      </Tooltip>
    );
  }
  return (
    <Tooltip title={day.bonus ? `Thưởng ${formatMoney(day.bonus)}` : "Không thưởng"}>
      <span className={day.score < maxScore ? "tw-font-semibold tw-text-red-600" : undefined}>
        {formatPoints(day.score)}
      </span>
    </Tooltip>
  );
};

export const UnitScoreTable = ({ idBoPhan, month, onMonth, onBack }) => {
  const { data, error } = useScoreTable(`/${idBoPhan}`, month);
  const [keyword, setKeyword] = useState("");
  const isMobile = useIsMobile();
  const table = useRef(null);

  // Mở bảng thì hiện sẵn những ngày gần nhất, các ngày đầu tháng nằm bên trái
  useEffect(() => {
    const body = table.current?.nativeElement.querySelector(".ant-table-body");
    if (body) body.scrollLeft = body.scrollWidth;
  }, [data]);

  const search = normalize(keyword.trim());
  const shown = (data?.workers || []).filter((w) =>
    normalize(`${w.ma_nv} ${w.ten_nv}`).includes(search)
  );
  const columns = data && [
    {
      title: "NLĐ",
      key: "worker",
      fixed: "left",
      width: isMobile ? 150 : 230,
      render: (_, w) => (
        <>
          <div className="tw-text-xs tw-text-gray-500">{w.ma_nv}</div>
          <div className="tw-font-semibold tw-break-words">{w.ten_nv}</div>
        </>
      ),
    },
    ...data.days.map(({ date, confirmed }) => ({
      title: (
        <Tooltip
          title={`${dayjs(date).format("dddd DD/MM/YYYY")}${confirmed ? "" : ": chưa xác nhận"}`}
        >
          <span className={confirmed ? undefined : "tw-font-normal tw-text-gray-400"}>
            {dayjs(date).format("D")}
          </span>
        </Tooltip>
      ),
      key: date,
      align: "center",
      width: 42,
      className: confirmed ? "!tw-px-1" : "!tw-px-1 !tw-bg-gray-50",
      render: (_, w) => <DayCell day={w.days[date]} maxScore={data.max_score} />,
    })),
    {
      title: "Số ngày chấm",
      dataIndex: "scored_days",
      align: "center",
      width: 80,
      fixed: isMobile ? undefined : "right",
    },
    {
      title: "Điểm TB",
      dataIndex: "average",
      align: "center",
      width: 80,
      fixed: isMobile ? undefined : "right",
      render: (value) => (value === null ? "" : formatPoints(value)),
    },
    {
      title: "Tiền thưởng",
      dataIndex: "bonus",
      align: "right",
      width: isMobile ? 100 : 120,
      fixed: "right",
      render: (value) => <span className="tw-font-semibold">{formatMoney(value)}</span>,
    },
  ];
  const confirmedDays = data?.days.filter((day) => day.confirmed).length;

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-4">
        <Button type="text" icon={<ArrowLeftOutlined />} aria-label="Quay lại" onClick={onBack} />
        <div className="tw-flex-1 tw-min-w-[200px]">
          <h2 className="tw-text-xl tw-font-bold tw-m-0">
            {data ? `${data.ten_phong_ban} · ${data.ten_bo_phan}` : "Bảng điểm"}
          </h2>
          {data && (
            <div className="tw-text-sm tw-text-gray-500">
              {dayjs(data.from).format("DD/MM/YYYY")} - {dayjs(data.to).format("DD/MM/YYYY")} · đã
              xác nhận {confirmedDays} ngày · tổng tiền thưởng <strong>{formatMoney(data.bonus)}</strong>
            </div>
          )}
        </div>
        <MonthPicker month={month} onChange={onMonth} />
      </div>

      {error && <Alert type="error" showIcon message={error} />}
      {!data && !error && <Spin className="tw-block tw-my-10" />}
      {data && !data.workers.length && (
        <Empty description="Tháng này bộ phận chưa có phiếu điểm nào được xác nhận" />
      )}
      {data && data.workers.length > 0 && (
        <>
          <Input
            allowClear
            className="!tw-w-full sm:!tw-w-[260px] tw-mb-3"
            prefix={<SearchOutlined className="tw-text-gray-400" />}
            placeholder="Tìm mã, tên NLĐ"
            aria-label="Tìm mã, tên NLĐ"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <Table
            ref={table}
            size="small"
            bordered
            rowKey="ma_nv"
            columns={columns}
            dataSource={shown}
            pagination={false}
            scroll={{ x: "max-content", y: "calc(100dvh - 330px)" }}
          />
          <div className="tw-text-sm tw-text-gray-500 tw-mt-2">
            Chỉ tính những ngày đã xác nhận phiếu điểm. Ô trống: ngày chưa xác nhận hoặc NLĐ không
            thuộc bộ phận hôm đó. Chữ (F, KH...): vắng, nghỉ.
          </div>
        </>
      )}
    </>
  );
};
