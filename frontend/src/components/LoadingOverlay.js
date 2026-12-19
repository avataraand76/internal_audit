// frontend/src/components/LoadingOverlay.js
import React from "react";
import { Spin } from "antd";

const LoadingOverlay = () => {
  return (
    <div className="tw-fixed tw-inset-0 tw-z-[9999] tw-flex tw-items-center tw-justify-center tw-bg-black/50">
      <div
        role="status"
        className="tw-flex tw-flex-col tw-items-center tw-min-w-[250px] tw-bg-white tw-rounded-lg tw-p-6"
      >
        <Spin size="large" />
        <div className="tw-font-medium tw-mt-4">Đang tải ảnh lên...</div>
        <div className="tw-text-sm tw-text-gray-500 tw-mt-1">
          Vui lòng không đóng cửa sổ này
        </div>
      </div>
    </div>
  );
};

export default LoadingOverlay;
