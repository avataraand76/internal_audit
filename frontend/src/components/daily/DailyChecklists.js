// frontend/src/components/daily/DailyChecklists.js
// Checklist chấm điểm cá nhân (admin / kiểm soát viên): danh sách bên trái, nội dung checklist đang
// chọn bên phải (giống trang Bộ câu hỏi của module khảo sát). Checklist áp dụng theo phòng ban / bộ
// phận, chia thành các nhóm áp dụng (theo chức vụ), mỗi nhóm áp dụng gồm nhiều nhóm tiêu chí có điểm trừ riêng.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Select,
  Spin,
  Tag,
  message,
} from "antd";
import { PlusOutlined, SearchOutlined } from "@ant-design/icons";
import axios from "axios";
import API_URL from "../../data/api";
import { describeScope, indexUnits } from "../criteriaV2/scope";
import { apiErrorMessage } from "../criteriaV2/labels";
import BonusBandsModal from "./BonusBandsModal";
import ChecklistEditor from "./ChecklistEditor";
import ChecklistHistory from "./ChecklistHistory";
import { EMPTY_CHECKLIST, countCriteria } from "./checklistDraft";
import { normalize } from "./format";
import { SCHEDULE_OPTIONS, SESSION } from "./schedule";

const NEW = "new";
const STATUS_OPTIONS = [
  { value: "active", label: "Đang dùng" },
  { value: "inactive", label: "Đã ngưng" },
  { value: "all", label: "Tất cả" },
];
const SCHEDULE_FILTERS = [
  { value: "all", label: "Mọi lịch chấm" },
  ...SCHEDULE_OPTIONS,
];

const scopeText = (checklist, index) =>
  describeScope(checklist, index)
    .map((item) =>
      item.boPhan ? `${item.name}: ${item.boPhan.join(", ")}` : item.name
    )
    .join("; ");

const ChecklistItem = ({ checklist, index, selected, onClick }) => {
  const count = countCriteria(checklist);
  const hidden = checklist.groups.filter((group) => !group.is_active).length;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={selected}
      className={`tw-w-full tw-text-left tw-rounded-lg tw-border tw-border-solid tw-p-2 tw-cursor-pointer ${
        selected
          ? "tw-border-blue-500 tw-bg-blue-50"
          : "tw-border-gray-200 tw-bg-white hover:tw-border-blue-300"
      }`}
    >
      <div className="tw-font-medium tw-break-words">
        {checklist.name_checklist}
      </div>
      <div className="tw-text-xs tw-text-gray-500 tw-mt-1 tw-line-clamp-2">
        {scopeText(checklist, index)}
      </div>
      <div className="tw-flex tw-flex-wrap tw-gap-1 tw-mt-1">
        <Tag bordered={false} className="!tw-m-0">
          {checklist.groups.length} nhóm, {count} tiêu chí
          {hidden > 0 && `, ${hidden} nhóm ẩn`}
        </Tag>
        <Tag
          color={checklist.schedule === SESSION ? "blue" : "green"}
          className="!tw-m-0"
        >
          {
            SCHEDULE_OPTIONS.find((item) => item.value === checklist.schedule)
              ?.label
          }
        </Tag>
        {!checklist.is_active && <Tag className="!tw-m-0">Đã ngưng</Tag>}
        {checklist.is_active && !count && (
          <Tag color="orange" className="!tw-m-0">
            Chưa có tiêu chí
          </Tag>
        )}
        {checklist.is_active && checklist.stale && (
          <Tag color="orange" className="!tw-m-0">
            Đơn vị đã ngưng
          </Tag>
        )}
      </div>
    </button>
  );
};

const DailyChecklists = () => {
  const [checklists, setChecklists] = useState([]);
  const [options, setOptions] = useState(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null); // id checklist | NEW | null
  const [dirty, setDirty] = useState(false);
  const [historyOf, setHistoryOf] = useState(null);
  const [bonusOpen, setBonusOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("active");
  const [schedule, setSchedule] = useState("all");
  const [unit, setUnit] = useState(null);

  const units = useMemo(() => {
    const companies = options?.units || [];
    return { companies, index: indexUnits(companies) };
  }, [options]);

  const load = useCallback(async () => {
    const response = await axios.get(`${API_URL}/daily/checklists`);
    setChecklists(response.data.data);
    return response.data.data;
  }, []);

  useEffect(() => {
    Promise.all([axios.get(`${API_URL}/daily/options`), load()])
      .then(([response, list]) => {
        setOptions(response.data.data);
        setSelected(
          (list.find((c) => c.is_active) || list[0])?.id_checklist ?? null
        );
      })
      .catch((err) => setError(apiErrorMessage(err)));
  }, [load]);

  // Đóng hoặc tải lại trang khi còn thay đổi chưa lưu: trình duyệt hỏi lại
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (error) return <Alert type="error" showIcon message={error} />;
  if (!options) return <Spin className="tw-block tw-my-10" />;

  const search = normalize(keyword.trim());
  const shown = checklists.filter(
    (c) =>
      (status === "all" || c.is_active === (status === "active")) &&
      (schedule === "all" || c.schedule === schedule) &&
      (!unit || c.phong_ban_ids.includes(unit)) &&
      normalize(
        [
          c.name_checklist,
          ...c.audiences.map((audience) => audience.name_audience),
          ...c.groups.flatMap((g) => [
            g.name_group,
            ...g.criteria.flatMap((x) => [x.name_criteria, ...x.items]),
          ]),
        ].join(" ")
      ).includes(search)
  );
  const current =
    selected === NEW
      ? EMPTY_CHECKLIST
      : checklists.find((c) => c.id_checklist === selected);

  const select = (next) => {
    if (next === selected) return;
    if (!dirty) {
      setSelected(next);
      return;
    }
    Modal.confirm({
      title: "Bỏ thay đổi chưa lưu?",
      content: "Checklist đang mở có thay đổi chưa lưu.",
      okText: "Bỏ thay đổi",
      cancelText: "Ở lại",
      okButtonProps: { danger: true },
      onOk: () => setSelected(next),
    });
  };

  const toggle = (checklist) => {
    const next = !checklist.is_active;
    Modal.confirm({
      title: next ? "Dùng lại checklist" : "Ngưng checklist",
      content: next
        ? `"${checklist.name_checklist}" sẽ được áp dụng vào các phiếu chấm điểm sau này.`
        : `"${checklist.name_checklist}" sẽ không áp dụng trong các phiếu chấm điểm sau này. Phiếu đã mở không bị ảnh hưởng.`,
      okText: next ? "Dùng lại" : "Ngưng",
      cancelText: "Hủy",
      okButtonProps: { danger: !next },
      onOk: async () => {
        try {
          const response = await axios.patch(
            `${API_URL}/daily/checklists/${checklist.id_checklist}/active`,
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

  // Điểm trừ và ẩn / hiện lưu riêng: chỉ thay phần đó của nhóm, giữ nguyên bản đang sửa dở
  const patchGroup = (idGroup, patch) =>
    setChecklists((prev) =>
      prev.map((checklist) => ({
        ...checklist,
        groups: checklist.groups.map((group) =>
          group.id_group === idGroup ? { ...group, ...patch } : group
        ),
      }))
    );
  const toggleGroup = async (idGroup, isActive) => {
    try {
      const response = await axios.patch(
        `${API_URL}/daily/groups/${idGroup}/active`,
        {
          is_active: isActive,
        }
      );
      patchGroup(idGroup, { is_active: isActive });
      message.success(response.data.message);
    } catch (err) {
      message.error(apiErrorMessage(err));
    }
  };

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-mb-4">
        <div className="tw-text-gray-500">
          Checklist áp dụng theo phòng ban / bộ phận Hi-TimeSheet. Mỗi lần lưu
          là một phiên bản, chỉ áp dụng cho phiếu mở sau đó.
        </div>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          <Button onClick={() => setBonusOpen(true)}>Mức thưởng</Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => select(NEW)}
          >
            Tạo checklist
          </Button>
        </div>
      </div>

      <div className="tw-flex tw-flex-col lg:tw-flex-row tw-gap-3 lg:tw-items-start">
        <Card
          size="small"
          title={`Checklist (${shown.length})`}
          className="tw-w-full lg:tw-w-[320px] tw-shrink-0"
        >
          <div className="tw-flex tw-flex-col tw-gap-2 tw-mb-3">
            <Input
              allowClear
              prefix={<SearchOutlined className="tw-text-gray-400" />}
              placeholder="Tìm checklist, nhóm, tiêu chí"
              aria-label="Tìm checklist, nhóm, tiêu chí"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
            <div className="tw-flex tw-gap-2">
              <Select
                aria-label="Trạng thái"
                className="tw-w-[120px] tw-shrink-0"
                value={status}
                onChange={setStatus}
                options={STATUS_OPTIONS}
              />
              <Select
                aria-label="Lịch chấm"
                className="tw-flex-1 tw-min-w-0"
                value={schedule}
                onChange={setSchedule}
                options={SCHEDULE_FILTERS}
              />
            </div>
            <Select
              aria-label="Phòng ban áp dụng"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Phòng ban"
              popupMatchSelectWidth={false}
              value={unit}
              onChange={(value) => setUnit(value ?? null)}
              options={units.companies.map((company) => ({
                label: company.name,
                options: company.phongBan.map((pb) => ({
                  value: pb.id,
                  label: pb.name,
                })),
              }))}
            />
          </div>
          {shown.length ? (
            <div className="tw-flex tw-flex-col tw-gap-2 lg:tw-max-h-[65vh] tw-overflow-y-auto">
              {shown.map((checklist) => (
                <ChecklistItem
                  key={checklist.id_checklist}
                  checklist={checklist}
                  index={units.index}
                  selected={checklist.id_checklist === selected}
                  onClick={() => select(checklist.id_checklist)}
                />
              ))}
            </div>
          ) : (
            <Empty
              description={
                checklists.length
                  ? "Không có checklist phù hợp"
                  : "Chưa có checklist"
              }
            />
          )}
        </Card>

        <div className="tw-flex-1 tw-min-w-0">
          {current ? (
            <ChecklistEditor
              key={`${selected}-${current.version_no}`}
              checklist={current}
              units={units}
              maxScore={options.max_score}
              defaultDeduct={options.default_deduct}
              onDirty={setDirty}
              onSaved={async (id) => {
                await load();
                setSelected(id);
              }}
              onDiscard={() => {
                if (selected === NEW)
                  setSelected(checklists[0]?.id_checklist ?? null);
              }}
              onToggle={toggle}
              onHistory={setHistoryOf}
              onPointsSaved={(idGroup, points) =>
                patchGroup(idGroup, { points })
              }
              onToggleGroup={toggleGroup}
            />
          ) : (
            <Card>
              <Empty description="Chọn hoặc tạo checklist" />
            </Card>
          )}
        </div>
      </div>

      <BonusBandsModal
        open={bonusOpen}
        sets={options.bonus_bands}
        maxScore={options.max_score}
        onClose={() => setBonusOpen(false)}
        onSaved={(sets) =>
          setOptions((prev) => ({ ...prev, bonus_bands: sets }))
        }
      />
      <ChecklistHistory
        checklist={historyOf}
        units={units}
        onClose={() => setHistoryOf(null)}
      />
    </>
  );
};

export default DailyChecklists;
