// frontend/src/components/daily/WorkerScore.js
// Chấm một NLĐ: tiêu chí chia theo hạng mục, bố cục giống trang chấm điểm bộ phận
// (DetailedPhasePage). Bấm vào tiêu chí để ghi không đạt hoặc xem lỗi.
import React, { useState } from "react";
import { Alert, Button, Card, Collapse, Empty, Input, Select, Tag } from "antd";
import { ArrowLeftOutlined, SearchOutlined } from "@ant-design/icons";
import moment from "moment";
import ViolationModal from "./ViolationModal";
import { describeBands, formatMoney, formatPoints, normalize } from "./format";

const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "passed", label: "Đạt" },
  { value: "failed", label: "Không đạt" },
  // TẠM ẨN KHẮC PHỤC
  // { value: "notFixed", label: "Chưa khắc phục" },
];

// [{ id, name, deduct_points, criteria }]
const groupByCategory = (criteria) => {
  const groups = new Map();
  criteria.forEach((c) => {
    if (!groups.has(c.id_category)) {
      groups.set(c.id_category, {
        id: c.id_category,
        name: c.name_category,
        deduct_points: c.deduct_points,
        criteria: [],
      });
    }
    groups.get(c.id_category).criteria.push(c);
  });
  return [...groups.values()];
};

const matchesStatus = (status, violation) => {
  if (status === "passed") return !violation;
  if (status === "failed") return Boolean(violation);
  if (status === "notFixed")
    return Boolean(violation) && !violation.remediated_at;
  return true;
};

const CriterionCard = ({ criterion, violation, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`tw-flex tw-flex-col tw-w-full tw-h-full tw-text-left tw-rounded-lg tw-p-3 tw-border-solid ${
      violation
        ? "tw-border-2 tw-border-[#FF0000] tw-bg-[#FFEBEE]"
        : "tw-border tw-border-gray-200 tw-bg-white"
    } ${disabled ? "tw-cursor-default" : "tw-cursor-pointer hover:tw-shadow-md"}`}
  >
    <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-1 tw-mb-1 tw-w-full">
      <span className="tw-text-xs tw-text-gray-500">
        Mã: {criterion.codename}
      </span>
      {violation && (
        // TẠM ẨN KHẮC PHỤC
        // <Tag
        //   color={violation.remediated_at ? "green" : "red"}
        //   className="!tw-m-0"
        // >
        //   {violation.remediated_at ? "Đã khắc phục" : "Không đạt"}
        // </Tag>
        <Tag color="red" className="!tw-m-0">
          Không đạt
        </Tag>
      )}
    </div>
    <div className="tw-font-semibold tw-break-words">{criterion.name}</div>
    <div className="tw-text-sm tw-text-gray-500 tw-break-words">
      {criterion.description}
    </div>
  </button>
);

const WorkerScore = ({
  sheet,
  maNv,
  idBoPhan,
  date,
  onSwitch,
  onBack,
  onChanged,
}) => {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [criterionId, setCriterionId] = useState(null);
  const { criteria, workers, can_edit: canEdit, max_score: maxScore } = sheet;
  const categories = groupByCategory(criteria);
  // Ít tiêu chí nên mở sẵn mọi hạng mục, chấm một người chỉ cần một lần bấm
  const [expanded, setExpanded] = useState(() => categories.map((c) => c.id));

  const worker = workers.find((w) => w.ma_nv === maNv);
  const isPresent = worker?.status === "present";

  const header = (
    <div className="tw-flex tw-flex-col md:tw-flex-row md:tw-items-center tw-gap-3">
      <div className="tw-flex tw-items-center tw-gap-2 tw-flex-1 tw-min-w-0">
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          aria-label="Quay lại danh sách NLĐ"
          onClick={onBack}
        />
        <div className="tw-min-w-0">
          <h2 className="tw-text-xl tw-font-bold tw-m-0">
            {sheet.ten_phong_ban} · {sheet.ten_bo_phan}
          </h2>
          <div className="tw-text-sm tw-text-gray-500">
            {moment(sheet.date).format("DD/MM/YYYY")}
          </div>
        </div>
      </div>
      <Select
        showSearch
        aria-label="Chọn NLĐ"
        className="tw-w-full md:tw-w-[300px]"
        value={worker ? maNv : undefined}
        placeholder="Chọn NLĐ"
        onChange={onSwitch}
        filterOption={(input, option) =>
          normalize(option.label).includes(normalize(input.trim()))
        }
        options={workers
          .filter((w) => w.status === "present" || w.ma_nv === maNv)
          .map((w) => ({ value: w.ma_nv, label: `${w.ma_nv} - ${w.ten_nv}` }))}
      />
    </div>
  );

  if (!worker) {
    return (
      <div className="tw-flex tw-flex-col tw-gap-4">
        {header}
        <Empty
          description={`Không có mã ${maNv} trong danh sách của bộ phận ngày này`}
        />
      </div>
    );
  }

  const violationOf = new Map(
    sheet.violations
      .filter((v) => v.ma_nv === maNv)
      .map((v) => [v.id_daily_criteria, v])
  );
  const deductedIds = new Set(worker.deductions.map((d) => d.id_category));
  const search = normalize(keyword.trim());
  const shown = categories
    .map((category) => ({
      ...category,
      criteria: category.criteria.filter(
        (c) =>
          normalize(`${c.codename} ${c.name} ${c.description}`).includes(
            search
          ) && matchesStatus(status, violationOf.get(c.id))
      ),
    }))
    .filter((category) => category.criteria.length);

  const criterion = criteria.find((c) => c.id === criterionId);
  const target = criterion
    ? {
        worker,
        criterion,
        violation: violationOf.get(criterion.id) || null,
        id_bo_phan: idBoPhan,
        date,
      }
    : null;
  const isLow = worker.score !== null && worker.score < maxScore;

  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      {header}

      <Card size="small">
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-3">
          <div className="tw-min-w-0">
            <h3 className="tw-text-lg tw-font-semibold tw-m-0">
              Thông tin chung
            </h3>
            <div className="tw-text-base tw-font-semibold tw-text-[#1677ff] tw-break-words">
              {worker.ma_nv} - {worker.ten_nv}
            </div>
            {isPresent && (
              <div className="tw-text-sm tw-text-gray-500">
                Số tiêu chí không đạt: {violationOf.size} / {criteria.length}
              </div>
            )}
          </div>
          {worker.score !== null && (
            <div className="tw-shrink-0 tw-text-right">
              <div
                className="tw-text-3xl tw-font-bold tw-leading-none"
                style={{ color: isLow ? "#FF0000" : undefined }}
              >
                {formatPoints(worker.score)}/{maxScore}
              </div>
              <div className="tw-mt-2 tw-font-semibold">
                {worker.bonus
                  ? `Thưởng ${formatMoney(worker.bonus)}`
                  : "Không thưởng"}
              </div>
            </div>
          )}
        </div>
        {isPresent && criteria.length > 0 && (
          <div className="tw-mt-3 tw-pt-3 tw-border-0 tw-border-t tw-border-solid tw-border-gray-200 tw-flex tw-flex-col tw-gap-1 tw-text-sm">
            <div className="tw-font-medium">Điểm trừ theo hạng mục:</div>
            {categories.map((category) => (
              <div key={category.id} className="tw-flex tw-gap-2">
                <span className="tw-w-[170px] tw-shrink-0 tw-text-gray-500">
                  {category.name}:
                </span>
                {deductedIds.has(category.id) ? (
                  <span className="tw-font-semibold tw-text-red-600">
                    -{formatPoints(category.deduct_points)} điểm
                  </span>
                ) : (
                  <span>Không trừ</span>
                )}
              </div>
            ))}
            <div className="tw-text-gray-500 tw-mt-1">
              Mức thưởng: {describeBands(sheet.bonus_bands)}
            </div>
          </div>
        )}
      </Card>

      {!isPresent && (
        <Alert
          type="info"
          showIcon
          message={`${worker.leave_label || "Nghỉ"}: người này không chấm điểm ngày này.`}
        />
      )}
      {isPresent && !criteria.length && (
        <Alert
          type="warning"
          showIcon
          message="Bộ phận này chưa có tiêu chí cá nhân nào."
        />
      )}

      {isPresent && criteria.length > 0 && (
        <>
          <Card size="small">
            <div className="tw-flex tw-flex-col md:tw-flex-row md:tw-items-center tw-gap-3">
              <Input
                allowClear
                className="md:tw-flex-1"
                prefix={<SearchOutlined className="tw-text-gray-400" />}
                placeholder="Tìm kiếm theo mã tiêu chí, tên tiêu chí hoặc nội dung..."
                aria-label="Tìm kiếm tiêu chí"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
              <div className="tw-flex tw-items-center tw-gap-2">
                <label
                  htmlFor="daily-status-filter"
                  className="tw-text-sm tw-text-gray-500 tw-shrink-0"
                >
                  Lọc trạng thái:
                </label>
                <Select
                  id="daily-status-filter"
                  className="tw-flex-1 md:tw-flex-none md:tw-w-[190px]"
                  value={status}
                  onChange={setStatus}
                  options={STATUS_OPTIONS}
                />
              </div>
            </div>
          </Card>

          <div>
            <h3 className="tw-text-lg tw-font-semibold tw-m-0">
              Hạng mục và tiêu chí chấm điểm
            </h3>
          </div>

          {shown.length ? (
            <Collapse
              bordered={false}
              className="!tw-bg-transparent tw-flex tw-flex-col tw-gap-3"
              // Đang tìm hoặc lọc thì mở hết để thấy kết quả
              activeKey={
                search || status !== "all" ? shown.map((c) => c.id) : expanded
              }
              onChange={(keys) => setExpanded(keys)}
              items={shown.map((category) => ({
                key: category.id,
                label: (
                  <span className="tw-font-semibold">{category.name}</span>
                ),
                extra: (
                  <span
                    className={
                      deductedIds.has(category.id)
                        ? "tw-font-semibold tw-text-red-600"
                        : "tw-text-gray-500"
                    }
                  >
                    {deductedIds.has(category.id) ? "Đã trừ" : "Trừ"}{" "}
                    {formatPoints(category.deduct_points)} điểm
                    {deductedIds.has(category.id) ? "" : " nếu không đạt"}
                  </span>
                ),
                style: {
                  background: "#fff",
                  border: "1px solid #f0f0f0",
                  borderRadius: 8,
                },
                children: (
                  <div className="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 xl:tw-grid-cols-3 tw-gap-3 tw-pt-2">
                    {category.criteria.map((c) => (
                      <CriterionCard
                        key={c.id}
                        criterion={c}
                        violation={violationOf.get(c.id)}
                        disabled={!violationOf.has(c.id) && !canEdit}
                        onClick={() => setCriterionId(c.id)}
                      />
                    ))}
                  </div>
                ),
              }))}
            />
          ) : (
            <Empty description="Không có tiêu chí nào" />
          )}
        </>
      )}

      <ViolationModal
        target={target}
        canEdit={canEdit}
        canRemediate={sheet.can_remediate}
        onClose={() => setCriterionId(null)}
        onChanged={onChanged}
      />
    </div>
  );
};

export default WorkerScore;
