// frontend/src/pages/CreatePhasePage.js
import React, { useState, useEffect, useCallback, memo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Empty,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tooltip,
} from "antd";
import {
  ApartmentOutlined,
  ClearOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import API_URL from "../data/api";
import { apiFetch } from "../utils/http";
import { useIsMobile } from "../hooks/useMediaQuery";
import moment from "moment";
import axios from "axios";

// Thêm hàm sortDepartments trước DepartmentSelectionDialog component
const sortDepartments = (departments) => {
  return [...departments].sort((a, b) => {
    // Helper function to extract number from CHUYỀN
    const getChuyenInfo = (name) => {
      const match = name.toLowerCase().match(/chuyền\s+(.+)/i);
      if (!match) return null;

      // Kiểm tra xem phần sau CHUYỀN có phải là số không
      const value = match[1];
      const numericValue = parseInt(value);
      return {
        isNumeric: !isNaN(numericValue),
        value: isNaN(numericValue) ? value : numericValue,
      };
    };

    const aInfo = getChuyenInfo(a.label);
    const bInfo = getChuyenInfo(b.label);

    // Nếu cả hai đều là CHUYỀN
    if (aInfo && bInfo) {
      // Nếu một cái là số và cái kia là chữ
      if (aInfo.isNumeric !== bInfo.isNumeric) {
        return aInfo.isNumeric ? -1 : 1; // Số đứng trước chữ
      }

      // Nếu cả hai đều là số hoặc cả hai đều là chữ
      if (aInfo.isNumeric) {
        return aInfo.value - bInfo.value; // So sánh số
      } else {
        return aInfo.value.localeCompare(bInfo.value); // So sánh chữ
      }
    }

    // Nếu chỉ một trong hai là CHUYỀN
    if (aInfo) return -1;
    if (bInfo) return 1;

    // Nếu không phải CHUYỀN thì sắp xếp theo alphabet
    return a.label.localeCompare(b.label);
  });
};

// Hàm chuyển đổi tiếng Việt có dấu thành không dấu
const removeVietnameseAccents = (str) =>
  str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");

const filterDepartment = (searchText, option) => {
  // antd gọi cả với nhóm; chỉ so trên từng bộ phận
  if (option.options) return false;
  const label = option.label.toLowerCase();
  const search = searchText.toLowerCase();
  return (
    label.includes(search) || // Tìm kiếm bình thường
    removeVietnameseAccents(label).includes(removeVietnameseAccents(search)) // Tìm kiếm không dấu
  );
};

// DepartmentSelectionDialog component
const DepartmentSelectionDialog = memo(
  ({
    open,
    onClose,
    departments,
    selectedInactiveDepartments,
    onDepartmentSelection,
    onSave,
    selectedPhase,
    formatDate,
  }) => {
    const workshopNames = [
      ...new Set(departments.map((dept) => dept.workshopName)),
    ];

    const options = workshopNames.map((workshop) => {
      const workshopDepartments = departments.filter(
        (dept) => dept.workshopName === workshop
      );
      const workshopDeptIds = workshopDepartments.map((dept) => dept.id);
      const isAllSelected = workshopDeptIds.every((id) =>
        selectedInactiveDepartments.includes(id)
      );

      const handleWorkshopClick = () => {
        onDepartmentSelection(
          isAllSelected
            ? selectedInactiveDepartments.filter(
                (id) => !workshopDeptIds.includes(id)
              )
            : [
                ...new Set([
                  ...selectedInactiveDepartments,
                  ...workshopDeptIds,
                ]),
              ]
        );
      };

      return {
        key: workshop,
        label: (
          <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
            <span className="tw-font-semibold tw-text-gray-800">
              {workshop}
            </span>
            <Button
              type="link"
              size="small"
              // Giữ ô chọn đang mở khi bấm
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleWorkshopClick}
            >
              {isAllSelected ? "Bỏ chọn tất cả" : "Chọn tất cả"}
            </Button>
          </div>
        ),
        options: sortDepartments(
          workshopDepartments.map((dept) => ({
            value: dept.id,
            label: dept.name,
          }))
        ),
      };
    });

    return (
      <Modal
        open={open}
        onCancel={onClose}
        onOk={onSave}
        okText="Lưu"
        cancelText="Hủy"
        width={600}
        title="Chọn bộ phận không hoạt động"
      >
        {selectedPhase && (
          <p className="tw-text-gray-500 tw-mb-3">
            {selectedPhase.name_phase} -{" "}
            {formatDate(selectedPhase.date_recorded)}
          </p>
        )}
        <Select
          mode="multiple"
          allowClear
          className="tw-w-full"
          aria-label="Bộ phận không hoạt động"
          placeholder="Chọn bộ phận..."
          notFoundContent="Không có bộ phận nào"
          options={options}
          value={departments
            .filter((dept) => selectedInactiveDepartments.includes(dept.id))
            .map((dept) => dept.id)}
          onChange={onDepartmentSelection}
          filterOption={filterDepartment}
        />
      </Modal>
    );
  }
);

// Thêm hàm để tạo tên đợt tự động
const generatePhaseName = (phases) => {
  const currentMonth = moment().format("M");
  const currentYear = moment().format("YY");

  // Đếm số đợt trong tháng hiện tại
  const currentMonthPhases = phases.filter((phase) => {
    const phaseDate = moment(phase.date_recorded);
    return (
      phaseDate.format("M") === currentMonth &&
      phaseDate.format("YYYY") === moment().format("YYYY")
    );
  });

  // Số thứ tự của đợt mới sẽ là tổng số đợt + 1
  const nextOrder = currentMonthPhases.length + 1;

  return `THÁNG ${currentMonth}/${currentYear} - ĐỢT ${nextOrder}`;
};

const CreatePhasePage = () => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  // States
  const [openDialog, setOpenDialog] = useState(false);
  const [dialogMode, setDialogMode] = useState("create");
  const [selectedPhase, setSelectedPhase] = useState(null);
  const [phaseName, setPhaseName] = useState("");
  const [phases, setPhases] = useState([]);
  const [filteredPhases, setFilteredPhases] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(moment().format("M"));
  const [selectedYear, setSelectedYear] = useState(moment().format("YYYY"));
  const [user, setUser] = useState(null);
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [phaseToDelete, setPhaseToDelete] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [selectedInactiveDepartments, setSelectedInactiveDepartments] =
    useState([]);
  const [openDepartmentDialog, setOpenDepartmentDialog] = useState(false);
  const [availableMonths, setAvailableMonths] = useState([]);
  const [availableYears, setAvailableYears] = useState([]);

  // Initial data fetching
  useEffect(() => {
    const initializePage = async () => {
      try {
        const storedUser = JSON.parse(localStorage.getItem("user"));
        if (!storedUser) {
          navigate("/");
          return;
        }
        setUser(storedUser);

        // Check all roles
        const [supervisorResponse, adminResponse] = await Promise.all([
          axios.get(`${API_URL}/check-supervisor/${storedUser.id_user}`),
          axios.get(`${API_URL}/check-admin/${storedUser.id_user}`),
        ]);

        setIsSupervisor(supervisorResponse.data.isSupervisor);
        setIsAdmin(adminResponse.data.isAdmin);

        await fetchPhases();
        await fetchDepartments();
      } catch (error) {
        console.error("Error initializing page:", error);
      }
    };

    initializePage();
  }, [navigate]);

  // Fetch departments. Có phaseId: bộ phận của đợt đó (máy chủ cấu trúc mới chốt bộ
  // phận theo đợt; máy chủ cũ bỏ qua tham số này)
  const fetchDepartments = async (phaseId) => {
    try {
      const response = await apiFetch(
        `${API_URL}/workshops${phaseId ? `?phaseId=${phaseId}` : ""}`
      );
      if (response.ok) {
        const data = await response.json();
        const allDepartments = data.reduce((acc, workshop) => {
          const departmentsWithWorkshop = workshop.departments.map((dept) => ({
            ...dept,
            workshopName: workshop.name,
            workshopId: workshop.id,
          }));
          return [...acc, ...departmentsWithWorkshop];
        }, []);
        setDepartments(allDepartments);
      }
    } catch (error) {
      console.error("Error fetching departments:", error);
    }
  };

  // Fetch phases
  const fetchPhases = async () => {
    try {
      const response = await apiFetch(`${API_URL}/phases`);
      if (response.ok) {
        const data = await response.json();
        setPhases(data);
      }
    } catch (error) {
      console.error("Error fetching phases:", error);
    }
  };

  // Filter phases by month
  const filterPhases = useCallback(
    (month) => {
      const currentMonth = moment().format("M");
      const currentYear = moment().format("YYYY");

      if (month === "all") {
        const filtered = phases.filter((phase) => {
          const phaseDate = moment(phase.date_recorded);
          return (
            phaseDate.format("M") === currentMonth &&
            phaseDate.format("YYYY") === currentYear
          );
        });
        setFilteredPhases(filtered);
      } else {
        const filtered = phases.filter((phase) => {
          if (!phase.date_recorded) return false;
          const phaseDate = moment(phase.date_recorded);
          return (
            phaseDate.isValid() &&
            phaseDate.format("M") === month &&
            phaseDate.format("YYYY") === currentYear
          );
        });

        const sortedFiltered = [...filtered].sort(
          (a, b) =>
            moment(b.date_recorded).valueOf() -
            moment(a.date_recorded).valueOf()
        );
        setFilteredPhases(sortedFiltered);
      }
    },
    [phases]
  );

  useEffect(() => {
    filterPhases(selectedMonth);
  }, [filterPhases, selectedMonth]);

  const handlePhaseNameChange = (e) => {
    setPhaseName(e.target.value.toUpperCase());
  };

  const handleOpenDialog = (mode, phase = null) => {
    if (!isSupervisor) return;
    setDialogMode(mode);
    setSelectedPhase(phase);
    setPhaseName(
      phase ? phase.name_phase.toUpperCase() : generatePhaseName(phases)
    );
    setStartDate(
      phase?.time_limit_start
        ? moment(phase.time_limit_start).format("YYYY-MM-DD")
        : ""
    );
    setEndDate(
      phase?.time_limit_end
        ? moment(phase.time_limit_end).format("YYYY-MM-DD")
        : ""
    );
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setPhaseName("");
    setSelectedPhase(null);
    setStartDate("");
    setEndDate("");
  };

  const handleSavePhase = async () => {
    if (!isSupervisor || !phaseName.trim()) return;

    try {
      const standardizeDate = (dateString, isEndDate = false) => {
        if (!dateString) return null;
        const date = new Date(dateString);
        if (isEndDate) {
          date.setHours(23, 59, 59, 0); // Thời gian kết thúc: 23:59:59.000
        } else {
          date.setHours(0, 0, 0, 0); // Thời gian bắt đầu: 00:00:00.000
        }
        return date.toISOString();
      };

      const phaseData = {
        name_phase: phaseName.toUpperCase(),
        time_limit_start: standardizeDate(startDate, false), // isEndDate = false
        time_limit_end: standardizeDate(endDate, true), // isEndDate = true
      };

      if (dialogMode === "create") {
        const response = await apiFetch(`${API_URL}/phases`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(phaseData),
        });

        if (response.ok) {
          const savedPhase = await response.json();
          setPhases([savedPhase, ...phases]);
          filterPhases(selectedMonth);
        }
      } else {
        const response = await apiFetch(
          `${API_URL}/phases/${selectedPhase.id_phase}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(phaseData),
          }
        );

        if (response.ok) {
          setPhases(
            phases.map((phase) =>
              phase.id_phase === selectedPhase.id_phase
                ? { ...phase, ...phaseData }
                : phase
            )
          );
          filterPhases(selectedMonth);
        }
      }
      handleCloseDialog();
    } catch (error) {
      console.error("Error saving phase:", error);
    }
  };

  const handleOpenDeleteDialog = (phase) => {
    if (!isSupervisor) return;
    setPhaseToDelete(phase);
    setOpenDeleteDialog(true);
  };

  const handleDeletePhase = async () => {
    if (!isAdmin) return;

    try {
      const response = await apiFetch(
        `${API_URL}/phases/${phaseToDelete.id_phase}`,
        {
          method: "DELETE",
        }
      );

      if (response.ok) {
        setPhases(
          phases.filter((phase) => phase.id_phase !== phaseToDelete.id_phase)
        );
        filterPhases(selectedMonth);
      }
    } catch (error) {
      console.error("Error deleting phase:", error);
    }
    setOpenDeleteDialog(false);
    setPhaseToDelete(null);
  };

  const handleDepartmentSelection = (selectedIds) => {
    setSelectedInactiveDepartments(selectedIds);
  };

  const handleSaveInactiveDepartments = async () => {
    try {
      const response = await apiFetch(
        `${API_URL}/inactive-departments/${selectedPhase.id_phase}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            inactiveDepartments: selectedInactiveDepartments,
          }),
        }
      );

      if (response.ok) {
        setOpenDepartmentDialog(false);
      }
    } catch (error) {
      console.error("Error saving inactive departments:", error);
    }
  };

  const handleViewDetails = (phaseId) => {
    navigate(`/scoring-phases/${phaseId}`, { state: { user } });
  };

  const formatDate = (dateString) => {
    if (!dateString) return "";
    return moment(dateString).format("DD/MM/YYYY");
  };

  // Move fetchInactiveDepartments inside component
  const fetchInactiveDepartments = async (phaseId) => {
    try {
      const response = await axios.get(
        `${API_URL}/inactive-departments/${phaseId}`
      );
      if (response.data) {
        setSelectedInactiveDepartments(
          response.data
            .filter((d) => d.is_inactive === 1)
            .map((d) => d.id_department)
        );
      }
    } catch (error) {
      console.error("Error fetching inactive departments:", error);
    }
  };

  // Thêm useEffect để fetch available dates
  useEffect(() => {
    const fetchAvailableDates = async () => {
      try {
        const response = await axios.get(`${API_URL}/available-dates`);
        const dates = response.data;

        // Extract unique years
        const years = [...new Set(dates.map((d) => d.year))];
        setAvailableYears(years);

        // Get months for selected year
        const monthsForYear = dates
          .filter((d) => d.year.toString() === selectedYear)
          .map((d) => d.month.toString())
          .sort((a, b) => a - b);
        setAvailableMonths(monthsForYear);
      } catch (error) {
        console.error("Error fetching available dates:", error);
      }
    };

    fetchAvailableDates();
  }, [selectedYear]);

  // Sửa lại phần filter phases
  useEffect(() => {
    if (phases.length > 0) {
      let filtered = [...phases];

      // Luôn filter theo năm và tháng hiện tại khi khởi tạo
      filtered = filtered.filter((phase) => {
        const phaseYear = moment(phase.date_recorded).format("YYYY");
        const phaseMonth = moment(phase.date_recorded).format("M");

        const yearMatch = selectedYear === "all" || phaseYear === selectedYear;
        const monthMatch =
          selectedMonth === "all" || phaseMonth === selectedMonth;

        return yearMatch && monthMatch;
      });

      setFilteredPhases(filtered);
    }
  }, [phases, selectedMonth, selectedYear]);

  // Thêm useEffect để tự động chọn tháng khi component mount
  useEffect(() => {
    const currentMonth = moment().format("M");
    const currentYear = moment().format("YYYY");

    setSelectedMonth(currentMonth);
    setSelectedYear(currentYear);
  }, []); // Chỉ chạy 1 lần khi component mount

  // Thêm hàm handleClearFilters
  const handleClearFilters = () => {
    setSelectedMonth(moment().format("M"));
    setSelectedYear(moment().format("YYYY"));
  };

  const openDepartments = (phase) => {
    setSelectedPhase(phase);
    fetchDepartments(phase.id_phase);
    fetchInactiveDepartments(phase.id_phase);
    setOpenDepartmentDialog(true);
  };

  const isEndBeforeStart = Boolean(
    endDate && startDate && new Date(endDate) < new Date(startDate)
  );

  const formatTimeLimit = (phase) =>
    phase.time_limit_start && phase.time_limit_end
      ? `${formatDate(phase.time_limit_start)} - ${formatDate(
          phase.time_limit_end
        )}`
      : "";

  const renderActions = (phase) => (
    <Space size="small" wrap>
      <Button
        type="primary"
        icon={<EyeOutlined />}
        onClick={() => handleViewDetails(phase.id_phase)}
      >
        Xem chi tiết
      </Button>
      {isSupervisor && (
        <>
          <Button
            icon={<ApartmentOutlined />}
            onClick={() => openDepartments(phase)}
          >
            {isMobile ? "Bộ phận không HĐ" : "Bộ phận không hoạt động"}
          </Button>
          <Tooltip title="Chỉnh sửa">
            <Button
              icon={<EditOutlined />}
              aria-label="Chỉnh sửa"
              onClick={() => handleOpenDialog("edit", phase)}
            />
          </Tooltip>
          {isAdmin && (
            <Tooltip title="Xóa">
              <Button
                danger
                icon={<DeleteOutlined />}
                aria-label="Xóa"
                onClick={() => handleOpenDeleteDialog(phase)}
              />
            </Tooltip>
          )}
        </>
      )}
    </Space>
  );

  const columns = [
    {
      title: "Tên đợt",
      dataIndex: "name_phase",
      render: (name) => <span className="tw-font-semibold">{name}</span>,
    },
    {
      title: "Ngày tạo",
      dataIndex: "date_recorded",
      width: 130,
      render: formatDate,
    },
    {
      title: "Thời hạn khắc phục",
      key: "time_limit",
      width: 220,
      render: (_, phase) => formatTimeLimit(phase),
    },
    {
      title: "Thao tác",
      key: "actions",
      width: isSupervisor ? 500 : 170,
      render: (_, phase) => renderActions(phase),
    },
  ];

  const emptyText = (
    <Empty description="Không có đợt chấm điểm nào trong tháng này" />
  );

  // JSX
  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-mb-4">
        <h2 className="tw-text-xl tw-font-bold tw-m-0">
          {isSupervisor ? "Quản lý đợt chấm điểm" : "Đợt chấm điểm"}
        </h2>
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <Select
            aria-label="Năm"
            className="tw-w-[120px]"
            value={selectedYear}
            onChange={setSelectedYear}
            options={[
              { value: "all", label: "Tất cả năm" },
              ...availableYears.map((year) => ({
                value: year.toString(),
                label: `Năm ${year}`,
              })),
            ]}
          />
          <Select
            aria-label="Tháng"
            className="tw-w-[130px]"
            value={selectedMonth}
            onChange={setSelectedMonth}
            options={[
              { value: "all", label: "Tất cả tháng" },
              ...availableMonths.map((month) => ({
                value: month,
                label: `Tháng ${month}`,
              })),
            ]}
          />
          <Button icon={<ClearOutlined />} onClick={handleClearFilters}>
            Xóa bộ lọc
          </Button>
          {isSupervisor && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => handleOpenDialog("create")}
            >
              Tạo đợt chấm điểm mới
            </Button>
          )}
        </div>
      </div>

      {/* Phases List */}
      {isMobile ? (
        <div className="tw-flex tw-flex-col tw-gap-3">
          {filteredPhases.length === 0 && <Card>{emptyText}</Card>}
          {filteredPhases.map((phase) => (
            <Card key={phase.id_phase} size="small">
              <div className="tw-font-semibold tw-text-base">
                {phase.name_phase}
              </div>
              <div className="tw-text-gray-500 tw-text-sm">
                Ngày tạo: {formatDate(phase.date_recorded)}
              </div>
              {formatTimeLimit(phase) && (
                <div className="tw-text-gray-500 tw-text-sm">
                  Thời hạn khắc phục: {formatTimeLimit(phase)}
                </div>
              )}
              <div className="tw-mt-3">{renderActions(phase)}</div>
            </Card>
          ))}
        </div>
      ) : (
        <Table
          rowKey="id_phase"
          columns={columns}
          dataSource={filteredPhases}
          scroll={{ x: isSupervisor ? 1060 : 720 }}
          pagination={{
            pageSize: 20,
            showSizeChanger: false,
            hideOnSinglePage: true,
          }}
          locale={{ emptyText }}
        />
      )}

      {/* Create/Edit Phase Dialog */}
      <Modal
        open={openDialog}
        onCancel={handleCloseDialog}
        onOk={handleSavePhase}
        okText={dialogMode === "create" ? "Tạo" : "Lưu"}
        cancelText="Hủy"
        okButtonProps={{ disabled: !phaseName.trim() || isEndBeforeStart }}
        width={500}
        title={
          dialogMode === "create"
            ? "Tạo đợt chấm điểm mới"
            : "Chỉnh sửa đợt chấm điểm"
        }
      >
        <div className="tw-flex tw-flex-col tw-gap-4 tw-py-2">
          <div>
            <label htmlFor="phase-name" className="tw-block tw-mb-1">
              Tên đợt chấm điểm <span className="text-danger">*</span>
            </label>
            <Input
              id="phase-name"
              autoFocus
              value={phaseName}
              onChange={handlePhaseNameChange}
              status={phaseName.trim() ? "" : "error"}
            />
            {!phaseName.trim() && (
              <div className="text-danger tw-text-sm tw-mt-1">
                Vui lòng nhập tên đợt chấm điểm
              </div>
            )}
          </div>
          <div>
            <label htmlFor="phase-start" className="tw-block tw-mb-1">
              Ngày bắt đầu khắc phục
            </label>
            <DatePicker
              id="phase-start"
              className="tw-w-full"
              format="DD/MM/YYYY"
              value={startDate ? dayjs(startDate) : null}
              onChange={(date) =>
                setStartDate(date ? date.format("YYYY-MM-DD") : "")
              }
            />
          </div>
          <div>
            <label htmlFor="phase-end" className="tw-block tw-mb-1">
              Ngày kết thúc khắc phục
            </label>
            <DatePicker
              id="phase-end"
              className="tw-w-full"
              format="DD/MM/YYYY"
              minDate={startDate ? dayjs(startDate) : undefined}
              value={endDate ? dayjs(endDate) : null}
              onChange={(date) =>
                setEndDate(date ? date.format("YYYY-MM-DD") : "")
              }
              status={isEndBeforeStart ? "error" : ""}
            />
            {isEndBeforeStart && (
              <div className="text-danger tw-text-sm tw-mt-1">
                Ngày kết thúc phải sau ngày bắt đầu
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Dialog */}
      <Modal
        open={openDeleteDialog}
        onCancel={() => setOpenDeleteDialog(false)}
        onOk={handleDeletePhase}
        okText="Xóa"
        cancelText="Hủy"
        okButtonProps={{ danger: true }}
        width={420}
        title="Xác nhận xóa đợt"
      >
        <Alert
          type="error"
          showIcon
          className="tw-mb-3"
          message="Lưu ý: Hành động này không thể hoàn tác!"
        />
        <p className="tw-m-0">
          Bạn có chắc chắn muốn xóa đợt chấm điểm "{phaseToDelete?.name_phase} -{" "}
          {formatDate(phaseToDelete?.date_recorded)}" không?
        </p>
      </Modal>

      {/* Department Selection Dialog */}
      <DepartmentSelectionDialog
        open={openDepartmentDialog}
        onClose={() => {
          setOpenDepartmentDialog(false);
          // Reset selected departments when closing without saving
          fetchInactiveDepartments(selectedPhase?.id_phase);
        }}
        departments={departments}
        selectedInactiveDepartments={selectedInactiveDepartments}
        onDepartmentSelection={handleDepartmentSelection}
        onSave={handleSaveInactiveDepartments}
        selectedPhase={selectedPhase}
        formatDate={formatDate}
      />
    </>
  );
};

export default CreatePhasePage;
