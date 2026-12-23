// frontend/src/pages/HomePage.js
import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Card, Collapse, Select } from "antd";
import {
  BarChartOutlined,
  CalendarOutlined,
  ClearOutlined,
  ExclamationCircleOutlined,
  FileDoneOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import axios from "axios";
import API_URL from "../data/api";
import moment from "moment";
import useAppInfo from "../hooks/useAppInfo";

function HomePage() {
  const navigate = useNavigate();
  const { testMode } = useAppInfo();
  const [displayName, setDisplayName] = useState("");
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [departmentsWithoutRemediation, setDepartmentsWithoutRemediation] =
    useState([]);
  const [groupedData, setGroupedData] = useState({});
  const [selectedMonth, setSelectedMonth] = useState(moment().format("M"));
  const [selectedYear, setSelectedYear] = useState(moment().format("YYYY"));
  const [filteredData, setFilteredData] = useState({});
  const [availableMonths, setAvailableMonths] = useState([]);
  const [availableYears, setAvailableYears] = useState([]);
  const [selectedPhase, setSelectedPhase] = useState("all");
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [availablePhases, setAvailablePhases] = useState([]);
  const [availableDepartments, setAvailableDepartments] = useState([]);
  const [expandedPhases, setExpandedPhases] = useState(new Set());
  const [expandedWorkshops, setExpandedWorkshops] = useState({});

  useEffect(() => {
    const checkUserRole = async (userId) => {
      try {
        const supervisorResponse = await axios.get(
          `${API_URL}/check-supervisor/${userId}`
        );
        setIsSupervisor(supervisorResponse.data.isSupervisor);
      } catch (error) {
        console.error("Error checking user roles:", error);
      }
    };

    const fetchLatestPhaseData = async () => {
      try {
        // Fetch available dates first
        const datesResponse = await axios.get(`${API_URL}/available-dates`);
        const dates = datesResponse.data;

        // Extract unique years and months
        const years = [...new Set(dates.map((d) => d.year))];
        setAvailableYears(years);

        // Get all months for initial load
        const months = [...new Set(dates.map((d) => d.month.toString()))].sort(
          (a, b) => a - b
        );
        setAvailableMonths(months);

        // Fetch remediation data
        const storedUser = JSON.parse(localStorage.getItem("user"));
        const remediationResponse = await axios.get(
          `${API_URL}/departments-without-remediation/0?userId=${storedUser.id_user}`
        );
        setDepartmentsWithoutRemediation(remediationResponse.data);

        // Group data với id_phase
        const grouped = remediationResponse.data.reduce((acc, item) => {
          const phaseKey = `${item.name_phase}-${item.id_phase}`;
          if (!acc[phaseKey]) {
            acc[phaseKey] = {
              id_phase: item.id_phase,
              name_phase: item.name_phase,
              workshops: {},
            };
          }
          if (!acc[phaseKey].workshops[item.name_workshop]) {
            acc[phaseKey].workshops[item.name_workshop] = [];
          }
          acc[phaseKey].workshops[item.name_workshop].push(item);
          return acc;
        }, {});
        setGroupedData(grouped);
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };

    const storedUser = JSON.parse(localStorage.getItem("user"));
    if (storedUser) {
      // Use ten_nv if available, otherwise fall back to name_user
      setDisplayName(storedUser.ten_nv || storedUser.name_user);
      checkUserRole(storedUser.id_user);
      fetchLatestPhaseData();
    } else {
      // Redirect to login if no user data is present
      navigate("/login");
    }
  }, [navigate]);

  // Update months when year changes
  useEffect(() => {
    if (selectedYear !== "all") {
      axios
        .get(`${API_URL}/available-dates`)
        .then((response) => {
          const dates = response.data;
          // Lọc tháng theo năm đã chọn
          const monthsForYear = dates
            .filter((d) => d.year.toString() === selectedYear)
            .map((d) => d.month.toString())
            .sort((a, b) => a - b);
          setAvailableMonths(monthsForYear);
        })
        .catch((error) => {
          console.error("Error fetching dates:", error);
        });
    } else {
      // Nếu chọn "Tất cả" năm, hiển thị tất cả các tháng
      axios
        .get(`${API_URL}/available-dates`)
        .then((response) => {
          const dates = response.data;
          const allMonths = [
            ...new Set(dates.map((d) => d.month.toString())),
          ].sort((a, b) => a - b);
          setAvailableMonths(allMonths);
        })
        .catch((error) => {
          console.error("Error fetching dates:", error);
        });
    }
  }, [selectedYear]);

  // Filter data when month, year or search term changes
  useEffect(() => {
    let filtered = { ...groupedData };

    // Filter by year and month
    if (selectedYear !== "all" || selectedMonth !== "all") {
      filtered = Object.entries(filtered).reduce(
        (acc, [phaseKey, phaseData]) => {
          const firstWorkshop = Object.values(phaseData.workshops)[0];
          const firstItem = firstWorkshop[0];
          if (firstItem?.date_recorded) {
            const recordDate = new Date(firstItem.date_recorded);
            const phaseMonth = (recordDate.getMonth() + 1).toString();
            const phaseYear = recordDate.getFullYear().toString();

            const matchYear =
              selectedYear === "all" || phaseYear === selectedYear;
            const matchMonth =
              selectedMonth === "all" || phaseMonth === selectedMonth;

            if (matchYear && matchMonth) {
              acc[phaseKey] = phaseData;
            }
          }
          return acc;
        },
        {}
      );
    }

    // Filter by specific phase
    if (selectedPhase !== "all") {
      filtered = Object.entries(filtered).reduce(
        (acc, [phaseKey, phaseData]) => {
          if (phaseData.name_phase === selectedPhase) {
            acc[phaseKey] = phaseData;
          }
          return acc;
        },
        {}
      );
    }

    // Filter by department
    if (selectedDepartment !== "all") {
      filtered = Object.entries(filtered).reduce(
        (acc, [phaseKey, phaseData]) => {
          const filteredWorkshops = Object.entries(phaseData.workshops).reduce(
            (wacc, [workshopName, departments]) => {
              const filteredDepts = departments.filter(
                (dept) => dept.name_department === selectedDepartment
              );
              if (filteredDepts.length > 0) {
                wacc[workshopName] = filteredDepts;
              }
              return wacc;
            },
            {}
          );

          if (Object.keys(filteredWorkshops).length > 0) {
            acc[phaseKey] = {
              ...phaseData,
              workshops: filteredWorkshops,
            };
          }
          return acc;
        },
        {}
      );
    }

    setFilteredData(filtered);
  }, [
    groupedData,
    selectedMonth,
    selectedYear,
    selectedPhase,
    selectedDepartment,
  ]);

  // Thêm hàm sortDepartments (copy từ ReportPage)
  const sortDepartments = useCallback((departments) => {
    return [...departments].sort((a, b) => {
      // Helper function to extract number from CHUYỀN
      const getChuyenInfo = (name) => {
        const match = name?.match(/CHUYỀN\s+(.+)/i);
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
      return a.localeCompare(b);
    });
  }, []);

  // Sửa phần useEffect để sắp xếp departments theo workshop và theo thứ tự
  useEffect(() => {
    if (departmentsWithoutRemediation.length > 0) {
      let filteredItems = [...departmentsWithoutRemediation];

      // Lọc theo năm và tháng trước
      if (selectedYear !== "all") {
        filteredItems = filteredItems.filter(
          (item) => moment(item.date_recorded).format("YYYY") === selectedYear
        );
      }
      if (selectedMonth !== "all") {
        filteredItems = filteredItems.filter(
          (item) => moment(item.date_recorded).format("M") === selectedMonth
        );
      }

      // Lấy danh sách đợt từ dữ liệu đã lọc
      const phases = [...new Set(filteredItems.map((item) => item.name_phase))];
      setAvailablePhases(phases);

      // Lọc tiếp theo đợt nếu có
      if (selectedPhase !== "all") {
        filteredItems = filteredItems.filter(
          (item) => item.name_phase === selectedPhase
        );
      }

      // Nhóm departments theo workshop
      const departmentsByWorkshop = filteredItems.reduce((acc, item) => {
        if (!acc[item.id_workshop]) {
          acc[item.id_workshop] = new Set();
        }
        acc[item.id_workshop].add(item.name_department);
        return acc;
      }, {});

      // Sắp xếp departments trong từng workshop và gộp lại
      const sortedDepartments = Object.entries(departmentsByWorkshop)
        .sort(([idA], [idB]) => parseInt(idA) - parseInt(idB)) // Sort theo id_workshop
        .flatMap(([, departments]) => sortDepartments([...departments])); // Sort departments trong mỗi workshop

      setAvailableDepartments(sortedDepartments);
    }
  }, [
    departmentsWithoutRemediation,
    selectedYear,
    selectedMonth,
    selectedPhase,
    sortDepartments,
  ]);

  const handleDepartmentExpand = useCallback(
    (selectedDept, filteredDataInput) => {
      // Nếu chọn "Tất cả", mở tất cả các accordion
      if (selectedDept === "all") {
        const newExpandedPhases = new Set();
        const newExpandedWorkshops = {};

        Object.entries(filteredDataInput).forEach(([phaseKey, phaseData]) => {
          newExpandedPhases.add(phaseKey);
          Object.keys(phaseData.workshops).forEach((workshopName) => {
            newExpandedWorkshops[`${phaseKey}-${workshopName}`] = true;
          });
        });

        return { phases: newExpandedPhases, workshops: newExpandedWorkshops };
      }

      // Logic cho trường hợp chọn bộ phận cụ thể
      const newExpandedPhases = new Set();
      const newExpandedWorkshops = {};

      Object.entries(filteredDataInput).forEach(([phaseKey, phaseData]) => {
        Object.entries(phaseData.workshops).forEach(
          ([workshopName, departments]) => {
            const hasDepartment =
              Array.isArray(departments) &&
              departments.some((dept) => dept.name_department === selectedDept);
            if (hasDepartment) {
              newExpandedPhases.add(phaseKey);
              newExpandedWorkshops[`${phaseKey}-${workshopName}`] = true;
            }
          }
        );
      });

      return { phases: newExpandedPhases, workshops: newExpandedWorkshops };
    },
    []
  );

  useEffect(() => {
    const { phases, workshops } = handleDepartmentExpand(
      selectedDepartment,
      filteredData
    );
    setExpandedPhases(phases);
    setExpandedWorkshops(workshops);
  }, [selectedDepartment, filteredData, handleDepartmentExpand]);

  const handleClearFilters = () => {
    setSelectedMonth(moment().format("M"));
    setSelectedYear(moment().format("YYYY"));
    setSelectedPhase("all");
    setSelectedDepartment("all");
    setExpandedPhases(new Set());
    setExpandedWorkshops({});
  };

  // Reset selectedPhase và selectedDepartment khi thay đổi năm hoặc tháng
  useEffect(() => {
    setSelectedPhase("all");
    setSelectedDepartment("all");
  }, [selectedYear, selectedMonth]);

  const handlePhaseToggle = (phaseName) => {
    setExpandedPhases((prev) => {
      const newExpanded = new Set(prev);
      if (newExpanded.has(phaseName)) {
        newExpanded.delete(phaseName);
      } else {
        newExpanded.add(phaseName);
      }
      return newExpanded;
    });
  };

  const handleWorkshopToggle = (workshopKey) => {
    setExpandedWorkshops((prev) => ({
      ...prev,
      [workshopKey]: !prev[workshopKey],
    }));
  };

  const shortcuts = [
    {
      label: isSupervisor ? "Quản lý đợt chấm điểm" : "Xem đợt chấm điểm",
      path: "/create-phase",
      icon: <FileDoneOutlined />,
      color: "#1677ff",
      background: "#e6f4ff",
    },
    ...(testMode
      ? [
          {
            label: "Chấm điểm hằng ngày",
            path: "/daily-score",
            icon: <CalendarOutlined />,
            color: "#7c3aed",
            background: "#ede9fe",
          },
        ]
      : []),
    {
      label: "Báo cáo tổng hợp",
      path: "/report",
      icon: <BarChartOutlined />,
      color: "#16a34a",
      background: "#dcfce7",
    },
    ...(isSupervisor
      ? [
          {
            label: "Cấu hình tiêu chí",
            path: "/criteria-config",
            icon: <SettingOutlined />,
            color: "#d97706",
            background: "#fef3c7",
          },
        ]
      : []),
  ];

  const renderDepartments = (departments) =>
    // Nhóm các tiêu chí theo bộ phận
    [...new Set(departments.map((d) => d.name_department))]
      .sort(
        // Sort theo thứ tự đã được sắp xếp trong availableDepartments
        (a, b) =>
          availableDepartments.indexOf(a) - availableDepartments.indexOf(b)
      )
      .map((deptName) => {
        const deptCriteria = departments.filter(
          (d) => d.name_department === deptName
        );

        return (
          <div
            key={deptName}
            className="tw-py-2 tw-border-0 tw-border-b tw-border-solid tw-border-gray-200 last:tw-border-b-0"
          >
            <div className="tw-font-semibold">
              {deptName} ({deptCriteria.length}/
              {deptCriteria[0]?.total_failed_criteria_for_department || 0} tiêu
              chí chưa tải ảnh khắc phục)
            </div>
            {deptCriteria.map((criteria, idx) => (
              <div key={idx} className="tw-mt-1 tw-text-sm">
                <div className="tw-text-red-600">
                  {criteria.codename} - {criteria.name_criteria}
                </div>
                <div className="tw-text-gray-500">
                  Cập nhật:{" "}
                  {moment(criteria.date_updated).format("DD/MM/YYYY HH:mm")}
                </div>
              </div>
            ))}
          </div>
        );
      });

  const renderWorkshops = (phaseKey, workshops) => {
    const keys = Object.keys(workshops).map((name) => `${phaseKey}-${name}`);
    const activeKeys = keys.filter((key) => expandedWorkshops[key]);

    return (
      <Collapse
        size="small"
        activeKey={activeKeys}
        onChange={(nextKeys) => {
          const toggled = keys.find(
            (key) => nextKeys.includes(key) !== activeKeys.includes(key)
          );
          if (toggled) handleWorkshopToggle(toggled);
        }}
        items={Object.entries(workshops)
          .sort(([workshopA], [workshopB]) =>
            workshopA.localeCompare(workshopB)
          )
          .map(([workshop, departments]) => ({
            key: `${phaseKey}-${workshop}`,
            label: (
              <span className="tw-font-semibold">
                {workshop} ({departments.length}/
                {departments[0]?.total_failed_criteria_for_workshop || 0} tiêu
                chí chưa tải ảnh khắc phục)
              </span>
            ),
            children: renderDepartments(departments),
          }))}
      />
    );
  };

  const phaseItems = Object.entries(filteredData)
    .sort(([, dataA], [, dataB]) => {
      const dateA = Object.values(dataA.workshops)[0][0].date_recorded;
      const dateB = Object.values(dataB.workshops)[0][0].date_recorded;
      return new Date(dateB) - new Date(dateA);
    })
    .map(([phaseKey, phaseData]) => {
      const workshops = Object.values(phaseData.workshops);
      const totalCriteria = workshops.reduce((sum, d) => sum + d.length, 0);
      const totalFailedCriteria =
        workshops[0]?.[0]?.total_failed_criteria_for_phase || 0;

      return {
        key: phaseKey,
        label: (
          <span className="tw-font-semibold tw-text-[#0958d9]">
            {phaseData.name_phase} ({totalCriteria}/{totalFailedCriteria} tiêu
            chí chưa tải ảnh khắc phục)
          </span>
        ),
        children: renderWorkshops(phaseKey, phaseData.workshops),
      };
    });

  return (
    <>
      <h2 className="tw-text-xl tw-font-bold tw-m-0 tw-mb-4">
        Xin chào {displayName}
      </h2>

      <div className="tw-grid tw-grid-cols-1 sm:tw-grid-cols-2 xl:tw-grid-cols-4 tw-gap-3 tw-mb-6">
        {shortcuts.map((item) => (
          <button
            key={item.path}
            type="button"
            onClick={() => navigate(item.path)}
            className="tw-flex tw-items-center tw-gap-3 tw-p-4 tw-text-left tw-bg-white tw-rounded-lg tw-border tw-border-solid tw-border-gray-200 hover:tw-border-[#1677ff] tw-transition-colors"
          >
            <span
              className="tw-w-10 tw-h-10 tw-shrink-0 tw-rounded-[10px] tw-flex tw-items-center tw-justify-center tw-text-[19px]"
              style={{ color: item.color, background: item.background }}
            >
              {item.icon}
            </span>
            <span className="tw-font-medium">{item.label}</span>
          </button>
        ))}
      </div>

      {Object.keys(groupedData).length > 0 && (
        <Card
          styles={{ header: { paddingBlock: 12 } }}
          title={
            <span className="tw-text-red-600 tw-whitespace-normal">
              <ExclamationCircleOutlined className="tw-mr-2" />
              Danh sách bộ phận chưa tải ảnh khắc phục
            </span>
          }
        >
          <div className="tw-grid tw-grid-cols-2 md:tw-flex md:tw-flex-wrap tw-gap-2 tw-mb-4">
            <Select
              aria-label="Năm"
              className="md:tw-w-[130px]"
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
              className="md:tw-w-[140px]"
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
            <Select
              aria-label="Đợt chấm điểm"
              className="md:tw-w-[220px]"
              value={selectedPhase}
              onChange={setSelectedPhase}
              options={[
                { value: "all", label: "Tất cả đợt" },
                ...availablePhases.map((phase) => ({
                  value: phase,
                  label: phase,
                })),
              ]}
            />
            <Select
              aria-label="Bộ phận"
              className="md:tw-w-[240px]"
              showSearch
              optionFilterProp="label"
              value={selectedDepartment}
              onChange={setSelectedDepartment}
              options={[
                { value: "all", label: "Tất cả bộ phận" },
                ...availableDepartments.map((dept) => ({
                  value: dept,
                  label: dept,
                })),
              ]}
            />
            <Button icon={<ClearOutlined />} onClick={handleClearFilters}>
              Xóa bộ lọc
            </Button>
          </div>

          {phaseItems.length > 0 && (
            <Collapse
              activeKey={[...expandedPhases]}
              onChange={(nextKeys) => {
                const toggled = phaseItems.find(
                  ({ key }) => nextKeys.includes(key) !== expandedPhases.has(key)
                );
                if (toggled) handlePhaseToggle(toggled.key);
              }}
              items={phaseItems}
            />
          )}
        </Card>
      )}
    </>
  );
}

export default HomePage;
