// frontend/src/components/daily/SortableLists.js
// Nhiều danh sách dọc, kéo thả để đổi thứ tự hoặc chuyển dòng sang danh sách khác. Chỉ kéo được khi giữ tay
// nắm, để không vướng các nút trong dòng; dùng được bằng cảm ứng và bàn phím.
// Trong lúc kéo, thứ tự tạm nằm ở đây, thả ra mới báo onChange; nhấn Esc thì về như cũ.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Tooltip } from "antd";
import { HolderOutlined } from "@ant-design/icons";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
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
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";

const HANDLE =
  "tw-inline-flex tw-items-center tw-justify-center tw-w-7 tw-h-7 tw-shrink-0 tw-rounded tw-text-gray-400 tw-select-none";

const SortableRow = ({ id, label, hint, children }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  const handle = (
    <Tooltip title={hint}>
      <span
        {...attributes}
        {...listeners}
        aria-label={`Kéo để đổi chỗ ${label}`}
        className={`${HANDLE} tw-cursor-grab hover:tw-bg-gray-100 hover:tw-text-gray-700`}
        style={{ touchAction: "none" }}
      >
        <HolderOutlined />
      </span>
    </Tooltip>
  );
  return (
    <div
      ref={setNodeRef}
      className={isDragging ? "tw-opacity-40" : undefined}
      // Translate, không dùng Transform: các dòng cao thấp khác nhau sẽ bị co giãn khi kéo
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      {children(handle, isDragging)}
    </div>
  );
};

// Vùng nhận của một danh sách, để thả được cả vào danh sách trống
const DropArea = ({ id, children }) => {
  const { setNodeRef } = useDroppable({ id });
  return children(setNodeRef);
};

// lists: [{ key, items: [{ key, ... }] }], mọi key khác nhau
// labelOf(item): tên đọc cho trình đọc màn hình
// renderItem(item, index, handle, isCompact): index tính tiếp qua các danh sách; isCompact: đang được kéo, chỉ
// vẽ phần đầu cho gọn
// renderList(list, index, { dropRef, isTarget, children }): dropRef gắn vào khung của danh sách, isTarget: đang
// kéo dòng vào danh sách này
// onChange(lists theo thứ tự mới)
const SortableLists = ({ lists: savedLists, labelOf, renderItem, renderList, onChange, className }) => {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const [draft, setDraft] = useState(null); // null = không kéo
  const [activeId, setActiveId] = useState(null);
  const lastOver = useRef(null);
  const justMoved = useRef(false);
  const lists = draft || savedLists;
  const hint =
    lists.length > 1 ? "Kéo để đổi thứ tự hoặc sang nhóm áp dụng khác" : "Kéo để đổi thứ tự";

  const indexOfList = (id) =>
    lists.findIndex((list) => list.key === id || list.items.some((item) => item.key === id));
  const isList = (id) => lists.some((list) => list.key === id);

  // Theo con trỏ, vì các dòng cao thấp rất khác nhau; ưu tiên dòng hơn khung chứa nó. Bàn phím không có con trỏ
  // nên lấy dòng gần nhất. Vừa chuyển danh sách thì chờ vẽ lại xong mới tính tiếp, nếu không sẽ nhảy qua lại
  const detect = (args) => {
    if (!args.pointerCoordinates) return closestCenter(args);
    if (!justMoved.current) {
      const hits = pointerWithin(args);
      const hit = hits.find(({ id }) => !isList(id)) || hits[0];
      if (hit) lastOver.current = hit.id;
    }
    return lastOver.current === null ? [] : [{ id: lastOver.current }];
  };
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      justMoved.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [draft]);

  const onDragStart = ({ active }) => {
    lastOver.current = active.id;
    setActiveId(active.id);
    setDraft(savedLists);
  };

  const onDragOver = ({ active, over }) => {
    if (!over) return;
    const [from, to] = [indexOfList(active.id), indexOfList(over.id)];
    if (from < 0 || to < 0 || from === to) return;
    const item = lists[from].items.find((x) => x.key === active.id);
    const target = lists[to].items;
    // Vào khung mà chưa tới dòng nào: từ trên xuống thì đứng đầu, từ dưới lên thì đứng cuối
    let position = to > from ? 0 : target.length;
    if (!isList(over.id)) {
      const moved = active.rect.current.translated;
      const isBelow = moved && moved.top > over.rect.top + over.rect.height / 2;
      position = target.findIndex((x) => x.key === over.id) + (isBelow ? 1 : 0);
    }
    justMoved.current = true;
    setDraft(
      lists.map((list, i) => {
        if (i === from) return { ...list, items: list.items.filter((x) => x !== item) };
        if (i !== to) return list;
        return { ...list, items: [...target.slice(0, position), item, ...target.slice(position)] };
      })
    );
  };

  const stop = useCallback(() => {
    setActiveId(null);
    setDraft(null);
  }, []);

  const onDragEnd = ({ active, over }) => {
    stop();
    const at = indexOfList(active.id);
    if (at < 0) return;
    const { items } = lists[at];
    const from = items.findIndex((item) => item.key === active.id);
    const to = over ? items.findIndex((item) => item.key === over.id) : -1;
    const next =
      to >= 0 && to !== from
        ? lists.map((list, i) => (i === at ? { ...list, items: arrayMove(items, from, to) } : list))
        : lists;
    const orderOf = (value) => value.map((list) => [list.key, list.items.map((item) => item.key)]);
    if (JSON.stringify(orderOf(next)) !== JSON.stringify(orderOf(savedLists))) onChange(next);
  };

  const all = lists.flatMap((list) => list.items);
  const active = all.find((item) => item.key === activeId);
  const activeList = active ? indexOfList(activeId) : -1;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={detect}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      modifiers={[restrictToVerticalAxis]}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={stop}
    >
      <div className={className}>
        {lists.map((list, i) => (
          <DropArea key={list.key} id={list.key}>
            {(dropRef) =>
              renderList(list, i, {
                dropRef,
                isTarget: i === activeList,
                children: (
                  <SortableContext
                    items={list.items.map((item) => item.key)}
                    strategy={verticalListSortingStrategy}
                  >
                    {list.items.map((item) => (
                      <SortableRow key={item.key} id={item.key} label={labelOf(item)} hint={hint}>
                        {(handle, isDragging) =>
                          renderItem(item, all.indexOf(item), handle, isDragging)
                        }
                      </SortableRow>
                    ))}
                  </SortableContext>
                ),
              })
            }
          </DropArea>
        ))}
      </div>
      <DragOverlay style={{ height: "auto" }} dropAnimation={null}>
        {active && (
          <div className="tw-shadow-lg tw-rounded-lg tw-cursor-grabbing">
            {renderItem(
              active,
              all.indexOf(active),
              <span className={HANDLE}>
                <HolderOutlined />
              </span>,
              true
            )}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
};

export default SortableLists;
