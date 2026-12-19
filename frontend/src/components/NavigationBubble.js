// frontend/src/components/NavigationBubble.js
import React, { useState } from "react";
import { FloatButton, Menu, Popover } from "antd";
import {
  BarChartOutlined,
  LineChartOutlined,
  MenuOutlined,
  PictureOutlined,
  PieChartOutlined,
  TableOutlined,
  VerticalAlignTopOutlined,
} from "@ant-design/icons";
import { useScrolledPast } from "../hooks/useScrolledPast";

const NavigationBubble = ({ scrollRefs }) => {
  const [open, setOpen] = useState(false);

  // Ngưỡng âm: luôn hiện, chỉ ẩn khi trang bị kéo quá đầu (iOS)
  const trigger = useScrolledPast(-10);

  // Close the popover when scrolling above threshold
  React.useEffect(() => {
    if (!trigger) {
      setOpen(false);
    }
  }, [trigger]);

  const scrollToRef = (ref) => {
    ref.current?.scrollIntoView({ behavior: "smooth" });
    setOpen(false);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setOpen(false);
  };

  if (!trigger) {
    return null;
  }

  const navigationItems = [
    {
      icon: <TableOutlined />,
      label: "Bảng tổng hợp điểm",
      onClick: () => scrollToRef(scrollRefs.tableRef),
    },
    {
      icon: <TableOutlined />,
      label: "Bảng thống kê lỗi",
      onClick: () => scrollToRef(scrollRefs.errorTableRef),
    },
    {
      icon: <BarChartOutlined />,
      label: "Biểu đồ thống kê % điểm đạt",
      onClick: () => scrollToRef(scrollRefs.scoreChartRef),
    },
    {
      icon: <BarChartOutlined rotate={90} />,
      label: "Biểu đồ thống kê điểm liệt",
      onClick: () => scrollToRef(scrollRefs.knockoutChartRef),
    },
    {
      icon: <BarChartOutlined />,
      label: "Biểu đồ thống kê 4 xưởng",
      onClick: () => scrollToRef(scrollRefs.workshopStatsRef),
    },
    {
      icon: <PieChartOutlined />,
      label: "Biểu đồ thống kê top 10 lỗi",
      onClick: () => scrollToRef(scrollRefs.topErrorsRef),
    },
    {
      icon: <LineChartOutlined />,
      label: "Biểu đồ thống kê tổng hợp điểm các bộ phận",
      onClick: () => scrollToRef(scrollRefs.compareMonthsRef),
    },
    {
      icon: <PictureOutlined />,
      label: "Hình ảnh vi phạm",
      onClick: () => scrollToRef(scrollRefs.imagesRef),
    },
    {
      icon: <VerticalAlignTopOutlined />,
      label: "Lên đầu trang",
      onClick: scrollToTop,
    },
  ];

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="leftBottom"
      zIndex={1000}
      styles={{ body: { padding: 4 } }}
      content={
        <Menu
          selectable={false}
          className="!tw-border-0 tw-w-[270px] tw-max-w-[calc(100vw-96px)]"
          items={navigationItems.map((item) => ({
            ...item,
            key: item.label,
            // Nhãn dài được xuống dòng thay vì bị cắt
            style: {
              display: "flex",
              alignItems: "center",
              height: "auto",
              paddingBlock: 8,
              paddingInline: 12,
              lineHeight: "20px",
              whiteSpace: "normal",
            },
          }))}
        />
      }
    >
      <FloatButton
        icon={<MenuOutlined />}
        aria-label="Đi tới mục trong báo cáo"
        style={{ insetInlineEnd: 16, bottom: 16, zIndex: 1000 }}
      />
    </Popover>
  );
};

export default NavigationBubble;
