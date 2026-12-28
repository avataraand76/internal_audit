// frontend/src/components/daily/CriteriaBoard.js
// Chấm một bộ phận theo tiêu chí: bấm vào tiêu chí rồi chọn những NLĐ không đạt.
import React, { useState } from "react";
import { Button, Empty, Input, Segmented, Tag } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import CriteriaGroups, { filterGroups, matchesKeyword, toGroups } from "./CriteriaGroups";
import CriterionModal from "./CriterionModal";
import { CriterionItemList } from "./CriterionItems";
import { formatPoints } from "./format";
import { appliesTo, describeRoles } from "./roles";

const MAX_NAMES = 3; // số người nêu tên trên ô tiêu chí

const CriterionCard = ({ criterion, failures, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`tw-flex tw-flex-col tw-w-full tw-h-full tw-text-left tw-text-gray-900 tw-rounded-lg tw-p-3 tw-border-solid ${
      failures.length
        ? "tw-border-2 tw-border-[#FF0000] tw-bg-[#FFEBEE]"
        : "tw-border tw-border-gray-200 tw-bg-white"
    } ${disabled ? "tw-cursor-default" : "tw-cursor-pointer hover:tw-shadow-md"}`}
  >
    <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-1 tw-mb-1 tw-w-full">
      <span className="tw-text-xs tw-text-gray-500">{criterion.codename}</span>
      {failures.length > 0 && (
        <Tag color="red" className="!tw-m-0">
          {failures.length} người không đạt
        </Tag>
      )}
    </div>
    <div className="tw-font-semibold tw-break-words">{criterion.name}</div>
    {criterion.description && (
      <div className="tw-text-sm tw-text-gray-500 tw-whitespace-pre-wrap tw-break-words">
        {criterion.description}
      </div>
    )}
    {failures.length > 0 ? (
      <div className="tw-text-sm tw-text-red-600 tw-mt-1">
        {failures.slice(0, MAX_NAMES).map((v) => (
          <div key={v.id_violation} className="tw-break-words">
            {v.ma_nv} - {v.ten_nv}
          </div>
        ))}
        {failures.length > MAX_NAMES && <div>và {failures.length - MAX_NAMES} người khác</div>}
      </div>
    ) : (
      <CriterionItemList items={criterion.items} />
    )}
  </button>
);

// idChecklist: chỉ hiện checklist này (chọn theo khu vực), null = mọi checklist
const CriteriaBoard = ({ sheet, idBoPhan, date, idChecklist, onShowAll, onChanged }) => {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState({ id: null, open: false });
  const { workers, violations, can_edit: canEdit } = sheet;
  const inChecklist = sheet.criteria.filter((c) => c.id_checklist === idChecklist);
  // Checklist không còn trong phiếu (link cũ) thì hiện tất cả
  const isNarrowed = Boolean(idChecklist) && inChecklist.length > 0;
  const criteria = isNarrowed ? inChecklist : sheet.criteria;

  const failuresOf = new Map(criteria.map((c) => [c.id, []]));
  violations.forEach((v) => failuresOf.get(v.id_daily_criteria)?.push(v));

  // Nhóm mà bộ phận không có ai thuộc đối tượng áp dụng (vd nhóm của tổ trưởng ở kiểm hóa)
  const groups = toGroups(criteria);
  const isUsed = (group) =>
    workers.some((w) => appliesTo(group.roles, w.role)) ||
    group.criteria.some((c) => failuresOf.get(c.id).length);
  const used = groups.filter(isUsed);
  const unused = groups.filter((group) => !isUsed(group));

  const all = used.flatMap((group) => group.criteria);
  const failedCount = all.filter((c) => failuresOf.get(c.id).length).length;
  const shown = filterGroups(
    used,
    (c) =>
      matchesKeyword(c, keyword) && (status === "all" || failuresOf.get(c.id).length > 0)
  );
  const criterion = criteria.find((c) => c.id === selected.id);

  return (
    <div className="tw-flex tw-flex-col tw-gap-3">
      {isNarrowed && criteria.length < sheet.criteria.length && (
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2">
          <span className="tw-text-gray-600">Đang chỉ hiện checklist của khu vực đã chọn.</span>
          <Button type="link" className="!tw-px-0" onClick={onShowAll}>
            Xem mọi checklist của bộ phận
          </Button>
        </div>
      )}
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <Input
          allowClear
          className="!tw-w-full sm:!tw-w-[320px]"
          prefix={<SearchOutlined className="tw-text-gray-400" />}
          placeholder="Tìm số thứ tự, tên tiêu chí"
          aria-label="Tìm tiêu chí"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <Segmented
          aria-label="Lọc tiêu chí"
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: `Tất cả (${all.length})` },
            { value: "failed", label: `Không đạt (${failedCount})` },
          ]}
        />
      </div>

      {shown.length ? (
        <CriteriaGroups
          groups={shown}
          expandAll={Boolean(keyword.trim()) || status !== "all"}
          extraOf={(group) => (
            <span className="tw-text-gray-500">
              {!group.criteria[0].can_score && "Kiểm soát viên chấm · "}
              Trừ {formatPoints(group.deduct_points)} điểm
            </span>
          )}
          renderCriterion={(c) => (
            <CriterionCard
              criterion={c}
              failures={failuresOf.get(c.id)}
              disabled={!(canEdit && c.can_score) && !failuresOf.get(c.id).length}
              onClick={() => setSelected({ id: c.id, open: true })}
            />
          )}
        />
      ) : (
        <Empty description="Không có tiêu chí nào" />
      )}

      {unused.length > 0 && (
        <div className="tw-text-sm tw-text-gray-500">
          Không hiện vì bộ phận không có người thuộc đối tượng áp dụng:{" "}
          {unused.map((group) => `${group.name} (${describeRoles(group.roles)})`).join(", ")}.
        </div>
      )}

      {criterion && (
        <CriterionModal
          // Đổi tiêu chí thì bỏ phần đang nhập của tiêu chí trước
          key={criterion.id}
          open={selected.open}
          criterion={criterion}
          workers={workers}
          violations={failuresOf.get(criterion.id)}
          idBoPhan={idBoPhan}
          date={date}
          canEdit={canEdit && criterion.can_score}
          canRemediate={sheet.can_remediate}
          onClose={() => setSelected((prev) => ({ ...prev, open: false }))}
          afterClose={() => setSelected({ id: null, open: false })}
          onChanged={onChanged}
        />
      )}
    </div>
  );
};

export default CriteriaBoard;
