// backend/src/modules/daily/daily.schedule.js
// Ngày chấm của checklist theo đợt (kiểm soát viên / admin): mở cho một hoặc nhiều ngày, từng phòng ban.
// - Chỉ mở được từ hôm nay trở đi, vào ngày làm việc.
// - Mở cho hôm nay: phiếu đang chấm được thêm tiêu chí của checklist. Phiếu đã xác nhận thì admin phải
//   mở khoá trước.
// - Huỷ được khi chưa ai bị ghi lỗi ở checklist đó, phiếu đang chấm được bỏ bớt tiêu chí.
const moment = require("moment");
const ApiError = require("../../utils/ApiError");
const { today, isDate } = require("./daily.common");
const { isAnyLocked } = require("./daily.locks");
const { readCriteria } = require("./daily.score");

const HISTORY_DAYS = 60;
const MAX_DATES = 31;

const show = (date) => moment(date, "YYYY-MM-DD").format("DD/MM/YYYY");
const namesOf = (sheets) => sheets.map((sheet) => sheet.ten_bo_phan).join(", ");
// Số nguyên dương, bỏ trùng
const toIds = (value) => [
  ...new Set((Array.isArray(value) ? value : []).filter((id) => Number.isInteger(id) && id > 0)),
];

const createSchedule = ({ repository, loadUnits, checklists, accessOf, dayOffOn }) => {
  const assertManager = async (user) => {
    if (!(await accessOf(user)).isManager) {
      throw ApiError.forbidden("Chỉ kiểm soát viên và admin quản lý được lịch chấm.");
    }
  };

  // Checklist theo đợt đang dùng, để chọn khi mở ngày chấm:
  // [{ id_checklist, name_checklist, phong_ban: [{ id, name }] }]
  const listOptions = async (units) => {
    const options = new Map();
    (await checklists.sessionsOn(today(), units)).forEach((row) => {
      if (!options.has(row.id_checklist)) {
        options.set(row.id_checklist, {
          id_checklist: row.id_checklist,
          name_checklist: row.name_checklist,
          phong_ban: [],
        });
      }
      options.get(row.id_checklist).phong_ban.push({ id: row.id_phong_ban, name: row.ten_phong_ban });
    });
    return [...options.values()];
  };

  // → { today, checklists: như listOptions, days: [{ date, id_checklist, name_checklist,
  //     phong_ban: [{ id, name }] }] }, ngày cũ trước, từ HISTORY_DAYS ngày trước.
  // Ngày sắp tới của checklist không còn chấm theo đợt (đổi lịch, ngưng, bỏ) thì không có tác dụng
  // nên không hiện.
  const list = async (user) => {
    await assertManager(user);
    const units = await loadUnits();
    const [options, all, rows] = await Promise.all([
      listOptions(units),
      repository.checklists.findAll(),
      repository.checklists.findDays(moment().subtract(HISTORY_DAYS, "days").format("YYYY-MM-DD")),
    ]);
    const nameOf = new Map(all.map((c) => [c.id_checklist, c.name_checklist]));
    const order = new Map(units.phongBan.map((pb, i) => [pb.id, { i, name: pb.name }]));
    const usable = new Set(options.map((c) => c.id_checklist));
    const days = new Map();
    rows
      .filter((row) =>
        row.score_date < today() ? nameOf.has(row.id_checklist) : usable.has(row.id_checklist)
      )
      .forEach(({ score_date: date, id_checklist: id, id_phong_ban: pb }) => {
        const key = `${date}|${id}`;
        if (!days.has(key)) {
          days.set(key, { date, id_checklist: id, name_checklist: nameOf.get(id), phong_ban: [] });
        }
        days.get(key).phong_ban.push({ id: pb, name: order.get(pb)?.name ?? `Phòng ban ${pb}` });
      });
    const position = (pb) => order.get(pb.id)?.i ?? order.size;
    days.forEach((day) => day.phong_ban.sort((a, b) => position(a) - position(b)));
    return { today: today(), checklists: options, days: [...days.values()] };
  };

  const parseDates = async (value) => {
    const dates = [...new Set(Array.isArray(value) ? value : [])].sort();
    if (!dates.length) throw ApiError.badRequest("Vui lòng chọn ngày chấm.");
    if (dates.length > MAX_DATES) {
      throw ApiError.badRequest(`Mỗi lần mở tối đa ${MAX_DATES} ngày.`);
    }
    for (const date of dates) {
      if (!isDate(date)) throw ApiError.badRequest("Ngày chấm không hợp lệ.");
      if (date < today()) throw ApiError.badRequest(`${show(date)} đã qua nên không mở được.`);
      const dayOff = await dayOffOn(date);
      if (dayOff) throw ApiError.badRequest(`${show(date)}: ${dayOff}`);
    }
    return dates;
  };

  // Thêm tiêu chí của các checklist vừa mở vào phiếu đang chấm hôm nay. days: các dòng của hôm nay
  // → số phiếu có thay đổi
  const addToSheets = async (conn, days, units, actor) => {
    const openIn = new Set(days.map((d) => `${d.id_checklist}|${d.id_phong_ban}`));
    const criteriaOf = await checklists.loadCriteria(
      today(), units, [...new Set(days.map((d) => d.id_checklist))]
    );
    const sheets = await repository.lockDaySheets(
      conn, today(), [...new Set(days.map((d) => d.id_phong_ban))]
    );
    const changes = sheets
      .map((sheet) => {
        const criteria = readCriteria(sheet.criteria);
        const present = new Set(criteria.map((c) => c.id_checklist));
        const added = criteriaOf(sheet.id_bo_phan).filter(
          (c) =>
            openIn.has(`${c.id_checklist}|${sheet.id_phong_ban}`) && !present.has(c.id_checklist)
        );
        return { sheet, added, criteria: [...criteria, ...added] };
      })
      .filter(({ added }) => added.length);
    const locked = changes.map(({ sheet }) => sheet).filter(isAnyLocked);
    if (locked.length) {
      throw ApiError.conflict(
        `Phiếu hôm nay đã xác nhận: ${namesOf(locked)}. Cần admin mở khoá phiếu trước khi mở ngày chấm.`
      );
    }
    for (const { sheet, criteria } of changes) {
      // Cùng thứ tự với phiếu mở sau: theo checklist
      criteria.sort((a, b) => (a.id_checklist ?? 0) - (b.id_checklist ?? 0));
      await repository.updateSheetCriteria(conn, sheet.id_sheet, criteria, actor);
    }
    return changes.length;
  };

  // body: { dates, id_checklists, phong_ban_ids } → số ngày đã mở
  const open = async (user, body, actor) => {
    await assertManager(user);
    const dates = await parseDates(body?.dates);
    const units = await loadUnits();
    const options = await listOptions(units);
    const ids = toIds(body.id_checklists);
    if (!ids.length) throw ApiError.badRequest("Vui lòng chọn checklist.");
    const chosen = options.filter((c) => ids.includes(c.id_checklist));
    if (chosen.length !== ids.length) {
      throw ApiError.conflict("Có checklist không còn chấm theo đợt. Vui lòng tải lại trang.");
    }
    const phongBan = new Set(toIds(body.phong_ban_ids));
    if (!phongBan.size) throw ApiError.badRequest("Vui lòng chọn phòng ban.");
    const wanted = dates.flatMap((date) =>
      chosen.flatMap((c) =>
        c.phong_ban
          .filter((pb) => phongBan.has(pb.id))
          .map((pb) => ({ score_date: date, id_checklist: c.id_checklist, id_phong_ban: pb.id }))
      )
    );
    if (!wanted.length) {
      throw ApiError.badRequest("Checklist đã chọn không áp dụng cho phòng ban đã chọn.");
    }

    return repository.inTransaction(async (conn) => {
      const keyOf = (d) => `${d.score_date}|${d.id_checklist}|${d.id_phong_ban}`;
      const opened = new Set(
        (await repository.checklists.findDays(dates[0], dates[dates.length - 1], conn)).map(keyOf)
      );
      const days = wanted.filter((d) => !opened.has(keyOf(d)));
      if (days.length) await repository.checklists.insertDays(conn, days, actor);
      // Kể cả ngày đã mở từ trước, phòng khi có phiếu tạo đúng lúc mở nên thiếu tiêu chí
      const current = wanted.filter((d) => d.score_date === today());
      const updated = current.length ? await addToSheets(conn, current, units, actor) : 0;
      if (!days.length && !updated) {
        throw ApiError.conflict("Các ngày chấm này đã được mở từ trước.");
      }
      return new Set((days.length ? days : current).map((d) => d.score_date)).size;
    });
  };

  // Bỏ tiêu chí của checklist khỏi phiếu đang chấm hôm nay
  const removeFromSheets = async (conn, idChecklist, phongBanIds, actor) => {
    const isIn = (c) => c.id_checklist === idChecklist;
    const sheets = (await repository.lockDaySheets(conn, today(), phongBanIds))
      .map((sheet) => ({ ...sheet, criteria: readCriteria(sheet.criteria) }))
      .filter((sheet) => sheet.criteria.some(isIn));
    const locked = sheets.filter(isAnyLocked);
    if (locked.length) {
      throw ApiError.conflict(`Phiếu đã xác nhận nên không huỷ được: ${namesOf(locked)}.`);
    }
    const failures = await repository.findFailures(sheets.map((sheet) => sheet.id_sheet));
    const scored = sheets.filter((sheet) => {
      const ids = new Set(sheet.criteria.filter(isIn).map((c) => c.id));
      return failures.some((v) => v.id_sheet === sheet.id_sheet && ids.has(v.id_daily_criteria));
    });
    if (scored.length) {
      throw ApiError.conflict(`Đã ghi lỗi ở checklist này nên không huỷ được: ${namesOf(scored)}.`);
    }
    for (const sheet of sheets) {
      await repository.updateSheetCriteria(
        conn, sheet.id_sheet, sheet.criteria.filter((c) => !isIn(c)), actor
      );
      await repository.removeAnswers(
        conn, sheet.id_sheet, sheet.criteria.filter(isIn).map((c) => c.id), actor
      );
    }
  };

  // phongBanIds: chỉ huỷ ở các phòng ban này, null = mọi phòng ban đã mở
  const cancel = async (user, date, idChecklist, phongBanIds, actor) => {
    await assertManager(user);
    if (!isDate(date)) throw ApiError.badRequest("Ngày chấm không hợp lệ.");
    if (date < today()) throw ApiError.badRequest("Ngày đã qua nên không huỷ được.");
    await repository.inTransaction(async (conn) => {
      const ids = (await repository.checklists.findDays(date, date, conn))
        .filter((d) => d.id_checklist === idChecklist)
        .map((d) => d.id_phong_ban)
        .filter((id) => !phongBanIds || phongBanIds.includes(id));
      if (!ids.length) throw ApiError.notFound("Ngày chấm này vừa được huỷ.");
      if (date === today()) await removeFromSheets(conn, idChecklist, ids, actor);
      await repository.checklists.removeDays(conn, date, idChecklist, ids, actor);
    });
  };

  return { list, open, cancel };
};

module.exports = createSchedule;
