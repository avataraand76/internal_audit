// backend/src/modules/daily/daily.checklist.diff.js
// Hàm thuần (không SQL): nội dung một phiên bản checklist, ghép sẵn những gì đã thêm, bỏ, đổi chỗ so
// với bản liền trước, để hiện ở lịch sử.
const { itemLetter } = require("./daily.score");
const { DAILY, SCHEDULE_LABELS } = require("./daily.checklist");

// So hai danh sách theo dãy con chung dài nhất → [{ kind: "same" | "remove" | "add", value, index }],
// index: vị trí trong danh sách chứa phần tử đó
const diffList = (before, after) => {
  const common = Array.from({ length: before.length + 1 }, () => Array(after.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      common[i][j] =
        before[i] === after[j]
          ? common[i + 1][j + 1] + 1
          : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const result = [];
  let [i, j] = [0, 0];
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      result.push({ kind: "same", value: after[j], index: j });
      i += 1;
      j += 1;
    } else if (
      j >= after.length ||
      (i < before.length && common[i + 1][j] >= common[i][j + 1])
    ) {
      result.push({ kind: "remove", value: before[i], index: i });
      i += 1;
    } else {
      result.push({ kind: "add", value: after[j], index: j });
      j += 1;
    }
  }
  return result;
};

// Ghép hai danh sách theo mã → [{ kind, id }] đúng thứ tự hiển thị. Phần tử có ở cả hai mà đổi chỗ
// chỉ hiện một lần, ở vị trí mới, kind = "move".
const mergeIds = (before, after) =>
  diffList(before, after).flatMap(({ kind, value: id }) => {
    if (kind === "remove") return after.includes(id) ? [] : [{ kind, id }];
    return [{ kind: kind === "add" && before.includes(id) ? "move" : kind, id }];
  });

const textLines = (value) => (value ? value.split("\n") : []);

// Phạm vi, mỗi phòng ban một dòng: "XƯỞNG 1 (cả phòng ban)", "XƯỞNG 1: CHUYỀN 04, CHUYỀN 06"
const scopeLines = (data, names) =>
  data.phong_ban_ids.map((id) => {
    const units = data.bo_phan_ids
      .map((bp) => names.boPhan.get(bp))
      .filter((bp) => bp?.id_phong_ban === id)
      .map((bp) => bp.name);
    const name = names.phongBan.get(id)?.name ?? `Phòng ban ${id}`;
    return units.length ? `${name}: ${units.join(", ")}` : `${name} (cả phòng ban)`;
  });

// Map id tiêu chí → { c, group }
const indexCriteria = (data) =>
  new Map(data.groups.flatMap((group) => group.criteria.map((c) => [c.id_daily_criteria, { c, group }])));

// before: ảnh chụp bản liền trước, null với bản đầu tiên (không có gì để so).
// names: { phongBan: Map id → { name }, boPhan: Map id → { name, id_phong_ban } }
// → { changes: ["Thêm nhóm "5S""...],
//     content: [{ level: "title" | "text" | "scope" | "schedule" | "group" | "criterion" | "detail",
//                 kind: "same" | "add" | "remove" | "move", number, text, note }] }
// Dòng { level: "scope", kind: "same" } không có text: phạm vi không đổi, nơi hiện tự vẽ.
const diffVersion = (before, after, names) => {
  const old = before || after;
  const changes = [];
  const content = [];
  const add = (level, kind, text, extra) => content.push({ level, kind, text, ...extra });
  // → có khác nhau không
  const addList = (level, from, to, textOf = (value) => value) => {
    const list = diffList(from, to);
    list.forEach(({ kind, value, index }) => add(level, kind, textOf(value, index)));
    return list.some((item) => item.kind !== "same");
  };

  if (addList("title", [old.name_checklist], [after.name_checklist])) {
    changes.push("Đổi tên checklist");
  }
  if (addList("text", textLines(old.description), textLines(after.description))) {
    changes.push("Sửa mô tả");
  }
  const [oldScope, newScope] = [scopeLines(old, names), scopeLines(after, names)];
  if (oldScope.join("\n") === newScope.join("\n")) add("scope", "same");
  else {
    addList("scope", oldScope, newScope);
    changes.push("Đổi phạm vi áp dụng");
  }
  const [oldSchedule, newSchedule] = [old, after].map(
    (data) => SCHEDULE_LABELS[data.schedule || DAILY]
  );
  if (addList("schedule", [oldSchedule], [newSchedule])) {
    changes.push(`Đổi lịch chấm từ "${oldSchedule}" sang "${newSchedule}"`);
  }

  const [oldGroups, newGroups] = [old, after].map(
    (data) => new Map(data.groups.map((group, i) => [group.id_group, { group, number: `${i + 1}.` }]))
  );
  const [oldCriteria, newCriteria] = [indexCriteria(old), indexCriteria(after)];
  const itemText = (item, i) => `${itemLetter(i)}. ${item}`;

  // Tiêu chí được thêm hoặc bỏ cả
  const addWholeCriterion = (kind, c) => {
    add("criterion", kind, c.name_criteria, { number: c.codename });
    textLines(c.description).forEach((text) => add("detail", kind, text));
    (c.items || []).forEach((item, i) => add("detail", kind, itemText(item, i)));
  };

  const addCriterion = (kind, id, group) => {
    const from = oldCriteria.get(id);
    const to = newCriteria.get(id);
    const label = ({ c }) => `tiêu chí ${c.codename} "${c.name_criteria}"`;
    if (kind === "remove") {
      if (!to) {
        addWholeCriterion(kind, from.c);
        if (newGroups.has(group.id_group)) changes.push(`Bỏ ${label(from)}`);
        return;
      }
      add("criterion", kind, from.c.name_criteria, {
        number: from.c.codename,
        note: `chuyển sang nhóm "${to.group.name_group}"`,
      });
      return;
    }
    if (!from) {
      addWholeCriterion("add", to.c);
      if (oldGroups.has(group.id_group)) changes.push(`Thêm ${label(to)}`);
      return;
    }

    const isTransferred = from.group.id_group !== group.id_group;
    if (isTransferred) {
      changes.push(`Chuyển ${label(to)} từ nhóm "${from.group.name_group}" sang "${group.name_group}"`);
    } else if (kind === "move") changes.push(`Đổi thứ tự ${label(to)}`);
    const renamed = from.c.name_criteria !== to.c.name_criteria;
    if (renamed) add("criterion", "remove", from.c.name_criteria, { number: from.c.codename });
    const place = isTransferred || kind === "move" ? "move" : "same";
    add("criterion", renamed ? "add" : place, to.c.name_criteria, {
      number: to.c.codename,
      note:
        (isTransferred && `chuyển từ nhóm "${from.group.name_group}"`) ||
        (kind === "move" && `trước là ${from.c.codename}`) ||
        undefined,
    });
    const described = addList("detail", textLines(from.c.description), textLines(to.c.description));
    const itemized = addList("detail", from.c.items || [], to.c.items || [], itemText);
    if (renamed || described || itemized) changes.push(`Sửa ${label(to)}`);
  };

  mergeIds([...oldGroups.keys()], [...newGroups.keys()]).forEach(({ kind, id }) => {
    const from = oldGroups.get(id);
    const to = newGroups.get(id);
    if (!from || !to) {
      const { group, number } = to || from;
      changes.push(`${to ? "Thêm" : "Bỏ"} nhóm "${group.name_group}"`);
      add("group", kind, group.name_group, { number });
      group.criteria.forEach((c) => addCriterion(kind, c.id_daily_criteria, group));
      return;
    }
    const { group } = to;
    if (kind === "move") changes.push(`Đổi thứ tự nhóm "${group.name_group}"`);
    const renamed = from.group.name_group !== group.name_group;
    if (renamed) {
      changes.push(`Đổi tên nhóm "${from.group.name_group}" thành "${group.name_group}"`);
      add("group", "remove", from.group.name_group, { number: from.number });
    }
    add("group", renamed ? "add" : kind, group.name_group, {
      number: to.number,
      note: kind === "move" ? `trước là nhóm ${from.number.slice(0, -1)}` : undefined,
    });
    const idsOf = (item) => item.criteria.map((c) => c.id_daily_criteria);
    mergeIds(idsOf(from.group), idsOf(group)).forEach((item) =>
      addCriterion(item.kind, item.id, group)
    );
  });
  return { changes, content };
};

module.exports = { diffVersion };
