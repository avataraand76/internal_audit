// frontend/src/App.js
import React from "react";
import { ConfigProvider } from "antd";
import viVN from "antd/locale/vi_VN";
import AppRoutes from "./routes";

// Cùng cấu hình với trang Tiện ích nội bộ (hooks/use-and-theme.jsx)
const theme = {
  components: { Menu: { itemPaddingInline: 20 } },
  token: { fontSize: 15, controlHeightLG: 40 },
};

const App = () => (
  <ConfigProvider theme={theme} locale={viVN}>
    <AppRoutes />
  </ConfigProvider>
);

export default App;
