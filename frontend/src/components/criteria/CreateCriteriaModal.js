import React from "react";
import { Button, Form, Modal, Select } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import {
  CodenameField,
  DescriptionField,
  FailingPointFields,
  NameField,
} from "./CriteriaFields";
import { FULL_SCREEN_MODAL } from "./fullScreenModal";

const CreateCriteriaModal = ({
  open,
  onClose,
  newCriteria,
  onChange,
  onCreate,
  categories,
  isRedStar,
  isMobile,
}) => (
  <Modal
    open={open}
    onCancel={onClose}
    title="Thêm tiêu chí mới"
    width={720}
    zIndex={1100}
    destroyOnClose
    {...(isMobile && FULL_SCREEN_MODAL)}
    footer={[
      <Button key="cancel" onClick={onClose}>
        Hủy
      </Button>,
      <Button
        key="create"
        type="primary"
        icon={<PlusOutlined />}
        onClick={onCreate}
      >
        Thêm tiêu chí
      </Button>,
    ]}
  >
    <Form layout="vertical">
      <div className="tw-grid tw-grid-cols-1 tw-gap-x-4 md:tw-grid-cols-2">
        <CodenameField
          required
          idPrefix="new-criteria"
          value={newCriteria.codename}
          onChange={onChange}
        />
        <Form.Item required label="Hạng mục" htmlFor="new-criteria-category">
          <Select
            id="new-criteria-category"
            placeholder="Chọn hạng mục"
            options={categories.map((category) => ({
              value: category.id,
              label: category.name,
            }))}
            value={newCriteria.id_category || undefined}
            onChange={(value) => onChange({ id_category: value })}
          />
        </Form.Item>
      </div>
      <NameField
        required
        idPrefix="new-criteria"
        value={newCriteria.name_criteria}
        onChange={onChange}
      />
      <DescriptionField
        idPrefix="new-criteria"
        value={newCriteria.description}
        onChange={onChange}
      />
      <FailingPointFields
        idPrefix="new-criteria"
        failingPointType={newCriteria.failing_point_type}
        redStar={isRedStar(newCriteria.red_star)}
        onChange={onChange}
      />
    </Form>
  </Modal>
);

export default CreateCriteriaModal;
