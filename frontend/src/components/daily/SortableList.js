// frontend/src/components/daily/SortableList.js
// Danh sách kéo thả đổi thứ tự (dọc), giống module khảo sát của Tiện ích nội bộ. Chỉ kéo được khi
// giữ tay nắm, để không vướng các nút trong dòng; dùng được bằng cảm ứng và bàn phím.
import React from "react";
import { Tooltip } from "antd";
import { HolderOutlined } from "@ant-design/icons";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";

const SortableRow = ({ id, disabled, label, children }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  });
  const handle = (
    <Tooltip title={disabled ? "" : "Kéo để đổi thứ tự"}>
      <span
        {...attributes}
        {...listeners}
        aria-label={`Kéo để đổi thứ tự ${label}`}
        className={`tw-inline-flex tw-items-center tw-justify-center tw-w-7 tw-h-7 tw-shrink-0 tw-rounded tw-text-gray-400 tw-select-none ${
          disabled
            ? "tw-cursor-not-allowed tw-opacity-40"
            : "tw-cursor-grab hover:tw-bg-gray-100 hover:tw-text-gray-700"
        }`}
        style={{ touchAction: "none" }}
      >
        <HolderOutlined />
      </span>
    </Tooltip>
  );
  return (
    <div
      ref={setNodeRef}
      className={isDragging ? "tw-relative tw-z-10 tw-shadow-lg tw-rounded-lg" : undefined}
      // Translate, không dùng Transform: các dòng cao thấp khác nhau sẽ bị co giãn khi kéo
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      {children(handle)}
    </div>
  );
};

// items: [{ key, ... }]; labelOf(item): tên đọc cho trình đọc màn hình;
// renderItem(item, index, handle); onReorder(items theo thứ tự mới)
const SortableList = ({ items, labelOf, renderItem, onReorder, className }) => {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const keys = items.map((item) => item.key);

  const onDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    onReorder(arrayMove(items, keys.indexOf(active.id), keys.indexOf(over.id)));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={keys} strategy={verticalListSortingStrategy}>
        <div className={className}>
          {items.map((item, i) => (
            <SortableRow
              key={item.key}
              id={item.key}
              disabled={items.length < 2}
              label={labelOf(item)}
            >
              {(handle) => renderItem(item, i, handle)}
            </SortableRow>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
};

export default SortableList;
