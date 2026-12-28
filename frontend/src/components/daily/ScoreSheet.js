// frontend/src/components/daily/ScoreSheet.js
// Phiếu chấm của một bộ phận trong một ngày. Chấm theo tiêu chí: mở tiêu chí rồi chọn người không
// đạt. Danh sách NLĐ để xem điểm và lỗi của từng người. Mặc định mọi tiêu chí đều đạt, mỗi thao tác
// lưu ngay.
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Alert, Button, Modal, Segmented, Spin, message } from "antd";
import { ArrowLeftOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";
import CriteriaBoard from "./CriteriaBoard";
import SheetHeader from "./SheetHeader";
import WorkerList from "./WorkerList";
import WorkerScore from "./WorkerScore";
import { appliesTo } from "./roles";

// view: "criteria" | "workers"; maNv: người đang mở, null = không mở ai; idChecklist: checklist của
// khu vực đã chọn, null = mọi checklist
const ScoreSheet = ({
  idBoPhan,
  date,
  view,
  maNv,
  idChecklist,
  onShowAll,
  onView,
  onSelectWorker,
  onBack,
}) => {
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [filter, setFilter] = useState("all");
  const latest = useRef(0);
  const listScroll = useRef(0);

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
    } catch (err) {
      if (request === latest.current) setError(apiErrorMessage(err));
    }
  }, [idBoPhan, date]);

  useEffect(() => {
    setSheet(null);
    load();
  }, [load]);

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
  const post = async (action, success) => {
    setBusy(true);
    try {
      await axios.post(`${API_URL}/daily/${action}`, {
        id_bo_phan: idBoPhan,
        date,
      });
      message.success(success);
    } catch (err) {
      message.error(apiErrorMessage(err));
    } finally {
      await load();
      setBusy(false);
    }
  };

  const askConfirm = () => {
    const hasSupervisorPart = sheet.criteria.some(
      (c) => !c.can_score && sheet.workers.some((w) => appliesTo(c.roles, w.role))
    );
    const present = sheet.workers.filter((w) => w.status === "present").length;
    Modal.confirm({
      title: "Xác nhận phiếu điểm?",
      content: (
        <>
          <div>
            {present} người lao động · {sheet.workers.length - present} vắng,
            nghỉ · {sheet.violations.length} lượt không đạt.
          </div>
          <div className="tw-mt-2">
            Điểm và tiền thưởng được ghi nhận, phiếu bị khoá: không chấm thêm và
            không sửa được nữa.
          </div>
          {/* Người phụ trách xác nhận sớm thì kiểm soát viên không ghi được nữa */}
          {hasSupervisorPart && (
            <div className="tw-mt-2 tw-text-red-600">
              Phiếu có nhóm do kiểm soát viên chấm. Chỉ xác nhận khi kiểm soát viên đã chấm
              xong.
            </div>
          )}
        </>
      ),
      okText: "Xác nhận",
      cancelText: "Hủy",
      onOk: () => post("confirm", "Đã xác nhận phiếu điểm"),
    });
  };

  const askUnlock = () =>
    Modal.confirm({
      title: "Mở khoá phiếu này?",
      content: sheet.confirmed_at
        ? "Điểm và tiền thưởng của ngày này sẽ không còn được ghi nhận cho tới khi phiếu được xác nhận lại. Trong lúc đó admin và người phụ trách bộ phận chấm và xác nhận được."
        : "Admin và người phụ trách bộ phận sẽ chấm và xác nhận được phiếu ngày này, tới khi phiếu được xác nhận.",
      okText: "Mở khoá",
      cancelText: "Hủy",
      okButtonProps: { danger: true },
      onOk: () => post("unlock", "Đã mở khoá phiếu"),
    });

  return (
    <>
      <SheetHeader
        sheet={sheet}
        busy={busy}
        onConfirm={askConfirm}
        onUnlock={askUnlock}
        onBack={onBack}
      />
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
            onChanged={load}
          />
        )
      )}
    </>
  );
};

export default ScoreSheet;
