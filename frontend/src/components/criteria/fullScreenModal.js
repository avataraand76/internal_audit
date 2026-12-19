// Kiểu cho Modal antd phủ kín màn hình điện thoại
export const FULL_SCREEN_MODAL = {
  width: "100%",
  style: { top: 0, maxWidth: "100vw", margin: 0, padding: 0 },
  styles: {
    content: {
      height: "100dvh",
      borderRadius: 0,
      padding: 16,
      display: "flex",
      flexDirection: "column",
    },
    body: { flex: 1, minHeight: 0, overflowY: "auto" },
  },
};
