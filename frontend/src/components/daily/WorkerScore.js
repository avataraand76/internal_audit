// frontend/src/components/daily/WorkerScore.js
// Điểm của một NLĐ trong ngày: các tiêu chí áp dụng cho người đó. Bấm vào tiêu chí không đạt để xem
// hoặc sửa lỗi; ghi lỗi mới ở màn hình chấm theo tiêu chí (CriteriaBoard).
import React, { useState } from "react";
import { Alert, Button, Card, Empty, Input, Select, Tag } from "antd";
import { ArrowLeftOutlined, SearchOutlined } from "@ant-design/icons";
import moment from "moment";
import CriteriaGroups, {
  byChecklist,
  filterGroups,
  matchesKeyword,
  toGroups,
} from "./CriteriaGroups";
import ViolationModal from "./ViolationModal";
import {
  describeBands,
  formatMoney,
  formatPoints,
  itemLetter,
  normalize,
} from "./format";
import { appliesTo } from "./audiences";
import PersonName from "./PersonName";

const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "passed", label: "Đạt" },
  { value: "failed", label: "Không đạt" },
  // TẠM ẨN KHẮC PHỤC
  // { value: "notFixed", label: "Chưa khắc phục" },
];

const matchesStatus = (status, violation, auditFailed) => {
  if (status === "passed") return !violation && !auditFailed;
  if (status === "failed") return Boolean(violation) || auditFailed;
  if (status === "notFixed")
    return Boolean(violation) && !violation.remediated_at;
  return true;
};

// auditFailed: bị trừ vì KSNB chấm Không, không có lỗi riêng để mở
const CriterionCard = ({ criterion, violation, auditFailed, onClick }) => (
  <button
    type="button"
    disabled={!violation}
    onClick={onClick}
    className={`tw-flex tw-flex-col tw-w-full tw-h-full tw-text-left tw-text-gray-900 tw-rounded-lg tw-p-3 tw-border-solid ${
      violation || auditFailed
        ? "tw-border-2 tw-border-[#FF0000] tw-bg-[#FFEBEE]"
        : "tw-border tw-border-gray-200 tw-bg-white"
    } ${violation ? "tw-cursor-pointer hover:tw-shadow-md" : "tw-cursor-default"}`}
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
      {auditFailed && (
        <Tag color="red" className="!tw-m-0">
          KSNB chấm Không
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
  onSwitch,
  onBack,
  onChanged,
}) => {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [criterionId, setCriterionId] = useState(null);
  const { workers, max_score: maxScore } = sheet;

  const worker = workers.find((w) => w.ma_nv === maNv);
  const canEdit = sheet.can_edit && Boolean(worker?.can_score);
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
  // Bỏ tiêu chí không áp dụng cho chức vụ của người này
  const criteria = sheet.criteria.filter(
    (c) => appliesTo(c, worker) || violationOf.has(c.id)
  );
  const groups = toGroups(criteria);
  const auditFailed = new Set(worker.audit_failed);
  const deductedIds = new Set(worker.deductions.map((d) => d.id_group));
  const shown = filterGroups(
    groups,
    (c) => matchesKeyword(c, keyword) && matchesStatus(status, violationOf.get(c.id), auditFailed.has(c.id))
  );

  const criterion = criteria.find((c) => c.id === criterionId);
  const target = criterion
    ? {
        worker,
        criterion,
        violation: violationOf.get(criterion.id) || null,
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
              <PersonName person={worker} />
            </div>
            {isPresent && (
              <div className="tw-text-sm tw-text-gray-500">
                Số tiêu chí không đạt: {violationOf.size + auditFailed.size} / {criteria.length}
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
      {worker.declared_leave && (
        <Alert
          type="warning"
          showIcon
          message={`Đã khai báo nghỉ (${worker.declared_leave}) nhưng còn lỗi. Chuyển hết các lỗi của người này thành "CÓ" thì phiếu mới xác nhận được.`}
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
            {canEdit && (
              <div className="tw-text-sm tw-text-gray-500">
                Bấm vào tiêu chí không đạt để sửa hoặc chuyển thành "CÓ". Ghi lỗi mới ở phần Theo tiêu chí của
                bộ phận.
              </div>
            )}
          </div>

          {shown.length ? (
            <CriteriaGroups
              groups={shown}
              // Đang tìm hoặc lọc thì mở hết để thấy kết quả
              expandAll={Boolean(keyword.trim()) || status !== "all"}
              extraOf={(group) => (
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
              )}
              renderCriterion={(c) => (
                <CriterionCard
                  criterion={c}
                  violation={violationOf.get(c.id)}
                  auditFailed={auditFailed.has(c.id)}
                  onClick={() => setCriterionId(c.id)}
                />
              )}
            />
          ) : (
            <Empty description="Không có tiêu chí nào" />
          )}
        </>
      )}

      <ViolationModal
        target={target}
        canRemediate={sheet.can_remediate}
        onClose={() => setCriterionId(null)}
        onChanged={onChanged}
      />
    </div>
  );
};

export default WorkerScore;
