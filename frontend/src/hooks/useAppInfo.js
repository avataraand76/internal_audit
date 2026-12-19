// frontend/src/hooks/useAppInfo.js
// Thông tin máy chủ (GET /app-info), hiện có testMode: true khi backend đang chạy
// các bảng *_test (KSNB_DEPARTMENT_SOURCE=hts_test). Gọi một lần, dùng chung.
import { useEffect, useState } from "react";
import axios from "axios";
import API_URL from "../data/api";

let cached = null;
let pending = null;

const loadAppInfo = () => {
  if (!pending) {
    pending = axios
      .get(`${API_URL}/app-info`)
      .then((response) => {
        cached = response.data?.data || { testMode: false };
        return cached;
      })
      .catch(() => {
        pending = null; // thử lại lần sau
        return { testMode: false };
      });
  }
  return pending;
};

// → { loading, testMode }
const useAppInfo = () => {
  const [info, setInfo] = useState(cached);

  useEffect(() => {
    if (cached) return undefined;
    let active = true;
    loadAppInfo().then((data) => active && setInfo(data));
    return () => {
      active = false;
    };
  }, []);

  return { loading: !info, testMode: Boolean(info?.testMode) };
};

export default useAppInfo;
