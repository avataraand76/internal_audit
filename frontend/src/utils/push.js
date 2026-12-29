// frontend/src/utils/push.js
// Bật / gỡ thông báo đẩy trên trình duyệt này (Web Push). Chỉ chạy được trên https hoặc localhost.
import axios from "axios";
import API_URL from "../data/api";

const WAIT = 3000; // không để việc gỡ thông báo giữ người dùng lại lúc đăng xuất

const isSupported = () =>
  window.isSecureContext &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

// iPhone, iPad: Safari chỉ cho nhận thông báo đẩy khi đã thêm trang vào màn hình chính
const needsInstall = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.navigator.standalone;

// → "ios" | "unsupported" | "default" (chưa hỏi) | "denied" (đang chặn) | "granted"
export const pushState = () => {
  if (isSupported()) return Notification.permission;
  return needsInstall() ? "ios" : "unsupported";
};

const toBytes = (base64) => {
  const text = window.atob(
    base64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64.length % 4)) % 4)
  );
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
};
const sameKey = (subscription, key) => {
  const current = new Uint8Array(subscription.options.applicationServerKey || []);
  return current.length === key.length && current.every((byte, i) => byte === key[i]);
};

// Đăng ký trình duyệt này cho người đang đăng nhập. Gọi lại nhiều lần không sao
const subscribe = async (publicKey) => {
  const key = toBytes(publicKey);
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  let subscription = await pushManager.getSubscription();
  // Máy chủ đã đổi khoá thì đăng ký cũ không nhận được nữa
  if (subscription && !sameKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription =
    subscription ||
    (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await axios.post(`${API_URL}/notifications/devices`, subscription.toJSON());
};

// Phải gọi ngay khi người dùng bấm nút, trình duyệt mới cho hỏi quyền → trạng thái như pushState
export const enablePush = async (publicKey) => {
  const permission = await Notification.requestPermission();
  if (permission === "granted") await subscribe(publicKey);
  return permission;
};

// Máy đã bật từ trước: gắn lại với người vừa đăng nhập
export const syncPush = async (publicKey) => {
  if (publicKey && pushState() === "granted") await subscribe(publicKey);
};

// Đăng xuất: máy này không nhận thông báo của người vừa rời đi nữa. Lỗi thì bỏ qua, vẫn đăng xuất.
export const removePush = async () => {
  if (!isSupported()) return;
  const work = async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    // Gỡ ở trình duyệt trước: kể cả máy chủ không trả lời thì cũng hết nhận
    await subscription.unsubscribe();
    await axios.delete(`${API_URL}/notifications/devices`, {
      data: { endpoint: subscription.endpoint },
    });
  };
  await Promise.race([
    work().catch(() => {}),
    new Promise((resolve) => {
      setTimeout(resolve, WAIT);
    }),
  ]);
};
