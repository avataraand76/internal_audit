import "@ant-design/v5-patch-for-react-19";
import "bootstrap/dist/css/bootstrap.min.css";
import { createRoot } from "react-dom/client";
import dayjs from "dayjs";
import "dayjs/locale/vi";
import "./index.css";
import App from "./App";
import { setupHttp } from "./utils/http";

dayjs.locale("vi");
setupHttp();

const container = document.getElementById("root");
const root = createRoot(container);
root.render(<App />);
