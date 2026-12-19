// frontend/src/hooks/useScrolledPast.js
import { useEffect, useState } from "react";

// true khi trang (window) đã cuộn quá `threshold` px
export const useScrolledPast = (threshold = 0) => {
  const [past, setPast] = useState(() => window.scrollY > threshold);

  useEffect(() => {
    const update = () => setPast(window.scrollY > threshold);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [threshold]);

  return past;
};
