// frontend/src/components/daily/ChecklistGroups.js
// Các nhóm áp dụng, nhóm và tiêu chí của checklist đang sửa. Mọi thay đổi chỉ nằm trong bản đang sửa cho tới khi
// bấm Lưu, trừ điểm trừ (có ngày áp dụng) và ẩn / hiện của nhóm đã lưu: lưu riêng, ngay khi bấm. Kéo thả để đổi thứ tự nhóm hoặc
// chuyển sang nhóm áp dụng khác; nhóm áp dụng dài nên đổi thứ tự bằng nút lên / xuống; số
// của tiêu chí theo vị trí (nhóm 2: 2.1, 2.2...) nên tự đổi theo.
import React, { useState } from "react";
import { Button, Card, Empty, Popconfirm, Switch, Tooltip } from "antd";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import AudienceFormModal from "./AudienceFormModal";
import AudiencePreviewModal from "./AudiencePreviewModal";
import CriterionFormModal from "./CriterionFormModal";
import { CriterionItemList } from "./CriterionItems";
import GroupFormModal from "./GroupFormModal";
import GroupPointsModal from "./GroupPointsModal";
import SortableLists from "./SortableLists";
import { describeRoles, orderGroups } from "./audiences";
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
    next &&
      `từ ${dayjs(next.effective_from).format("DD/MM")}: ${pointsOf(next)} điểm`,
  ]
    .filter(Boolean)
    .join(", ");
};

// scope: { phong_ban_ids, bo_phan_ids } đang sửa, để xem trước người được áp dụng
// savedGroups: nhóm trên máy chủ (để lấy điểm trừ theo ngày áp dụng)
// onChange({ audiences, groups }): chỉ gửi phần thay đổi
const ChecklistGroups = ({
  scope,
  audiences,
  groups,
  savedGroups,
  maxScore,
  defaultDeduct,
  onChange,
  onPointsSaved,
  onToggleGroup,
}) => {
  const [audienceForm, setAudienceForm] = useState(null);
  const [preview, setPreview] = useState(null); // nhóm áp dụng đang xem danh sách người
  const [groupForm, setGroupForm] = useState(null);
  const [criterionForm, setCriterionForm] = useState(null);
  const [pointsOf, setPointsOf] = useState(null); // id nhóm
  const savedOf = new Map(savedGroups.map((group) => [group.id_group, group]));

  const changeGroups = (next) =>
    onChange({ groups: orderGroups(audiences, next) });
  const patchGroup = (key, patch) =>
    changeGroups(
      groups.map((group) =>
        group.key === key ? { ...group, ...patch } : group
      )
    );

  // Bỏ nhóm áp dụng thì bỏ luôn các nhóm tiêu chí của nó
  const changeAudiences = (next) =>
    onChange({ audiences: next, groups: orderGroups(next, groups) });
  // Đổi chỗ nhóm áp dụng thứ i với nhóm liền trước (step = -1) hoặc liền sau (step = 1)
  const moveAudience = (i, step) => {
    const next = [...audiences];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    changeAudiences(next);
  };
  const submitAudience = (values) => {
    changeAudiences(
      audienceForm.key
        ? audiences.map((item) =>
            item.key === audienceForm.key ? { ...item, ...values } : item
          )
        : [...audiences, { key: newKey(), id_audience: null, ...values }]
    );
    setAudienceForm(null);
  };

  const submitGroup = (values) => {
    if (groupForm.key) patchGroup(groupForm.key, values);
    else {
      changeGroups([
        ...groups,
        { key: newKey(), id_group: null, criteria: [], ...values },
      ]);
    }
    setGroupForm(null);
  };

  const renderPoints = (group) =>
    group.id_group ? (
      <Tooltip title="Đổi điểm trừ">
        <Button size="small" onClick={() => setPointsOf(group.id_group)}>
          {describePoints(savedOf.get(group.id_group)?.points || []) ||
            "Đặt điểm trừ"}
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
      <div className="tw-flex-1 sm:tw-flex-none sm:tw-w-[44px] tw-font-semibold">
        {number}
      </div>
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
          onClick={() =>
            setCriterionForm({ groupKey: group.key, criterion: c })
          }
        />
        <Button
          size="small"
          type="text"
          danger
          icon={<DeleteOutlined />}
          aria-label={`Bỏ tiêu chí ${number}`}
          onClick={() =>
            patchGroup(group.key, {
              criteria: group.criteria.filter((x) => x.key !== c.key),
            })
          }
        />
      </div>
    </div>
  );

  const isHidden = (group) => savedOf.get(group.id_group)?.is_active === false;
  const hiddenCount = groups.filter(isHidden).length;

  // isCompact: đang được kéo, chỉ hiện phần đầu
  const renderGroup = (group, i, handle, isCompact) => (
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
            onConfirm={() =>
              changeGroups(groups.filter((x) => x.key !== group.key))
            }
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
      {isCompact ? (
        <div className="tw-text-sm tw-text-gray-500">
          {group.criteria.length} tiêu chí
        </div>
      ) : (
        <>
          {group.criteria.map((c, k) =>
            renderCriterion(group, c, `${i + 1}.${k + 1}`)
          )}
          <Button
            type="dashed"
            size="small"
            className="tw-mt-1"
            icon={<PlusOutlined />}
            onClick={() =>
              setCriterionForm({ groupKey: group.key, criterion: null })
            }
          >
            Thêm tiêu chí
          </Button>
        </>
      )}
    </div>
  );

  // Một nhóm áp dụng cùng các nhóm tiêu chí của nó
  const renderAudience = ({ items: own }, i, { dropRef, isTarget, children }) => {
    const audience = audiences[i];
    const { key, name_audience: name, roles } = audience;
    return (
      <section
        ref={dropRef}
        aria-label={`Nhóm áp dụng ${name}`}
        className={`tw-bg-white tw-border tw-border-solid tw-rounded-lg tw-overflow-hidden ${
          isTarget ? "tw-border-blue-500" : "tw-border-blue-200"
        }`}
      >
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-bg-blue-50 tw-px-3 tw-py-2">
          <div className="tw-flex-1 tw-min-w-[200px] tw-break-words">
            <div className="tw-font-semibold tw-text-base">
              {name} ({own.length} nhóm)
            </div>
            <div className="tw-text-sm tw-text-gray-600">
              Áp dụng cho: {describeRoles(roles)}
            </div>
          </div>
          <Tooltip
            title={scope.phong_ban_ids.length ? "" : "Chọn phạm vi áp dụng trước"}
          >
            <Button
              icon={<TeamOutlined />}
              disabled={!scope.phong_ban_ids.length}
              onClick={() => setPreview(audience)}
            >
              Xem danh sách
            </Button>
          </Tooltip>
          <Button
            icon={<PlusOutlined />}
            onClick={() => setGroupForm({ audienceKey: key })}
          >
            Thêm nhóm
          </Button>
          <div className="tw-shrink-0">
            {audiences.length > 1 && (
              <>
                <Button
                  size="small"
                  type="text"
                  icon={<ArrowUpOutlined />}
                  aria-label={`Đưa nhóm áp dụng ${name} lên`}
                  disabled={i === 0}
                  onClick={() => moveAudience(i, -1)}
                />
                <Button
                  size="small"
                  type="text"
                  icon={<ArrowDownOutlined />}
                  aria-label={`Đưa nhóm áp dụng ${name} xuống`}
                  disabled={i === audiences.length - 1}
                  onClick={() => moveAudience(i, 1)}
                />
              </>
            )}
            <Button
              size="small"
              type="text"
              icon={<EditOutlined />}
              aria-label={`Sửa nhóm áp dụng ${name}`}
              onClick={() => setAudienceForm(audience)}
            />
            <Popconfirm
              title={`Bỏ nhóm áp dụng "${name}"?`}
              description={
                own.length
                  ? `${own.length} nhóm tiêu chí trong đó cũng bị bỏ khỏi checklist.`
                  : undefined
              }
              okText="Bỏ nhóm áp dụng"
              cancelText="Không"
              okButtonProps={{ danger: true }}
              onConfirm={() =>
                changeAudiences(audiences.filter((item) => item.key !== key))
              }
            >
              <Button
                size="small"
                type="text"
                danger
                // Checklist phải còn ít nhất một nhóm áp dụng
                disabled={audiences.length === 1}
                icon={<DeleteOutlined />}
                aria-label={`Bỏ nhóm áp dụng ${name}`}
              />
            </Popconfirm>
          </div>
        </div>
        <div className="tw-p-3">
          {own.length ? (
            <div className="tw-flex tw-flex-col tw-gap-3">{children}</div>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Chưa có nhóm tiêu chí nào"
            />
          )}
        </div>
      </section>
    );
  };

  return (
    <Card
      size="small"
      title={`Nhóm tiêu chí (${groups.length}${hiddenCount ? `, ${hiddenCount} đang ẩn` : ""})`}
      extra={
        <Button icon={<PlusOutlined />} onClick={() => setAudienceForm({})}>
          Thêm nhóm áp dụng
        </Button>
      }
    >
      <div className="tw-text-gray-500 tw-mb-3">
        Không đạt một tiêu chí bất kỳ thì bị trừ điểm của cả nhóm. Không đạt
        nhiều tiêu chí trong cùng nhóm cũng chỉ trừ một lần. Nhóm đang ẩn không
        có trong phiếu mở sau đó.
      </div>
      <SortableLists
        className="tw-flex tw-flex-col tw-gap-4"
        lists={audiences.map(({ key }) => ({
          key,
          items: groups.filter((group) => group.audienceKey === key),
        }))}
        labelOf={(group) => `nhóm ${group.name_group}`}
        renderItem={renderGroup}
        renderList={renderAudience}
        onChange={(lists) =>
          changeGroups(
            lists.flatMap(({ key, items }) =>
              items.map((group) => ({ ...group, audienceKey: key }))
            )
          )
        }
      />

      <AudienceFormModal
        editing={audienceForm}
        onClose={() => setAudienceForm(null)}
        onSubmit={submitAudience}
      />
      <AudiencePreviewModal
        audience={preview}
        scope={scope}
        onClose={() => setPreview(null)}
      />
      <GroupFormModal
        editing={groupForm}
        audiences={audiences}
        maxScore={maxScore}
        defaultDeduct={defaultDeduct}
        onClose={() => setGroupForm(null)}
        onSubmit={submitGroup}
      />
      <CriterionFormModal
        target={criterionForm}
        audiences={audiences}
        groups={groups}
        onClose={() => setCriterionForm(null)}
        onSubmit={(groupKey, criterion) =>
          changeGroups(putCriterion(groups, groupKey, criterion))
        }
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
