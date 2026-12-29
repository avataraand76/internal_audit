// frontend/src/components/notifications/useNotifications.js
// Thông báo của người đang đăng nhập: tải lúc mở trang, mỗi phút, khi quay lại trang và khi có thông báo
// đẩy tới.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import API_URL from "../../data/api";
import { syncPush } from "../../utils/push";

const POLL = 60000;
const URL = `${API_URL}/notifications`;

// onOpen(url): bấm vào thông báo đẩy khi trang đang mở sẵn
const useNotifications = (onOpen) => {
  const [data, setData] = useState({ unread: 0, items: [], push_key: null });

  // Không tải được thì giữ danh sách cũ, lần sau tải lại
  const load = useCallback(async () => {
    try {
      const response = await axios.get(URL);
      setData(response.data.data);
    } catch {
      // Hết phiên thì http.js đã đưa về trang đăng nhập
    }
  }, []);

  // id bỏ trống = đánh dấu đã đọc hết
  const markRead = useCallback(
    async (id) => {
      try {
        await axios.post(`${URL}/read`, id ? { id_notification: id } : {});
      } finally {
        await load();
      }
    },
    [load]
  );

  useEffect(() => {
    load();
    const refresh = () => document.visibilityState === "visible" && load();
    const timer = setInterval(refresh, POLL);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  useEffect(() => {
    const worker = navigator.serviceWorker;
    if (!worker) return undefined;
    const receive = ({ data: message }) => {
      if (message?.type === "ksnb-new") load();
      if (message?.type === "ksnb-open") {
        markRead(message.id).catch(() => {});
        onOpen(message.url);
      }
    };
    worker.addEventListener("message", receive);
    return () => worker.removeEventListener("message", receive);
  }, [load, markRead, onOpen]);

  const { push_key: pushKey } = data;
  useEffect(() => {
    syncPush(pushKey).catch((error) => console.error("Lỗi đăng ký thông báo đẩy:", error));
  }, [pushKey]);

  return { ...data, markRead };
};

export default useNotifications;
