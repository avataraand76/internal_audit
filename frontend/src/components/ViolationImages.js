// frontend/src/components/ViolationImages.js
import React, { useState, useEffect, useRef } from "react";
import { Button, Card, Collapse, Modal } from "antd";
import {
  AimOutlined,
  CloseOutlined,
  DownloadOutlined,
  ExpandOutlined,
  ExportOutlined,
  RotateLeftOutlined,
  RotateRightOutlined,
  SwapOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from "@ant-design/icons";
import axios from "axios";
import API_URL from "../data/api";
import ExportToImagePDF from "./ExportToImagePDF";

// Nút icon trắng trên nền tối (thanh công cụ của ảnh)
const DarkIconButton = ({ title, active, ...props }) => (
  <Button
    type="text"
    title={title}
    aria-label={title}
    className={
      active
        ? "!tw-text-white !tw-bg-white/20 hover:!tw-bg-white/30"
        : "!tw-text-white hover:!tw-bg-white/20"
    }
    {...props}
  />
);

// Component ImageFrame cho việc hiển thị ảnh
const ImageFrame = ({ src, title, type }) => {
  const [isVisible, setIsVisible] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [flipVertical, setFlipVertical] = useState(false);

  // Thêm hàm chuyển đổi URL cho nút phóng to
  const convertToGoogleDriveViewUrl = (url) => {
    if (!url) return null;
    if (url.includes("drive.google.com/file/d/")) {
      const fileId = url.match(/\/d\/(.*?)\/|\/d\/(.*?)$/);
      if (fileId) {
        return `https://drive.google.com/file/d/${fileId[1] || fileId[2]}/view`;
      }
    }
    return url;
  };

  // Hàm chuyển đổi URL cho nút tải xuống
  const convertToGoogleDriveDownloadUrl = (url) => {
    if (!url) return null;
    if (url.includes("drive.google.com/file/d/")) {
      const fileId = url.match(/\/d\/(.*?)\/|\/d\/(.*?)$/);
      if (fileId) {
        return `https://drive.google.com/uc?export=download&id=${
          fileId[1] || fileId[2]
        }`;
      }
    }
    return url;
  };

  // Hàm tải ảnh xuống
  const downloadImage = async (url, filename) => {
    try {
      const downloadUrl = convertToGoogleDriveDownloadUrl(url);
      if (!downloadUrl) return;

      // Tạo link tạm thời để tải xuống
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = filename || "violation-image.jpg";
      link.target = "_blank";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error("Error downloading image:", error);
      // Fallback: mở link trong tab mới
      window.open(convertToGoogleDriveDownloadUrl(url), "_blank");
    }
  };

  // Hàm reset modal khi đóng
  const handleCloseModal = () => {
    setModalOpen(false);
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setIsDragging(false);
    setRotation(0);
    setFlipHorizontal(false);
    setFlipVertical(false);
  };

  // Hàm zoom in
  const handleZoomIn = () => {
    setScale((prev) => Math.min(prev * 1.2, 5));
  };

  // Hàm zoom out
  const handleZoomOut = () => {
    setScale((prev) => Math.max(prev / 1.2, 0.5));
  };

  // Hàm reset tất cả
  const handleResetAll = () => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setRotation(0);
    setFlipHorizontal(false);
    setFlipVertical(false);
  };

  // Hàm xoay trái
  const handleRotateLeft = () => {
    setRotation((prev) => prev - 90);
  };

  // Hàm xoay phải
  const handleRotateRight = () => {
    setRotation((prev) => prev + 90);
  };

  // Hàm lật ngang
  const handleFlipHorizontal = () => {
    setFlipHorizontal((prev) => !prev);
  };

  // Hàm lật dọc
  const handleFlipVertical = () => {
    setFlipVertical((prev) => !prev);
  };

  // Xử lý wheel zoom
  // const handleWheel = (e) => {
  //   e.preventDefault();
  //   const delta = e.deltaY > 0 ? 0.9 : 1.1;
  //   setScale((prev) => Math.min(Math.max(prev * delta, 0.5), 5));
  // };

  // Xử lý mouse down để bắt đầu drag
  const handleMouseDown = (e) => {
    if (scale > 1) {
      setIsDragging(true);
      setDragStart({
        x: e.clientX - position.x,
        y: e.clientY - position.y,
      });
    }
  };

  // Xử lý mouse move để drag
  const handleMouseMove = (e) => {
    if (isDragging && scale > 1) {
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  // Xử lý mouse up để kết thúc drag
  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      {
        root: null,
        rootMargin: "0px",
        threshold: 0.1,
      }
    );

    const element = document.getElementById(`frame-${src}`);
    if (element) {
      observer.observe(element);
    }

    return () => {
      if (element) {
        observer.unobserve(element);
      }
    };
  }, [src]);

  // useEffect để xử lý wheel event với passive: false
  useEffect(() => {
    if (!modalOpen) return;

    const handleWheelEvent = (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;

      // Lấy vị trí con trỏ chuột
      const mouseX = e.clientX;
      const mouseY = e.clientY;

      // Lấy container để tính center
      const container =
        document.querySelector("[data-modal-container]") || e.currentTarget;
      const containerRect = container.getBoundingClientRect();
      const centerX = containerRect.width / 2;
      const centerY = containerRect.height / 2;

      // Vị trí chuột relative đến container
      const mouseRelativeX = mouseX - containerRect.left;
      const mouseRelativeY = mouseY - containerRect.top;

      setScale((prevScale) => {
        const newScale = Math.min(Math.max(prevScale * delta, 0.5), 5);

        setPosition((prevPos) => {
          // Công thức zoom-to-point chuẩn:
          // 1. Tính vị trí chuột trong coordinate system hiện tại
          const currentMouseX =
            (mouseRelativeX - centerX - prevPos.x) / prevScale;
          const currentMouseY =
            (mouseRelativeY - centerY - prevPos.y) / prevScale;

          // 2. Tính vị trí mới để giữ điểm chuột cố định
          const newX = mouseRelativeX - centerX - currentMouseX * newScale;
          const newY = mouseRelativeY - centerY - currentMouseY * newScale;

          return { x: newX, y: newY };
        });

        return newScale;
      });
    };

    // Thêm event listener vào document để bắt wheel event trên toàn modal
    document.addEventListener("wheel", handleWheelEvent, {
      passive: false,
    });

    return () => {
      document.removeEventListener("wheel", handleWheelEvent);
    };
  }, [modalOpen]);

  if (!src) {
    return (
      <div className="tw-flex tw-items-center tw-justify-center tw-w-full tw-max-w-[300px] tw-h-[300px] tw-bg-gray-50 tw-text-gray-500 tw-rounded tw-border tw-border-dashed tw-border-gray-300">
        {type === "before"
          ? "Không có hình ảnh vi phạm"
          : "Không có hình ảnh khắc phục"}
      </div>
    );
  }

  return (
    <div
      id={`frame-${src}`}
      className="tw-relative tw-flex tw-flex-col tw-items-center tw-justify-center tw-w-full tw-max-w-[300px] tw-h-[300px] tw-bg-gray-100 tw-rounded tw-overflow-hidden"
    >
      {!isVisible ? (
        <span>Đang tải...</span>
      ) : (
        <>
          <img
            src={src}
            alt={title}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
            }}
          />
          <div className="tw-absolute tw-bottom-0 tw-inset-x-0 tw-flex tw-gap-1 tw-p-1 tw-bg-black/60">
            <DarkIconButton
              icon={<ExpandOutlined />}
              onClick={() => {
                setModalOpen(true);
                setScale(1);
                setPosition({ x: 0, y: 0 });
                setRotation(0);
                setFlipHorizontal(false);
                setFlipVertical(false);
              }}
              title="Phóng to ảnh"
            />
            <DarkIconButton
              icon={<ExportOutlined />}
              onClick={() => {
                const originalUrl = src
                  .replace("thumbnail?id=", "file/d/")
                  .replace("&sz=w2000", "/view");
                window.open(convertToGoogleDriveViewUrl(originalUrl), "_blank");
              }}
              title="Mở trong Google Drive"
            />
            <DarkIconButton
              icon={<DownloadOutlined />}
              onClick={() => {
                const originalUrl = src
                  .replace("thumbnail?id=", "file/d/")
                  .replace("&sz=w2000", "");
                downloadImage(originalUrl, title);
              }}
              title="Tải ảnh xuống"
            />
          </div>
        </>
      )}

      {/* Modal để phóng to ảnh. destroyOnClose: hàm zoom tìm [data-modal-container]
          đầu tiên trong trang nên modal đã đóng không được để lại trong DOM */}
      <Modal
        open={modalOpen}
        onCancel={handleCloseModal}
        footer={null}
        closable={false}
        destroyOnClose
        zIndex={1200}
        transitionName="ant-fade"
        styles={{
          mask: { backgroundColor: "rgba(0, 0, 0, 0.9)" },
          content: { padding: 0, background: "transparent", boxShadow: "none" },
        }}
      >
        <div
          data-modal-container
          className="tw-fixed tw-inset-0 tw-flex tw-items-center tw-justify-center tw-overflow-hidden"
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onClick={(e) => {
            // Đóng modal khi click vào backdrop (không phải ảnh)
            if (e.target === e.currentTarget) {
              handleCloseModal();
            }
          }}
        >
          {/* Thanh công cụ zoom */}
          <div
            className="tw-absolute tw-top-5 tw-left-1/2 tw--translate-x-1/2 tw-z-[2] tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-1 tw-w-max tw-max-w-[calc(100vw-128px)] tw-p-2 tw-rounded-lg tw-bg-black/70"
            onClick={(e) => {
              // Ngăn event bubbling để không đóng modal khi click vào thanh công cụ
              e.stopPropagation();
            }}
          >
            <DarkIconButton
              icon={<ZoomInOutlined />}
              onClick={handleZoomIn}
              title="Phóng to"
            />
            <DarkIconButton
              icon={<ZoomOutOutlined />}
              onClick={handleZoomOut}
              title="Thu nhỏ"
            />
            <DarkIconButton
              icon={<RotateLeftOutlined />}
              onClick={handleRotateLeft}
              title="Xoay trái"
            />
            <DarkIconButton
              icon={<RotateRightOutlined />}
              onClick={handleRotateRight}
              title="Xoay phải"
            />
            <DarkIconButton
              icon={<SwapOutlined />}
              onClick={handleFlipHorizontal}
              active={flipHorizontal}
              title="Lật ngang"
            />
            <DarkIconButton
              icon={<SwapOutlined rotate={90} />}
              onClick={handleFlipVertical}
              active={flipVertical}
              title="Lật dọc"
            />
            <DarkIconButton
              icon={<AimOutlined />}
              onClick={handleResetAll}
              title="Khôi phục tất cả"
            />
            <span className="tw-min-w-[60px] tw-px-2 tw-text-center tw-text-white">
              {Math.round(scale * 100)}%
            </span>
          </div>

          {/* Nút đóng */}
          <div className="tw-absolute tw-top-5 tw-right-5 tw-z-[2] tw-rounded-lg tw-bg-black/70">
            <DarkIconButton
              icon={<CloseOutlined />}
              onClick={handleCloseModal}
              title="Đóng"
            />
          </div>

          {/* Container ảnh có thể zoom và drag */}
          <img
            data-zoom-image
            src={src}
            alt={title}
            onMouseDown={scale > 1 ? handleMouseDown : undefined}
            onClick={(e) => {
              // Luôn ngăn event bubbling để không đóng modal khi click vào ảnh
              e.stopPropagation();
            }}
            style={{
              maxWidth: scale === 1 ? "90%" : "none",
              maxHeight: scale === 1 ? "90%" : "none",
              transform: `scale(${scale}) translate(${position.x / scale}px, ${
                position.y / scale
              }px) rotate(${rotation}deg) scaleX(${
                flipHorizontal ? -1 : 1
              }) scaleY(${flipVertical ? -1 : 1})`,
              transformOrigin: "center center",
              transition: isDragging ? "none" : "transform 0.2s ease",
              borderRadius: "8px",
              boxShadow: "0 4px 20px rgba(0, 0, 0, 0.5)",
              userSelect: "none",
              pointerEvents: "auto", // Luôn cho phép click để stopPropagation
              cursor:
                scale > 1 ? (isDragging ? "grabbing" : "grab") : "default",
            }}
            draggable={false}
          />

          {/* Tiêu đề ảnh */}
          {title && (
            <div
              className="tw-absolute tw-bottom-24 md:tw-bottom-5 tw-left-1/2 tw--translate-x-1/2 tw-z-[2] tw-px-4 tw-py-2 tw-rounded tw-bg-black/70 tw-text-white tw-text-base tw-text-center"
              onClick={(e) => {
                // Ngăn event bubbling để không đóng modal khi click vào tiêu đề
                e.stopPropagation();
              }}
            >
              {title}
            </div>
          )}

          {/* Hướng dẫn sử dụng */}
          <div
            className="tw-absolute tw-bottom-5 tw-right-5 tw-z-[2] tw-p-2 tw-rounded tw-bg-black/70 tw-text-white tw-text-xs"
            onClick={(e) => {
              // Ngăn event bubbling để không đóng modal khi click vào hướng dẫn
              e.stopPropagation();
            }}
          >
            Cuộn chuột: Phóng to/thu nhỏ
            <br />
            Kéo thả: Di chuyển
            <br />
            Xoay: ↻ ↺ | Lật: ⟷ ↕
          </div>
        </div>
      </Modal>
    </div>
  );
};

const ViolationImages = ({
  reportData,
  month,
  year,
  selectedPhaseOption,
  onPhaseChange,
}) => {
  const imagesRef = useRef(null);
  const [violationImages, setViolationImages] = useState({});
  const [allViolationImages, setAllViolationImages] = useState({});
  const [expandedWorkshop, setExpandedWorkshop] = useState(false);
  const [expandedDepartment, setExpandedDepartment] = useState(false);
  const [selectedPhase, setSelectedPhase] = useState(null);

  // Thêm kiểm tra chế độ SIGP
  const isSIGPOnly = reportData.workshops.every(
    (w) => w.workshopName === "SIGP"
  );

  // Hàm chuyển đổi URL cho iframe
  const convertToIframeSrc = (url) => {
    if (!url) return null;
    const urls = url.split(";").map((u) => u.trim());
    return urls
      .map((url) => {
        if (url.includes("drive.google.com/file/d/")) {
          const fileId = url.match(/\/d\/(.*?)\/|\/d\/(.*?)$/);
          if (fileId) {
            return `https://drive.google.com/thumbnail?id=${
              fileId[1] || fileId[2]
            }&sz=w2000`;
          }
        }
        return url;
      })
      .filter(Boolean);
  };

  // Hàm chuyển đổi URL cho ảnh trong PDF
  const convertToGdriveImageUrl = (url) => {
    if (!url) return null;
    const urls = url.split(";").map((u) => u.trim());
    return urls
      .map((url) => {
        if (url.includes("drive.google.com/file/d/")) {
          const fileId = url.match(/\/d\/(.*?)\/|\/d\/(.*?)$/);
          if (fileId) {
            // Sử dụng URL thumbnail với kích thước lớn
            return `https://drive.google.com/thumbnail?id=${
              fileId[1] || fileId[2]
            }&sz=w2000`;
          }
        }
        return url;
      })
      .filter(Boolean);
  };

  // Cập nhật useEffect cho việc thay đổi phase
  useEffect(() => {
    if (selectedPhaseOption && selectedPhaseOption.startsWith("phase-")) {
      const phaseName = reportData.phases.find(
        (phase) => `phase-${phase.id_phase}` === selectedPhaseOption
      )?.name_phase;

      if (phaseName) {
        setSelectedPhase(phaseName);
        setExpandedWorkshop(false);
        setExpandedDepartment(false);
      }
    }
  }, [selectedPhaseOption, reportData.phases]);

  // Thêm useEffect mới để xử lý khi reportData thay đổi
  useEffect(() => {
    if (reportData?.phases && reportData.phases.length > 0) {
      // Nếu đã có selectedPhase, giữ nguyên giá trị đó
      if (!selectedPhase) {
        setSelectedPhase(reportData.phases[0].name_phase);
      }
    }
  }, [reportData, selectedPhase]);

  // Thêm useEffect mới để fetch tất cả dữ liệu ảnh vi phạm
  useEffect(() => {
    const fetchAllViolationImages = async () => {
      try {
        const response = await axios.get(
          `${API_URL}/get-all-violation-images/${month}/${year}`
        );
        setAllViolationImages(response.data);
      } catch (error) {
        console.error("Error fetching all violation images:", error);
        setAllViolationImages({});
      }
    };

    if (month && year) {
      fetchAllViolationImages();
    }
  }, [month, year]);

  // Tối ưu hàm fetchViolationImages bằng cách sử dụng allViolationImages
  useEffect(() => {
    const processViolationImages = () => {
      if (!allViolationImages || Object.keys(allViolationImages).length === 0) {
        setViolationImages({});
        return;
      }

      const imagesData = {};

      try {
        // Lọc chỉ các workshop cần hiển thị
        const workshopsToProcess = reportData.workshops.filter((workshop) => {
          return isSIGPOnly
            ? workshop.workshopName === "SIGP"
            : workshop.workshopName !== "SIGP";
        });

        // Xử lý dữ liệu từ allViolationImages
        workshopsToProcess.forEach((workshop) => {
          const workshopName = workshop.workshopName;

          if (allViolationImages[workshopName]) {
            imagesData[workshopName] = {};

            workshop.departments.forEach((dept) => {
              const deptName = dept.name_department;

              if (allViolationImages[workshopName][deptName]) {
                imagesData[workshopName][deptName] = {};

                reportData.phases.forEach((phase) => {
                  const phaseName = phase.name_phase;

                  // Kiểm tra department có inactive không
                  const isDepartmentInactive =
                    reportData.inactiveDepartments?.[phase.id_phase]?.[
                      dept.id_department
                    ];

                  if (
                    !isDepartmentInactive &&
                    allViolationImages[workshopName][deptName][phaseName] &&
                    Object.keys(
                      allViolationImages[workshopName][deptName][phaseName]
                    ).length > 0
                  ) {
                    imagesData[workshopName][deptName][phaseName] =
                      allViolationImages[workshopName][deptName][phaseName];
                  }
                });

                // Xóa department nếu không có phase nào có ảnh
                if (
                  Object.keys(imagesData[workshopName][deptName]).length === 0
                ) {
                  delete imagesData[workshopName][deptName];
                }
              }
            });

            // Xóa workshop nếu không có department nào có ảnh
            if (Object.keys(imagesData[workshopName]).length === 0) {
              delete imagesData[workshopName];
            }
          }
        });

        setViolationImages(imagesData);
      } catch (error) {
        console.error("Error in processViolationImages:", error);
        setViolationImages({});
      }
    };

    if (
      reportData.workshops?.length > 0 &&
      reportData.phases?.length > 0 &&
      allViolationImages
    ) {
      processViolationImages();
    }
  }, [reportData, isSIGPOnly, allViolationImages]);

  // Lọc workshops theo phase đã chọn
  const getFilteredWorkshops = () => {
    const filtered = {};

    Object.entries(violationImages).forEach(([workshopName, departments]) => {
      const filteredDepartments = {};

      Object.entries(departments).forEach(([deptName, phases]) => {
        if (phases[selectedPhase]) {
          filteredDepartments[deptName] = phases;
        }
      });

      if (Object.keys(filteredDepartments).length > 0) {
        filtered[workshopName] = filteredDepartments;
      }
    });

    return filtered;
  };

  // Render images cho từng section
  const renderImages = (images, type) => {
    const urls = images ? convertToIframeSrc(images) : null;
    if (!urls) {
      return <ImageFrame type={type} />;
    }

    return urls.map((src, index) => (
      <ImageFrame
        key={index}
        src={src}
        title={`${type === "before" ? "Ảnh vi phạm" : "Ảnh sau khắc phục"} ${
          index + 1
        }`}
        type={type}
      />
    ));
  };

  const filteredWorkshops = getFilteredWorkshops();

  // Thêm handler cho việc thay đổi phase trong ViolationImages
  const handlePhaseChange = (newPhase) => {
    setSelectedPhase(newPhase);
    // Tìm phase ID tương ứng và cập nhật selectedPhaseOption
    const phase = reportData.phases.find((p) => p.name_phase === newPhase);
    if (phase) {
      onPhaseChange(`phase-${phase.id_phase}`);
    }
  };

  // Cuộn tới mục vừa mở, chờ hiệu ứng đóng/mở của Collapse (0.2s) chạy xong
  const scrollToElement = (id) => {
    const element = document.getElementById(id);
    if (element) {
      setTimeout(() => {
        const yOffset = -76; // thanh trên cùng 56px + 20px
        const y =
          element.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({
          top: y,
          behavior: "smooth",
        });
      }, 500);
    }
  };

  // Nội dung của một bộ phận: ghi chú và ảnh theo từng tiêu chí
  const renderCriteria = (criteria) =>
    Object.entries(criteria).map(([criteriaId, images]) => (
      <div key={criteriaId} className="tw-mb-8 last:tw-mb-0">
        <div className="tw-bg-gray-100 tw-rounded tw-px-3 tw-py-2 tw-mb-3 tw-font-semibold">
          {images.codename} - {images.criterionName}
        </div>

        {/* Hiển thị ghi chú vi phạm */}
        <div
          className="tw-mb-4 tw-p-3 tw-rounded tw-border tw-border-solid tw-border-red-500"
          style={{ opacity: images.note_before ? 1 : 0.7 }}
        >
          <div className="tw-font-semibold tw-text-red-500 tw-mb-1">
            Ghi chú vi phạm:
          </div>
          <div
            className={
              images.note_before
                ? "tw-whitespace-pre-wrap tw-break-words"
                : "tw-whitespace-pre-wrap tw-break-words tw-italic tw-text-gray-500"
            }
          >
            {images.note_before || "Không có ghi chú vi phạm"}
          </div>
        </div>

        <div className="tw-mb-4">
          <div className="tw-text-base tw-font-semibold tw-text-red-500 tw-mb-2">
            Ảnh vi phạm:
          </div>
          <div className="tw-grid tw-grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] tw-gap-4">
            {renderImages(images.before, "before")}
          </div>
        </div>

        {/* Hiển thị ghi chú khắc phục */}
        <div
          className="tw-mb-4 tw-p-3 tw-rounded tw-border tw-border-solid tw-border-green-600"
          style={{ opacity: images.note_after ? 1 : 0.7 }}
        >
          <div className="tw-font-semibold tw-text-green-600 tw-mb-1">
            Ghi chú khắc phục:
          </div>
          <div
            className={
              images.note_after
                ? "tw-whitespace-pre-wrap tw-break-words"
                : "tw-whitespace-pre-wrap tw-break-words tw-italic tw-text-gray-500"
            }
          >
            {images.note_after || "Không có ghi chú khắc phục"}
          </div>
        </div>

        <div>
          <div className="tw-text-base tw-font-semibold tw-text-green-600 tw-mb-2">
            Ảnh sau khắc phục:
          </div>
          <div className="tw-grid tw-grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] tw-gap-4">
            {renderImages(images.after, "after")}
          </div>
        </div>
      </div>
    ));

  // Return main component UI
  return (
    <div ref={imagesRef} className="tw-w-full tw-my-6">
      <h3 className="tw-text-lg tw-font-semibold tw-mt-0 tw-mb-3">
        HÌNH ẢNH VI PHẠM/KHẮC PHỤC
      </h3>

      {Object.keys(violationImages).length === 0 ? (
        <Card>
          <div className="tw-text-center tw-text-gray-500">
            {isSIGPOnly
              ? "Không có hình ảnh vi phạm nào của SIGP"
              : "Không có hình ảnh vi phạm nào của VLH"}
          </div>
        </Card>
      ) : (
        <Card styles={{ body: { padding: 16 } }}>
          {/* Phase Selection Buttons */}
          <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-mb-4">
            <div className="tw-flex tw-flex-wrap tw-gap-2">
              {reportData.phases.map((phase) => (
                <Button
                  key={phase.id_phase}
                  type={
                    selectedPhase === phase.name_phase ? "primary" : "default"
                  }
                  onClick={() => handlePhaseChange(phase.name_phase)}
                >
                  {phase.name_phase}
                </Button>
              ))}
            </div>

            <ExportToImagePDF
              reportData={reportData}
              month={month}
              year={year}
              isSIGPOnly={isSIGPOnly}
              convertToGdriveImageUrl={convertToGdriveImageUrl}
              violationImages={allViolationImages}
            />
          </div>

          {/* Render Workshops */}
          <div className="tw-flex tw-flex-col tw-gap-3">
            {Object.entries(filteredWorkshops).map(
              ([workshopName, departments], workshopIndex) => (
                <div key={workshopName} id={`workshop-${workshopIndex}`}>
                  <Collapse
                    activeKey={
                      expandedWorkshop === workshopIndex ? ["content"] : []
                    }
                    onChange={() => {
                      setExpandedWorkshop(
                        expandedWorkshop === workshopIndex
                          ? false
                          : workshopIndex
                      );
                      if (expandedWorkshop !== workshopIndex) {
                        scrollToElement(`workshop-${workshopIndex}`);
                      }
                    }}
                    items={[
                      {
                        key: "content",
                        label: (
                          <span className="tw-font-semibold">
                            {workshopName}
                          </span>
                        ),
                        children: (
                          <div className="tw-flex tw-flex-col tw-gap-3">
                            {Object.entries(departments).map(
                              ([deptName, phases], deptIndex) => {
                                const deptKey = `${workshopIndex}-${deptIndex}`;
                                return (
                                  <div key={deptName} id={`dept-${deptKey}`}>
                                    <Collapse
                                      activeKey={
                                        expandedDepartment === deptKey
                                          ? ["content"]
                                          : []
                                      }
                                      onChange={() => {
                                        setExpandedDepartment(
                                          expandedDepartment === deptKey
                                            ? false
                                            : deptKey
                                        );
                                        if (expandedDepartment !== deptKey) {
                                          scrollToElement(`dept-${deptKey}`);
                                        }
                                      }}
                                      items={[
                                        {
                                          key: "content",
                                          label: (
                                            <span className="tw-font-semibold">
                                              {deptName}
                                            </span>
                                          ),
                                          children:
                                            phases[selectedPhase] &&
                                            renderCriteria(
                                              phases[selectedPhase]
                                            ),
                                        },
                                      ]}
                                    />
                                  </div>
                                );
                              }
                            )}
                          </div>
                        ),
                      },
                    ]}
                  />
                </div>
              )
            )}
          </div>
        </Card>
      )}
    </div>
  );
};

export default ViolationImages;
