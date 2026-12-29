// frontend/public/sw.js
// Service worker chỉ dùng cho thông báo đẩy: hiện thông báo khi web đang đóng và mở đúng trang khi bấm.
// Không lưu cache trang.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const openWindows = () =>
  self.clients.matchAll({ type: "window", includeUncontrolled: true });

self.addEventListener("push", (event) => {
  const { id, title, body, url } = event.data ? event.data.json() : {};
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title || "KIỂM SOÁT NỘI BỘ", {
        body: body || "Bạn có thông báo mới",
        icon: "/logo_ksnb.png",
        tag: `ksnb-${id}`,
        data: { id, url },
      });
      // Trang đang mở thì cập nhật chuông ngay
      (await openWindows()).forEach((client) => client.postMessage({ type: "ksnb-new" }));
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { id, url } = event.notification.data || {};
  event.waitUntil(
    (async () => {
      const [client] = await openWindows();
      if (!client) {
        await self.clients.openWindow(url || "/");
        return;
      }
      await client.focus();
      client.postMessage({ type: "ksnb-open", id, url });
    })()
  );
});
