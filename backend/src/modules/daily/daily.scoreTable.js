// backend/src/modules/daily/daily.scoreTable.js
// Bảng điểm theo tháng: điểm và tiền thưởng của NLĐ từ đầu tháng tới hiện tại. CHỈ tính phiếu đã
// xác nhận, theo tiêu chí, mức trừ và mức thưởng đã chốt trong từng phiếu.
const moment = require("moment");
const ApiError = require("../../utils/ApiError");
const { resolveBoPhan } = require("../criteria/criteria.scope");
const { MAX_SCORE, scoreOf, bonusOf } = require("./daily.score");

const DAY = "YYYY-MM-DD";
const parseJson = (value) => (typeof value === "string" ? JSON.parse(value) : value);

// failures: [{ id_sheet, ma_nv, id_daily_criteria }] → Map "phiếu|mã NV" → Set mã tiêu chí
const indexFailures = (failures) => {
  const index = new Map();
  failures.forEach((row) => {
    const key = `${row.id_sheet}|${row.ma_nv}`;
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(row.id_daily_criteria);
  });
  return index;
};

const createScoreTable = ({ repository, loadUnits, listCriteria, accessOf }) => {
  // Tháng hiện tại thì tới hôm nay, tháng cũ thì tới cuối tháng
  const parseMonth = (value) => {
    const now = moment();
    const month = value ? moment(value, "YYYY-MM", true) : now.clone().startOf("month");
    if (!month.isValid()) throw ApiError.badRequest("Tháng không hợp lệ.");
    if (month.isAfter(now)) throw ApiError.badRequest("Chưa tới tháng này.");
    const isCurrent = month.isSame(now, "month");
    return {
      month: month.format("YYYY-MM"),
      isCurrent,
      from: month.format(DAY),
      to: (isCurrent ? now : month.clone().endOf("month")).format(DAY),
    };
  };

  // Bộ phận đang được chấm và còn NLĐ
  const findScoredUnits = async (units) => {
    const scope = (await listCriteria())
      .filter((c) => c.is_active)
      .flatMap((c) => resolveBoPhan(c, units.phongBan));
    const workers = await repository.findWorkers([...new Set(scope)]);
    return new Set(workers.map((worker) => worker.id_bo_phan));
  };

  // Thẻ bộ phận: số ngày đã xác nhận và tổng tiền thưởng trong tháng
  const listUnits = async (user, rawMonth) => {
    const { month, isCurrent, from, to } = parseMonth(rawMonth);
    const [access, units, allSheets] = await Promise.all([
      accessOf(user),
      loadUnits(),
      repository.findConfirmedSheets(from, to),
    ]);
    const sheets = allSheets.filter((s) => access.canSee(s.id_phong_ban, s.id_bo_phan));
    const ids = sheets.map((sheet) => sheet.id_sheet);
    const [presents, failures, scored] = await Promise.all([
      repository.countPresent(ids),
      repository.findFailures(ids),
      isCurrent ? findScoredUnits(units) : new Set(),
    ]);
    const presentOf = new Map(presents.map((row) => [row.id_sheet, Number(row.present)]));
    const failedBySheet = new Map();
    indexFailures(failures).forEach((failed, key) => {
      const idSheet = Number(key.split("|")[0]);
      if (!failedBySheet.has(idSheet)) failedBySheet.set(idSheet, []);
      failedBySheet.get(idSheet).push(failed);
    });

    const totals = new Map();
    sheets.forEach((sheet) => {
      const criteria = parseJson(sheet.criteria);
      const bands = parseJson(sheet.bonus_bands) || [];
      const failedSets = failedBySheet.get(sheet.id_sheet) || [];
      const passed = (presentOf.get(sheet.id_sheet) || 0) - failedSets.length;
      const total = totals.get(sheet.id_bo_phan) || {
        id_phong_ban: sheet.id_phong_ban,
        ten_phong_ban: sheet.ten_phong_ban,
        id_bo_phan: sheet.id_bo_phan,
        ten_bo_phan: sheet.ten_bo_phan,
        confirmed_days: 0,
        bonus: 0,
      };
      total.confirmed_days += 1;
      total.bonus += failedSets.reduce(
        (sum, failed) => sum + bonusOf(bands, scoreOf(criteria, failed).score),
        passed * bonusOf(bands, MAX_SCORE)
      );
      totals.set(sheet.id_bo_phan, total);
    });

    const rows = units.phongBan.flatMap((pb) =>
      pb.boPhan
        .filter((bp) => totals.has(bp.id) || (scored.has(bp.id) && access.canSee(pb.id, bp.id)))
        .map((bp) => {
          const total = totals.get(bp.id) || { confirmed_days: 0, bonus: 0 };
          totals.delete(bp.id);
          return {
            ...total,
            id_phong_ban: pb.id,
            ten_phong_ban: pb.name,
            id_bo_phan: bp.id,
            ten_bo_phan: bp.name,
          };
        })
    );
    // Bộ phận đã ngưng trên Hi-TimeSheet nhưng có phiếu trong tháng
    return { month, units: [...rows, ...totals.values()] };
  };

  // Bảng điểm một bộ phận. workers[].days: { [ngày]: { score, bonus } | { leave } }, không có ngày
  // nghĩa là hôm đó chưa xác nhận hoặc người này không thuộc bộ phận.
  const getUnit = async (user, idBoPhan, rawMonth) => {
    const { month, from, to } = parseMonth(rawMonth);
    const [access, units, sheets] = await Promise.all([
      accessOf(user),
      loadUnits(),
      repository.findConfirmedSheets(from, to, idBoPhan),
    ]);
    const pb = units.phongBan.find((item) => item.boPhan.some((bp) => bp.id === idBoPhan));
    const last = sheets[sheets.length - 1];
    if (!pb && !last) throw ApiError.notFound("Không tìm thấy bộ phận này.");
    const unit = pb
      ? {
          id_phong_ban: pb.id,
          ten_phong_ban: pb.name,
          ten_bo_phan: pb.boPhan.find((bp) => bp.id === idBoPhan).name,
        }
      : last;
    if (!access.canSee(unit.id_phong_ban, idBoPhan)) {
      throw ApiError.forbidden("Bạn không phụ trách bộ phận này.");
    }

    const ids = sheets.map((sheet) => sheet.id_sheet);
    const [rows, failures] = await Promise.all([
      repository.findWorkersOfSheets(ids),
      repository.findFailures(ids),
    ]);
    const failedOf = indexFailures(failures);
    const sheetOf = new Map(
      sheets.map((sheet) => [
        sheet.id_sheet,
        {
          date: sheet.score_date,
          criteria: parseJson(sheet.criteria),
          bands: parseJson(sheet.bonus_bands) || [],
        },
      ])
    );
    const workers = new Map();
    rows.forEach((row) => {
      const { date, criteria, bands } = sheetOf.get(row.id_sheet);
      const worker = workers.get(row.ma_nv) || {
        ma_nv: row.ma_nv, ten_nv: row.ten_nv, days: {}, scored_days: 0, total_score: 0, bonus: 0,
      };
      workers.set(row.ma_nv, worker);
      if (row.status !== "present") {
        worker.days[date] = { leave: row.leave_label || "Nghỉ" };
        return;
      }
      const failed = failedOf.get(`${row.id_sheet}|${row.ma_nv}`) || new Set();
      const { score } = scoreOf(criteria, failed);
      const bonus = bonusOf(bands, score);
      worker.days[date] = { score, bonus };
      worker.scored_days += 1;
      worker.total_score += score;
      worker.bonus += bonus;
    });

    const confirmed = new Set(sheets.map((sheet) => sheet.score_date));
    const days = [];
    for (const day = moment(from, DAY); day.format(DAY) <= to; day.add(1, "day")) {
      days.push({ date: day.format(DAY), confirmed: confirmed.has(day.format(DAY)) });
    }
    const list = [...workers.values()]
      .sort((a, b) => a.ma_nv.localeCompare(b.ma_nv))
      .map(({ total_score: total, ...worker }) => ({
        ...worker,
        average: worker.scored_days ? Math.round((total / worker.scored_days) * 100) / 100 : null,
      }));
    return {
      month,
      from,
      to,
      max_score: MAX_SCORE,
      id_bo_phan: idBoPhan,
      ten_bo_phan: unit.ten_bo_phan,
      ten_phong_ban: unit.ten_phong_ban,
      days,
      workers: list,
      bonus: list.reduce((sum, worker) => sum + worker.bonus, 0),
    };
  };

  return { listUnits, getUnit };
};

module.exports = createScoreTable;
