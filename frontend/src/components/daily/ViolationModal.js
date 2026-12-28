// frontend/src/components/daily/ViolationModal.js
// Cửa sổ một tiêu chí của một NLĐ, bố cục giống cửa sổ tiêu chí của trang chấm điểm bộ phận
// (DetailedPhasePage): ghi chú + ảnh vi phạm (người chấm, trong ngày) và ảnh
// khắc phục (người phụ trách, không giới hạn ngày).
// Hiện chưa cần khắc phục: các đoạn "TẠM ẨN KHẮC PHỤC" trong components/daily và DailyScorePage
// được comment lại, bỏ comment là dùng lại được.
// target: { worker: { ma_nv, ten_nv }, criterion, violation | null, id_bo_phan, date }
import React, { useEffect, useRef, useState } from "react";
import { Alert, Button, Checkbox, Input, Modal, Popconfirm, Tag, message } from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  FileAddOutlined,
} from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import ImageHandler from "../ImageHandler";
import { apiErrorMessage } from "../criteriaV2/labels";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { itemLetter } from "./format";
import { driveThumb, driveView, toPhotoForm } from "../../utils/images";

const MAX_IMAGES = 5;

const SavedImages = ({ images, canDelete, onDelete }) => (
  <div className="tw-grid tw-grid-cols-3 sm:tw-grid-cols-5 tw-gap-2 tw-mb-2">
    {images.map((image) => (
      <div
        key={image.id_image}
        className="tw-relative tw-aspect-square tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-gray-200"
      >
        <a
          href={driveView(image.file_id)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <img
            src={driveThumb(image.file_id)}
            alt={image.kind === "after" ? "Ảnh khắc phục" : "Ảnh vi phạm"}
            loading="lazy"
            className="tw-w-full tw-h-full tw-object-cover"
          />
        </a>
        {canDelete && (
          <Popconfirm
            title="Xoá ảnh này?"
            okText="Xoá"
            cancelText="Hủy"
            onConfirm={() => onDelete(image)}
          >
            <Button
              danger
              size="small"
              shape="circle"
              icon={<DeleteOutlined />}
              aria-label="Xoá ảnh"
              className="!tw-absolute tw-top-1 tw-right-1"
            />
          </Popconfirm>
        )}
      </div>
    ))}
  </div>
);

const ViolationModal = ({
  target: openTarget,
  canEdit,
  canRemediate,
  onClose,
  onChanged,
}) => {
  const [note, setNote] = useState("");
  const [failedItems, setFailedItems] = useState([]); // mục con không đạt: ["a", "d"]
  const [before, setBefore] = useState([]);
  const [after, setAfter] = useState([]);
  const [saving, setSaving] = useState(false);
  const isMobile = useIsMobile();
  // Giữ nội dung cũ trong lúc cửa sổ chạy hiệu ứng đóng
  const lastTarget = useRef(null);
  if (openTarget) lastTarget.current = openTarget;
  const target = openTarget || lastTarget.current;
  // Lỗi vừa lưu mà ảnh tải hỏng: bấm lưu lại không tạo lỗi thứ hai (server gộp theo tiêu chí)
  const violation = target?.violation || null;
  const targetKey =
    openTarget && `${openTarget.worker.ma_nv}-${openTarget.criterion?.id}`;

  useEffect(() => {
    if (!targetKey) return;
    setNote(target?.violation?.note || "");
    setFailedItems(target?.violation?.failed_items || []);
    setBefore([]);
    setAfter([]);
    // Chỉ nạp lại khi mở lỗi khác; tải lại dữ liệu không được xoá phần đang nhập
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  if (!target) return null;

  const items = target.criterion?.items || [];
  // Tính từ giá trị mới nhất: Checkbox.Group tính từ lần vẽ trước nên tick nhanh bị mất mục
  const toggleItem = (letter) =>
    setFailedItems((prev) =>
      prev.includes(letter)
        ? prev.filter((x) => x !== letter)
        : [...prev, letter]
    );
  // Tiêu chí có mục con thì phải nêu mục nào không đạt
  const missingItems = items.length > 0 && !failedItems.length;
  const saved = violation?.images || [];
  const savedBefore = saved.filter((image) => image.kind === "before");
  const savedAfter = saved.filter((image) => image.kind === "after");
  const tooMany =
    savedBefore.length + before.length > MAX_IMAGES ||
    savedAfter.length + after.length > MAX_IMAGES;

  // Chạy một thao tác, luôn tải lại dữ liệu để màn hình khớp với server
  const run = async (work, { close = false, success } = {}) => {
    setSaving(true);
    try {
      await work();
      if (success) message.success(success);
      if (close) onClose();
    } catch (error) {
      message.error(apiErrorMessage(error));
    } finally {
      await onChanged();
      setSaving(false);
    }
  };

  const uploadImages = async (id, kind, images) => {
    if (!images.length) return;
    await axios.post(
      `${API_URL}/daily/violations/${id}/images/${kind}`,
      await toPhotoForm(images)
    );
  };

  const save = () =>
    run(
      async () => {
        let id = violation?.id_violation;
        if (canEdit) {
          const response = await axios.post(`${API_URL}/daily/violations`, {
            id_bo_phan: target.id_bo_phan,
            date: target.date,
            ma_nv: target.worker.ma_nv,
            id_daily_criteria: target.criterion.id,
            failed_items: failedItems,
            note,
          });
          id = response.data.data.id_violation;
          await uploadImages(id, "before", before);
          setBefore([]);
        }
        await uploadImages(id, "after", after);
        setAfter([]);
      },
      { close: true, success: "Đã lưu" }
    );

  const deleteImage = (image) =>
    run(() => axios.delete(`${API_URL}/daily/images/${image.id_image}`));

  const removeViolation = () =>
    run(
      () =>
        axios.delete(`${API_URL}/daily/violations/${violation.id_violation}`),
      {
        close: true,
        success: "Đã chấm đạt",
      }
    );

  // TẠM ẨN KHẮC PHỤC
  // const canAddAfter = Boolean(violation) && canRemediate;
  const changed =
    before.length > 0 ||
    after.length > 0 ||
    (canEdit && note.trim() !== (violation?.note || "").trim()) ||
    (canEdit &&
      [...failedItems].sort().join() !== (violation?.failed_items || []).join());

  const footer = (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
      {canEdit && violation && (
        <Button
          icon={<FileAddOutlined />}
          loading={saving}
          disabled={!changed || tooMany || missingItems}
          onClick={save}
        >
          Lưu bổ sung
        </Button>
      )}
      <div className="tw-flex tw-gap-2 tw-ml-auto">
        <Button onClick={onClose} disabled={saving}>
          {/* TẠM ẨN KHẮC PHỤC: canEdit || canAddAfter */}
          {canEdit ? "Hủy" : "Đóng"}
        </Button>
        {canEdit && !violation && (
          <Button
            type="primary"
            danger
            loading={saving}
            disabled={tooMany || missingItems}
            onClick={save}
          >
            Không đạt
          </Button>
        )}
        {canEdit && violation && (
          <Popconfirm
            title="Chấm tiêu chí này là đạt?"
            description="Ghi chú và ảnh của lỗi sẽ bị xoá."
            okText="Đạt"
            cancelText="Hủy"
            onConfirm={removeViolation}
          >
            <Button color="green" variant="solid" disabled={saving}>
              Đạt
            </Button>
          </Popconfirm>
        )}
        {/* TẠM ẨN KHẮC PHỤC
        {!canEdit && canAddAfter && (
          <Button
            type="primary"
            loading={saving}
            disabled={!after.length || tooMany}
            onClick={save}
          >
            Khắc phục
          </Button>
        )}
        */}
      </div>
    </div>
  );

  return (
    <Modal
      open={Boolean(openTarget)}
      destroyOnClose
      width={640}
      closable={!saving}
      onCancel={saving ? undefined : onClose}
      style={isMobile ? { top: 0, paddingBottom: 0 } : { top: 40 }}
      styles={{
        // Phần thân tự cuộn để các nút ở chân luôn trong tầm bấm
        content: {
          display: "flex",
          flexDirection: "column",
          ...(isMobile
            ? { height: "calc(100dvh - 16px)", padding: 16 }
            : { maxHeight: "calc(100dvh - 80px)" }),
        },
        body: {
          flex: "1 1 auto",
          minHeight: 0,
          overflowY: "auto",
          margin: "0 -8px",
          padding: "0 8px",
        },
      }}
      title={
        <div className="tw-pr-8">
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-1">
            <span className="tw-text-xs tw-font-normal tw-text-gray-500">
              Tiêu chí {target.criterion?.codename}
            </span>
            {violation && (
              // TẠM ẨN KHẮC PHỤC
              // <Tag
              //   color={violation.remediated_at ? "green" : "red"}
              //   className="!tw-m-0"
              // >
              //   {violation.remediated_at ? "Đã khắc phục" : "Không đạt"}
              // </Tag>
              <Tag color="red" className="!tw-m-0">
                Không đạt
              </Tag>
            )}
          </div>
          <div className="tw-break-words">{target.criterion?.name}</div>
        </div>
      }
      footer={footer}
    >
      <div className="tw-flex tw-flex-col tw-gap-4">
        <div className="tw-break-words">
          {target.criterion?.description && (
            <div className="tw-whitespace-pre-wrap">
              {target.criterion.description}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div>
            <div className="tw-font-semibold tw-mb-1">
              {canEdit ? "Chọn mục không đạt:" : "Mục không đạt:"}
            </div>
            {canEdit ? (
              <div className="tw-flex tw-flex-col tw-gap-1">
                {items.map((item, i) => (
                  <Checkbox
                    key={i}
                    className="!tw-py-1"
                    checked={failedItems.includes(itemLetter(i))}
                    onChange={() => toggleItem(itemLetter(i))}
                  >
                    {itemLetter(i)}. {item}
                  </Checkbox>
                ))}
              </div>
            ) : (
              items.map(
                (item, i) =>
                  violation?.failed_items.includes(itemLetter(i)) && (
                    <div key={i} className="tw-text-red-600 tw-break-words">
                      {itemLetter(i)}. {item}
                    </div>
                  )
              )
            )}
          </div>
        )}

        {savedBefore.length > 0 && (
          <div>
            <div className="tw-font-semibold tw-mb-1">Hình ảnh vi phạm:</div>
            <SavedImages
              images={savedBefore}
              canDelete={canEdit}
              onDelete={deleteImage}
            />
          </div>
        )}
        {/* TẠM ẨN KHẮC PHỤC
        {savedAfter.length > 0 && (
          <div>
            <div className="tw-font-semibold tw-mb-1">
              Hình ảnh đã khắc phục:
            </div>
            <SavedImages
              images={savedAfter}
              canDelete={canRemediate}
              onDelete={deleteImage}
            />
          </div>
        )}
        */}

        {canEdit ? (
          <div>
            <label
              htmlFor="daily-note"
              className="tw-block tw-font-semibold tw-mb-1"
            >
              <EditOutlined className="tw-mr-2 tw-text-[#1677ff]" />
              Ghi chú vi phạm
            </label>
            <Input.TextArea
              id="daily-note"
              rows={5}
              maxLength={1000}
              placeholder="Nhập ghi chú về vi phạm, yêu cầu khắc phục..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="tw-text-xs tw-text-gray-500 tw-mt-1">
              Ghi chú này sẽ được lưu khi chấm không đạt/lưu bổ sung
            </div>
          </div>
        ) : (
          violation?.note && (
            <div className="tw-rounded-md tw-border tw-border-solid tw-border-[#FF0000] tw-px-3 tw-py-2">
              <div className="tw-text-sm tw-font-semibold tw-text-[#FF0000]">
                Ghi chú vi phạm:
              </div>
              <div className="tw-text-sm tw-whitespace-pre-wrap tw-break-words">
                {violation.note}
              </div>
            </div>
          )
        )}

        {canEdit && (
          <div className="tw-flex tw-flex-col tw-gap-2">
            <div className="tw-font-semibold">
              Chụp/tải lên hình ảnh vi phạm:
            </div>
            <ImageHandler images={before} onImagesChange={setBefore} />
          </div>
        )}
        {/* TẠM ẨN KHẮC PHỤC
        {canAddAfter && (
          <div className="tw-flex tw-flex-col tw-gap-2">
            <div className="tw-font-semibold">
              Chụp/tải lên hình ảnh khắc phục:
            </div>
            <ImageHandler images={after} onImagesChange={setAfter} />
          </div>
        )}
        */}
        {tooMany && (
          <Alert
            type="error"
            showIcon
            message={`Mỗi loại ảnh tối đa ${MAX_IMAGES} ảnh.`}
          />
        )}
      </div>
    </Modal>
  );
};

export default ViolationModal;
