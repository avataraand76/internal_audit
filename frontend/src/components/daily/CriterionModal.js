// frontend/src/components/daily/CriterionModal.js
// Người không đạt của một tiêu chí chọn Không: danh sách người không đạt, và chọn thêm người theo tên hoặc
// số thẻ. Phải chọn ít nhất một người (isRequired). Mục con
// tick riêng từng người; ghi chú và ảnh lưu giống nhau cho những người đã chọn. Bấm vào một người đã
// ghi để sửa phần của người đó. Gõ tìm thì ra cả người của bộ phận khác (sang làm tạm): ghi lỗi thì họ
// chuyển tạm sang phiếu đang chấm trong ngày đó, trừ tổ trưởng và người đã có lỗi ở bộ phận của họ.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button, Checkbox, Input, Modal, Select, message } from "antd";
import {
  CloseOutlined,
  DownOutlined,
  RightOutlined,
  UpOutlined,
} from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import ImageHandler from "../ImageHandler";
import { apiErrorMessage } from "../criteriaV2/labels";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { toPhotoForm } from "../../utils/images";
import OutsiderConfirm from "./OutsiderConfirm";
import PersonName, { OUTSIDE, PersonOption, otherUnitOf } from "./PersonName";
import ViolationModal, { MAX_IMAGES } from "./ViolationModal";
import { appliesTo, describeRoles } from "./audiences";
import { itemLetter, normalize, recordedBy } from "./format";
import { ReviewTag } from "./ReviewList";
import { TITLES } from "./roles";
import useModalLayout from "./useModalLayout";

// Chữ dùng để tìm trong ô chọn: số thẻ, tên, chức vụ và bộ phận (người của bộ phận khác)
const searchTextOf = (person) =>
  [person.ma_nv, person.ten_nv, TITLES[person.role], otherUnitOf(person)]
    .filter(Boolean)
    .join(" ");
const toOption = (person) => ({
  value: person.ma_nv,
  label: searchTextOf(person),
  disabled: Boolean(person.blocked) || person.status !== "present",
});

// Đã khai báo nghỉ mà còn lỗi khác chưa bỏ: không ghi thêm được. Tiêu chí chấm cho công nhân nên không
// chọn tổ trưởng
const withBlocked = (w) => {
  const blocked =
    w.blocked || w.declared_leave || (w.role === "to_truong" && "không chấm tổ trưởng");
  return blocked ? { ...w, blocked } : w;
};

// Một người trong ô chọn. showName: hiện cả tên, không thì chỉ số thẻ
const PersonTag = ({ person, showName, onClose }) => (
  <span
    // Bấm vào tên không mở danh sách
    onMouseDown={(event) => {
      event.preventDefault();
      event.stopPropagation();
    }}
    className={`tw-inline-flex tw-items-center tw-gap-1 tw-max-w-full tw-h-8 tw-my-0.5 tw-mr-1 tw-px-2 tw-rounded tw-border tw-border-solid tw-text-base ${
      otherUnitOf(person) ? OUTSIDE : "tw-bg-gray-100 tw-border-transparent"
    }`}
  >
    {showName ? <PersonOption person={person} /> : person.ma_nv}
    <CloseOutlined
      className="tw-shrink-0 tw-text-xs tw-text-gray-500 hover:tw-text-gray-900"
      aria-label={`Bỏ chọn ${person.ma_nv}`}
      onClick={onClose}
    />
  </span>
);

// isOutside: lỗi nằm trong phiếu của bộ phận khác, ghi từ bộ phận này
// isReviewing: người này không đồng ý điểm, đang chờ xem xét lại
const FailureRow = ({ violation, isOutside, isReviewing, items, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`tw-flex tw-items-center tw-gap-2 tw-w-full tw-text-left tw-text-gray-900 tw-border tw-border-solid tw-rounded-lg tw-px-3 tw-py-2 tw-cursor-pointer hover:tw-border-blue-500 ${
      isOutside || violation.home_ten_bo_phan
        ? OUTSIDE
        : "tw-bg-white tw-border-gray-200"
    }`}
  >
    <div className="tw-flex-1 tw-min-w-0 tw-break-words">
      <div className="tw-font-semibold">
        <PersonName person={violation} /> {isReviewing && <ReviewTag />}
      </div>
      {violation.declared_leave && (
        <div className="tw-text-sm tw-text-orange-700">
          Đã khai báo nghỉ ({violation.declared_leave}), cần chuyển thành "CÓ"
        </div>
      )}
      {!isOutside && violation.home_ten_bo_phan && (
        <div className="tw-text-sm tw-text-gray-600">
          Người của {violation.home_ten_bo_phan}, chuyển tạm sang đây
        </div>
      )}
      {violation.from_bo_phan && (
        <div className="tw-text-sm tw-text-gray-600">
          {isOutside
            ? `Người của ${violation.ten_bo_phan}, điểm trừ ở ${violation.ten_bo_phan}`
            : recordedBy(violation)}
        </div>
      )}
      {items.map(
        (item, i) =>
          violation.failed_items.includes(itemLetter(i)) && (
            <div key={i} className="tw-text-sm tw-text-red-600">
              {itemLetter(i)}. {item}
            </div>
          )
      )}
      {violation.note && (
        <div className="tw-text-sm tw-text-gray-500">{violation.note}</div>
      )}
      {violation.images.length > 0 && (
        <div className="tw-text-sm tw-text-gray-500">
          {violation.images.length} ảnh
        </div>
      )}
    </div>
    <RightOutlined className="tw-text-gray-400" />
  </button>
);

// Một người đã chọn: mở ra để tick mục không đạt, thu gọn thì nêu các mục đã tick.
// failed: ["a", "d"]
const PersonItems = ({ person, items, failed, open, onOpen, onToggle }) => {
  // Mở người ở dưới thì người ở trên thu gọn, tên người vừa mở có thể trôi khỏi màn hình
  const header = useRef(null);
  useEffect(() => {
    if (open) header.current.scrollIntoView({ block: "nearest" });
  }, [open]);
  const summary = items
    .map((item, i) => ({ letter: itemLetter(i), item }))
    .filter(({ letter }) => failed.includes(letter))
    .map(({ letter, item }) => `${letter}. ${item}`)
    .join("; ");
  return (
    <div
      className={`tw-border tw-border-solid tw-rounded-lg tw-overflow-hidden ${
        otherUnitOf(person) ? "tw-border-orange-400" : "tw-border-gray-300"
      }`}
    >
      <button
        ref={header}
        type="button"
        aria-expanded={open}
        onClick={onOpen}
        className={`tw-flex tw-items-center tw-gap-2 tw-w-full tw-text-left tw-text-gray-900 tw-border-0 tw-px-3 tw-py-2 tw-cursor-pointer ${
          otherUnitOf(person)
            ? "tw-bg-orange-100"
            : "tw-bg-white hover:tw-bg-gray-50"
        }`}
      >
        <span className="tw-flex-1 tw-min-w-0 tw-break-words">
          <span className="tw-block tw-font-semibold">
            <PersonName person={person} />
            {otherUnitOf(person) && (
              <span className="tw-font-normal tw-text-gray-500">
                {" "}
                · {otherUnitOf(person)}
              </span>
            )}
          </span>
          <span
            className={`tw-block tw-text-sm ${summary ? "tw-text-red-600" : "tw-text-gray-500"}`}
          >
            {summary || "Chưa chọn mục nào"}
          </span>
        </span>
        {open ? (
          <UpOutlined className="tw-text-gray-400" />
        ) : (
          <DownOutlined className="tw-text-gray-400" />
        )}
      </button>
      {open &&
        items.map((item, i) => {
          const letter = itemLetter(i);
          const isFailed = failed.includes(letter);
          return (
            // Cả dòng bấm được, không chỉ ô tick
            <Checkbox
              key={letter}
              checked={isFailed}
              onChange={() => onToggle(letter)}
              className={`!tw-flex tw-w-full !tw-px-3 !tw-py-2 tw-border-0 tw-border-t tw-border-solid tw-border-gray-200 ${
                isFailed ? "tw-bg-red-50" : ""
              }`}
            >
              {letter}. {item}
            </Checkbox>
          );
        })}
    </div>
  );
};

// violations: các lỗi của tiêu chí này trong phiếu, và lỗi ghi từ đây cho người của bộ phận khác
// onRecorded([lỗi]), onRemoved([mã lỗi]): gọi ngay khi ghi, bỏ xong; onChanged: tải lại phiếu
// unitName: tên bộ phận đang chấm; isAudit: kiểm soát viên đang chấm
const CriterionModal = ({
  open,
  criterion,
  workers: sheetWorkers,
  violations,
  idBoPhan,
  unitName,
  date,
  canEdit,
  isAudit,
  isRequired,
  reviewCodes = [],
  canRemediate,
  onClose,
  afterClose,
  onRecorded,
  onRemoved,
  onChanged,
}) => {
  const items = criterion.items || [];
  const workers = sheetWorkers.map(withBlocked);
  const [others, setOthers] = useState([]); // người của bộ phận khác
  const [othersError, setOthersError] = useState("");
  const [search, setSearch] = useState("");
  // Người vừa đổi bộ phận giữa ngày có thể có ở cả hai nơi: ưu tiên bộ phận đang chấm
  const workerOf = new Map([...others, ...workers].map((w) => [w.ma_nv, w]));
  const failedCodes = new Set(violations.map((v) => v.ma_nv));
  // Người phụ trách bộ phận chỉ chấm công nhân, trong các chức vụ mà tiêu chí áp dụng
  const candidates = workers.filter(
    (w) => w.can_score && appliesTo(criterion, w) && !failedCodes.has(w.ma_nv)
  );
  const ownCodes = new Set(workers.map((w) => w.ma_nv));
  const outsiders = others.filter(
    (w) => !ownCodes.has(w.ma_nv) && !failedCodes.has(w.ma_nv)
  );

  const [selected, setSelected] = useState([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openCode, setOpenCode] = useState(null); // người đang mở để tick mục
  const [failedItems, setFailedItems] = useState({}); // { [mã NV]: ["a", "d"] }
  const [note, setNote] = useState("");
  const [images, setImages] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  // Người của bộ phận khác đang chờ xác nhận có làm việc ở đây
  const [confirming, setConfirming] = useState({ open: false, people: [] });
  const layout = useModalLayout();
  const isMobile = useIsMobile();
  const picker = useRef(null);

  // Không tải được thì vẫn chấm người trong bộ phận như thường
  const loadOthers = useCallback(async () => {
    try {
      const response = await axios.get(
        `${API_URL}/daily/sheets/${idBoPhan}/others`,
        {
          params: { date, criterion: criterion.id },
        }
      );
      setOthers(response.data.data.map(withBlocked));
      setOthersError("");
    } catch (error) {
      setOthersError(apiErrorMessage(error));
    }
  }, [idBoPhan, date, criterion.id]);
  useEffect(() => {
    if (canEdit) loadOthers();
  }, [canEdit, loadOthers]);

  // Người vừa được người khác ghi lỗi hoặc khai báo nghỉ thì không còn chọn được
  const selectable = new Set(
    [...candidates, ...outsiders]
      .filter((w) => w.status === "present" && !w.blocked)
      .map((w) => w.ma_nv)
  );
  const chosen = selected.filter((code) => selectable.has(code));
  const failedOf = (code) => failedItems[code] || [];
  // Vừa chọn ai thì mở người đó để tick mục, người trước tự thu gọn
  const pick = (code) => {
    setPickerOpen(false);
    setOpenCode(code);
    // Điện thoại: đóng bàn phím để thấy các mục
    if (isMobile && items.length) picker.current.blur();
  };
  // Tính từ giá trị mới nhất để bấm nhanh không mất mục
  const toggleItem = (code, letter) =>
    setFailedItems((prev) => {
      const current = prev[code] || [];
      return {
        ...prev,
        [code]: current.includes(letter)
          ? current.filter((x) => x !== letter)
          : [...current, letter],
      };
    });
  const missingItems = items.length
    ? chosen.filter((code) => !failedOf(code).length)
    : [];
  const problem =
    (!chosen.length &&
      (isRequired ? "Chọn ít nhất 1 người không đạt." : "Chọn người không đạt.")) ||
    (missingItems.length > 0 &&
      `Chọn mục không đạt cho: ${missingItems.join(", ")}.`) ||
    (images.length > MAX_IMAGES && `Tối đa ${MAX_IMAGES} ảnh.`);

  const uploadImages = async (saved) => {
    const form = await toPhotoForm(images);
    const results = await Promise.allSettled(
      saved.map((v) =>
        axios.post(
          `${API_URL}/daily/violations/${v.id_violation}/images/before`,
          form
        )
      )
    );
    const missing = saved.filter((_, i) => results[i].status === "rejected");
    if (missing.length) {
      message.error(
        `Đã ghi không đạt nhưng ảnh chưa tải lên đủ cho: ${missing
          .map((v) => v.ma_nv)
          .join(", ")}. Bấm vào từng người để tải lại.`
      );
    }
    return !missing.length;
  };

  // Lỗi vừa ghi, cùng dạng với lỗi trong phiếu, để hiện ngay trong lúc chờ tải lại
  const toViolation = ({ ma_nv, id_violation }) => {
    const { ten_nv, role, id_bo_phan, ten_bo_phan, home_ten_bo_phan, moves } =
      workerOf.get(ma_nv);
    // Người của bộ phận khác không chuyển sang được: lỗi nằm ở phiếu của bộ phận họ
    const isOutside = Boolean(ten_bo_phan) && !moves;
    return {
      id_violation,
      id_daily_criteria: criterion.id,
      ma_nv,
      ten_nv,
      role,
      side: isAudit ? "audit" : "self",
      id_bo_phan: isOutside ? id_bo_phan : idBoPhan,
      ten_bo_phan: isOutside ? ten_bo_phan : unitName,
      home_ten_bo_phan: isOutside ? null : ten_bo_phan || home_ten_bo_phan || null,
      from_bo_phan: isOutside ? idBoPhan : null,
      from_ten_bo_phan: isOutside ? unitName : null,
      failed_items: failedOf(ma_nv),
      note: note.trim() || null,
      images: [],
      declared_leave: null,
      can_edit: true,
      criterion,
    };
  };

  const save = async () => {
    setSaving(true);
    try {
      const response = await axios.post(`${API_URL}/daily/violations`, {
        id_bo_phan: idBoPhan,
        date,
        id_daily_criteria: criterion.id,
        workers: chosen.map((code) => ({
          ma_nv: code,
          failed_items: failedOf(code),
          // Chỉ người của bộ phận khác mới có id_bo_phan
          id_bo_phan: workerOf.get(code).id_bo_phan,
        })),
        note,
      });
      const saved = response.data.data.violations;
      // Ảnh lỗi thì giữ cửa sổ mở để bấm vào từng người tải lại
      const isDone = !images.length || (await uploadImages(saved));
      onRecorded(saved.map(toViolation));
      if (isDone) {
        message.success(`Đã ghi ${saved.length} người không đạt`);
        onClose();
      }
      setSelected([]);
      setFailedItems({});
      setNote("");
      setImages([]);
    } catch (error) {
      message.error(apiErrorMessage(error));
    } finally {
      await Promise.all([onChanged(), loadOthers()]);
      setSaving(false);
    }
  };

  const closeConfirm = () => setConfirming((prev) => ({ ...prev, open: false }));
  // Có người của bộ phận khác thì phải xác nhận trước khi ghi
  const askSave = () => {
    const people = chosen
      .map((code) => workerOf.get(code))
      .filter((w) => w.ten_bo_phan);
    if (people.length) setConfirming({ open: true, people });
    else save();
  };

  const editing = violations.find((v) => v.id_violation === editingId);

  return (
    <Modal
      {...layout}
      open={open}
      closable={!saving}
      // Đang chọn dở thì bấm nhầm ra ngoài không làm mất
      maskClosable={!chosen.length}
      onCancel={saving ? undefined : onClose}
      afterClose={afterClose}
      title={
        <div className="tw-pr-8">
          <div className="tw-text-xs tw-font-normal tw-text-gray-500 tw-mb-1">
            Tiêu chí {criterion.codename}
          </div>
          <div className="tw-break-words">{criterion.name}</div>
        </div>
      }
      footer={
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-2">
          {canEdit &&
            problem &&
            (chosen.length > 0 ||
              images.length > MAX_IMAGES ||
              (isRequired && !violations.length)) && (
              <span className="tw-w-full sm:tw-w-auto sm:tw-flex-1 tw-text-left tw-text-gray-500">
                {problem}
              </span>
            )}
          <Button onClick={onClose} disabled={saving}>
            Đóng
          </Button>
          {canEdit && (
            <Button
              type="primary"
              danger
              loading={saving}
              disabled={Boolean(problem)}
              onClick={askSave}
            >
              Ghi không đạt{chosen.length > 0 && ` (${chosen.length} người)`}
            </Button>
          )}
        </div>
      }
    >
      <div className="tw-flex tw-flex-col tw-gap-4">
        {criterion.description && (
          <div className="tw-whitespace-pre-wrap tw-break-words">
            {criterion.description}
          </div>
        )}

        {violations.length > 0 && (
          <div>
            <div className="tw-font-semibold tw-mb-1">
              Người không đạt ({violations.length})
            </div>
            <div className="tw-flex tw-flex-col tw-gap-2">
              {violations.map((v) => (
                <FailureRow
                  key={v.id_violation}
                  violation={v}
                  isOutside={v.id_bo_phan !== idBoPhan}
                  isReviewing={reviewCodes.includes(v.ma_nv)}
                  items={items}
                  onClick={() => setEditingId(v.id_violation)}
                />
              ))}
            </div>
          </div>
        )}

        {canEdit && (
          <>
            <div>
              <label
                htmlFor="daily-people"
                className="tw-block tw-font-semibold tw-mb-1"
              >
                {violations.length > 0 && "Thêm người không đạt"}
                {!violations.length &&
                  (isRequired
                    ? "Người không đạt (chọn ít nhất 1 người)"
                    : "Người không đạt (nếu có, để trừ điểm)")}
              </label>
              <Select
                ref={picker}
                id="daily-people"
                mode="multiple"
                className="tw-w-full"
                size="large"
                placeholder="Gõ tên hoặc số thẻ, kể cả người bộ phận khác"
                notFoundContent="Không có ai phù hợp"
                value={chosen}
                onChange={setSelected}
                // Chọn xong một người thì đóng danh sách để không che phần bên dưới, gõ tiếp là mở lại
                open={pickerOpen}
                onDropdownVisibleChange={setPickerOpen}
                onSelect={pick}
                // Có mục con thì tên đã nằm ở từng dòng bên dưới, ô chọn chỉ cần số thẻ
                tagRender={({ value, onClose: onRemove }) => (
                  <PersonTag
                    person={workerOf.get(value)}
                    showName={!items.length}
                    onClose={onRemove}
                  />
                )}
                optionRender={({ value }) => (
                  <PersonOption person={workerOf.get(value)} />
                )}
                onSearch={(text) => {
                  setSearch(text);
                  if (text) setPickerOpen(true);
                }}
                // Tên nhóm (bộ phận) không tính là kết quả, nếu không sẽ hiện cả nhóm
                filterOption={(input, option) =>
                  !option.options &&
                  normalize(option.label).includes(normalize(input.trim()))
                }
                // Người của bộ phận khác chỉ hiện khi gõ tìm, hoặc khi đã chọn
                options={[
                  { label: unitName, options: candidates.map(toOption) },
                  {
                    label: "Bộ phận khác (ghi lỗi thì chuyển tạm sang đây)",
                    options: (search.trim()
                      ? outsiders
                      : outsiders.filter((w) => chosen.includes(w.ma_nv))
                    ).map(toOption),
                  },
                ].filter((group) => group.options.length)}
              />
              {othersError && (
                <div className="tw-text-sm tw-text-red-600 tw-mt-1">
                  Chưa tải được người của bộ phận khác: {othersError}
                </div>
              )}
              {criterion.roles && (
                <div className="tw-text-sm tw-text-gray-500 tw-mt-1">
                  Tiêu chí này chỉ áp dụng cho: {describeRoles(criterion.roles)}.
                </div>
              )}
              {workers.some((w) => !w.can_score) && (
                <div className="tw-text-sm tw-text-gray-500 tw-mt-1">
                  Tổ trưởng, quản lý và chính bạn không chấm ở đây nên không có
                  trong danh sách.
                </div>
              )}
            </div>

            {items.length > 0 && chosen.length > 0 && (
              <div>
                <div className="tw-font-semibold tw-mb-1">
                  Mục không đạt của từng người
                </div>
                <div className="tw-flex tw-flex-col tw-gap-2">
                  {/* Người vừa chọn nằm ngay dưới ô nhập */}
                  {[...chosen].reverse().map((code) => (
                    <PersonItems
                      key={code}
                      person={workerOf.get(code)}
                      items={items}
                      failed={failedOf(code)}
                      open={openCode === code}
                      onOpen={() =>
                        setOpenCode(openCode === code ? null : code)
                      }
                      onToggle={(letter) => toggleItem(code, letter)}
                    />
                  ))}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="daily-new-note"
                className="tw-block tw-font-semibold tw-mb-1"
              >
                Ghi chú vi phạm
              </label>
              <Input.TextArea
                id="daily-new-note"
                autoSize={{ minRows: 2, maxRows: 6 }}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="tw-flex tw-flex-col tw-gap-2">
              <div className="tw-font-semibold">Hình ảnh vi phạm</div>
              <ImageHandler images={images} onImagesChange={setImages} />
            </div>

            {chosen.length > 1 && (
              <div className="tw-text-sm tw-text-gray-500">
                Ghi chú và ảnh được lưu giống nhau cho cả {chosen.length} người.
                Ai khác thì ghi riêng.
              </div>
            )}
          </>
        )}
      </div>

      <OutsiderConfirm
        open={confirming.open}
        people={confirming.people}
        unitName={unitName}
        onClose={closeConfirm}
        onConfirm={() => {
          closeConfirm();
          save();
        }}
      />
      <ViolationModal
        target={
          editing ? { worker: editing, criterion, violation: editing } : null
        }
        canRemediate={canRemediate}
        onClose={() => setEditingId(null)}
        onRemoved={onRemoved}
        onChanged={onChanged}
      />
    </Modal>
  );
};

export default CriterionModal;
