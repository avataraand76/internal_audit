// frontend/src/components/daily/CriterionModal.js
// Chấm một tiêu chí: danh sách người không đạt, và chọn thêm người theo tên hoặc số thẻ. Mục con
// tick riêng từng người; ghi chú và ảnh lưu giống nhau cho những người đã chọn. Bấm vào một người đã
// ghi để sửa phần của người đó.
import React, { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Input, Modal, Select, message } from "antd";
import { DownOutlined, RightOutlined, UpOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import ImageHandler from "../ImageHandler";
import { apiErrorMessage } from "../criteriaV2/labels";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { toPhotoForm } from "../../utils/images";
import { CriterionItemList } from "./CriterionItems";
import PersonName, { PersonOption } from "./PersonName";
import ViolationModal, { MAX_IMAGES } from "./ViolationModal";
import { itemLetter, normalize } from "./format";
import { TITLES, appliesTo, describeRoles } from "./roles";
import useModalLayout from "./useModalLayout";

// Chữ dùng để tìm trong ô chọn: số thẻ, tên và chức vụ
const searchTextOf = (person) =>
  [person.ma_nv, person.ten_nv, TITLES[person.role]].filter(Boolean).join(" ");

// role: chức vụ của người đó trong phiếu
const FailureRow = ({ violation, role, items, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="tw-flex tw-items-center tw-gap-2 tw-w-full tw-text-left tw-text-gray-900 tw-bg-white tw-border tw-border-solid tw-border-gray-200 tw-rounded-lg tw-px-3 tw-py-2 tw-cursor-pointer hover:tw-border-blue-500"
  >
    <div className="tw-flex-1 tw-min-w-0 tw-break-words">
      <div className="tw-font-semibold">
        <PersonName person={{ ...violation, role }} />
      </div>
      {items.map(
        (item, i) =>
          violation.failed_items.includes(itemLetter(i)) && (
            <div key={i} className="tw-text-sm tw-text-red-600">
              {itemLetter(i)}. {item}
            </div>
          )
      )}
      {violation.note && <div className="tw-text-sm tw-text-gray-500">{violation.note}</div>}
      {violation.images.length > 0 && (
        <div className="tw-text-sm tw-text-gray-500">{violation.images.length} ảnh</div>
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
    <div className="tw-border tw-border-solid tw-border-gray-300 tw-rounded-lg tw-overflow-hidden">
      <button
        ref={header}
        type="button"
        aria-expanded={open}
        onClick={onOpen}
        className="tw-flex tw-items-center tw-gap-2 tw-w-full tw-text-left tw-text-gray-900 tw-bg-white tw-border-0 tw-px-3 tw-py-2 tw-cursor-pointer hover:tw-bg-gray-50"
      >
        <span className="tw-flex-1 tw-min-w-0 tw-break-words">
          <span className="tw-block tw-font-semibold">
            <PersonName person={person} />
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

// violations: các lỗi của tiêu chí này trong phiếu
const CriterionModal = ({
  open,
  criterion,
  workers,
  violations,
  idBoPhan,
  date,
  canEdit,
  canRemediate,
  onClose,
  afterClose,
  onChanged,
}) => {
  const items = criterion.items || [];
  const workerOf = new Map(workers.map((w) => [w.ma_nv, w]));
  const failedCodes = new Set(violations.map((v) => v.ma_nv));
  const applicable = workers.filter((w) => appliesTo(criterion.roles, w.role));
  const present = applicable.filter((w) => w.status === "present");
  const candidates = applicable.filter((w) => !failedCodes.has(w.ma_nv));

  // Nhóm của tổ trưởng mà bộ phận chỉ có một tổ trưởng: chọn sẵn
  const [selected, setSelected] = useState(() =>
    canEdit && criterion.roles?.length && present.length === 1 && !violations.length
      ? [present[0].ma_nv]
      : []
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openCode, setOpenCode] = useState(selected[0] || null); // người đang mở để tick mục
  const [failedItems, setFailedItems] = useState({}); // { [mã NV]: ["a", "d"] }
  const [note, setNote] = useState("");
  const [images, setImages] = useState([]);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const layout = useModalLayout();
  const isMobile = useIsMobile();
  const picker = useRef(null);

  // Người vừa được người khác ghi lỗi hoặc khai báo nghỉ thì không còn chọn được
  const selectable = new Set(
    candidates.filter((w) => w.status === "present").map((w) => w.ma_nv)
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
  const missingItems = items.length ? chosen.filter((code) => !failedOf(code).length) : [];
  const problem =
    (!chosen.length && "Chọn người không đạt.") ||
    (missingItems.length > 0 && `Chọn mục không đạt cho: ${missingItems.join(", ")}.`) ||
    (images.length > MAX_IMAGES && `Tối đa ${MAX_IMAGES} ảnh.`);

  const uploadImages = async (saved) => {
    const form = await toPhotoForm(images);
    const results = await Promise.allSettled(
      saved.map((v) =>
        axios.post(`${API_URL}/daily/violations/${v.id_violation}/images/before`, form)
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

  const save = async () => {
    setSaving(true);
    try {
      const response = await axios.post(`${API_URL}/daily/violations`, {
        id_bo_phan: idBoPhan,
        date,
        id_daily_criteria: criterion.id,
        workers: chosen.map((code) => ({ ma_nv: code, failed_items: failedOf(code) })),
        note,
      });
      const saved = response.data.data.violations;
      if (!images.length || (await uploadImages(saved))) {
        message.success(`Đã ghi ${saved.length} người không đạt`);
      }
      // Giữ cửa sổ mở để ghi tiếp người khác
      setSelected([]);
      setFailedItems({});
      setNote("");
      setImages([]);
    } catch (error) {
      message.error(apiErrorMessage(error));
    } finally {
      await onChanged();
      setSaving(false);
    }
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
            Tiêu chí {criterion.codename} · Áp dụng cho: {describeRoles(criterion.roles)}
          </div>
          <div className="tw-break-words">{criterion.name}</div>
        </div>
      }
      footer={
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-2">
          {canEdit && problem && (chosen.length > 0 || images.length > MAX_IMAGES) && (
            <span className="tw-w-full sm:tw-w-auto sm:tw-flex-1 tw-text-left tw-text-gray-500">{problem}</span>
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
              onClick={save}
            >
              Ghi không đạt{chosen.length > 0 && ` (${chosen.length} người)`}
            </Button>
          )}
        </div>
      }
    >
      <div className="tw-flex tw-flex-col tw-gap-4">
        {criterion.description && (
          <div className="tw-whitespace-pre-wrap tw-break-words">{criterion.description}</div>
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
                  role={workerOf.get(v.ma_nv)?.role}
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
              <label htmlFor="daily-people" className="tw-block tw-font-semibold tw-mb-1">
                {violations.length ? "Thêm người không đạt" : "Người không đạt"}
              </label>
              <Select
                ref={picker}
                id="daily-people"
                mode="multiple"
                className="tw-w-full"
                size="large"
                placeholder="Gõ tên hoặc số thẻ"
                notFoundContent="Không có ai phù hợp"
                value={chosen}
                onChange={setSelected}
                // Chọn xong một người thì đóng danh sách để không che phần bên dưới, gõ tiếp là mở lại
                open={pickerOpen}
                onDropdownVisibleChange={setPickerOpen}
                onSelect={pick}
                // Có mục con thì tên đã nằm ở từng dòng bên dưới, ô chọn chỉ cần số thẻ
                labelRender={({ value }) =>
                  items.length ? value : <PersonOption person={workerOf.get(value)} />
                }
                optionRender={({ value }) => <PersonOption person={workerOf.get(value)} />}
                onSearch={(text) => text && setPickerOpen(true)}
                filterOption={(input, option) =>
                  normalize(option.label).includes(normalize(input.trim()))
                }
                options={candidates.map((w) => ({
                  value: w.ma_nv,
                  label: searchTextOf(w),
                  disabled: w.status !== "present",
                }))}
              />
            </div>

            {items.length > 0 && (
              <div>
                <div className="tw-font-semibold tw-mb-1">
                  {chosen.length ? "Mục không đạt của từng người" : "Các mục kiểm tra"}
                </div>
                {chosen.length ? (
                  <div className="tw-flex tw-flex-col tw-gap-2">
                    {/* Người vừa chọn nằm ngay dưới ô nhập */}
                    {[...chosen].reverse().map((code) => (
                      <PersonItems
                        key={code}
                        person={candidates.find((w) => w.ma_nv === code)}
                        items={items}
                        failed={failedOf(code)}
                        open={openCode === code}
                        onOpen={() => setOpenCode(openCode === code ? null : code)}
                        onToggle={(letter) => toggleItem(code, letter)}
                      />
                    ))}
                  </div>
                ) : (
                  <CriterionItemList items={items} />
                )}
              </div>
            )}

            <div>
              <label htmlFor="daily-new-note" className="tw-block tw-font-semibold tw-mb-1">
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
                Ghi chú và ảnh được lưu giống nhau cho cả {chosen.length} người. Ai khác thì ghi
                riêng.
              </div>
            )}
          </>
        )}
      </div>

      <ViolationModal
        target={
          editing
            ? { worker: workerOf.get(editing.ma_nv) || editing, criterion, violation: editing }
            : null
        }
        canEdit={canEdit}
        canRemediate={canRemediate}
        onClose={() => setEditingId(null)}
        onChanged={onChanged}
      />
    </Modal>
  );
};

export default CriterionModal;
