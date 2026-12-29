// frontend/src/components/daily/ScoreSheet.js
// Phiếu chấm của một bộ phận trong một ngày. Chấm theo tiêu chí: trả lời Có / Không từng câu, Không thì
// chọn người không đạt. Danh sách NLĐ để xem điểm và lỗi của từng người. Mỗi thao tác lưu
// ngay.
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Alert, Button, Modal, Spin, message } from "antd";
import { ArrowLeftOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";
import CriteriaBoard from "./CriteriaBoard";
import LeaveConflicts from "./LeaveConflicts";
import SheetHeader from "./SheetHeader";
import WorkerList from "./WorkerList";
import ReviewList from "./ReviewList";
import ReviewModal from "./ReviewModal";
import UnlockModal from "./UnlockModal";
import {
  LOCK_SIDES,
  OTHER_SIDE,
  SIDE_LABELS,
  isLastLock,
  leaveConflicts,
  missingAnswers,
  unpickedAnswers,
} from "./answers";
import { showReview } from "./reviews";
import WorkerScore from "./WorkerScore";

// view: "criteria" | "workers"; maNv: người đang mở, null = không mở ai; idChecklist: checklist của
// khu vực đã chọn, null = mọi checklist
// reviewOf: mã NV vừa bấm từ thông báo không đồng ý điểm, visit: đổi mỗi lần bấm (kể cả cùng một người)
const ScoreSheet = ({
  idBoPhan,
  date,
  view,
  maNv,
  idChecklist,
  reviewOf,
  visit,
  onShowAll,
  onView,
  onSelectWorker,
  onBack,
}) => {
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [reviewing, setReviewing] = useState({ maNv: null, open: false });
  const [keyword, setKeyword] = useState("");
  const [filter, setFilter] = useState("all");
  const latest = useRef(0);
  const savingAnswers = useRef(new Set()); // các lần lưu Có / Không chưa xong
  const listScroll = useRef(0);

  // → phiếu vừa tải, null nếu không tải được
  const load = useCallback(async () => {
    // Bỏ kết quả của lần tải cũ về sau
    const request = ++latest.current;
    try {
      const response = await axios.get(`${API_URL}/daily/sheets/${idBoPhan}`, {
        params: { date },
      });
      if (request === latest.current) {
        setSheet(response.data.data);
        setError("");
      }
      return response.data.data;
    } catch (err) {
      if (request === latest.current) setError(apiErrorMessage(err));
      return null;
    }
  }, [idBoPhan, date]);

  useEffect(() => {
    setSheet(null);
    load();
  }, [load]);

  // Bấm thông báo khi phiếu đang mở sẵn: tải lại để có lượt xem xét mới nhất
  const lastVisit = useRef(visit);
  useEffect(() => {
    if (lastVisit.current === visit) return;
    lastVisit.current = visit;
    if (reviewOf) load();
  }, [visit, reviewOf, load]);
  // Cuộn tới tiêu chí của người đó, một lần cho mỗi lần bấm
  const shownVisit = useRef(null);
  useEffect(() => {
    const review = sheet?.reviews.find((item) => item.ma_nv === reviewOf);
    if (!review || shownVisit.current === visit) return;
    shownVisit.current = visit;
    showReview(review);
  }, [sheet, reviewOf, visit]);

  // Hiện câu trả lời ngay rồi mới lưu, để bấm liên tục không phải chờ. Lưu xong hết thì tải lại vì điểm
  // của tổ trưởng có thể đổi. → true nếu lưu được
  const saveAnswers = async (ids, isYes) => {
    latest.current += 1; // bỏ lần tải đang dở, kết quả của nó chưa có câu trả lời này
    setSheet((prev) => {
      const answers = { ...prev.answers };
      ids.forEach((id) => {
        answers[id] = {
          self: null,
          audit: null,
          ...answers[id],
          [prev.side]: isYes,
        };
      });
      return { ...prev, answers };
    });
    const request = axios.put(`${API_URL}/daily/answers`, {
      id_bo_phan: idBoPhan,
      date,
      answers: ids.map((id) => ({ id_daily_criteria: id, is_yes: isYes })),
    });
    savingAnswers.current.add(request);
    let saved = true;
    try {
      await request;
    } catch (err) {
      saved = false;
      message.error(apiErrorMessage(err));
    }
    savingAnswers.current.delete(request);
    if (!savingAnswers.current.size) await load();
    return saved;
  };

  // Vừa ghi hoặc bỏ lỗi xong thì đổi thẻ tiêu chí ngay, không chờ tải lại phiếu (phải đọc Hi-TimeSheet
  // nên lâu hơn). Nơi gọi vẫn tải lại sau đó để có điểm mới.
  // recorded: các lỗi vừa ghi của tiêu chí idCriteria, cùng dạng với lỗi trong phiếu
  const showRecorded = (idCriteria, recorded) => {
    latest.current += 1; // bỏ lần tải đang dở, kết quả của nó chưa có các lỗi này
    const isHere = (v) => v.id_bo_phan === idBoPhan;
    setSheet((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [idCriteria]: {
          self: null,
          audit: null,
          ...prev.answers[idCriteria],
          [prev.side]: false,
        },
      },
      violations: [...prev.violations, ...recorded.filter(isHere)],
      outside_violations: [
        ...prev.outside_violations,
        ...recorded.filter((v) => !isHere(v)),
      ],
    }));
  };
  const showRemoved = (ids) => {
    latest.current += 1;
    const isLeft = (v) => !ids.includes(v.id_violation);
    setSheet((prev) => {
      const next = {
        ...prev,
        violations: prev.violations.filter(isLeft),
        outside_violations: prev.outside_violations.filter(isLeft),
      };
      // Như backend (refreshNoAnswers): phiếu chưa khoá thì Không mà không còn ai không đạt về chưa trả
      // lời, Không của KSNB mà không còn lỗi nào KSNB ghi trở lại câu trả lời của tổ trưởng; phiếu đã khoá
      // thì không còn ai không đạt là thành Có
      const isLocked = (side) => Boolean(prev.confirmed_at || prev.locks[side]);
      const refresh = (side, value, left, hasOwn) => {
        if (value !== false) return value;
        if (isLocked(side)) return left.length === 0;
        return hasOwn ? false : null;
      };
      const answers = { ...prev.answers };
      [...prev.violations, ...prev.outside_violations]
        .filter((v) => !isLeft(v))
        .forEach(({ id_daily_criteria: id }) => {
          const left = [...next.violations, ...next.outside_violations].filter(
            (v) => v.id_daily_criteria === id
          );
          const { self = null, audit = null } = answers[id] || {};
          answers[id] = {
            self: refresh("self", self, left, left.length > 0),
            audit: refresh("audit", audit, left, left.some((v) => v.side === "audit")),
          };
        });
      return { ...next, answers };
    });
  };

  // Mở một người thì lên đầu trang, quay lại thì về đúng chỗ đang xem trong danh sách
  useLayoutEffect(() => {
    window.scrollTo(0, maNv ? 0 : listScroll.current);
  }, [maNv]);

  if (error && !sheet) {
    return (
      <>
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          aria-label="Quay lại"
          onClick={onBack}
        />
        <Alert type="error" showIcon message={error} />
      </>
    );
  }
  if (!sheet) return <Spin className="tw-block tw-my-10" />;

  if (maNv) {
    return (
      <WorkerScore
        // Đổi người thì xoá từ khoá, bộ lọc của người trước
        key={maNv}
        sheet={sheet}
        maNv={maNv}
        onSwitch={(next) => onSelectWorker(next, { replace: true })}
        onBack={() => onSelectWorker(null)}
        onChanged={load}
      />
    );
  }

  // action: "confirm" | "unlock"
  const post = async (action, body = {}) => {
    setBusy(true);
    try {
      const response = await axios.post(`${API_URL}/daily/${action}`, {
        id_bo_phan: idBoPhan,
        date,
        ...body,
      });
      const { data: result, message: text } = response.data;
      // Đã chốt xem xét nhưng Tiện ích chưa nhận
      message[result?.is_done && !result.is_sent ? "warning" : "success"](text);
    } catch (err) {
      message.error(apiErrorMessage(err));
    } finally {
      await load();
      setBusy(false);
    }
  };

  // Tải lại trước khi hỏi: có thể có người vừa được khai báo nghỉ từ lúc mở trang
  const askConfirm = async () => {
    setBusy(true);
    await Promise.allSettled([...savingAnswers.current]);
    const current = (await load()) || sheet;
    setBusy(false);
    if (!current.can_edit) return;
    const missing = missingAnswers(current);
    if (missing.length) {
      Modal.warning({
        title: `Còn ${missing.length}/${current.criteria.length} câu chưa chọn Có / Không`,
        content: `Trả lời hết thì mới khoá được phiếu. Còn thiếu: ${missing
          .map((c) => c.codename)
          .join(", ")}.`,
        okText: "Đã hiểu",
        onOk: () => onView("criteria"),
      });
      return;
    }
    const unpicked = unpickedAnswers(current);
    if (unpicked.length) {
      Modal.warning({
        title: "Chưa chọn người không đạt",
        content: `Câu ${unpicked
          .map((c) => c.codename)
          .join(", ")} đang chọn Không. Chọn ít nhất 1 người không đạt, hoặc đổi thành Có.`,
        okText: "Đã hiểu",
        onOk: () => onView("criteria"),
      });
      return;
    }
    const blocking = new Set(leaveConflicts(current).map((v) => v.ma_nv));
    const onLeave = current.workers.filter((w) => blocking.has(w.ma_nv));
    if (onLeave.length) {
      Modal.warning({
        title: "Chưa xác nhận phiếu được",
        content: (
          <>
            <div>Những người này đã được khai báo nghỉ nhưng còn lỗi:</div>
            <ul className="tw-my-2 tw-pl-5">
              {onLeave.map((w) => (
                <li key={w.ma_nv} className="tw-break-words">
                  <b>
                    {w.ma_nv} - {w.ten_nv}
                  </b>{" "}
                  ({w.declared_leave})
                </li>
              ))}
            </ul>
            <div>
              Chuyển họ thành Đạt ở khung cảnh báo đầu phiếu rồi xác nhận lại.
            </div>
          </>
        ),
        okText: "Đã hiểu",
        onOk: () => window.scrollTo(0, 0),
      });
      return;
    }
    const present = current.workers.filter(
      (w) => w.status === "present"
    ).length;
    const other = SIDE_LABELS[OTHER_SIDE[current.side]];
    let lockNote = `Khoá phần chấm của ${SIDE_LABELS[current.side]}. Điểm và tiền thưởng được chốt khi ${other} cũng khoá phiếu.`;
    if (LOCK_SIDES.length === 1) {
      lockNote = `Khoá là chốt điểm và tiền thưởng, ${other} cũng không chấm thêm được.`;
    } else if (isLastLock(current)) {
      lockNote = `${other} đã khoá phiếu, nên bạn khoá là chốt điểm và tiền thưởng.`;
    }
    Modal.confirm({
      title: "Xác nhận phiếu điểm?",
      content: (
        <>
          <div>
            {present} người lao động · {current.workers.length - present} vắng,
            nghỉ · {current.violations.length} lỗi của người lao động.
          </div>
          <div className="tw-mt-2">
            {lockNote} Khoá rồi thì bạn không sửa được nữa.
          </div>
          {current.moved_away.length > 0 && (
            <div className="tw-mt-2">
              Không tính ở đây vì đang chấm ở bộ phận khác:{" "}
              {current.moved_away
                .map((w) => `${w.ma_nv} - ${w.ten_nv} (${w.ten_bo_phan})`)
                .join(", ")}
              .
            </div>
          )}
        </>
      ),
      okText: "Xác nhận",
      cancelText: "Hủy",
      onOk: () => post("confirm"),
    });
  };

  const openReview = (review) => setReviewing({ maNv: review.ma_nv, open: true });
  const hideReview = () => setReviewing((prev) => ({ ...prev, open: false }));
  // Hoàn tất phần của bên đang xem, hoặc gửi lại kết quả sang Tiện ích
  const closeReview = (review) =>
    post("reviews/close", { ma_nv: review.ma_nv });

  // Lỗi trong phiếu này (đang chấm được), và lỗi mình ghi cho người của bộ phận khác
  const conflicts = [
    ...(sheet.can_edit ? leaveConflicts(sheet) : []),
    ...sheet.outside_violations.filter((v) => v.can_edit && v.declared_leave),
  ];

  return (
    <>
      <SheetHeader
        sheet={sheet}
        busy={busy}
        onConfirm={askConfirm}
        onUnlock={() => setUnlocking(true)}
        onBack={onBack}
      />
      <UnlockModal
        open={unlocking}
        sheet={sheet}
        onClose={() => setUnlocking(false)}
        onUnlock={(side) => post("unlock", { side })}
      />
      <LeaveConflicts
        violations={conflicts}
        idBoPhan={idBoPhan}
        canRemediate={sheet.can_remediate}
        onChanged={load}
      />
      <ReviewList
        sheet={sheet}
        busy={busy}
        onOpen={openReview}
        onResend={closeReview}
      />
      <ReviewModal
        // Đổi người thì bỏ nội dung của người trước
        key={reviewing.maNv}
        open={reviewing.open}
        review={sheet.reviews.find((item) => item.ma_nv === reviewing.maNv)}
        violations={sheet.violations.filter((v) => v.ma_nv === reviewing.maNv)}
        busy={busy}
        canRemediate={sheet.can_remediate}
        onFinish={async (review) => {
          await closeReview(review);
          hideReview();
        }}
        onRemoved={showRemoved}
        onChanged={load}
        onClose={hideReview}
      />
      {/* TẠM ẨN DANH SÁCH NLĐ: bỏ comment ở đây (thêm lại import Segmented) và ở DailyScorePage
      <Segmented
        aria-label="Cách xem phiếu"
        className="tw-mb-3"
        value={view}
        onChange={onView}
        options={[
          { value: "criteria", label: "Theo tiêu chí" },
          { value: "workers", label: "Theo người lao động" },
        ]}
      />
      */}
      {view === "workers" ? (
        <WorkerList
          sheet={sheet}
          keyword={keyword}
          onKeyword={setKeyword}
          filter={filter}
          onFilter={setFilter}
          onSelect={(next) => {
            listScroll.current = window.scrollY;
            onSelectWorker(next);
          }}
        />
      ) : (
        sheet.criteria.length > 0 && (
          <CriteriaBoard
            sheet={sheet}
            idBoPhan={idBoPhan}
            date={date}
            idChecklist={idChecklist}
            onShowAll={onShowAll}
            busy={busy}
            onAnswer={saveAnswers}
            onRecorded={showRecorded}
            onRemoved={showRemoved}
            onOpenReview={openReview}
            onResendReview={closeReview}
            onChanged={load}
          />
        )
      )}
    </>
  );
};

export default ScoreSheet;
