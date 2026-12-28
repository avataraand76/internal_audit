// frontend/src/components/daily/useModalLayout.js
// Cửa sổ có nội dung dài: phần thân tự cuộn để các nút ở chân luôn trong tầm bấm, điện thoại thì
// gần kín màn hình. Dùng: <Modal {...useModalLayout()} />
import { useIsMobile } from "../../hooks/useMediaQuery";

const useModalLayout = () => {
  const isMobile = useIsMobile();
  return {
    width: 640,
    style: isMobile ? { top: 0, paddingBottom: 0 } : { top: 40 },
    styles: {
      content: {
        display: "flex",
        flexDirection: "column",
        ...(isMobile
          ? { height: "calc(100dvh - 16px)", padding: 16 }
          : { maxHeight: "calc(100dvh - 80px)" }),
      },
      body: {
        flex: "1 1 auto",
        minHeight: 0,
        overflowY: "auto",
        margin: "0 -8px",
        padding: "0 8px",
      },
    },
  };
};

export default useModalLayout;
