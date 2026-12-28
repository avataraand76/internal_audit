// frontend/src/components/criteriaV2/UnitCriteria.js
// Tiêu chí chấm điểm phòng ban / bộ phận theo đợt.
// Tiêu chí áp dụng theo phòng ban / bộ phận Hi-TimeSheet, mỗi lần sửa lưu một phiên bản.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Modal, message } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import CriteriaFormModal from "./CriteriaFormModal";
import CriteriaList from "./CriteriaList";
import VersionDrawer from "./VersionDrawer";
import { indexUnits } from "./scope";
import { apiErrorMessage } from "./labels";

const UnitCriteria = ({ canEdit }) => {
  const [criteria, setCriteria] = useState([]);
  const [categories, setCategories] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState({ open: false, editing: null });
  const [historyOf, setHistoryOf] = useState(null);

  const units = useMemo(() => ({ companies, index: indexUnits(companies) }), [companies]);

  const loadCriteria = useCallback(async () => {
    const response = await axios.get(`${API_URL}/v2/criteria`);
    setCriteria(response.data.data);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [unitsRes, categoriesRes] = await Promise.all([
          axios.get(`${API_URL}/v2/criteria/units`),
          axios.get(`${API_URL}/v2/criteria/categories`),
          loadCriteria(),
        ]);
        setCompanies(unitsRes.data.data);
        setCategories(categoriesRes.data.data);
      } catch (error) {
        message.error(apiErrorMessage(error));
      } finally {
        setLoading(false);
      }
    })();
  }, [loadCriteria]);

  const toggleActive = (item) => {
    const next = !item.is_active;
    if (next && !item.phong_ban_ids.length) {
      message.warning("Tiêu chí chưa có phạm vi áp dụng. Hãy sửa và chọn phạm vi trước.");
      return;
    }
    Modal.confirm({
      title: next ? "Dùng lại tiêu chí" : "Ngưng tiêu chí",
      content: next
        ? `${item.codename} sẽ được đưa vào các đợt chấm điểm tạo sau.`
        : `${item.codename} sẽ không có trong các đợt chấm điểm tạo sau. Đợt đã tạo không bị ảnh hưởng.`,
      okText: next ? "Dùng lại" : "Ngưng",
      cancelText: "Hủy",
      okButtonProps: { danger: !next },
      onOk: async () => {
        try {
          const response = await axios.patch(
            `${API_URL}/v2/criteria/${item.id_criteria}/active`,
            { is_active: next }
          );
          message.success(response.data.message);
          await loadCriteria();
        } catch (error) {
          message.error(apiErrorMessage(error));
        }
      },
    });
  };

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-mb-4">
        <div className="tw-text-gray-500">
          Áp dụng theo phòng ban / bộ phận Hi-TimeSheet. Mỗi lần sửa lưu một phiên bản.
        </div>
        {canEdit && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setModal({ open: true, editing: null })}
          >
            Thêm tiêu chí
          </Button>
        )}
      </div>

      <CriteriaList
        criteria={criteria}
        rowKey="id_criteria"
        categories={categories}
        units={units}
        loading={loading}
        canEdit={canEdit}
        onEdit={(item) => setModal({ open: true, editing: item })}
        onHistory={setHistoryOf}
        onToggle={toggleActive}
      />

      <CriteriaFormModal
        open={modal.open}
        editing={modal.editing}
        categories={categories}
        units={units}
        onClose={() => setModal((prev) => ({ ...prev, open: false }))}
        onSaved={async () => {
          setModal((prev) => ({ ...prev, open: false }));
          await loadCriteria();
        }}
      />
      <VersionDrawer
        criteria={historyOf}
        versionsUrl={`/v2/criteria/${historyOf?.id_criteria}/versions`}
        categories={categories}
        units={units}
        onClose={() => setHistoryOf(null)}
      />
    </>
  );
};

export default UnitCriteria;
