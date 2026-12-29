// frontend/src/components/daily/CriteriaBoard.js
// Chấm một bộ phận theo tiêu chí: trả lời Có / Không từng câu. Chọn Không thì mở cửa sổ để chọn những NLĐ
// không đạt, phải chọn ít nhất một người thì câu Không mới được lưu. Tổ trưởng và KSNB thấy chung một kết
// quả, KSNB chấm lại thì ghi đè.
// Hiện đủ các câu, trả lời theo thứ tự nào cũng được.
import React, { useState } from "react";
import { Button, Empty, Input, Modal, Segmented, message } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";
import CriteriaGroups, { filterGroups, matchesKeyword, toGroups } from "./CriteriaGroups";
import CriterionModal from "./CriterionModal";
import { CriterionItemList } from "./CriterionItems";
import { ReviewAction, ReviewTag } from "./ReviewList";
import YesNo from "./YesNo";
import { answerOf, isAudited, mustPick } from "./answers";
import { anchors, answersInReview } from "./reviews";

const SHOW_FILTERS = false; // TẠM ẨN ô tìm và bộ lọc tiêu chí: đổi thành true để hiện lại
const MAX_NAMES = 3; // số người nêu tên trên ô tiêu chí

const cardStyle = (answer, isFailed) => {
  if (isFailed) return "tw-border-2 tw-border-[#FF0000] tw-bg-[#FFEBEE]";
  if (answer === true) return "tw-border tw-border-green-600 tw-bg-white";
  return "tw-border tw-border-gray-200 tw-bg-white";
};

// answer: kết quả chung của câu này; isFailed: trả lời Không, hoặc có người không đạt
// isRequired: chọn Không thì phải chọn người; reviews: những người không đồng ý điểm bị trừ vì câu này
const CriterionCard = ({
  criterion,
  answer,
  failures,
  isFailed,
  idBoPhan,
  canAnswer,
  isRequired,
  reviews,
  busy,
  onAnswer,
  onOpen,
  onOpenReview,
  onResendReview,
}) => (
  <div
    id={anchors.criterion(criterion.id)}
    className={`tw-flex tw-flex-col tw-w-full tw-h-full tw-text-gray-900 tw-rounded-lg tw-p-3 tw-border-solid ${cardStyle(
      answer,
      isFailed
    )}`}
  >
    <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-1 tw-mb-1 tw-w-full">
      <span className="tw-text-xs tw-text-gray-500">{criterion.codename}</span>
      {reviews.length > 0 && <ReviewTag />}
    </div>
    <div className="tw-font-semibold tw-break-words">{criterion.name}</div>
    {criterion.description && (
      <div className="tw-text-sm tw-text-gray-500 tw-whitespace-pre-wrap tw-break-words">
        {criterion.description}
      </div>
    )}
    {failures.length > 0 ? (
      // Bấm vào tên để xem, sửa: phiếu đã khoá hoặc câu chưa chọn Không thì không mở bằng nút Không được
      <button
        type="button"
        title="Xem người không đạt"
        onClick={onOpen}
        className="tw-block tw-w-full tw-text-left tw-text-sm tw-text-red-600 tw-mt-1 tw-p-0 tw-border-0 tw-bg-transparent tw-cursor-pointer hover:tw-underline"
      >
        {failures.slice(0, MAX_NAMES).map((v) => (
          <div key={v.id_violation} className="tw-break-words">
            {v.ma_nv} - {v.ten_nv}
            {v.id_bo_phan !== idBoPhan
              ? ` · ${v.ten_bo_phan}`
              : v.home_ten_bo_phan && ` · ${v.home_ten_bo_phan}`}
          </div>
        ))}
        {failures.length > MAX_NAMES && <div>và {failures.length - MAX_NAMES} người khác</div>}
      </button>
    ) : (
      <CriterionItemList items={criterion.items} />
    )}
    {reviews.map((review) => (
      <div
        key={review.ma_nv}
        className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mt-2 tw-rounded tw-bg-orange-100 tw-px-2 tw-py-1 tw-text-sm"
      >
        <span className="tw-flex-1 tw-min-w-[140px] tw-break-words">
          <b>
            {review.ma_nv} - {review.ten_nv}
          </b>{" "}
          không đồng ý: {review.reason}
        </span>
        <ReviewAction
          review={review}
          busy={busy}
          onOpen={onOpenReview}
          onResend={onResendReview}
        />
      </div>
    ))}
    <div className="tw-mt-auto tw-pt-3">
      <YesNo
        value={answer}
        label={`Tiêu chí ${criterion.codename}`}
        disabled={!canAnswer}
        onChange={onAnswer}
      />
      {isRequired && answer === false && !failures.length && (
        <Button type="link" danger className="!tw-px-0 !tw-h-auto !tw-mt-2" onClick={onOpen}>
          Chọn ít nhất 1 người không đạt
        </Button>
      )}
    </div>
  </div>
);

// idChecklist: chỉ hiện checklist này (chọn theo khu vực), null = mọi checklist
// onAnswer([mã tiêu chí], isYes) → true nếu lưu được
// onRecorded(mã tiêu chí, [lỗi]), onRemoved([mã lỗi]): đổi phiếu ngay khi vừa ghi, bỏ lỗi; onChanged: tải lại
const CriteriaBoard = ({
  sheet,
  idBoPhan,
  date,
  idChecklist,
  onShowAll,
  busy,
  onAnswer,
  onRecorded,
  onRemoved,
  onOpenReview,
  onResendReview,
  onChanged,
}) => {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState({ id: null, open: false }); // isNo: vừa bấm Không
  const { workers, violations, side } = sheet;
  // Bộ phận chỉ có quản lý, tổ trưởng thì người phụ trách chỉ trả lời, không chọn người
  const canPick = sheet.can_edit && workers.some((w) => w.can_score);
  const isRequired = canPick && mustPick(sheet);
  const inChecklist = sheet.criteria.filter((c) => c.id_checklist === idChecklist);
  // Checklist không còn trong phiếu (link cũ) thì hiện tất cả
  const isNarrowed = Boolean(idChecklist) && inChecklist.length > 0;
  const criteria = isNarrowed ? inChecklist : sheet.criteria;

  const failuresOf = new Map(criteria.map((c) => [c.id, []]));
  // Gồm cả lỗi ghi từ đây cho người của bộ phận khác
  [...violations, ...sheet.outside_violations].forEach((v) =>
    failuresOf.get(v.id_daily_criteria)?.push(v)
  );

  const reviewsOf = (c) => sheet.reviews.filter((review) => review.criteria.includes(c.id));
  // Phiếu đã khoá nhưng đang xem xét cho tổ trưởng: chỉ đổi được các câu này, và chỉ thành Có
  const reviewAnswers = answersInReview(sheet);
  const isUnanswered = (c) => answerOf(sheet, c.id) === null;
  const isFailed = (c) =>
    answerOf(sheet, c.id) === false || failuresOf.get(c.id).length > 0;
  const matchesStatus = (c) =>
    status === "all" || (status === "todo" ? isUnanswered(c) : isFailed(c));
  const shown = filterGroups(
    toGroups(criteria),
    (c) => matchesKeyword(c, keyword) && matchesStatus(c)
  );
  const criterion = criteria.find((c) => c.id === selected.id);

  // Lỗi ghi từ bộ phận này, của cả hai bên: phải bỏ mới chọn Có được
  const ownFailures = (id) =>
    failuresOf.get(id).filter((v) => v.id_bo_phan !== idBoPhan || !v.from_bo_phan);
  const removeThenYes = async (id, failures) => {
    try {
      for (const v of failures) {
        await axios.delete(`${API_URL}/daily/violations/${v.id_violation}`);
      }
    } catch (error) {
      message.error(apiErrorMessage(error));
      await onChanged();
      return;
    }
    onRemoved(failures.map((v) => v.id_violation));
    await onAnswer([id], true);
  };
  const answer = async (c, isYes) => {
    if (!sheet.can_edit) {
      if (isYes) onAnswer([c.id], true);
      return;
    }
    if (isAudited(sheet, c.id) && isYes !== answerOf(sheet, c.id)) {
      message.info("KSNB đã chấm câu này nên chỉ KSNB đổi được.");
      return;
    }
    if (isYes) {
      const failures = ownFailures(c.id);
      if (!failures.length) {
        if (answerOf(sheet, c.id) !== true) onAnswer([c.id], true);
        return;
      }
      Modal.confirm({
        title: "Chuyển sang Có?",
        content: (
          <>
            <div>Những người này sẽ được chuyển thành Đạt ở câu {c.codename}, ghi chú và ảnh vi phạm sẽ bị xoá:</div>
            <ul className="tw-my-2 tw-pl-5">
              {failures.map((v) => (
                <li key={v.id_violation} className="tw-break-words">
                  {v.ma_nv} - {v.ten_nv}
                </li>
              ))}
            </ul>
          </>
        ),
        okText: "Chuyển thành Đạt",
        cancelText: "Hủy",
        onOk: () => removeThenYes(c.id, failures),
      });
      return;
    }
    // Phải chọn người thì chưa lưu vội: ghi được người không đạt là câu này thành Không, đóng cửa sổ mà
    // chưa chọn ai thì giữ câu trả lời cũ
    const waitsForPick = isRequired && !failuresOf.get(c.id).length;
    if (!waitsForPick && answerOf(sheet, c.id) !== false) onAnswer([c.id], false);
    if (canPick) setSelected({ id: c.id, open: true, isNo: true });
  };

  return (
    <div className="tw-flex tw-flex-col tw-gap-3">
      {isNarrowed && criteria.length < sheet.criteria.length && (
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2">
          <span className="tw-text-gray-600">Đang chỉ hiện checklist của khu vực đã chọn.</span>
          <Button type="link" className="!tw-px-0" onClick={onShowAll}>
            Xem mọi checklist của bộ phận
          </Button>
        </div>
      )}
      {SHOW_FILTERS && (
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          <Input
            allowClear
            className="!tw-w-full sm:!tw-w-[320px]"
            prefix={<SearchOutlined className="tw-text-gray-400" />}
            placeholder="Tìm số thứ tự, tên tiêu chí"
            aria-label="Tìm tiêu chí"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <Segmented
            aria-label="Lọc tiêu chí"
            value={status}
            onChange={setStatus}
            options={[
              { value: "all", label: `Tất cả (${criteria.length})` },
              { value: "todo", label: `Chưa chọn (${criteria.filter(isUnanswered).length})` },
              { value: "failed", label: `Không (${criteria.filter(isFailed).length})` },
            ]}
          />
        </div>
      )}

      {shown.length ? (
        <CriteriaGroups
          groups={shown}
          expandAll={Boolean(keyword.trim()) || status !== "all"}
          renderCriterion={(c) => (
            <CriterionCard
              criterion={c}
              answer={answerOf(sheet, c.id)}
              failures={failuresOf.get(c.id)}
              isFailed={isFailed(c)}
              idBoPhan={idBoPhan}
              canAnswer={sheet.can_edit || reviewAnswers.has(c.id)}
              isRequired={isRequired}
              reviews={reviewsOf(c)}
              busy={busy}
              onOpenReview={onOpenReview}
              onResendReview={onResendReview}
              onAnswer={(isYes) => answer(c, isYes)}
              onOpen={() => setSelected({ id: c.id, open: true })}
            />
          )}
        />
      ) : (
        <Empty description="Không có tiêu chí nào" />
      )}

      {criterion && (
        <CriterionModal
          // Đổi tiêu chí thì bỏ phần đang nhập của tiêu chí trước
          key={criterion.id}
          open={selected.open}
          criterion={criterion}
          workers={workers}
          violations={failuresOf.get(criterion.id)}
          idBoPhan={idBoPhan}
          unitName={sheet.ten_bo_phan}
          date={date}
          // Đang là Có thì chỉ xem lỗi bên kia ghi; muốn ghi người thì chọn Không trước
          canEdit={canPick && (selected.isNo || answerOf(sheet, criterion.id) !== true)}
          isRequired={isRequired}
          isAudit={side === "audit"}
          reviewCodes={sheet.reviews.map((review) => review.ma_nv)}
          canRemediate={sheet.can_remediate}
          onClose={() => setSelected((prev) => ({ ...prev, open: false }))}
          afterClose={() => setSelected({ id: null, open: false })}
          onRecorded={(recorded) => onRecorded(criterion.id, recorded)}
          onRemoved={onRemoved}
          onChanged={onChanged}
        />
      )}
    </div>
  );
};

export default CriteriaBoard;
