// frontend/src/components/criteriaV2/scope.js
// Chuyển phạm vi tiêu chí (phong_ban_ids / bo_phan_ids) qua lại với cây chọn.
// Khoá cây: "c-<id công ty>", "pb-<id phòng ban>", "bp-<id bộ phận>".
// Quy ước giống module khảo sát: phòng ban có bộ phận trong bo_phan_ids -> chỉ các bộ
// phận đó; không có -> cả phòng ban.

export const buildTreeData = (companies) =>
  companies.map((company) => ({
    key: `c-${company.id}`,
    title: company.name,
    children: company.phongBan.map((pb) => ({
      key: `pb-${pb.id}`,
      title: pb.name,
      children: pb.boPhan.map((bp) => ({ key: `bp-${bp.id}`, title: bp.name })),
    })),
  }));

export const indexUnits = (companies) => {
  const phongBan = new Map();
  const boPhan = new Map();
  companies.forEach((company) =>
    company.phongBan.forEach((pb) => {
      phongBan.set(pb.id, { ...pb, company: company.name });
      pb.boPhan.forEach((bp) => boPhan.set(bp.id, { ...bp, phongBanId: pb.id }));
    })
  );
  return { phongBan, boPhan };
};

// Phạm vi -> danh sách khoá đang tích (cây tự tính trạng thái của nút cha)
export const scopeToCheckedKeys = (scope, index) => {
  const narrowed = new Set(scope.bo_phan_ids);
  return scope.phong_ban_ids.flatMap((id) => {
    const pb = index.phongBan.get(id);
    if (!pb) return [];
    const picked = pb.boPhan.filter((bp) => narrowed.has(bp.id));
    return picked.length
      ? picked.map((bp) => `bp-${bp.id}`)
      : pb.boPhan.map((bp) => `bp-${bp.id}`);
  });
};

// Danh sách khoá đang tích -> phạm vi.
// lockedKeys: bộ phận đã có sẵn (tích sẵn, không chọn được) - không đưa vào phạm vi; tích hết
// các bộ phận còn lại của phòng ban = cả phòng ban.
export const checkedKeysToScope = (keys, index, lockedKeys = []) => {
  const locked = new Set(
    lockedKeys.filter((key) => key.startsWith("bp-")).map((key) => Number(key.slice(3)))
  );
  const checked = new Set(
    keys
      .filter((key) => key.startsWith("bp-"))
      .map((key) => Number(key.slice(3)))
      .filter((id) => !locked.has(id))
  );
  const phongBanIds = [];
  const boPhanIds = [];
  index.phongBan.forEach((pb) => {
    const free = pb.boPhan.filter((bp) => !locked.has(bp.id));
    const picked = free.filter((bp) => checked.has(bp.id));
    if (!picked.length) return;
    phongBanIds.push(pb.id);
    if (picked.length < free.length) boPhanIds.push(...picked.map((bp) => bp.id));
  });
  return { phong_ban_ids: phongBanIds, bo_phan_ids: boPhanIds };
};

// Mô tả ngắn: [{ id, name, count, total }] theo phòng ban
export const describeScope = (scope, index, fallbackNames) => {
  const narrowed = new Set(scope.bo_phan_ids);
  return scope.phong_ban_ids.map((id) => {
    const pb = index.phongBan.get(id);
    if (!pb) {
      return {
        id,
        name: fallbackNames?.phongBan?.[id] || `Phòng ban ${id}`,
        missing: true,
      };
    }
    const picked = pb.boPhan.filter((bp) => narrowed.has(bp.id));
    return {
      id,
      name: pb.name,
      company: pb.company,
      boPhan: picked.length ? picked.map((bp) => bp.name) : null,
      total: pb.boPhan.length,
    };
  });
};
