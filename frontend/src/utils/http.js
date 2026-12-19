// frontend/src/utils/http.js
// Gắn token vào mọi lệnh gọi API KSNB và đưa về trang đăng nhập khi token hết hạn.
// axios: gắn tự động sau khi gọi setupHttp(). fetch: dùng apiFetch thay cho fetch.
import axios from "axios";
import API_URL from "../data/api";
import { clearSession, getSession } from "./session";

// Chỉ gửi token cho máy chủ KSNB, không gửi cho địa chỉ khác (vd ảnh Google Drive)
const isApiUrl = (url = "") => Boolean(API_URL) && url.startsWith(`${API_URL}/`);

const handleExpired = () => {
  // Nhiều lệnh gọi cùng nhận 401 thì chỉ chuyển trang một lần
  if (!getSession()) return;
  clearSession();
  window.location.assign("/login?expired=1");
};

export const setupHttp = () => {
  axios.interceptors.request.use((config) => {
    const token = getSession()?.token;
    if (token && isApiUrl(config.url)) {
      config.headers.set("Authorization", `Bearer ${token}`);
    }
    return config;
  });

  axios.interceptors.response.use(undefined, (error) => {
    if (error.response?.status === 401 && isApiUrl(error.config?.url)) {
      handleExpired();
    }
    return Promise.reject(error);
  });
};

export const apiFetch = async (url, options = {}) => {
  const token = getSession()?.token;
  const response = await fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      ...(token && { Authorization: `Bearer ${token}` }),
    },
  });
  if (response.status === 401) handleExpired();
  return response;
};
