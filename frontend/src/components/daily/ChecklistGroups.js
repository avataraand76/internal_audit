// frontend/src/components/daily/ChecklistGroups.js
// Các nhóm và tiêu chí của checklist đang sửa. Mọi thay đổi chỉ nằm trong bản đang sửa cho tới khi
// bấm Lưu, trừ điểm trừ (có ngày áp dụng) và ẩn / hiện của nhóm đã lưu: lưu riêng, ngay khi bấm. Kéo thả để sắp xếp nhóm; số
// của tiêu chí theo vị trí (nhóm 2: 2.1, 2.2...) nên tự đổi theo.
import React, { useState } from "react";
import { Button, Card, Empty, Popconfirm, Switch, Tooltip } from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import CriterionFormModal from "./CriterionFormModal";
import { CriterionItemList } from "./CriterionItems";
import GroupFormModal from "./GroupFormModal";
import GroupPointsModal from "./GroupPointsModal";
import SortableList from "./SortableList";
import { newKey, putCriterion } from "./checklistDraft";
import { formatPoints } from "./format";

// Nhóm đã lưu: mức đang dùng và mức sắp áp dụng gần nhất
const describePoints = (sets) => {
  const today = dayjs().format("YYYY-MM-DD");
  const active = sets.filter((set) => set.effective_from <= today).pop();
  const next = sets.find((set) => set.effective_from > today);
  const pointsOf = (set) => formatPoints(set.values[0].deduct_points);
  return [
    active && `Trừ ${pointsOf(active)} điểm`,
    next && `từ ${dayjs(next.effective_from).format("DD/MM")}: ${pointsOf(next)} điểm`,
  ]
    .filter(Boolean)
    .join(", ");
};

// savedGroups: nhóm trên máy chủ (để lấy điểm trừ theo ngày áp dụng)
const ChecklistGroups = ({
  groups,
  savedGroups,
  maxScore,
  defaultDeduct,
  onChange,
  onPointsSaved,
  onToggleGroup,
}) => {
  const [groupForm, setGroupForm] = useState(null);
  const [criterionForm, setCriterionForm] = useState(null);
  const [pointsOf, setPointsOf] = useState(null); // id nhóm
  const savedOf = new Map(savedGroups.map((group) => [group.id_group, group]));

  const patchGroup = (key, patch) =>
    onChange(groups.map((group) => (group.key === key ? { ...group, ...patch } : group)));

  const submitGroup = (values) => {
    if (groupForm.key) patchGroup(groupForm.key, values);
    else onChange([...groups, { key: newKey(), id_group: null, criteria: [], ...values }]);
    setGroupForm(null);
  };

  const renderPoints = (group) =>
    group.id_group ? (
      <Tooltip title="Đổi điểm trừ">
        <Button size="small" onClick={() => setPointsOf(group.id_group)}>
          {describePoints(savedOf.get(group.id_group)?.points || []) || "Đặt điểm trừ"}
        </Button>
      </Tooltip>
    ) : (
      <Button size="small" onClick={() => setGroupForm(group)}>
        Trừ {formatPoints(group.deduct_points)} điểm
      </Button>
    );

  const renderCriterion = (group, c, number) => (
    <div
      key={c.key}
      // Điện thoại: số thứ tự và các nút một dòng, nội dung xuống dòng dưới
      className="tw-flex tw-flex-wrap sm:tw-flex-nowrap tw-items-start tw-gap-x-2 tw-py-2 tw-border-0 tw-border-t tw-border-solid tw-border-gray-100"
    >
      <div className="tw-flex-1 sm:tw-flex-none sm:tw-w-[44px] tw-font-semibold">{number}</div>
      <div className="tw-order-1 sm:tw-order-none tw-w-full sm:tw-w-auto sm:tw-flex-1 tw-min-w-0">
        <div className="tw-break-words">{c.name_criteria}</div>
        {c.description && (
          <div className="tw-text-sm tw-text-gray-500 tw-whitespace-pre-wrap tw-break-words">
            {c.description}
          </div>
        )}
        <CriterionItemList items={c.items} />
      </div>
      <div className="tw-shrink-0">
        <Button
          size="small"
          type="text"
          icon={<EditOutlined />}
          aria-label={`Sửa tiêu chí ${number}`}
          onClick={() => setCriterionForm({ groupKey: group.key, criterion: c })}
        />
        <Button
          size="small"
          type="text"
          danger
          icon={<DeleteOutlined />}
          aria-label={`Bỏ tiêu chí ${number}`}
          onClick={() =>
            patchGroup(group.key, { criteria: group.criteria.filter((x) => x.key !== c.key) })
          }
        />
      </div>
    </div>
  );

  const isHidden = (group) => savedOf.get(group.id_group)?.is_active === false;
  const hiddenCount = groups.filter(isHidden).length;

  const renderGroup = (group, i, handle) => (
    <div
      className={`${isHidden(group) ? "tw-bg-gray-50 tw-text-gray-400" : "tw-bg-white"} tw-border tw-border-solid tw-border-gray-200 tw-rounded-lg tw-p-3`}
    >
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-2">
        {handle}
        <div className="tw-flex-1 tw-min-w-[160px] tw-font-semibold tw-text-base tw-break-words">
          {i + 1}. {group.name_group}
        </div>
        {group.id_group && (
          <label className="tw-flex tw-items-center tw-gap-2 tw-text-sm">
            <Switch
              size="small"
              aria-label={`Dùng nhóm ${group.name_group}`}
              checked={!isHidden(group)}
              onChange={(checked) => onToggleGroup(group.id_group, checked)}
            />
            {isHidden(group) ? "Đang ẩn" : "Đang dùng"}
          </label>
        )}
        {renderPoints(group)}
        <div className="tw-shrink-0">
          <Button
            size="small"
            type="text"
            icon={<EditOutlined />}
            aria-label={`Sửa nhóm ${group.name_group}`}
            onClick={() => setGroupForm(group)}
          />
          <Popconfirm
            title={`Bỏ nhóm "${group.name_group}"?`}
            description={
              group.criteria.length
                ? `${group.criteria.length} tiêu chí trong nhóm cũng bị bỏ khỏi checklist.`
                : undefined
            }
            okText="Bỏ nhóm"
            cancelText="Không"
            okButtonProps={{ danger: true }}
            onConfirm={() => onChange(groups.filter((x) => x.key !== group.key))}
          >
            <Button
              size="small"
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label={`Bỏ nhóm ${group.name_group}`}
            />
          </Popconfirm>
        </div>
      </div>
      {group.criteria.map((c, k) => renderCriterion(group, c, `${i + 1}.${k + 1}`))}
      <Button
        type="dashed"
        size="small"
        className="tw-mt-1"
        icon={<PlusOutlined />}
        onClick={() => setCriterionForm({ groupKey: group.key, criterion: null })}
      >
        Thêm tiêu chí
      </Button>
    </div>
  );

  return (
    <Card
      size="small"
      title={`Nhóm tiêu chí (${groups.length}${hiddenCount ? `, ${hiddenCount} đang ẩn` : ""})`}
      extra={
        <Button icon={<PlusOutlined />} onClick={() => setGroupForm({})}>
          Thêm nhóm
        </Button>
      }
    >
      <div className="tw-text-gray-500 tw-mb-3">
        Không đạt một tiêu chí bất kỳ thì bị trừ điểm của cả nhóm. Không đạt nhiều tiêu chí trong
        cùng nhóm cũng chỉ trừ một lần. Nhóm đang ẩn không có trong phiếu mở sau đó.
      </div>
      {groups.length ? (
        <SortableList
          className="tw-flex tw-flex-col tw-gap-3"
          items={groups}
          labelOf={(group) => `nhóm ${group.name_group}`}
          renderItem={renderGroup}
          onReorder={onChange}
        />
      ) : (
        <Empty description="Chưa có nhóm nào" />
      )}

      <GroupFormModal
        editing={groupForm}
        maxScore={maxScore}
        defaultDeduct={defaultDeduct}
        onClose={() => setGroupForm(null)}
        onSubmit={submitGroup}
      />
      <CriterionFormModal
        target={criterionForm}
        groups={groups}
        onClose={() => setCriterionForm(null)}
        onSubmit={(groupKey, criterion) => onChange(putCriterion(groups, groupKey, criterion))}
      />
      <GroupPointsModal
        group={savedOf.get(pointsOf) || null}
        maxScore={maxScore}
        onClose={() => setPointsOf(null)}
        onSaved={(sets) => onPointsSaved(pointsOf, sets)}
      />
    </Card>
  );
};

export default ChecklistGroups;
