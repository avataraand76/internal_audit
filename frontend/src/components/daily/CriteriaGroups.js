// frontend/src/components/daily/CriteriaGroups.js
// Tiêu chí của một phiếu, chia theo checklist và nhóm, bố cục giống trang chấm điểm bộ phận
// (DetailedPhasePage). Dùng cho màn hình chấm theo tiêu chí và trang điểm của một NLĐ.
import React, { useState } from "react";
import { Collapse, Tag } from "antd";
import { normalize } from "./format";
import { describeRoles } from "./roles";

// [{ id, name, roles, id_checklist, name_checklist, deduct_points, criteria }]
export const toGroups = (criteria) => {
  const groups = new Map();
  criteria.forEach((c) => {
    if (!groups.has(c.id_group)) {
      groups.set(c.id_group, {
        id: c.id_group,
        // Phiếu trước khi có checklist không có số nhóm
        name: c.group_no ? `${c.group_no}. ${c.name_group}` : c.name_group,
        roles: c.roles || [],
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
export const byChecklist = (groups) => {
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

// Chỉ giữ tiêu chí thoả điều kiện, bỏ nhóm không còn tiêu chí nào
export const filterGroups = (groups, keep) =>
  groups
    .map((group) => ({ ...group, criteria: group.criteria.filter(keep) }))
    .filter((group) => group.criteria.length);

export const matchesKeyword = (criterion, keyword) =>
  normalize(
    `${criterion.codename} ${criterion.name} ${criterion.description} ${(criterion.items || []).join(" ")}`
  ).includes(normalize(keyword.trim()));

// expandAll: đang tìm hoặc lọc thì mở hết để thấy kết quả
// extraOf(group): phần bên phải tên nhóm; renderCriterion(criterion): một ô tiêu chí
const CriteriaGroups = ({ groups, expandAll, extraOf, renderCriterion }) => {
  const [collapsed, setCollapsed] = useState([]);
  return byChecklist(groups).map((checklist) => (
    <div key={checklist.id}>
      {checklist.name && (
        <div className="tw-font-semibold tw-text-[#1677ff] tw-mb-2 tw-break-words">
          {checklist.name}
        </div>
      )}
      <Collapse
        bordered={false}
        className="!tw-bg-transparent tw-flex tw-flex-col tw-gap-3"
        activeKey={checklist.groups
          .map((group) => group.id)
          .filter((id) => expandAll || !collapsed.includes(id))}
        onChange={(keys) => {
          if (expandAll) return;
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
            <span className="tw-inline-flex tw-flex-wrap tw-items-center tw-gap-2">
              <span className="tw-font-semibold">{group.name}</span>
              {group.roles.length > 0 && (
                <Tag color="blue" className="!tw-m-0">
                  {describeRoles(group.roles)}
                </Tag>
              )}
            </span>
          ),
          extra: extraOf(group),
          style: {
            background: "#fff",
            border: "1px solid #f0f0f0",
            borderRadius: 8,
          },
          children: (
            <div className="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 xl:tw-grid-cols-3 tw-gap-3 tw-pt-2">
              {group.criteria.map((c) => (
                <React.Fragment key={c.id}>{renderCriterion(c)}</React.Fragment>
              ))}
            </div>
          ),
        }))}
      />
    </div>
  ));
};

export default CriteriaGroups;
