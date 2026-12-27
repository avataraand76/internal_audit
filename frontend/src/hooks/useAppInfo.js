// frontend/src/hooks/useAppInfo.js
// Thông tin máy chủ (GET /app-info): htsMode = true khi backend chạy cấu trúc mới theo
// Hi-TimeSheet. Gọi một lần, dùng chung.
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
        cached = response.data?.data || { htsMode: false };
        return cached;
      })
      .catch(() => {
        pending = null; // thử lại lần sau
        return { htsMode: false };
      });
  }
  return pending;
};

// → { loading, htsMode }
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

  return { loading: !info, htsMode: Boolean(info?.htsMode) };
};

export default useAppInfo;
