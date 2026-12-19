import React, { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
import dayjs from "dayjs";
import { Button, DatePicker, Input, Table, message } from "antd";
import {
  CheckCircleFilled,
  CloseCircleFilled,
  MinusCircleOutlined,
  PlayCircleOutlined,
  SearchOutlined,
  StopOutlined,
} from "@ant-design/icons";
import API_URL from "../../data/api";

// Phân công bộ phận cho một tiêu chí (tab thứ hai của hộp thoại Quản lý)
const DepartmentAssignment = ({
  departments,
  selectedCriteria,
  onSave,
  isMobile,
}) => {
  const [departmentData, setDepartmentData] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const loadDepartmentData = async () => {
      if (departments && selectedCriteria) {
        try {
          // Fetch current department assignments for this criteria
          const response = await axios.get(
            `${API_URL}/criteria/${selectedCriteria.id_criteria}/departments`
          );
          const currentAssignments = response.data;

          // Create a map for quick lookup
          const assignmentMap = new Map(
            currentAssignments.map((assignment) => [
              assignment.id_department,
              assignment,
            ])
          );

          // Map all departments with their assignment status
          const initialData = departments.map((dept) => {
            const deptId = dept.id;
            const assignment = assignmentMap.get(deptId);
            const isActive =
              assignment &&
              (!assignment.stop_date ||
                new Date(assignment.stop_date) >= new Date());

            return {
              id: deptId,
              name: dept.name,
              workshop_name: dept.workshop_name,
              isActive: isActive,
              start_date: assignment?.start_date || "",
              stop_date: assignment?.stop_date || "",
              hasAssignment: !!assignment,
            };
          });

          setDepartmentData(initialData);
        } catch (error) {
          console.error("Error loading department assignments:", error);
          // Fallback to empty assignments
          const initialData = departments.map((dept) => ({
            id: dept.id,
            name: dept.name,
            workshop_name: dept.workshop_name,
            isActive: false,
            start_date: "",
            stop_date: "",
            hasAssignment: false,
          }));
          setDepartmentData(initialData);
        }
      }
    };

    loadDepartmentData();
  }, [departments, selectedCriteria]);

  // Filter departments based on search term
  const filteredDepartments = useMemo(() => {
    if (!searchTerm.trim()) return departmentData;

    const searchLower = searchTerm.toLowerCase();
    return departmentData.filter(
      (dept) =>
        dept.name.toLowerCase().includes(searchLower) ||
        dept.workshop_name.toLowerCase().includes(searchLower)
    );
  }, [departmentData, searchTerm]);

  // Sort departments function (same as ReportPage)
  const sortDepartments = useCallback((departments) => {
    return [...departments].sort((a, b) => {
      // Helper function to extract number from CHUYỀN
      const getChuyenInfo = (name) => {
        const match = name?.name.match(/CHUYỀN\s+(.+)/i);
        if (!match) return null;

        // Kiểm tra xem phần sau CHUYỀN có phải là số không
        const value = match[1];
        const numericValue = parseInt(value);
        return {
          isNumeric: !isNaN(numericValue),
          value: isNaN(numericValue) ? value : numericValue,
        };
      };

      const aInfo = getChuyenInfo(a);
      const bInfo = getChuyenInfo(b);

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
      return a.name?.localeCompare(b.name);
    });
  }, []);

  // Group departments by workshop
  const groupedDepartments = useMemo(() => {
    const groups = {};
    filteredDepartments.forEach((dept) => {
      if (!groups[dept.workshop_name]) {
        groups[dept.workshop_name] = [];
      }
      groups[dept.workshop_name].push(dept);
    });

    // Sort departments within each group
    Object.keys(groups).forEach((workshopName) => {
      groups[workshopName] = sortDepartments(groups[workshopName]);
    });

    return groups;
  }, [filteredDepartments, sortDepartments]);

  const handleActivate = async (deptId) => {
    if (loading) return;
    setLoading(true);

    try {
      const response = await axios.post(
        `${API_URL}/criteria-config/${selectedCriteria.id_criteria}/departments/${deptId}/activate`
      );

      // Update local state
      setDepartmentData((prev) =>
        prev.map((dept) =>
          dept.id === deptId
            ? {
                ...dept,
                isActive: true,
                hasAssignment: true,
                start_date: response.data.start_date,
                stop_date: "",
              }
            : dept
        )
      );

      // Refresh parent data
      if (onSave) await onSave();
    } catch (error) {
      console.error("Error activating department:", error);
      message.error("Lỗi khi kích hoạt bộ phận");
    } finally {
      setLoading(false);
    }
  };

  const handleDeactivate = async (deptId) => {
    if (loading) return;
    setLoading(true);

    try {
      const response = await axios.post(
        `${API_URL}/criteria-config/${selectedCriteria.id_criteria}/departments/${deptId}/deactivate`
      );

      // Update local state
      setDepartmentData((prev) =>
        prev.map((dept) =>
          dept.id === deptId
            ? {
                ...dept,
                isActive: false,
                stop_date: response.data.stop_date,
              }
            : dept
        )
      );

      // Refresh parent data
      if (onSave) await onSave();
    } catch (error) {
      console.error("Error deactivating department:", error);
      message.error("Lỗi khi vô hiệu hóa bộ phận");
    } finally {
      setLoading(false);
    }
  };

  const handleDateChange = async (deptId, field, value) => {
    if (loading) return;

    // Update local state immediately
    setDepartmentData((prev) =>
      prev.map((dept) =>
        dept.id === deptId ? { ...dept, [field]: value } : dept
      )
    );

    // Find the department to get current assignment status
    const dept = departmentData.find((d) => d.id === deptId);
    if (!dept || !dept.hasAssignment) return;

    try {
      setLoading(true);

      // Prepare dates for API call
      const currentDept = departmentData.find((d) => d.id === deptId);
      const startDate =
        field === "start_date" ? value : currentDept.start_date;
      const stopDate = field === "stop_date" ? value : currentDept.stop_date;

      // Update via existing API
      await axios.put(
        `${API_URL}/criteria-config/${selectedCriteria.id_criteria}/departments/${deptId}`,
        {
          start_date: startDate || null,
          stop_date: stopDate || null,
        }
      );

      // Update the assignment status based on new dates
      const isActive =
        startDate && (!stopDate || new Date(stopDate) >= new Date());

      setDepartmentData((prev) =>
        prev.map((dept) =>
          dept.id === deptId ? { ...dept, isActive: isActive } : dept
        )
      );

      // Refresh parent data
      if (onSave) await onSave();
    } catch (error) {
      console.error("Error updating dates:", error);
      message.error("Lỗi khi cập nhật ngày tháng");

      // Revert local changes on error
      const dept = departmentData.find((d) => d.id === deptId);
      if (dept) {
        setDepartmentData((prev) =>
          prev.map((d) =>
            d.id === deptId ? { ...d, [field]: dept[field] } : d
          )
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const formatDateForInput = (dateString) => {
    if (!dateString) return "";
    try {
      // Handle MySQL date format (YYYY-MM-DD) - return as is
      if (
        typeof dateString === "string" &&
        dateString.match(/^\d{4}-\d{2}-\d{2}$/)
      ) {
        return dateString;
      }

      // Handle MySQL datetime format - extract date part only
      if (typeof dateString === "string" && dateString.includes("T")) {
        return dateString.split("T")[0];
      }

      // Fallback for other formats
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return "";

      // Use local date to avoid timezone issues
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    } catch (error) {
      console.error("Error formatting date:", dateString, error);
      return "";
    }
  };

  const renderStatus = (dept) => {
    if (dept.isActive) {
      return (
        <CheckCircleFilled
          aria-label="Đang hoạt động"
          className="tw-text-lg tw-text-green-600"
        />
      );
    }
    if (dept.hasAssignment) {
      return (
        <CloseCircleFilled
          aria-label="Hết hiệu lực"
          className="tw-text-lg tw-text-red-500"
        />
      );
    }
    return (
      <MinusCircleOutlined
        aria-label="Chưa phân công"
        className="tw-text-lg tw-text-gray-300"
      />
    );
  };

  const renderName = (dept) => (
    <span
      className={
        dept.isActive
          ? "tw-font-semibold tw-text-green-700"
          : dept.hasAssignment
          ? "tw-font-semibold tw-text-red-600"
          : "tw-font-semibold"
      }
    >
      {dept.name}
    </span>
  );

  const renderActivate = (dept) => (
    <Button
      size="small"
      icon={<PlayCircleOutlined />}
      disabled={loading || dept.isActive}
      onClick={() => handleActivate(dept.id)}
    >
      Hoạt động
    </Button>
  );

  const renderDeactivate = (dept) => (
    <Button
      size="small"
      danger
      icon={<StopOutlined />}
      disabled={loading || !dept.hasAssignment || !dept.isActive}
      onClick={() => handleDeactivate(dept.id)}
    >
      Hết hiệu lực
    </Button>
  );

  const renderDate = (dept, field, label, placeholder, emptyText) => {
    if (!dept.hasAssignment) {
      return <span className="tw-text-gray-500">{emptyText}</span>;
    }
    const value = formatDateForInput(dept[field]);
    return (
      <DatePicker
        className="tw-w-full"
        format="DD/MM/YYYY"
        aria-label={`${label} - ${dept.name}`}
        placeholder={placeholder}
        inputReadOnly={isMobile}
        disabled={loading}
        value={value ? dayjs(value) : null}
        onChange={(date) =>
          handleDateChange(dept.id, field, date ? date.format("YYYY-MM-DD") : "")
        }
      />
    );
  };

  const renderStartDate = (dept) =>
    renderDate(dept, "start_date", "Ngày có hiệu lực", "Chọn ngày", "Chưa có");

  const renderStopDate = (dept) =>
    renderDate(dept, "stop_date", "Ngày hết hiệu lực", "Vô hạn", "Vô hạn");

  const getRowClassName = (dept) =>
    dept.isActive ? "tw-bg-green-50" : dept.hasAssignment ? "tw-bg-red-50" : "";

  const columns = [
    { title: "Bộ phận", key: "name", render: (_, dept) => renderName(dept) },
    {
      title: "Trạng thái",
      key: "status",
      width: 100,
      align: "center",
      render: (_, dept) => renderStatus(dept),
    },
    {
      title: "Hoạt động",
      key: "activate",
      width: 130,
      align: "center",
      render: (_, dept) => renderActivate(dept),
    },
    {
      title: "Ngày có hiệu lực",
      key: "start_date",
      width: 170,
      align: "center",
      render: (_, dept) => renderStartDate(dept),
    },
    {
      title: "Hết hiệu lực",
      key: "deactivate",
      width: 140,
      align: "center",
      render: (_, dept) => renderDeactivate(dept),
    },
    {
      title: "Ngày hết hiệu lực",
      key: "stop_date",
      width: 170,
      align: "center",
      render: (_, dept) => renderStopDate(dept),
    },
  ];

  return (
    <div className="tw-flex tw-h-full tw-flex-col">
      <Input
        allowClear
        className="tw-mb-3 tw-shrink-0"
        prefix={<SearchOutlined />}
        placeholder="Tìm kiếm bộ phận hoặc xưởng..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
      />

      <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto">
        {Object.entries(groupedDepartments).map(([workshopName, depts]) => (
          <div
            key={workshopName}
            className="tw-mb-4 tw-overflow-hidden tw-rounded-lg tw-border tw-border-solid tw-border-gray-200"
          >
            <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3 tw-border-0 tw-border-b tw-border-solid tw-border-gray-200 tw-bg-gray-50 tw-px-3 tw-py-2">
              <span className="tw-font-semibold">{workshopName}</span>
              <span className="tw-text-xs tw-text-gray-500">
                {depts.filter((d) => d.isActive).length}/{depts.length} bộ phận
                đang hoạt động
              </span>
            </div>

            {isMobile ? (
              depts.map((dept) => (
                <div
                  key={dept.id}
                  className={`tw-border-0 tw-border-b tw-border-solid tw-border-gray-200 tw-p-3 last:tw-border-b-0 ${getRowClassName(
                    dept
                  )}`}
                >
                  <div className="tw-mb-2 tw-flex tw-items-center tw-justify-between tw-gap-2">
                    {renderName(dept)}
                    {renderStatus(dept)}
                  </div>
                  <div className="tw-grid tw-grid-cols-2 tw-gap-2">
                    <div>
                      <div className="tw-text-xs tw-text-gray-500">
                        Ngày có hiệu lực
                      </div>
                      {renderStartDate(dept)}
                    </div>
                    <div>
                      <div className="tw-text-xs tw-text-gray-500">
                        Ngày hết hiệu lực
                      </div>
                      {renderStopDate(dept)}
                    </div>
                    <div>{renderActivate(dept)}</div>
                    <div>{renderDeactivate(dept)}</div>
                  </div>
                </div>
              ))
            ) : (
              <Table
                rowKey="id"
                size="small"
                tableLayout="fixed"
                columns={columns}
                dataSource={depts}
                pagination={false}
                scroll={{ x: 880 }}
                rowClassName={getRowClassName}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default DepartmentAssignment;
