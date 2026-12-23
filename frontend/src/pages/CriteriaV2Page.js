// frontend/src/pages/CriteriaV2Page.js
// Cấu hình tiêu chí - giai đoạn 1 (chỉ khi backend chạy bảng test).
// Tiêu chí áp dụng theo phòng ban / bộ phận Hi-TimeSheet, mỗi lần sửa lưu một phiên bản.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Modal, Tag, message } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../data/api";
import CriteriaFormModal from "../components/criteriaV2/CriteriaFormModal";
import CriteriaList from "../components/criteriaV2/CriteriaList";
import VersionDrawer from "../components/criteriaV2/VersionDrawer";
import { indexUnits } from "../components/criteriaV2/scope";
import { apiErrorMessage } from "../components/criteriaV2/labels";
import { getSession } from "../utils/session";

const CriteriaV2Page = () => {
  const [criteria, setCriteria] = useState([]);
  const [categories, setCategories] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState({ open: false, editing: null });
  const [historyOf, setHistoryOf] = useState(null);
  const [canEdit, setCanEdit] = useState(false);

  const units = useMemo(() => ({ companies, index: indexUnits(companies) }), [companies]);

  const loadCriteria = useCallback(async () => {
    const response = await axios.get(`${API_URL}/v2/criteria`);
    setCriteria(response.data.data);
  }, []);

  useEffect(() => {
    const userId = getSession()?.id_user;
    (async () => {
      try {
        const [unitsRes, categoriesRes, supervisorRes] = await Promise.all([
          axios.get(`${API_URL}/v2/criteria/units`),
          axios.get(`${API_URL}/v2/criteria/categories`),
          axios.get(`${API_URL}/check-supervisor/${userId}`),
          loadCriteria(),
        ]);
        setCompanies(unitsRes.data.data);
        setCategories(categoriesRes.data.data);
        setCanEdit(Boolean(supervisorRes.data?.isSupervisor || supervisorRes.data?.isAdmin));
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
        <div>
          <h2 className="tw-text-xl tw-font-bold tw-m-0">
            Cấu hình tiêu chí <Tag color="volcano">TEST</Tag>
          </h2>
          <div className="tw-text-gray-500">
            Áp dụng theo phòng ban / bộ phận Hi-TimeSheet. Mỗi lần sửa lưu một phiên bản.
          </div>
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

export default CriteriaV2Page;
