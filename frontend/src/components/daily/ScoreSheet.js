// frontend/src/components/daily/ScoreSheet.js
// Phiếu chấm của một bộ phận trong một ngày. Chấm theo tiêu chí: trả lời Có / Không từng câu, Không thì
// chọn thêm người không đạt nếu có. Danh sách NLĐ để xem điểm và lỗi của từng người. Mỗi thao tác lưu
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
import UnlockModal from "./UnlockModal";
import { SIDE_LABELS, OTHER_SIDE, leaveConflicts, missingAnswers } from "./answers";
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
        answers[id] = { self: null, audit: null, ...answers[id], [prev.side]: isYes };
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
            <div>Bỏ lỗi của họ ở khung cảnh báo đầu phiếu rồi xác nhận lại.</div>
          </>
        ),
        okText: "Đã hiểu",
        onOk: () => window.scrollTo(0, 0),
      });
      return;
    }
    const present = current.workers.filter((w) => w.status === "present").length;
    const other = SIDE_LABELS[OTHER_SIDE[current.side]];
    const isLast = Boolean(current.locks[OTHER_SIDE[current.side]]);
    Modal.confirm({
      title: "Xác nhận phiếu điểm?",
      content: (
        <>
          <div>
            {present} người lao động · {current.workers.length - present} vắng,
            nghỉ · {current.violations.length} lỗi của người lao động.
          </div>
          <div className="tw-mt-2">
            {isLast
              ? `${other} đã khoá phiếu, nên bạn khoá là chốt điểm và tiền thưởng hôm đó.`
              : `Khoá phần chấm của ${SIDE_LABELS[current.side]}. Điểm và tiền thưởng được chốt khi ${other} cũng khoá phiếu.`}{" "}
            Khoá rồi thì bạn không sửa được nữa.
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

  const closeReview = (review) => post("reviews/close", { ma_nv: review.ma_nv });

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
      <ReviewList sheet={sheet} busy={busy} onClose={closeReview} />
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
            onCloseReview={closeReview}
            onChanged={load}
          />
        )
      )}
    </>
  );
};

export default ScoreSheet;
