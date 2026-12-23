// frontend/src/components/daily/ScoreSheet.js
// Phiếu chấm của một bộ phận trong một ngày. Mặc định mọi tiêu chí đều đạt; bấm vào mã tiêu
// chí để ghi không đạt. Mỗi thao tác lưu ngay, cuối cùng bấm "Xác nhận đã chấm xong".
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, Collapse, Empty, Input, Segmented, Spin, Tag, message } from "antd";
import { ArrowLeftOutlined, CheckCircleOutlined, SearchOutlined } from "@ant-design/icons";
import axios from "axios";
import moment from "moment";
import API_URL from "../../data/api";
import { apiErrorMessage } from "../criteriaV2/labels";
import ViolationModal from "./ViolationModal";

const normalize = (text) =>
  (text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase();

const ScoreSheet = ({ idBoPhan, date, onBack }) => {
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null); // { ma_nv, criterionId }
  const latest = useRef(0);

  const load = useCallback(async () => {
    // Bỏ kết quả của lần tải cũ về sau
    const request = ++latest.current;
    try {
      const response = await axios.get(`${API_URL}/daily/sheets/${idBoPhan}`, {
        params: { date },
      });
      if (request === latest.current) {
        setSheet(response.data.data);
        setError("");
      }
    } catch (err) {
      if (request === latest.current) setError(apiErrorMessage(err));
    }
  }, [idBoPhan, date]);

  useEffect(() => {
    setSheet(null);
    load();
  }, [load]);

  const backButton = (
    <Button type="text" icon={<ArrowLeftOutlined />} aria-label="Quay lại" onClick={onBack} />
  );
  if (error && !sheet) {
    return (
      <>
        {backButton}
        <Alert type="error" showIcon message={error} />
      </>
    );
  }
  if (!sheet) return <Spin className="tw-block tw-my-10" />;

  const { criteria, workers, violations, can_edit: canEdit } = sheet;
  const violationOf = (maNv, criterionId) =>
    violations.find((v) => v.ma_nv === maNv && v.id_daily_criteria === criterionId) || null;
  const present = workers.filter((w) => w.status === "present");
  const failedCodes = new Set(violations.map((v) => v.ma_nv));
  const totalChecks = present.length * criteria.length;
  const passRate = totalChecks
    ? Math.round(((totalChecks - violations.length) / totalChecks) * 1000) / 10
    : null;

  const search = normalize(keyword.trim());
  const shown = workers.filter(
    (w) =>
      normalize(`${w.ma_nv} ${w.ten_nv}`).includes(search) &&
      (filter === "all" ||
        (filter === "failed" && failedCodes.has(w.ma_nv)) ||
        (filter === "off" && w.status !== "present"))
  );

  const act = async (work, success) => {
    setBusy(true);
    try {
      await work();
      if (success) message.success(success);
    } catch (err) {
      message.error(apiErrorMessage(err));
    } finally {
      await load();
      setBusy(false);
    }
  };

  const confirm = () =>
    act(
      () => axios.post(`${API_URL}/daily/confirm`, { id_bo_phan: idBoPhan, date }),
      "Đã xác nhận chấm xong"
    );

  const selectedWorker = selected && workers.find((w) => w.ma_nv === selected.ma_nv);
  const selectedCriterion = selected && criteria.find((c) => c.id === selected.criterionId);
  const target =
    selectedWorker && selectedCriterion
      ? {
          worker: selectedWorker,
          criterion: selectedCriterion,
          violation: violationOf(selected.ma_nv, selected.criterionId),
          id_bo_phan: idBoPhan,
          date,
        }
      : null;

  const renderWorker = (worker) => {
    const failed = violations.filter((v) => v.ma_nv === worker.ma_nv).length;
    const isPresent = worker.status === "present";
    return (
      <div
        key={worker.ma_nv}
        className={`tw-bg-white tw-border tw-border-solid tw-border-gray-200 tw-rounded-lg tw-p-3 ${
          isPresent ? "" : "tw-opacity-60"
        }`}
      >
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
          <div className="tw-min-w-0">
            <span className="tw-text-gray-500">{worker.ma_nv}</span>{" "}
            <span className="tw-font-semibold">{worker.ten_nv}</span>
            {!isPresent && (
              <Tag className="!tw-ml-2">{worker.leave_label || "Nghỉ"}</Tag>
            )}
          </div>
          <div className="tw-flex tw-items-center tw-gap-2 tw-shrink-0">
            {isPresent && (
              <span className={failed ? "tw-text-red-600 tw-font-semibold" : "tw-text-green-700"}>
                {criteria.length - failed}/{criteria.length}
              </span>
            )}
          </div>
        </div>
        {isPresent && (
          <div className="tw-flex tw-flex-wrap tw-gap-2 tw-mt-2">
            {criteria.map((criterion) => {
              const violation = violationOf(worker.ma_nv, criterion.id);
              return (
                <Button
                  key={criterion.id}
                  size="small"
                  danger={Boolean(violation)}
                  type={violation ? "primary" : "default"}
                  disabled={!violation && !canEdit}
                  title={criterion.name}
                  aria-label={`${criterion.codename} ${criterion.name}: ${
                    violation ? "không đạt" : "đạt"
                  }`}
                  onClick={() =>
                    setSelected({ ma_nv: worker.ma_nv, criterionId: criterion.id })
                  }
                >
                  {criterion.codename}
                  {violation?.remediated_at && <CheckCircleOutlined />}
                </Button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-3">
        {backButton}
        <div className="tw-flex-grow">
          <h3 className="tw-text-lg tw-font-bold tw-m-0">
            {sheet.ten_phong_ban} · {sheet.ten_bo_phan}
          </h3>
          <div className="tw-text-sm tw-text-gray-500">
            {moment(sheet.date).format("DD/MM/YYYY")} · {present.length}/{workers.length} người
            được chấm · {violations.length} lỗi
            {passRate !== null && ` · đạt ${passRate}%`}
          </div>
        </div>
        {sheet.confirmed_at ? (
          <Tag color="green" icon={<CheckCircleOutlined />}>
            Đã chấm xong {moment(sheet.confirmed_at).format("HH:mm DD/MM")}
          </Tag>
        ) : (
          canEdit && (
            <Button
              type="primary"
              loading={busy}
              disabled={!criteria.length || !workers.length}
              onClick={confirm}
            >
              Xác nhận đã chấm xong
            </Button>
          )
        )}
      </div>

      {!criteria.length && (
        <Alert
          type="warning"
          showIcon
          className="tw-mb-3"
          message="Bộ phận này chưa có tiêu chí cá nhân nào."
        />
      )}
      {canEdit && criteria.length > 0 && (
        <Alert
          type="info"
          showIcon
          className="tw-mb-3"
          message="Mặc định mọi tiêu chí đều đạt. Bấm vào mã tiêu chí để ghi không đạt. Người vắng, nghỉ được lấy từ Khai báo vắng trễ của Tiện ích nội bộ và không chấm (trừ KC, VT)."
        />
      )}
      {criteria.length > 0 && (
        <Collapse
          size="small"
          className="tw-mb-3 tw-bg-white"
          items={[
            {
              key: "criteria",
              label: `Nội dung ${criteria.length} tiêu chí`,
              children: criteria.map((c) => (
                <div key={c.id} className="tw-py-1">
                  <strong>{c.codename}</strong> - {c.name}{" "}
                  <span className="tw-text-gray-500 tw-text-sm">({c.name_category})</span>
                  {c.description && (
                    <div className="tw-text-sm tw-text-gray-500">{c.description}</div>
                  )}
                </div>
              )),
            },
          ]}
        />
      )}

      <div className="tw-flex tw-flex-wrap tw-gap-2 tw-mb-3">
        <Input
          allowClear
          className="!tw-w-full sm:!tw-w-[260px]"
          prefix={<SearchOutlined className="tw-text-gray-400" />}
          placeholder="Tìm mã, tên NLĐ"
          aria-label="Tìm mã, tên NLĐ"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <Segmented
          aria-label="Lọc NLĐ"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `Tất cả (${workers.length})` },
            { value: "failed", label: `Có lỗi (${failedCodes.size})` },
            { value: "off", label: `Vắng, nghỉ (${workers.length - present.length})` },
          ]}
        />
      </div>

      {shown.length ? (
        <div className="tw-grid tw-grid-cols-1 xl:tw-grid-cols-2 tw-gap-2">
          {shown.map(renderWorker)}
        </div>
      ) : (
        <Empty description="Không có ai" />
      )}

      <ViolationModal
        target={target}
        canEdit={canEdit}
        canRemediate={sheet.can_remediate}
        onClose={() => setSelected(null)}
        onChanged={load}
      />
    </>
  );
};

export default ScoreSheet;
