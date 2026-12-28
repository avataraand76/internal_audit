// frontend/src/components/daily/WorkerScore.js
// Chấm một NLĐ: tiêu chí chia theo checklist và nhóm, bố cục giống trang chấm điểm bộ phận
// (DetailedPhasePage). Bấm vào tiêu chí để ghi không đạt hoặc xem lỗi.
import React, { useState } from "react";
import { Alert, Button, Card, Collapse, Empty, Input, Select, Tag } from "antd";
import { ArrowLeftOutlined, SearchOutlined } from "@ant-design/icons";
import moment from "moment";
import ViolationModal from "./ViolationModal";
import {
  describeBands,
  formatMoney,
  formatPoints,
  itemLetter,
  normalize,
} from "./format";

const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "passed", label: "Đạt" },
  { value: "failed", label: "Không đạt" },
  // TẠM ẨN KHẮC PHỤC
  // { value: "notFixed", label: "Chưa khắc phục" },
];

// [{ id, name, id_checklist, name_checklist, deduct_points, criteria }]
const toGroups = (criteria) => {
  const groups = new Map();
  criteria.forEach((c) => {
    if (!groups.has(c.id_group)) {
      groups.set(c.id_group, {
        id: c.id_group,
        // Phiếu trước khi có checklist không có số nhóm
        name: c.group_no ? `${c.group_no}. ${c.name_group}` : c.name_group,
        id_checklist: c.id_checklist,
        name_checklist: c.name_checklist,
        deduct_points: c.deduct_points,
        criteria: [],
      });
    }
    groups.get(c.id_group).criteria.push(c);
  });
  return [...groups.values()];
};

// [{ id, name, groups }]. Phiếu trước khi có checklist: một phần tử có id, name = null
const byChecklist = (groups) => {
  const checklists = new Map();
  groups.forEach((group) => {
    if (!checklists.has(group.id_checklist)) {
      checklists.set(group.id_checklist, {
        id: group.id_checklist,
        name: group.name_checklist,
        groups: [],
      });
    }
    checklists.get(group.id_checklist).groups.push(group);
  });
  return [...checklists.values()];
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
        {criterion.codename}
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
    <div className="tw-text-sm tw-text-gray-500 tw-whitespace-pre-wrap tw-break-words">
      {criterion.description}
    </div>
    {/* Có lỗi thì chỉ nêu mục không đạt, chưa có thì nêu đủ các mục cần kiểm tra */}
    {criterion.items?.map((item, i) => {
      const failed = violation?.failed_items.includes(itemLetter(i));
      if (violation && !failed) return null;
      return (
        <div
          key={i}
          className={`tw-text-sm tw-break-words ${failed ? "tw-text-red-600" : "tw-text-gray-500"}`}
        >
          {itemLetter(i)}. {item}
        </div>
      );
    })}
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
  const groups = toGroups(criteria);
  // Ít tiêu chí nên mở sẵn mọi nhóm, chấm một người chỉ cần một lần bấm
  const [collapsed, setCollapsed] = useState([]);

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
  const deductedIds = new Set(worker.deductions.map((d) => d.id_group));
  const search = normalize(keyword.trim());
  const shown = groups
    .map((group) => ({
      ...group,
      criteria: group.criteria.filter(
        (c) =>
          normalize(`${c.codename} ${c.name} ${c.description} ${(c.items || []).join(" ")}`).includes(
            search
          ) && matchesStatus(status, violationOf.get(c.id))
      ),
    }))
    .filter((group) => group.criteria.length);
  const isFiltering = Boolean(search) || status !== "all";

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
            <div className="tw-font-medium">Điểm trừ theo nhóm tiêu chí:</div>
            {byChecklist(groups).map((checklist) => (
              <React.Fragment key={checklist.id}>
                {checklist.name && (
                  <div className="tw-mt-1 tw-break-words">{checklist.name}</div>
                )}
                {checklist.groups.map((group) => (
                  <div key={group.id} className="tw-flex tw-gap-2">
                    <span className="tw-w-[170px] tw-shrink-0 tw-text-gray-500 tw-break-words">
                      {group.name}:
                    </span>
                    {deductedIds.has(group.id) ? (
                      <span className="tw-font-semibold tw-text-red-600">
                        -{formatPoints(group.deduct_points)} điểm
                      </span>
                    ) : (
                      <span>Không trừ</span>
                    )}
                  </div>
                ))}
              </React.Fragment>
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
                placeholder="Tìm kiếm theo số thứ tự, tên tiêu chí hoặc nội dung..."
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
              Nhóm và tiêu chí chấm điểm
            </h3>
          </div>

          {shown.length ? (
            byChecklist(shown).map((checklist) => (
              <div key={checklist.id}>
                {checklist.name && (
                  <div className="tw-font-semibold tw-text-[#1677ff] tw-mb-2 tw-break-words">
                    {checklist.name}
                  </div>
                )}
                <Collapse
                  bordered={false}
                  className="!tw-bg-transparent tw-flex tw-flex-col tw-gap-3"
                  // Đang tìm hoặc lọc thì mở hết để thấy kết quả
                  activeKey={checklist.groups
                    .map((group) => group.id)
                    .filter((id) => isFiltering || !collapsed.includes(id))}
                  onChange={(keys) => {
                    if (isFiltering) return;
                    const open = new Set(keys.map(Number));
                    const ids = checklist.groups.map((group) => group.id);
                    setCollapsed((prev) => [
                      ...prev.filter((id) => !ids.includes(id)),
                      ...ids.filter((id) => !open.has(id)),
                    ]);
                  }}
                  items={checklist.groups.map((group) => ({
                    key: group.id,
                    label: (
                      <span className="tw-font-semibold">{group.name}</span>
                    ),
                    extra: (
                      <span
                        className={
                          deductedIds.has(group.id)
                            ? "tw-font-semibold tw-text-red-600"
                            : "tw-text-gray-500"
                        }
                      >
                        {deductedIds.has(group.id) ? "Đã trừ" : "Trừ"}{" "}
                        {formatPoints(group.deduct_points)} điểm
                        {deductedIds.has(group.id) ? "" : " nếu không đạt"}
                      </span>
                    ),
                    style: {
                      background: "#fff",
                      border: "1px solid #f0f0f0",
                      borderRadius: 8,
                    },
                    children: (
                      <div className="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 xl:tw-grid-cols-3 tw-gap-3 tw-pt-2">
                        {group.criteria.map((c) => (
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
              </div>
            ))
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
