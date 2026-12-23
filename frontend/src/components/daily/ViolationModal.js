// frontend/src/components/daily/ViolationModal.js
// Một tiêu chí không đạt của một NLĐ: ghi chú + ảnh vi phạm (người chấm, trong ngày) và ảnh
// khắc phục (người phụ trách, không giới hạn ngày).
// target: { worker: { ma_nv, ten_nv }, criterion, violation | null, id_bo_phan, date }
import React, { useEffect, useState } from "react";
import { Alert, Button, Input, Modal, Popconfirm, Tag, message } from "antd";
import { DeleteOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import ImageHandler from "../ImageHandler";
import { apiErrorMessage } from "../criteriaV2/labels";
import { driveThumb, driveView, toPhotoForm } from "../../utils/images";

const MAX_IMAGES = 5;

const SavedImages = ({ images, canDelete, onDelete }) => (
  <div className="tw-grid tw-grid-cols-3 sm:tw-grid-cols-5 tw-gap-2 tw-mb-2">
    {images.map((image) => (
      <div
        key={image.id_image}
        className="tw-relative tw-aspect-square tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-gray-200"
      >
        <a href={driveView(image.file_id)} target="_blank" rel="noopener noreferrer">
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

const ViolationModal = ({ target, canEdit, canRemediate, onClose, onChanged }) => {
  const [note, setNote] = useState("");
  const [before, setBefore] = useState([]);
  const [after, setAfter] = useState([]);
  const [saving, setSaving] = useState(false);
  // Lỗi vừa lưu mà ảnh tải hỏng: bấm lưu lại không tạo lỗi thứ hai (server gộp theo tiêu chí)
  const violation = target?.violation || null;
  const targetKey = target && `${target.worker.ma_nv}-${target.criterion?.id}`;

  useEffect(() => {
    setNote(target?.violation?.note || "");
    setBefore([]);
    setAfter([]);
    // Chỉ nạp lại khi mở lỗi khác; tải lại dữ liệu không được xoá phần đang nhập
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  if (!target) return null;

  const saved = violation?.images || [];
  const savedBefore = saved.filter((image) => image.kind === "before");
  const savedAfter = saved.filter((image) => image.kind === "after");
  const showAfter = Boolean(violation) && (canRemediate || savedAfter.length > 0);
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
    run(() => axios.delete(`${API_URL}/daily/violations/${violation.id_violation}`), {
      close: true,
      success: "Đã chuyển thành đạt",
    });

  const canSave = canEdit || (canRemediate && after.length > 0);

  return (
    <Modal
      open
      title={`${target.worker.ma_nv} - ${target.worker.ten_nv || ""}`}
      width={640}
      maskClosable={false}
      onCancel={saving ? undefined : onClose}
      footer={[
        canEdit && violation && (
          <Popconfirm
            key="remove"
            title="Chuyển tiêu chí này thành đạt?"
            description="Ghi chú và ảnh của lỗi sẽ bị xoá."
            okText="Chuyển"
            cancelText="Hủy"
            onConfirm={removeViolation}
          >
            <Button danger disabled={saving} className="tw-float-left">
              Chuyển thành đạt
            </Button>
          </Popconfirm>
        ),
        <Button key="close" onClick={onClose} disabled={saving}>
          Đóng
        </Button>,
        canSave && (
          <Button key="save" type="primary" loading={saving} disabled={tooMany} onClick={save}>
            {violation ? "Lưu" : "Lưu không đạt"}
          </Button>
        ),
      ]}
    >
      <div className="tw-flex tw-flex-col tw-gap-4">
        <div>
          <Tag color="red">Không đạt</Tag>
          <span className="tw-font-semibold">
            {target.criterion?.codename} - {target.criterion?.name}
          </span>
          {target.criterion?.description && (
            <div className="tw-text-sm tw-text-gray-500 tw-mt-1">
              {target.criterion.description}
            </div>
          )}
        </div>

        <div>
          <label htmlFor="daily-note" className="tw-block tw-mb-1">
            Ghi chú
          </label>
          {canEdit ? (
            <Input.TextArea
              id="daily-note"
              rows={2}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          ) : (
            <div id="daily-note">{note || "Không có"}</div>
          )}
        </div>

        <div>
          <div className="tw-font-semibold tw-mb-2">Ảnh vi phạm</div>
          {savedBefore.length > 0 && (
            <SavedImages images={savedBefore} canDelete={canEdit} onDelete={deleteImage} />
          )}
          {canEdit && <ImageHandler images={before} onImagesChange={setBefore} />}
          {!canEdit && !savedBefore.length && <div className="tw-text-gray-500">Không có</div>}
        </div>

        {showAfter && (
          <div>
            <div className="tw-font-semibold tw-mb-2">
              Ảnh khắc phục{" "}
              {violation.remediated_at ? (
                <Tag color="green">Đã khắc phục</Tag>
              ) : (
                <Tag color="orange">Chưa khắc phục</Tag>
              )}
            </div>
            {savedAfter.length > 0 && (
              <SavedImages images={savedAfter} canDelete={canRemediate} onDelete={deleteImage} />
            )}
            {canRemediate && <ImageHandler images={after} onImagesChange={setAfter} />}
          </div>
        )}
        {tooMany && (
          <Alert type="error" showIcon message={`Mỗi loại ảnh tối đa ${MAX_IMAGES} ảnh.`} />
        )}
      </div>
    </Modal>
  );
};

export default ViolationModal;
