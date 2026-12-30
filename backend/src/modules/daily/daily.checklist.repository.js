// backend/src/modules/daily/daily.checklist.repository.js
// SQL của checklist chấm điểm cá nhân: tb_daily_checklist > tb_daily_audience > tb_daily_group >
// tb_daily_criteria, phiên bản, điểm trừ của nhóm và ngày chấm đã mở. Bỏ nhóm / tiêu chí chỉ đánh dấu xoá.
const { idList } = require("../criteria/criteria.scope");
const { parseJson } = require("./daily.score");
const { DEFAULT_AUDIENCE, isDefaultAudience } = require("./daily.checklist");

const HR = "sync_data_hi_time_sheet";

const createChecklistRepository = ({ db, inTransaction }) => {
  // ---- đọc ----
  // Ghép nhóm tiêu chí vào nhóm áp dụng. Nhóm chưa có nhóm áp dụng (lưu trước khi có bảng này, hoặc từ
  // backend cũ) thì vào nhóm mặc định, nhóm này được tạo thật khi lưu checklist lần sau
  const withAudiences = (audiences, groups) => {
    const positionOf = new Map(audiences.map((item, i) => [item.id_audience, i]));
    const all = [...audiences];
    if (!all.length || groups.some((group) => !positionOf.has(group.id_audience))) {
      let fallback = all.findIndex(isDefaultAudience);
      if (fallback < 0) fallback = all.push(DEFAULT_AUDIENCE) - 1;
      positionOf.set(null, fallback);
    }
    return {
      audiences: all,
      groups: groups
        .map((group) => ({
          ...group,
          audience: positionOf.get(group.id_audience) ?? positionOf.get(null),
        }))
        .sort((a, b) => a.audience - b.audience),
    };
  };

  // Checklist kèm nhóm áp dụng, nhóm và tiêu chí, đúng thứ tự đã sắp. id bỏ trống = mọi checklist
  const load = async (conn, id = null) => {
    const only = id === null ? "" : "AND c.id_checklist = ?";
    const params = id === null ? [] : [id];
    const [checklists] = await conn.query(
      `SELECT c.id_checklist, c.name_checklist, c.description, c.phong_ban_ids, c.bo_phan_ids,
              c.schedule, c.is_active,
              (SELECT MAX(v.version_no) FROM tb_daily_checklist_version v
               WHERE v.id_checklist = c.id_checklist) AS version_no
       FROM tb_daily_checklist c
       WHERE c.deleted_at IS NULL ${only}
       ORDER BY c.id_checklist`,
      params
    );
    const [audiences] = await conn.query(
      `SELECT c.id_checklist, c.id_audience, c.name_audience, c.roles FROM tb_daily_audience c
       WHERE c.deleted_at IS NULL ${only} ORDER BY c.sort_order, c.id_audience`,
      params
    );
    const [groups] = await conn.query(
      `SELECT c.id_checklist, c.id_group, c.id_audience, c.name_group, c.is_active
       FROM tb_daily_group c
       WHERE c.deleted_at IS NULL ${only} ORDER BY c.sort_order, c.id_group`,
      params
    );
    const [criteria] = await conn.query(
      `SELECT x.id_group, x.id_daily_criteria, x.codename, x.name_criteria, x.fail_text,
              x.description, x.items, x.item_fail_texts
       FROM tb_daily_criteria x
       JOIN tb_daily_group c ON c.id_group = x.id_group AND c.deleted_at IS NULL
       WHERE x.deleted_at IS NULL ${only} ORDER BY x.sort_order, x.id_daily_criteria`,
      params
    );
    const criteriaOf = new Map(groups.map((group) => [group.id_group, []]));
    criteria.forEach(({ id_group, ...c }) =>
      criteriaOf.get(id_group)?.push({
        ...c,
        fail_text: c.fail_text || "",
        description: c.description || "",
        items: parseJson(c.items) || [],
        item_fail_texts: parseJson(c.item_fail_texts) || [],
      })
    );
    const groupsOf = new Map(checklists.map((checklist) => [checklist.id_checklist, []]));
    const audiencesOf = new Map(checklists.map((checklist) => [checklist.id_checklist, []]));
    audiences.forEach(({ id_checklist, roles, ...audience }) =>
      audiencesOf.get(id_checklist)?.push({ ...audience, roles: parseJson(roles) })
    );
    groups.forEach(({ id_checklist, ...group }) =>
      groupsOf.get(id_checklist)?.push({
        ...group,
        is_active: Number(group.is_active) === 1,
        criteria: criteriaOf.get(group.id_group),
      })
    );
    return checklists.map((checklist) => ({
      ...checklist,
      description: checklist.description || "",
      phong_ban_ids: idList(checklist.phong_ban_ids),
      bo_phan_ids: idList(checklist.bo_phan_ids),
      is_active: Number(checklist.is_active) === 1,
      ...withAudiences(
        audiencesOf.get(checklist.id_checklist),
        groupsOf.get(checklist.id_checklist)
      ),
    }));
  };
  const findAll = () => load(db);
  const findById = async (conn, id) => (await load(conn, id))[0] || null;

  // ---- ghi ----
  // Khoá checklist để hai người lưu cùng lúc không ghi đè nhau
  const lock = (conn, id) =>
    conn.query("SELECT id_checklist FROM tb_daily_checklist WHERE id_checklist = ? FOR UPDATE", [
      id,
    ]);

  const insertPoint = (conn, idGroup, date, points, actor) =>
    conn.query(
      `INSERT INTO tb_daily_group_point
         (id_group, effective_from, deduct_points, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?)`,
      [idGroup, date, points, actor, actor]
    );

  const softDelete = async (conn, table, key, ids, actor) => {
    if (!ids.length) return;
    await conn.query(
      `UPDATE ${table} SET deleted_at = NOW(), deleted_by = ?, updated_by = ? WHERE ${key} IN (?)`,
      [actor, actor, ids]
    );
  };

  // Ghi nhóm áp dụng, quy ước như saveGroups → audiences kèm id của các dòng vừa thêm
  const saveAudiences = async (conn, idChecklist, audiences, current, actor) => {
    const old = new Map(current.map((item, order) => [item.id_audience, { ...item, order }]));
    const saved = [];
    for (const [order, audience] of audiences.entries()) {
      const { id_audience: id, name_audience: name, roles } = audience;
      const before = id === null ? null : old.get(id);
      let idAudience = id;
      if (!before) {
        const [result] = await conn.query(
          `INSERT INTO tb_daily_audience
             (id_checklist, sort_order, name_audience, roles, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [idChecklist, order, name, JSON.stringify(roles), actor, actor]
        );
        idAudience = result.insertId;
      } else if (
        before.order !== order ||
        before.name_audience !== name ||
        before.roles.join() !== roles.join()
      ) {
        await conn.query(
          `UPDATE tb_daily_audience SET sort_order = ?, name_audience = ?, roles = ?, updated_by = ?
           WHERE id_audience = ?`,
          [order, name, JSON.stringify(roles), actor, id]
        );
      }
      old.delete(id);
      saved.push({ ...audience, id_audience: idAudience });
    }
    old.delete(null); // nhóm mặc định chưa có trong bảng
    await softDelete(conn, "tb_daily_audience", "id_audience", [...old.keys()], actor);
    return saved;
  };

  // audiences: kết quả saveAudiences. Ghi nhóm và tiêu chí theo đúng thứ tự trong input.groups; có id = sửa, không có id = thêm, có
  // trong current mà không còn trong input = bỏ. Điểm trừ chỉ ghi cho nhóm mới, áp dụng từ `date`.
  // → groups kèm id của các dòng vừa thêm
  const saveGroups = async (conn, idChecklist, { audiences, groups }, current, date, actor) => {
    const oldGroups = new Map(
      current.map((group, order) => [group.id_group, { ...group, order }])
    );
    const oldCriteria = new Map(
      current.flatMap((group) =>
        group.criteria.map((c, order) => [
          c.id_daily_criteria,
          { ...c, id_group: group.id_group, order },
        ])
      )
    );
    const saved = [];
    for (const [order, group] of groups.entries()) {
      const old = oldGroups.get(group.id_group);
      const idAudience = audiences[group.audience].id_audience;
      let idGroup = group.id_group;
      if (!old) {
        const [result] = await conn.query(
          `INSERT INTO tb_daily_group
             (id_checklist, id_audience, sort_order, name_group, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [idChecklist, idAudience, order, group.name_group, actor, actor]
        );
        idGroup = result.insertId;
        await insertPoint(conn, idGroup, date, group.deduct_points, actor);
      } else if (
        old.name_group !== group.name_group ||
        old.order !== order ||
        old.id_audience !== idAudience
      ) {
        await conn.query(
          `UPDATE tb_daily_group SET id_audience = ?, sort_order = ?, name_group = ?, updated_by = ?
           WHERE id_group = ?`,
          [idAudience, order, group.name_group, actor, idGroup]
        );
      }
      oldGroups.delete(group.id_group);

      const criteria = [];
      for (const [position, c] of group.criteria.entries()) {
        const before = oldCriteria.get(c.id_daily_criteria);
        const items = c.items.length ? JSON.stringify(c.items) : null;
        const values = [
          idGroup, position, c.codename, c.name_criteria, c.fail_text || null, c.description, items,
          c.item_fail_texts.length ? JSON.stringify(c.item_fail_texts) : null,
        ];
        let id = c.id_daily_criteria;
        if (!before) {
          const [result] = await conn.query(
            `INSERT INTO tb_daily_criteria
               (id_group, sort_order, codename, name_criteria, fail_text, description, items,
                item_fail_texts, created_by, updated_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [...values, actor, actor]
          );
          id = result.insertId;
        } else if (
          before.id_group !== idGroup ||
          before.order !== position ||
          before.codename !== c.codename ||
          before.name_criteria !== c.name_criteria ||
          before.fail_text !== c.fail_text ||
          before.description !== c.description ||
          JSON.stringify(before.items) !== JSON.stringify(c.items) ||
          JSON.stringify(before.item_fail_texts) !== JSON.stringify(c.item_fail_texts)
        ) {
          await conn.query(
            `UPDATE tb_daily_criteria
             SET id_group = ?, sort_order = ?, codename = ?, name_criteria = ?, fail_text = ?,
                 description = ?, items = ?, item_fail_texts = ?, updated_by = ?
             WHERE id_daily_criteria = ?`,
            [...values, actor, id]
          );
        }
        oldCriteria.delete(c.id_daily_criteria);
        criteria.push({ ...c, id_daily_criteria: id });
      }
      saved.push({ ...group, id_group: idGroup, criteria });
    }
    await softDelete(conn, "tb_daily_group", "id_group", [...oldGroups.keys()], actor);
    await softDelete(
      conn, "tb_daily_criteria", "id_daily_criteria", [...oldCriteria.keys()], actor
    );
    return saved;
  };

  const headerValues = (c) => [
    c.name_checklist, c.description,
    JSON.stringify(c.phong_ban_ids), JSON.stringify(c.bo_phan_ids), c.schedule,
  ];

  const insert = async (conn, checklist, actor) =>
    (
      await conn.query(
        `INSERT INTO tb_daily_checklist
           (name_checklist, description, phong_ban_ids, bo_phan_ids, schedule, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [...headerValues(checklist), actor, actor]
      )
    )[0].insertId;

  const update = (conn, id, checklist, actor) =>
    conn.query(
      `UPDATE tb_daily_checklist
       SET name_checklist = ?, description = ?, phong_ban_ids = ?, bo_phan_ids = ?, schedule = ?,
           updated_by = ?
       WHERE id_checklist = ?`,
      [...headerValues(checklist), actor, id]
    );

  const setActive = (id, isActive, actor) =>
    db.query("UPDATE tb_daily_checklist SET is_active = ?, updated_by = ? WHERE id_checklist = ?", [
      isActive ? 1 : 0, actor, id,
    ]);

  // → false nếu nhóm đã bị bỏ
  const setGroupActive = async (idGroup, isActive, actor) =>
    (
      await db.query(
        `UPDATE tb_daily_group SET is_active = ?, updated_by = ?
         WHERE id_group = ? AND deleted_at IS NULL`,
        [isActive ? 1 : 0, actor, idGroup]
      )
    )[0].affectedRows > 0;

  // ---- phiên bản ----
  const insertVersion = (conn, id, versionNo, hash, snapshot, actor) =>
    conn.query(
      `INSERT INTO tb_daily_checklist_version
         (id_checklist, version_no, hash, data, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, versionNo, hash, JSON.stringify(snapshot), actor, actor]
    );

  const findLatestHash = async (conn, id) =>
    (
      await conn.query(
        `SELECT hash FROM tb_daily_checklist_version
         WHERE id_checklist = ? ORDER BY version_no DESC LIMIT 1`,
        [id]
      )
    )[0][0]?.hash;

  const findVersions = async (id) =>
    (
      await db.query(
        `SELECT v.version_no, v.data, v.created_at, v.created_by,
                COALESCE(nv.ten_nv, u.ten_nv) AS created_by_name
         FROM tb_daily_checklist_version v
         LEFT JOIN tb_user u ON u.user_type = 'CT' AND CONCAT('CT-', u.ma_nv) = v.created_by
         LEFT JOIN ${HR}.sync_nhan_vien nv ON nv.ma_nv = v.created_by
         WHERE v.id_checklist = ?
         ORDER BY v.version_no DESC`,
        [id]
      )
    )[0];

  // Phiên bản dùng trong ngày `date` của mỗi checklist: [{ id_checklist, version_no, data }].
  // Checklist tạo sau ngày đó thì không có.
  const findVersionsOn = async (date) =>
    (
      await db.query(
        `SELECT v.id_checklist, v.version_no, v.data
         FROM tb_daily_checklist_version v
         JOIN (SELECT id_checklist, MAX(version_no) AS version_no
               FROM tb_daily_checklist_version
               WHERE created_at < DATE_ADD(?, INTERVAL 1 DAY)
               GROUP BY id_checklist) latest USING (id_checklist, version_no)`,
        [date]
      )
    )[0];

  // ---- điểm trừ của nhóm ----
  // Mỗi nhóm có nhiều mức theo ngày áp dụng, mức nào dùng tới khi có mức mới hơn. Mức bị thay /
  // huỷ chỉ đánh dấu xoá, để còn xem lại ai đổi và đổi lúc nào.
  // → Map id nhóm → [{ effective_from, deduct_points }], cũ trước
  const findPoints = async () => {
    const [rows] = await db.query(
      `SELECT id_group, DATE_FORMAT(effective_from, '%Y-%m-%d') AS effective_from, deduct_points
       FROM tb_daily_group_point WHERE deleted_at IS NULL ORDER BY effective_from, id_point`
    );
    const points = new Map();
    rows.forEach(({ id_group, effective_from, deduct_points }) => {
      if (!points.has(id_group)) points.set(id_group, []);
      points.get(id_group).push({ effective_from, deduct_points: Number(deduct_points) });
    });
    return points;
  };

  // → số mức đã huỷ
  const cancelPoint = async (idGroup, date, actor, conn = db) =>
    (
      await conn.query(
        `UPDATE tb_daily_group_point SET deleted_at = NOW(), deleted_by = ?
         WHERE id_group = ? AND effective_from = ? AND deleted_at IS NULL`,
        [actor, idGroup, date]
      )
    )[0].affectedRows;

  // Khoá nhóm để hai người lưu cùng lúc không ra hai mức cùng ngày. → false nếu nhóm đã bị bỏ
  const replacePoint = (idGroup, date, points, actor) =>
    inTransaction(async (conn) => {
      const [groups] = await conn.query(
        "SELECT id_group FROM tb_daily_group WHERE id_group = ? AND deleted_at IS NULL FOR UPDATE",
        [idGroup]
      );
      if (!groups.length) return false;
      await cancelPoint(idGroup, date, actor, conn);
      await insertPoint(conn, idGroup, date, points, actor);
      return true;
    });

  // ---- ngày chấm của checklist theo đợt ----
  // Các ngày đang mở từ ngày `from`, tới ngày `to` nếu có, cũ trước:
  // [{ score_date, id_checklist, id_phong_ban }]
  const findDays = async (from, to = null, conn = db) =>
    (
      await conn.query(
        `SELECT DATE_FORMAT(score_date, '%Y-%m-%d') AS score_date, id_checklist, id_phong_ban
         FROM tb_daily_checklist_day
         WHERE deleted_at IS NULL AND score_date >= ? ${to ? "AND score_date <= ?" : ""}
         ORDER BY score_date, id_checklist, id_phong_ban`,
        to ? [from, to] : [from]
      )
    )[0];

  // days: như findDays, chỉ những ngày chưa mở. Ngày từng huỷ thì mở lại dòng cũ.
  const insertDays = (conn, days, actor) =>
    conn.query(
      `INSERT INTO tb_daily_checklist_day
         (score_date, id_checklist, id_phong_ban, created_by, updated_by)
       VALUES ?
       ON DUPLICATE KEY UPDATE created_at = NOW(), created_by = VALUES(created_by),
         updated_by = VALUES(updated_by), deleted_at = NULL, deleted_by = NULL`,
      [days.map((d) => [d.score_date, d.id_checklist, d.id_phong_ban, actor, actor])]
    );

  const removeDays = (conn, date, idChecklist, phongBanIds, actor) =>
    conn.query(
      `UPDATE tb_daily_checklist_day SET deleted_at = NOW(), deleted_by = ?, updated_by = ?
       WHERE score_date = ? AND id_checklist = ? AND id_phong_ban IN (?) AND deleted_at IS NULL`,
      [actor, actor, date, idChecklist, phongBanIds]
    );

  return {
    findDays,
    insertDays,
    removeDays,
    findAll,
    findById,
    lock,
    insert,
    update,
    saveAudiences,
    saveGroups,
    setActive,
    setGroupActive,
    insertVersion,
    findLatestHash,
    findVersions,
    findVersionsOn,
    findPoints,
    replacePoint,
    cancelPoint,
  };
};

module.exports = createChecklistRepository;
