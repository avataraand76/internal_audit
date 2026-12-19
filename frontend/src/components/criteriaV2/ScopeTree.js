// frontend/src/components/criteriaV2/ScopeTree.js
// Chọn phạm vi áp dụng: công ty > phòng ban > bộ phận (Hi-TimeSheet).
// Tích phòng ban = cả phòng ban (kể cả bộ phận mới thêm sau này);
// chỉ tích vài bộ phận = thu hẹp trong phòng ban đó.
// locked: phạm vi có sẵn (vd người phụ trách trên Hi-TimeSheet) - tích sẵn, không bỏ được,
// không tính vào value.
import React, { useMemo, useState } from "react";
import { Button, Empty, Input, Tree } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { buildTreeData, checkedKeysToScope, scopeToCheckedKeys } from "./scope";

// Bỏ dấu để tìm "xuong" vẫn ra "XƯỞNG"
const normalize = (text) =>
  (text || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

// Giữ nút khớp từ khoá và mọi con của nó; nút cha giữ lại nếu có con khớp
const filterTree = (nodes, keyword) =>
  nodes.flatMap((node) => {
    if (normalize(node.title).includes(keyword)) return [node];
    const children = filterTree(node.children || [], keyword);
    return children.length ? [{ ...node, children }] : [];
  });

const collectLeafKeys = (nodes) =>
  nodes.flatMap((node) =>
    node.children?.length ? collectLeafKeys(node.children) : [node.key]
  );

const ScopeTree = ({ companies, index, value, onChange, locked }) => {
  const [keyword, setKeyword] = useState("");
  const lockedKeys = useMemo(
    () => (locked ? scopeToCheckedKeys(locked, index) : []),
    [locked, index]
  );
  const treeData = useMemo(
    () => lockTree(buildTreeData(companies), new Set(lockedKeys)),
    [companies, lockedKeys]
  );
  const search = normalize(keyword.trim());
  const visibleTree = useMemo(
    () => (search ? filterTree(treeData, search) : treeData),
    [treeData, search]
  );
  const checkedKeys = useMemo(
    () => [...new Set([...scopeToCheckedKeys(value, index), ...lockedKeys])],
    [value, index, lockedKeys]
  );

  // Có phần khoá: tự tính trạng thái tích (checkStrictly), vì antd bỏ qua nút bị khoá khi
  // tính nút cha -> phòng ban có bộ phận đã tích sẵn vẫn hiện ô trống.
  const strict = lockedKeys.length > 0;
  const manualKeys = useMemo(() => scopeToCheckedKeys(value, index), [value, index]);
  const strictChecked = useMemo(() => {
    if (!strict) return null;
    const on = new Set(checkedKeys);
    const checked = [];
    const halfChecked = [];
    const walk = (nodes) =>
      nodes.forEach((node) => {
        if (!node.children?.length) {
          if (on.has(node.key)) checked.push(node.key);
          return;
        }
        walk(node.children);
        const leaves = collectLeafKeys(node.children);
        const count = leaves.filter((key) => on.has(key)).length;
        if (count && count === leaves.length) checked.push(node.key);
        else if (count) halfChecked.push(node.key);
      });
    walk(visibleTree);
    return { checked, halfChecked };
  }, [strict, checkedKeys, visibleTree]);

  const handleStrictCheck = (_, { node }) => {
    const free = new Set(lockedKeys);
    const leaves = (node.children?.length ? collectLeafKeys(node.children) : [node.key])
      .filter((key) => !free.has(key));
    if (!leaves.length) return;
    const current = new Set(manualKeys);
    const allOn = leaves.every((key) => current.has(key));
    leaves.forEach((key) => (allOn ? current.delete(key) : current.add(key)));
    onChange(checkedKeysToScope([...current], index, lockedKeys));
  };

  const handleCheck = (checked) => {
    const keys = Array.isArray(checked) ? checked : checked.checked;
    // Đang lọc: giữ nguyên lựa chọn của các nút đang bị ẩn
    const visible = new Set(collectLeafKeys(visibleTree));
    const hidden = checkedKeys.filter((key) => !visible.has(key));
    const next = [...hidden, ...keys.filter((key) => String(key).startsWith("bp-"))];
    onChange(checkedKeysToScope(next, index, lockedKeys));
  };

  const selectedCount = value.phong_ban_ids.length;

  return (
    <div>
      <div className="tw-flex tw-items-center tw-gap-2 tw-mb-2">
        <Input
          allowClear
          prefix={<SearchOutlined className="tw-text-gray-400" />}
          placeholder="Tìm phòng ban, bộ phận"
          aria-label="Tìm phòng ban, bộ phận"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <Button
          disabled={!selectedCount}
          onClick={() => onChange({ phong_ban_ids: [], bo_phan_ids: [] })}
        >
          Bỏ chọn
        </Button>
      </div>
      <div className="tw-text-sm tw-text-gray-500 tw-mb-2">
        Đã chọn {selectedCount} phòng ban. Tích cả phòng ban thì bộ phận mới thêm trên
        Hi-TimeSheet cũng được áp dụng.
      </div>
      <div className="tw-border tw-border-solid tw-border-gray-200 tw-rounded tw-p-2 tw-max-h-[360px] tw-overflow-auto">
        {visibleTree.length ? (
          <Tree
            checkable
            selectable={false}
            treeData={visibleTree}
            checkStrictly={strict}
            checkedKeys={strict ? strictChecked : checkedKeys}
            onCheck={strict ? handleStrictCheck : handleCheck}
            defaultExpandedKeys={treeData.map((node) => node.key)}
            {...(search ? { expandedKeys: collectParentKeys(visibleTree) } : {})}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không tìm thấy" />
        )}
      </div>
    </div>
  );
};

// Đánh dấu nút có sẵn: không tích/bỏ được; nút cha mà mọi con đều có sẵn cũng khoá
const lockTree = (nodes, locked) =>
  nodes.map((node) => {
    if (!node.children?.length) {
      return locked.has(node.key) ? { ...node, disableCheckbox: true } : node;
    }
    const children = lockTree(node.children, locked);
    return children.every((child) => child.disableCheckbox)
      ? { ...node, children, disableCheckbox: true }
      : { ...node, children };
  });

const collectParentKeys = (nodes) =>
  nodes.flatMap((node) =>
    node.children?.length ? [node.key, ...collectParentKeys(node.children)] : []
  );

export default ScopeTree;
