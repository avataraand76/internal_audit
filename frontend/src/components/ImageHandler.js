// frontend/src/components/ImageHandler.js
import React, { useState, useRef, useEffect, useCallback } from "react";
import { Alert, Button, Modal } from "antd";
import {
  CameraOutlined,
  CloseOutlined,
  DeleteOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import Camera from "react-html5-camera-photo";
import "react-html5-camera-photo/build/css/index.css";
const moment = require("moment-timezone");

const ALLOWED_FILE_TYPES = ["image/jpeg", "image/jpg", "image/png"];
const ALLOWED_FILE_EXTENSIONS = [".jpg", ".jpeg", ".png"];

const ImageHandler = ({ onImagesChange, images: propImages }) => {
  const fileInputRef = useRef(null);
  const [images, setImages] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [showCamera, setShowCamera] = useState(false);
  const [error, setError] = useState(null);
  const imageIdRef = useRef(Date.now());

  useEffect(() => {
    if (propImages && propImages.length > 0) {
      const imagesWithIds = propImages.map((img) => ({
        ...img,
        id: img.id || `existing-${imageIdRef.current++}`,
      }));
      setImages(imagesWithIds);
      console.log(
        "Existing images IDs:",
        imagesWithIds.map((img) => img.id)
      );
    } else {
      setImages([]);
    }
  }, [propImages]);

  const generateUniqueId = () => {
    return `new-${imageIdRef.current++}`;
  };

  const isValidFileType = (file) => {
    const extension = file.name
      .toLowerCase()
      .slice(((file.name.lastIndexOf(".") - 1) >>> 0) + 2);
    return (
      ALLOWED_FILE_TYPES.includes(file.type) &&
      ALLOWED_FILE_EXTENSIONS.includes(`.${extension}`)
    );
  };

  const handleTakePhoto = (dataUri) => {
    try {
      // Generate a filename with timestamp
      const timestamp = moment()
        .tz("Asia/Ho_Chi_Minh")
        .format("HH-mm-ss_DD-MM-YYYY");
      const newImage = {
        id: generateUniqueId(),
        url: dataUri,
        name: `camera-capture_${timestamp}.jpg`,
        type: "image/jpeg",
      };

      const updatedImages = [...images, newImage];
      setImages(updatedImages);
      if (onImagesChange) {
        onImagesChange(updatedImages);
      }

      setShowCamera(false);
      setError(null);
    } catch (err) {
      console.error("Error capturing photo:", err);
      setError("Không thể chụp ảnh. Vui lòng thử lại.");
    }
  };

  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files);
    const newImages = [];
    let hasError = false;

    files.forEach((file) => {
      if (isValidFileType(file)) {
        if (file.size > 10 * 1024 * 1024) {
          // 10MB limit
          setError("File ảnh không được vượt quá 10MB");
          hasError = true;
          return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
          const newImage = {
            id: generateUniqueId(),
            url: event.target.result,
            name: file.name,
            file: file, // Store the original file for upload
            type: file.type,
          };
          newImages.push(newImage);

          if (newImages.length === files.length && !hasError) {
            const updatedImages = [...images, ...newImages];
            setImages(updatedImages);
            if (onImagesChange) {
              onImagesChange(updatedImages);
            }
          }
        };
        reader.readAsDataURL(file);
      } else {
        setError("Chỉ chấp nhận file ảnh có định dạng JPG/JPEG hoặc PNG");
        hasError = true;
      }
    });
    e.target.value = null; // Reset input
  };

  const handleDeleteImage = useCallback(
    (imageId) => {
      setImages((prevImages) => {
        const updatedImages = prevImages.filter((img) => img.id !== imageId);
        if (onImagesChange) {
          onImagesChange(updatedImages);
        }
        console.log("Deleted image ID:", imageId);
        // console.log(
        //   "All image IDs after deletion:",
        //   updatedImages.map((img) => img.id)
        // );
        return updatedImages;
      });

      if (selectedImage && selectedImage.id === imageId) {
        setSelectedImage(null);
      }
    },
    [onImagesChange, selectedImage]
  );

  const handleCameraError = (error) => {
    console.error("Lỗi camera:", error);
    let errorMessage = "Không thể truy cập camera. ";

    if (error.name === "NotAllowedError") {
      errorMessage +=
        "Vui lòng cấp quyền truy cập camera trong cài đặt trình duyệt.";
    } else if (error.name === "NotFoundError") {
      errorMessage += "Không tìm thấy thiết bị camera.";
    } else if (error.name === "NotReadableError") {
      errorMessage += "Camera đang được sử dụng bởi ứng dụng khác.";
    } else {
      errorMessage +=
        error.message || "Vui lòng kiểm tra lại thiết bị và thử lại.";
    }

    setError(errorMessage);
    setShowCamera(false);
  };

  return (
    <div>
      {error && (
        <Alert type="error" showIcon message={error} className="!tw-mb-3" />
      )}

      <div className="tw-grid tw-grid-cols-2 md:tw-flex tw-gap-2">
        <Button icon={<CameraOutlined />} onClick={() => setShowCamera(true)}>
          Chụp ảnh
        </Button>
        <Button
          icon={<UploadOutlined />}
          onClick={() => fileInputRef.current.click()}
        >
          Tải ảnh lên
        </Button>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          style={{ display: "none" }}
          accept=".jpg,.jpeg,.png"
          multiple
        />
      </div>

      {/* Camera Dialog */}
      <Modal
        open={showCamera}
        onCancel={() => setShowCamera(false)}
        title="Chụp ảnh"
        width={640}
        style={{ top: 8 }}
        // Gỡ hẳn Camera khi đóng để tắt luồng máy ảnh
        destroyOnClose
        footer={
          <Button danger onClick={() => setShowCamera(false)}>
            Hủy
          </Button>
        }
      >
        <div className="tw-rounded-lg tw-overflow-hidden [&_video]:tw-block [&_video]:!tw-w-full [&_video]:tw-h-auto [&_video]:tw-max-h-[70vh] [&_video]:tw-bg-black">
          <Camera
            onTakePhoto={handleTakePhoto}
            onCameraError={handleCameraError}
            isImageMirror={false}
            idealFacingMode="environment"
            isFullscreen={false}
          />
        </div>
      </Modal>

      {/* Image Grid */}
      {images.length > 0 && (
        <div className="tw-mt-3">
          <div className="tw-mb-2">Ảnh đã tải lên ({images.length})</div>
          <div className="tw-grid tw-grid-cols-3 tw-gap-2 md:tw-gap-3">
            {images.map((image) => (
              <div
                key={image.id}
                className="tw-relative tw-aspect-square tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-gray-200"
              >
                <img
                  src={image.url}
                  alt={image.name}
                  loading="lazy"
                  className="tw-w-full tw-h-full tw-object-cover tw-cursor-pointer"
                  onClick={() => setSelectedImage(image)}
                />
                <Button
                  danger
                  shape="circle"
                  icon={<DeleteOutlined />}
                  aria-label={`Xóa ảnh ${image.name}`}
                  className="!tw-absolute tw-top-1 tw-right-1"
                  onClick={() => handleDeleteImage(image.id)}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Dialog */}
      <Modal
        open={!!selectedImage}
        onCancel={() => setSelectedImage(null)}
        footer={null}
        width={1200}
        style={{ top: 8, paddingBottom: 0 }}
        styles={{
          content: { padding: 0, background: "#000", overflow: "hidden" },
        }}
        closeIcon={<CloseOutlined className="tw-text-white" />}
      >
        {selectedImage && (
          <img
            src={selectedImage.url}
            alt={selectedImage.name}
            className="tw-block tw-w-full tw-h-[90vh] tw-object-contain"
          />
        )}
      </Modal>
    </div>
  );
};

export default ImageHandler;
