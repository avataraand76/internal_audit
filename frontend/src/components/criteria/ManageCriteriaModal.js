import React from "react";
import { Button, Form, Modal, Tabs } from "antd";
import {
  EditOutlined,
  SaveOutlined,
  StarFilled,
  TeamOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import {
  CodenameField,
  DescriptionField,
  FailingPointFields,
  NameField,
} from "./CriteriaFields";
import DepartmentAssignment from "./DepartmentAssignment";
import { FULL_SCREEN_MODAL } from "./fullScreenModal";

// Chiều cao cố định để hộp thoại không nhảy khi đổi tab
const DESKTOP_MODAL = {
  width: 1200,
  centered: true,
  styles: {
    content: { height: "90vh", display: "flex", flexDirection: "column" },
    body: { flex: 1, minHeight: 0, overflowY: "auto" },
  },
};

const TAB_ITEMS = [
  { key: "0", label: "Chỉnh sửa tiêu chí", icon: <EditOutlined /> },
  { key: "1", label: "Phân công bộ phận", icon: <TeamOutlined /> },
];

const ManageCriteriaModal = ({
  open,
  onClose,
  selectedCriteria,
  editingCriteria,
  onEditingChange,
  onSave,
  activeTab,
  onTabChange,
  sensitiveFieldsUnlocked,
  onUnlockSensitiveFields,
  departments,
  onSaveDepartments,
  isRedStar,
  isMobile,
}) => (
  <Modal
    open={open}
    onCancel={onClose}
    zIndex={1100}
    destroyOnClose
    {...(isMobile ? FULL_SCREEN_MODAL : DESKTOP_MODAL)}
    title={
      <div className="tw-pr-8">
        <div>Quản lý tiêu chí</div>
        <div className="tw-text-sm tw-font-normal tw-text-gray-500">
          Chỉnh sửa thông tin và phân công bộ phận
        </div>
        {selectedCriteria && (
          <div className="tw-mt-1 tw-flex tw-items-center tw-gap-2 tw-text-sm">
            <span className="tw-truncate tw-text-[#1677ff]">
              [{selectedCriteria.codename}] {selectedCriteria.name_criteria}
            </span>
            {isRedStar(selectedCriteria.red_star) && (
              <StarFilled aria-label="Sao đỏ" className="tw-text-red-500" />
            )}
          </div>
        )}
      </div>
    }
    footer={[
      <Button key="close" onClick={onClose}>
        Đóng
      </Button>,
      activeTab === 0 && (
        <Button
          key="save"
          type="primary"
          icon={<SaveOutlined />}
          onClick={onSave}
        >
          Lưu
        </Button>
      ),
    ]}
  >
    <div className="tw-flex tw-h-full tw-flex-col">
      <Tabs
        className="tw-shrink-0"
        items={TAB_ITEMS}
        activeKey={String(activeTab)}
        onChange={(key) => onTabChange(Number(key))}
      />

      {/* Tab 0: Edit Criteria */}
      {activeTab === 0 && (
        <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto">
          <Form layout="vertical">
            <CodenameField
              idPrefix="edit-criteria"
              value={editingCriteria?.codename || ""}
              onChange={onEditingChange}
            />
            <NameField
              idPrefix="edit-criteria"
              value={editingCriteria?.name_criteria || ""}
              onChange={onEditingChange}
            />
            <DescriptionField
              idPrefix="edit-criteria"
              value={editingCriteria?.description || ""}
              onChange={onEditingChange}
            />

            {/* Unlock Button - Above Censored Fields */}
            {!sensitiveFieldsUnlocked && (
              <Button
                danger
                block
                className="tw-mb-4 !tw-h-auto !tw-whitespace-normal !tw-py-2"
                icon={<WarningOutlined />}
                onClick={onUnlockSensitiveFields}
              >
                2 MỤC SAU ẢNH HƯỞNG TRỰC TIẾP ĐẾN KẾT QUẢ ĐÁNH GIÁ, CÂN NHẮC
                TRƯỚC KHI TIẾP TỤC
              </Button>
            )}

            {/* Sensitive Fields Section with Spoiler */}
            <div
              className={
                sensitiveFieldsUnlocked
                  ? "tw-rounded-lg tw-border tw-border-solid tw-border-orange-400 tw-p-4"
                  : "tw-pointer-events-none tw-rounded-lg tw-border tw-border-solid tw-border-gray-300 tw-bg-gray-100 tw-p-4 tw-blur-sm"
              }
            >
              <FailingPointFields
                idPrefix="edit-criteria"
                failingPointType={editingCriteria?.failing_point_type || 0}
                redStar={isRedStar(editingCriteria?.red_star)}
                onChange={onEditingChange}
              />
            </div>
          </Form>
        </div>
      )}

      {/* Tab 1: Department Assignment */}
      {activeTab === 1 && selectedCriteria && (
        <div className="tw-min-h-0 tw-flex-1">
          <DepartmentAssignment
            departments={departments}
            selectedCriteria={selectedCriteria}
            onSave={onSaveDepartments}
            isMobile={isMobile}
          />
        </div>
      )}
    </div>
  </Modal>
);

export default ManageCriteriaModal;
