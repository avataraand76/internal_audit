// frontend/src/components/notifications/NotificationBell.js
// Chuông thông báo trên thanh đầu trang, làm theo Tiện ích nội bộ: màn hình rộng là khung thả xuống, điện
// thoại là ngăn kéo từ dưới lên. Có nút bật thông báo đẩy cho máy đang dùng.
import React, { useCallback, useState } from "react";
import { Alert, Badge, Button, Drawer, Empty, Popover, message } from "antd";
import { BellOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "../../hooks/useMediaQuery";
import { apiErrorMessage } from "../criteriaV2/labels";
import { enablePush, pushState } from "../../utils/push";
import useNotifications from "./useNotifications";

const PUSH_NOTES = {
  denied: "Trình duyệt đang chặn thông báo của trang này. Mở cài đặt trang web trên trình duyệt để cho phép.",
  ios: "Trên iPhone, iPad: bấm Chia sẻ, chọn Thêm vào màn hình chính, rồi mở KSNB từ biểu tượng đó để bật thông báo.",
};

const PushSetting = ({ publicKey }) => {
  const [state, setState] = useState(pushState);
  const [saving, setSaving] = useState(false);
  if (!publicKey || state === "granted" || state === "unsupported") return null;
  if (PUSH_NOTES[state]) return <Alert type="info" showIcon message={PUSH_NOTES[state]} />;

  const enable = async () => {
    setSaving(true);
    try {
      const next = await enablePush(publicKey);
      setState(next);
      if (next === "granted") message.success("Đã bật thông báo trên máy này");
    } catch (error) {
      message.error(error.response ? apiErrorMessage(error) : "Chưa bật được thông báo trên máy này.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Button block type="primary" ghost icon={<BellOutlined />} loading={saving} onClick={enable}>
      Bật thông báo trên máy này
    </Button>
  );
};

const Item = ({ item, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`tw-block tw-w-full tw-text-left tw-text-gray-900 tw-rounded-lg tw-border tw-border-solid tw-px-3 tw-py-2 tw-cursor-pointer hover:tw-border-blue-500 ${
      item.is_read ? "tw-bg-white tw-border-gray-200" : "tw-bg-blue-50 tw-border-blue-200"
    }`}
  >
    <span className="tw-flex tw-items-start tw-gap-2">
      <span className={`tw-flex-1 tw-break-words ${item.is_read ? "" : "tw-font-semibold"}`}>
        {item.title}
      </span>
      {!item.is_read && <Badge status="processing" aria-label="Chưa đọc" />}
    </span>
    <span className="tw-block tw-text-sm tw-text-gray-600 tw-whitespace-pre-wrap tw-break-words">
      {item.body}
    </span>
    <span className="tw-block tw-text-xs tw-text-gray-500 tw-mt-1">
      {dayjs(item.created_at).format("HH:mm DD/MM/YYYY")}
    </span>
  </button>
);

const NotificationBell = () => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  // Chỉ mở trang trong web này
  const goTo = useCallback(
    (url) => {
      if (/^\/(?!\/)/.test(url || "")) navigate(url);
    },
    [navigate]
  );
  const { unread, items, push_key: pushKey, markRead } = useNotifications(goTo);

  const read = (id) => markRead(id).catch((error) => message.error(apiErrorMessage(error)));
  const openItem = (item) => {
    setOpen(false);
    if (!item.is_read) read(item.id_notification);
    goTo(item.url);
  };

  const content = (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <PushSetting publicKey={pushKey} />
      {unread > 0 && (
        <Button type="link" className="!tw-p-0 !tw-h-auto tw-self-end" onClick={() => read()}>
          Đánh dấu đã đọc hết
        </Button>
      )}
      {items.length ? (
        items.map((item) => (
          <Item key={item.id_notification} item={item} onClick={() => openItem(item)} />
        ))
      ) : (
        <Empty description="Chưa có thông báo" />
      )}
    </div>
  );

  const bell = (
    <button
      type="button"
      aria-label={unread ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
      onClick={isMobile ? () => setOpen(true) : undefined}
      className="tw-flex tw-border-0 tw-bg-transparent tw-p-1"
    >
      <Badge count={unread} size="small">
        <BellOutlined className="tw-text-[20px]" />
      </Badge>
    </button>
  );

  if (isMobile) {
    return (
      <>
        {bell}
        <Drawer
          open={open}
          placement="bottom"
          height="88svh"
          title="Thông báo"
          onClose={() => setOpen(false)}
        >
          {content}
        </Drawer>
      </>
    );
  }
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomRight"
      title="Thông báo"
      content={<div className="tw-w-[380px] tw-max-h-[65vh] tw-overflow-y-auto">{content}</div>}
    >
      {bell}
    </Popover>
  );
};

export default NotificationBell;
