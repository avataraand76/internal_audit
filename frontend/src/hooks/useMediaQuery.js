// frontend/src/hooks/useMediaQuery.js
import { useSyncExternalStore } from "react";

export const useMediaQuery = (query) =>
  useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches
  );

// Điện thoại: dưới mốc md (768px), cùng mốc với trang Tiện ích nội bộ
export const useIsMobile = () => useMediaQuery("(max-width: 767.98px)");
