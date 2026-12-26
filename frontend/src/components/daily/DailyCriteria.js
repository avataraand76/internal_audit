// frontend/src/components/daily/DailyCriteria.js
// Tiêu chí chấm điểm cá nhân (admin / kiểm soát viên). Mỗi lần đổi nội dung hoặc phạm vi là một
// phiên bản mới, chỉ áp dụng cho phiếu mở sau đó.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Form, Modal, Select, Spin, Tabs, message } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import { CodenameField, DescriptionField, NameField } from "../criteria/CriteriaFields";
import CriteriaList from "../criteriaV2/CriteriaList";
import ScopeTree from "../criteriaV2/ScopeTree";
import VersionDrawer from "../criteriaV2/VersionDrawer";
import { indexUnits, pruneScope } from "../criteriaV2/scope";
import { apiErrorMessage } from "../criteriaV2/labels";
import BonusBandsModal from "./BonusBandsModal";
import CategoryPointsModal from "./CategoryPointsModal";

const pick = (source) => ({
  codename: source.codename,
  name_criteria: source.name_criteria,
  description: source.description,
  id_category: source.id_category,
  phong_ban_ids: source.phong_ban_ids,
  bo_phan_ids: source.bo_phan_ids,
});

const DailyCriteria = () => {
  const [criteria, setCriteria] = useState([]);
  const [options, setOptions] = useState(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null); // null = đóng; có id = đang sửa
  const [tab, setTab] = useState("info");
  const [saving, setSaving] = useState(false);
  const [historyOf, setHistoryOf] = useState(null);
  const [pointsOpen, setPointsOpen] = useState(false);
  const [bonusOpen, setBonusOpen] = useState(false);

  const units = useMemo(() => {
    const companies = options?.units || [];
    return { companies, index: indexUnits(companies) };
  }, [options]);
  const { index } = units;

  const load = useCallback(async () => {
    const response = await axios.get(`${API_URL}/daily/criteria`);
    setCriteria(response.data.data);
  }, []);

  useEffect(() => {
    Promise.all([axios.get(`${API_URL}/daily/options`), load()])
      .then(([response]) => setOptions(response.data.data))
      .catch((err) => setError(apiErrorMessage(err)));
  }, [load]);

  if (error) return <Alert type="error" showIcon message={error} />;
  if (!options) return <Spin className="tw-block tw-my-10" />;

  const change = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const openForm = (value) => {
    setForm(value);
    setTab("info");
  };
  const openNew = () =>
    openForm({
      codename: "",
      name_criteria: "",
      description: "",
      id_category: null,
      phong_ban_ids: [],
      bo_phan_ids: [],
    });
  const openEdit = (item) =>
    openForm({ id: item.id_daily_criteria, version_no: item.version_no, ...pick(item), ...pruneScope(item, index) });

  const missingInfo =
    !form?.codename.trim() || !form?.name_criteria.trim() || !form?.id_category;
  const missingScope = !form?.phong_ban_ids.length;

  const save = async () => {
    // Thiếu ở tab nào thì mở tab đó
    if (missingInfo) return setTab("info");
    if (missingScope) return setTab("scope");
    setSaving(true);
    try {
      const url = `${API_URL}/daily/criteria`;
      const response = form.id
        ? await axios.put(`${url}/${form.id}`, pick(form))
        : await axios.post(url, pick(form));
      const unchanged = form.id && !response.data.data.versionCreated;
      message[unchanged ? "info" : "success"](response.data.message);
      setForm(null);
      await load();
    } catch (err) {
      message.error(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggle = (item) => {
    const next = !item.is_active;
    Modal.confirm({
      title: next ? "Dùng lại tiêu chí" : "Ngưng tiêu chí",
      content: next
        ? `${item.codename} sẽ được đưa vào các phiếu chấm điểm mở sau.`
        : `${item.codename} sẽ không có trong các phiếu chấm điểm mở sau. Phiếu đã mở không bị ảnh hưởng.`,
      okText: next ? "Dùng lại" : "Ngưng",
      cancelText: "Hủy",
      okButtonProps: { danger: !next },
      onOk: async () => {
        try {
          const response = await axios.patch(
            `${API_URL}/daily/criteria/${item.id_daily_criteria}/active`,
            { is_active: next }
          );
          message.success(response.data.message);
          await load();
        } catch (err) {
          message.error(apiErrorMessage(err));
        }
      },
    });
  };

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-mb-4">
        <div className="tw-text-gray-500">
          Áp dụng theo phòng ban / bộ phận Hi-TimeSheet. Mỗi lần sửa lưu một phiên bản, chỉ áp
          dụng cho phiếu mở sau đó.
        </div>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          <Button onClick={() => setPointsOpen(true)}>Điểm trừ theo hạng mục</Button>
          <Button onClick={() => setBonusOpen(true)}>Mức thưởng</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openNew}>
            Thêm tiêu chí cá nhân
          </Button>
        </div>
      </div>

      <CriteriaList
        criteria={criteria}
        rowKey="id_daily_criteria"
        categories={options.categories}
        units={units}
        loading={false}
        canEdit
        showFailing={false}
        onEdit={openEdit}
        onHistory={setHistoryOf}
        onToggle={toggle}
      />

      <Modal
        open={Boolean(form)}
        title={
          form?.id
            ? `Sửa tiêu chí cá nhân (đang ở phiên bản ${form.version_no})`
            : "Thêm tiêu chí cá nhân"
        }
        okText={form?.id ? "Lưu" : "Thêm"}
        cancelText="Hủy"
        width={720}
        destroyOnClose
        confirmLoading={saving}
        onOk={save}
        onCancel={saving ? undefined : () => setForm(null)}
      >
        {form && (
          <Tabs
            activeKey={tab}
            onChange={setTab}
            items={[
              {
                key: "info",
                label: (
                  <span className={missingInfo ? "tw-text-red-500" : undefined}>Thông tin</span>
                ),
                children: (
                  <Form layout="vertical" requiredMark={false}>
                    <div className="tw-grid tw-grid-cols-1 sm:tw-grid-cols-[180px_1fr] tw-gap-x-3">
                      <CodenameField
                        idPrefix="daily"
                        value={form.codename}
                        onChange={change}
                        required
                      />
                      <Form.Item label="Hạng mục" htmlFor="daily-category" required>
                        <Select
                          id="daily-category"
                          placeholder="Chọn hạng mục"
                          value={form.id_category}
                          onChange={(value) => change({ id_category: value })}
                          options={options.categories.map((c) => ({ value: c.id, label: c.name }))}
                        />
                      </Form.Item>
                    </div>
                    <NameField
                      idPrefix="daily"
                      value={form.name_criteria}
                      onChange={change}
                      required
                    />
                    <DescriptionField
                      idPrefix="daily"
                      value={form.description}
                      onChange={change}
                    />
                  </Form>
                ),
              },
              {
                key: "scope",
                label: (
                  <span className={missingScope ? "tw-text-red-500" : undefined}>
                    Phạm vi áp dụng ({form.phong_ban_ids.length})
                  </span>
                ),
                children: (
                  <ScopeTree
                    companies={options.units}
                    index={index}
                    value={{ phong_ban_ids: form.phong_ban_ids, bo_phan_ids: form.bo_phan_ids }}
                    onChange={change}
                  />
                ),
              },
            ]}
          />
        )}
      </Modal>

      <CategoryPointsModal
        open={pointsOpen}
        categories={options.categories}
        sets={options.category_points}
        maxScore={options.max_score}
        defaultDeduct={options.default_deduct}
        onClose={() => setPointsOpen(false)}
        onSaved={(sets) => setOptions((prev) => ({ ...prev, category_points: sets }))}
      />

      <BonusBandsModal
        open={bonusOpen}
        sets={options.bonus_bands}
        maxScore={options.max_score}
        onClose={() => setBonusOpen(false)}
        onSaved={(sets) => setOptions((prev) => ({ ...prev, bonus_bands: sets }))}
      />

      <VersionDrawer
        criteria={historyOf}
        versionsUrl={`/daily/criteria/${historyOf?.id_daily_criteria}/versions`}
        categories={options.categories}
        units={units}
        onClose={() => setHistoryOf(null)}
      />
    </>
  );
};

export default DailyCriteria;
