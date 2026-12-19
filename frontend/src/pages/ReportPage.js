// frontend/src/pages/ReportPage.js
import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";
import API_URL from "../data/api";
import { Alert, Button, Card, Empty, Segmented, Select, Spin } from "antd";
import {
  FileExcelOutlined,
  FilePdfOutlined,
  StarFilled,
} from "@ant-design/icons";
import ScorePercentageChart from "../components/ScorePercentageChart";
import KnockoutStatsChart from "../components/KnockoutStatsChart";
import WorkshopStatisticsChart from "../components/WorkshopStatisticsChart";
import TopErrorsChart from "../components/TopErrorsChart";
import CompareMonthsChart from "../components/CompareMonthsChart";
import ViolationImages from "../components/ViolationImages";
import NavigationBubble from "../components/NavigationBubble";
import ExcelExportService from "../components/ExportToExcel";
import ExportToPDF from "../components/ExportToPDF";
import logoVLH from "../assets/logo_vlh.jpg";
import logoSIGP from "../assets/logo_sigp.jpg";
import PhaseSelectionBubble from "../components/PhaseSelectionBubble";
import YearlyExcelExportService from "../components/ExportToExcelYearly";
import "./ReportPage.css";

const ERROR_CATEGORIES = [
  "An toàn lao động",
  "CT-PAT",
  "LEAN",
  "Phòng ngừa kim loại",
  "QMS",
  "Trật tự nội vụ",
];

const COMPANY_OPTIONS = [
  { value: "VLH", logo: logoVLH },
  { value: "SIGP", logo: logoSIGP },
].map(({ value, logo }) => ({
  value,
  label: (
    <span className="tw-inline-flex tw-items-center tw-gap-2">
      <img src={logo} alt="" className="tw-w-5 tw-h-5 tw-object-contain" />
      {value}
    </span>
  ),
}));

// Tháng đạt khi điểm trung bình >= 80 và có đủ số đợt xanh
const isMonthPassed = (totalActivePhases, greenPhaseCount, average) => {
  // Nếu chỉ có 1 đợt
  if (totalActivePhases === 1) return true;
  // 2 đợt cần 1 đợt xanh, 3 đợt cần 2, từ 4 đợt trở lên cần 3
  const requiredGreenPhases = Math.min(totalActivePhases - 1, 3);
  return greenPhaseCount >= requiredGreenPhases && average >= 80;
};

const ScoreCell = ({ score, passed }) => (
  <td className={passed ? "pass-cell" : "fail-cell"}>
    <StarFilled
      className="tw-mr-1"
      style={{ color: passed ? "#009900" : "#FF0000" }}
    />
    {`${score}%`}
  </td>
);

export default function MonthlyReportPage() {
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  const tableRef = useRef(null);
  const errorTableRef = useRef(null);
  const scoreChartRef = useRef(null);
  const knockoutChartRef = useRef(null);
  const workshopStatsRef = useRef(null);
  const imagesRef = useRef(null);
  const topErrorsRef = useRef(null);
  const compareMonthsRef = useRef(null);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [showOnlySIGP, setShowOnlySIGP] = useState(false);
  const [selectedPhaseOption, setSelectedPhaseOption] = useState("month");
  const [isPhaseChanging, setIsPhaseChanging] = useState(false);
  const [previousMonthData, setPreviousMonthData] = useState(null);

  // Lấy tham số tháng và năm từ URL
  const { month: urlMonth, year: urlYear } = useParams();

  // Lấy ngày hiện tại
  const currentDate = new Date();
  const currentMonth = (currentDate.getMonth() + 1).toString();
  const currentYear = currentDate.getFullYear().toString();

  // Khởi tạo state với tháng từ URL hoặc tháng hiện tại
  const [selectedMonth, setSelectedMonth] = useState(urlMonth || currentMonth);
  const year = urlYear || currentYear;

  // Array of months for the dropdown
  const months = [
    { value: "1", label: "Tháng 1" },
    { value: "2", label: "Tháng 2" },
    { value: "3", label: "Tháng 3" },
    { value: "4", label: "Tháng 4" },
    { value: "5", label: "Tháng 5" },
    { value: "6", label: "Tháng 6" },
    { value: "7", label: "Tháng 7" },
    { value: "8", label: "Tháng 8" },
    { value: "9", label: "Tháng 9" },
    { value: "10", label: "Tháng 10" },
    { value: "11", label: "Tháng 11" },
    { value: "12", label: "Tháng 12" },
  ];

  const handleCompanyChange = (company) => {
    setShowOnlySIGP(company === "SIGP");
  };

  // Memoize filtered workshops
  const filteredWorkshops = useMemo(() => {
    if (!reportData?.workshops) return [];
    return showOnlySIGP
      ? reportData.workshops.filter((w) => w.workshopName === "SIGP")
      : reportData.workshops.filter((w) => w.workshopName !== "SIGP");
  }, [reportData, showOnlySIGP]);

  useEffect(() => {
    if (!urlMonth) {
      navigate(`/report/${currentMonth}/${currentYear}`);
    }
  }, [urlMonth, currentMonth, currentYear, navigate]);

  const sortDepartments = useCallback((departments) => {
    return [...departments].sort((a, b) => {
      // Helper function to extract number from CHUYỀN
      const getChuyenInfo = (name) => {
        const match = name?.name_department.match(/CHUYỀN\s+(.+)/i);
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
      return a.name_department?.localeCompare(b.name_department);
    });
  }, []);

  const sortReportData = useCallback(
    (reportData) => {
      if (!reportData || !reportData.workshops) return reportData;

      const sortedData = {
        ...reportData,
        workshops: reportData.workshops.map((workshop) => ({
          ...workshop,
          departments: sortDepartments(workshop.departments),
        })),
      };

      return sortedData;
    },
    [sortDepartments],
  );

  useEffect(() => {
    const fetchReportData = async () => {
      setLoading(true);
      try {
        const reportResponse = await axios.get(
          `${API_URL}/monthly-report/${selectedMonth}/${year}`,
        );

        // Nếu không có phases hoặc workshops, set reportData là null
        if (
          !reportResponse.data.phases?.length ||
          !reportResponse.data.workshops?.length
        ) {
          setReportData(null);
          setError(null);
          setLoading(false);
          return;
        }

        // Fetch inactive departments data for each phase
        const inactiveDepartmentsPromises = reportResponse.data.phases.map(
          (phase) =>
            axios.get(`${API_URL}/inactive-departments/${phase.id_phase}`),
        );
        const inactiveDepartmentsResponses = await Promise.all(
          inactiveDepartmentsPromises,
        );

        // Create map of inactive departments for each phase
        const inactiveDepartmentsMap = {};
        inactiveDepartmentsResponses.forEach((response, index) => {
          const phaseId = reportResponse.data.phases[index].id_phase;
          inactiveDepartmentsMap[phaseId] = response.data.reduce(
            (acc, dept) => {
              acc[dept.id_department] = dept.is_inactive;
              return acc;
            },
            {},
          );
        });

        // Add inactive info to report data
        const enrichedData = {
          ...reportResponse.data,
          inactiveDepartments: inactiveDepartmentsMap,
        };

        const sortedData = sortReportData(enrichedData);
        setReportData(sortedData);
        setError(null);
      } catch (error) {
        console.error("Error fetching report data:", error);
        setError("Lỗi tải dữ liệu báo cáo");
      } finally {
        setLoading(false);
      }
    };

    fetchReportData();
  }, [selectedMonth, year, sortReportData]);

  const calculateWorkshopAverage = (departments, phaseIndex) => {
    const activeDepartments = departments.filter((dept) => {
      return !reportData.phases[phaseIndex]?.inactiveDepartments?.includes(
        dept.id_department,
      );
    });

    if (activeDepartments.length === 0) return "NaN";

    const sum = activeDepartments.reduce((acc, dept) => {
      return acc + (dept.phases[phaseIndex]?.scorePercentage || 0);
    }, 0);

    return Math.round(sum / activeDepartments.length);
  };

  const calculateDepartmentAverage = (dept) => {
    // Kiểm tra xem có phải tất cả các phase đều không hoạt động không
    const allPhasesInactive = dept.phases.every((phase, index) => {
      return reportData.phases[index]?.inactiveDepartments?.includes(
        dept.id_department,
      );
    });

    if (allPhasesInactive) {
      return "";
    }

    const activePhases = dept.phases.filter((phase, index) => {
      return !reportData.phases[index]?.inactiveDepartments?.includes(
        dept.id_department,
      );
    });

    if (activePhases.length === 0) return null;

    const sum = activePhases.reduce((acc, phase) => {
      return acc + (phase.scorePercentage || 0);
    }, 0);

    return Math.round(sum / activePhases.length);
  };

  const calculateWorkshopTotalAverage = (workshop) => {
    const departmentAverages = workshop.departments
      .map(calculateDepartmentAverage)
      .filter((avg) => avg !== "" && avg !== null);

    if (departmentAverages.length === 0) return "NaN";

    const sum = departmentAverages.reduce((acc, avg) => acc + avg, 0);
    return Math.round(sum / departmentAverages.length);
  };

  const calculateOverallAverage = () => {
    if (!reportData || !reportData.workshops) return "NaN";

    // Lấy tất cả các bộ phận từ các xưởng được lọc
    const allDepartments = filteredWorkshops.flatMap(
      (workshop) => workshop.departments,
    );

    // Tính trung bình cho từng bộ phận
    const departmentAverages = allDepartments
      .map(calculateDepartmentAverage)
      .filter((avg) => avg !== "" && avg !== null); // Loại bỏ các giá trị không hợp lệ

    if (departmentAverages.length === 0) return "NaN";

    // Tính trung bình cộng của tất cả các bộ phận
    const sum = departmentAverages.reduce((acc, avg) => acc + avg, 0);
    return Math.round(sum / departmentAverages.length);
  };

  const handleMonthChange = (newMonth) => {
    setSelectedMonth(newMonth);
    // Reset phase selection to "month" when changing month
    setSelectedPhaseOption("month");
    navigate(`/report/${newMonth}/${year}`);
  };

  // Also add reset when changing year
  const handleYearChange = (newYear) => {
    // Reset phase selection to "month" when changing year
    setSelectedPhaseOption("month");
    navigate(`/report/${selectedMonth}/${newYear}`);
  };

  const handlePhaseOptionChange = async (option) => {
    setIsPhaseChanging(true); // Bắt đầu loading
    setSelectedPhaseOption(option);
    // Thêm timeout nhỏ để đảm bảo UI được cập nhật
    await new Promise((resolve) => setTimeout(resolve, 500));
    setIsPhaseChanging(false); // Kết thúc loading
  };

  // Thêm state cho năm
  const [availableYears, setAvailableYears] = useState([]);

  // Thêm useEffect để fetch available years
  useEffect(() => {
    const fetchAvailableDates = async () => {
      try {
        const response = await axios.get(`${API_URL}/available-dates`);
        const dates = response.data;
        const years = [...new Set(dates.map((d) => d.year))].sort(
          (a, b) => b - a,
        );
        setAvailableYears(years);
      } catch (error) {
        console.error("Error fetching available dates:", error);
      }
    };

    fetchAvailableDates();
  }, []);

  // Thêm state cho xuất báo cáo năm
  const [isExportingYearlyExcel, setIsExportingYearlyExcel] = useState(false);

  // Thêm hàm xuất báo cáo năm
  const exportToYearlyExcel = async () => {
    setIsExportingYearlyExcel(true);
    try {
      const yearlyExcelService = new YearlyExcelExportService(
        year,
        showOnlySIGP,
      );
      await yearlyExcelService.exportToExcel();
    } catch (error) {
      console.error("Error exporting yearly Excel:", error);
    } finally {
      setIsExportingYearlyExcel(false);
    }
  };

  // Thêm state để lưu error counts
  const [errorCountsData, setErrorCountsData] = useState({});

  // Sửa lại hàm calculateErrorCounts để cache kết quả
  const calculateErrorCounts = useCallback(
    async (department, phase) => {
      const cacheKey = `${phase.id_phase}-${department.id_department}`;

      if (errorCountsData[cacheKey]) {
        return errorCountsData[cacheKey];
      }

      try {
        const response = await axios.get(
          `${API_URL}/error-counts/${phase.id_phase}/${department.id_department}`,
        );
        const data = response.data;
        setErrorCountsData((prev) => ({
          ...prev,
          [cacheKey]: data,
        }));
        return data;
      } catch (error) {
        console.error("Error fetching error counts:", error);
        return {};
      }
    },
    [errorCountsData],
  );

  useEffect(() => {
    const fetchAllErrorCounts = async () => {
      try {
        const promises = [];
        filteredWorkshops.forEach((workshop) => {
          workshop.departments.forEach((dept) => {
            reportData.phases.forEach((phase) => {
              promises.push(calculateErrorCounts(dept, phase));
            });
          });
        });
        await Promise.all(promises);
      } catch (error) {
        console.error("Error fetching all error counts:", error);
      }
    };

    if (reportData && filteredWorkshops) {
      fetchAllErrorCounts();
    }
  }, [reportData, filteredWorkshops, calculateErrorCounts]);

  // Add function to fetch previous month data
  const fetchPreviousMonthData = useCallback(async () => {
    try {
      // Calculate previous month and year
      let prevMonth = parseInt(selectedMonth) - 1;
      let prevYear = parseInt(year);
      if (prevMonth === 0) {
        prevMonth = 12;
        prevYear--;
      }

      const reportResponse = await axios.get(
        `${API_URL}/monthly-report/${prevMonth}/${prevYear}`,
      );

      if (
        !reportResponse.data.phases?.length ||
        !reportResponse.data.workshops?.length
      ) {
        setPreviousMonthData(null);
        return;
      }

      // Fetch inactive departments data for each phase
      const inactiveDepartmentsPromises = reportResponse.data.phases.map(
        (phase) =>
          axios.get(`${API_URL}/inactive-departments/${phase.id_phase}`),
      );
      const inactiveDepartmentsResponses = await Promise.all(
        inactiveDepartmentsPromises,
      );

      // Create map of inactive departments for each phase
      const inactiveDepartmentsMap = {};
      inactiveDepartmentsResponses.forEach((response, index) => {
        const phaseId = reportResponse.data.phases[index].id_phase;
        inactiveDepartmentsMap[phaseId] = response.data.reduce((acc, dept) => {
          acc[dept.id_department] = dept.is_inactive;
          return acc;
        }, {});
      });

      // Add inactive info to report data
      const enrichedData = {
        ...reportResponse.data,
        inactiveDepartments: inactiveDepartmentsMap,
      };

      const sortedData = sortReportData(enrichedData);
      setPreviousMonthData(sortedData);
    } catch (error) {
      console.error("Error fetching previous month data:", error);
      setPreviousMonthData(null);
    }
  }, [selectedMonth, year, sortReportData]);

  // Add useEffect to fetch previous month data when current month data changes
  useEffect(() => {
    if (reportData) {
      fetchPreviousMonthData();
    }
  }, [reportData, fetchPreviousMonthData]);

  const isExporting =
    isExportingExcel || isExportingPdf || isExportingYearlyExcel;

  // Ô chọn tháng và năm, dùng cả khi có và không có dữ liệu
  const periodSelects = (
    <div className="tw-flex tw-gap-2 tw-w-full tw-text-left sm:tw-w-auto">
      <Select
        className="tw-flex-1 sm:tw-flex-none sm:tw-w-32"
        aria-label="Chọn tháng"
        value={selectedMonth}
        onChange={handleMonthChange}
        options={months.map((month) => ({
          ...month,
          style:
            month.value === currentMonth && year === currentYear
              ? { fontWeight: "bold" }
              : undefined,
        }))}
      />
      <Select
        className="tw-flex-1 sm:tw-flex-none sm:tw-w-32"
        aria-label="Chọn năm"
        value={year}
        onChange={handleYearChange}
        labelRender={({ value }) => `Năm ${value}`}
        options={availableYears.map((y) => ({
          value: y.toString(),
          label: `Năm ${y}`,
          style:
            y.toString() === currentYear ? { fontWeight: "bold" } : undefined,
        }))}
      />
    </div>
  );

  if (loading) {
    return (
      <div className="tw-flex tw-items-center tw-justify-center tw-min-h-[calc(100vh-104px)]">
        <Spin size="large" />
      </div>
    );
  }

  if (error) {
    return <Alert type="error" showIcon message={error} />;
  }

  if (!reportData || !reportData.workshops || !reportData.phases?.length) {
    return (
      <>
        {/* Header */}
        <div className="tw-flex tw-flex-col tw-items-center tw-gap-2 tw-mb-4 tw-text-center">
          <h2 className="tw-text-xl tw-font-bold tw-m-0">
            BAN KIỂM SOÁT NỘI BỘ
          </h2>
          <h2 className="tw-text-xl tw-font-bold tw-m-0">
            BẢNG TỔNG HỢP ĐIỂM KSNB CỦA CÁC BỘ PHẬN
          </h2>
          {periodSelects}
        </div>

        {/* Message khi không có dữ liệu */}
        <Card>
          <Empty
            description={`Không có dữ liệu cho tháng ${selectedMonth} năm ${year}`}
          />
        </Card>
      </>
    );
  }

  const exportToExcel = async () => {
    setIsExportingExcel(true);
    const calculations = {
      calculateWorkshopAverage,
      calculateDepartmentAverage,
      calculateWorkshopTotalAverage,
      calculateOverallAverage,
    };

    const exportData = {
      ...reportData,
      workshops: showOnlySIGP
        ? reportData.workshops.filter((w) => w.workshopName === "SIGP")
        : reportData.workshops.filter((w) => w.workshopName !== "SIGP"),
    };

    try {
      const excelService = new ExcelExportService(exportData, calculations);
      await excelService.exportToExcel(selectedMonth, year);
    } catch (error) {
      console.error("Error exporting Excel:", error);
    } finally {
      setIsExportingExcel(false);
    }
  };

  const exportToPdf = async () => {
    setIsExportingPdf(true);
    const refs = {
      scoreChartRef,
      knockoutChartRef,
      workshopStatsRef,
      imagesRef,
      topErrorsRef,
      compareMonthsRef,
    };

    try {
      const pdfExporter = new ExportToPDF(
        selectedMonth,
        year,
        selectedPhaseOption,
        reportData,
      );
      await pdfExporter.generatePdf(refs);
    } catch (error) {
      console.error("Error exporting PDF:", error);
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <>
      {isPhaseChanging && (
        <div className="tw-fixed tw-inset-0 tw-z-[9999] tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-3 tw-bg-white/80">
          <Spin size="large" />
          <span className="tw-font-semibold tw-text-[#1677ff]">
            Đang tải dữ liệu...
          </span>
        </div>
      )}

      {/* Header */}
      <div className="tw-flex tw-flex-col tw-items-center tw-gap-2 tw-mb-4 tw-text-center">
        <h2 className="tw-text-xl tw-font-bold tw-m-0">BAN KIỂM SOÁT NỘI BỘ</h2>
        <h2 ref={tableRef} className="tw-text-xl tw-font-bold tw-m-0">
          BẢNG TỔNG HỢP ĐIỂM KSNB CỦA CÁC BỘ PHẬN
        </h2>

        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-2 tw-w-full">
          {periodSelects}

          {/* Buttons */}
          <Button
            icon={<FileExcelOutlined />}
            onClick={exportToExcel}
            loading={isExportingExcel}
            disabled={isExporting}
          >
            {isExportingExcel ? "Đang xuất Excel..." : "Xuất Excel tháng"}
          </Button>
          <Button
            icon={<FileExcelOutlined />}
            onClick={exportToYearlyExcel}
            loading={isExportingYearlyExcel}
            disabled={isExporting}
          >
            {isExportingYearlyExcel ? "Đang xuất Excel..." : "Xuất Excel năm"}
          </Button>
          <Button
            icon={<FilePdfOutlined />}
            onClick={exportToPdf}
            loading={isExportingPdf}
            disabled={isExporting}
          >
            {isExportingPdf ? "Đang xuất PDF..." : "Xuất PDF"}
          </Button>

          <Segmented
            className="!tw-bg-gray-200"
            aria-label="Chọn công ty"
            value={showOnlySIGP ? "SIGP" : "VLH"}
            onChange={handleCompanyChange}
            options={COMPANY_OPTIONS}
          />
        </div>
      </div>

      {/* Report Table */}
      <div className="report-table">
        <table>
          <thead>
            <tr>
              <th rowSpan={2} className="col-stt">
                STT
              </th>
              <th rowSpan={2} className="col-name">
                Tên bộ phận
              </th>
              <th rowSpan={2} className="col-max">
                Điểm tối đa
              </th>
              {reportData.phases.map((phase) => (
                <th key={phase.id_phase} colSpan={3} className="phase-header">
                  {phase.name_phase}
                </th>
              ))}
              <th rowSpan={2} className="summary-header">
                Tổng điểm đạt (%)
              </th>
            </tr>
            <tr>
              {reportData.phases.map((phase) => (
                <React.Fragment key={`headers-${phase.id_phase}`}>
                  <th className="phase-header">Tổng điểm trừ</th>
                  <th className="phase-header">% Điểm đạt</th>
                  <th className="phase-header">Hạng mục Điểm liệt</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredWorkshops.map((workshop, wIndex) => {
              // Tính STT bắt đầu cho workshop hiện tại
              const startIndex = filteredWorkshops
                .slice(0, wIndex)
                .reduce((sum, w) => sum + w.departments.length, 0);

              return (
                <React.Fragment key={wIndex}>
                  {/* Workshop header row with average scores */}
                  <tr className="workshop-row">
                    <td colSpan={2} className="col-group">
                      {workshop.workshopName}
                    </td>
                    {/* Ô trống để giữ alignment*/}
                    <td className="col-max" />
                    {reportData.phases.map((phase, phaseIndex) => (
                      <React.Fragment key={`avg-${phaseIndex}`}>
                        {/* Empty cell for total points deducted */}
                        <td />
                        <td>
                          {calculateWorkshopAverage(
                            workshop.departments,
                            phaseIndex,
                          )}
                          %
                        </td>
                        {/* Empty cell for knockout types */}
                        <td />
                      </React.Fragment>
                    ))}
                    <td>{calculateWorkshopTotalAverage(workshop)}%</td>
                  </tr>

                  {/* Department rows */}
                  {workshop.departments.map((dept, dIndex) => {
                    const isPhaseInactive = (index) =>
                      reportData.phases[index]?.inactiveDepartments?.includes(
                        dept.id_department,
                      );

                    // Chỉ đếm các đợt đang hoạt động và đạt điều kiện màu xanh
                    const greenPhaseCount = dept.phases.filter(
                      (phase, index) =>
                        !isPhaseInactive(index) &&
                        !phase.has_red_star &&
                        phase.scorePercentage >= 80,
                    ).length;
                    const totalActivePhases = dept.phases.filter(
                      (phase, index) => !isPhaseInactive(index),
                    ).length;
                    const average = calculateDepartmentAverage(dept);

                    return (
                      <tr key={`${wIndex}-${dIndex}`}>
                        <td className="col-stt">{startIndex + dIndex + 1}</td>
                        <td className="col-name">{dept.name_department}</td>
                        <td className="col-max">{dept.max_points}</td>
                        {dept.phases.map((phase, pIndex) => {
                          if (isPhaseInactive(pIndex)) {
                            return (
                              <React.Fragment key={`${dIndex}-${pIndex}`}>
                                <td className="inactive-cell" />
                                <td className="inactive-cell" />
                                <td className="inactive-cell" />
                              </React.Fragment>
                            );
                          }

                          return (
                            <React.Fragment key={`${dIndex}-${pIndex}`}>
                              <td>{phase.deductedPoints}</td>
                              <ScoreCell
                                score={phase.scorePercentage}
                                passed={
                                  !(
                                    phase.has_red_star ||
                                    phase.scorePercentage < 80
                                  )
                                }
                              />
                              <td>{phase.knockoutTypes}</td>
                            </React.Fragment>
                          );
                        })}
                        {typeof average === "number" ? (
                          <ScoreCell
                            score={average}
                            passed={isMonthPassed(
                              totalActivePhases,
                              greenPhaseCount,
                              average,
                            )}
                          />
                        ) : (
                          <td className="inactive-cell" />
                        )}
                      </tr>
                    );
                  })}
                </React.Fragment>
              );
            })}
            {/* Summary Rows */}
            <tr className="summary-row">
              <td colSpan={2} className="col-group">
                TỔNG KẾT
              </td>
              {/* Ô trống để giữ alignment*/}
              <td className="col-max" />
              {reportData.phases.map((phase, index) => (
                <React.Fragment key={`summary-${index}`}>
                  <td />
                  <td>
                    {calculateWorkshopAverage(
                      filteredWorkshops.flatMap((w) => w.departments),
                      index,
                    )}
                    %
                  </td>
                  <td />
                </React.Fragment>
              ))}
              <td>{calculateOverallAverage()}%</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Bảng số lượng lỗi */}
      <div className="tw-my-6" ref={errorTableRef}>
        <h2 className="tw-text-xl tw-font-bold tw-m-0 tw-mb-4 tw-text-center">
          BẢNG THỐNG KÊ SỐ LƯỢNG LỖI CỦA CÁC BỘ PHẬN
        </h2>

        <div className="report-table">
          <table>
            <thead>
              <tr>
                <th rowSpan={2} className="col-stt">
                  STT
                </th>
                <th rowSpan={2} className="col-name">
                  Tên bộ phận
                </th>
                {reportData.phases.map((phase) => (
                  <React.Fragment key={phase.id_phase}>
                    <th
                      colSpan={ERROR_CATEGORIES.length}
                      className="phase-header"
                    >
                      {phase.name_phase}
                    </th>
                    <th rowSpan={2} className="summary-header">
                      Tổng lỗi bộ phận
                    </th>
                  </React.Fragment>
                ))}
              </tr>
              <tr>
                {reportData.phases.map((phase) =>
                  ERROR_CATEGORIES.map((category) => (
                    <th
                      key={`${phase.id_phase}-${category}`}
                      className="phase-header"
                    >
                      {category}
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody>
              {filteredWorkshops.map((workshop, wIndex) => {
                const startIndex = filteredWorkshops
                  .slice(0, wIndex)
                  .reduce((sum, w) => sum + w.departments.length, 0);

                return (
                  <React.Fragment key={wIndex}>
                    {/* Workshop header row */}
                    <tr className="workshop-row">
                      <td colSpan={2} className="col-group">
                        {workshop.workshopName}
                      </td>
                      {/* Empty cells for workshop row */}
                      {reportData.phases.map((phase) => (
                        <React.Fragment key={phase.id_phase}>
                          {ERROR_CATEGORIES.map((category) => (
                            <td key={category} />
                          ))}
                          <td />
                        </React.Fragment>
                      ))}
                    </tr>

                    {/* Department rows */}
                    {workshop.departments.map((dept, dIndex) => (
                      <tr key={`${wIndex}-${dIndex}`}>
                        <td className="col-stt">{startIndex + dIndex + 1}</td>
                        <td className="col-name">{dept.name_department}</td>
                        {reportData.phases.map((phase) => {
                          const isInactive =
                            phase.inactiveDepartments?.includes(
                              dept.id_department,
                            );
                          const cacheKey = `${phase.id_phase}-${dept.id_department}`;
                          const counts = errorCountsData[cacheKey] || {};

                          return (
                            <React.Fragment key={phase.id_phase}>
                              {ERROR_CATEGORIES.map((category) => (
                                <td
                                  key={category}
                                  className={
                                    isInactive ? "inactive-cell" : undefined
                                  }
                                >
                                  {isInactive ? "" : counts[category] || 0}
                                </td>
                              ))}
                              <td
                                className={
                                  isInactive ? "inactive-cell" : "total-cell"
                                }
                              >
                                {isInactive
                                  ? ""
                                  : Object.values(counts).reduce(
                                      (sum, count) => sum + (count || 0),
                                      0,
                                    )}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
              {/* Summary Row for Error Counts */}
              <tr className="summary-row">
                <td colSpan={2} className="col-group">
                  TỔNG SỐ LỖI
                </td>
                {reportData.phases.map((phase) => {
                  // Calculate totals for each category in this phase
                  const totals = Object.fromEntries(
                    ERROR_CATEGORIES.map((category) => [category, 0]),
                  );

                  // Sum up all departments' errors for this phase
                  filteredWorkshops.forEach((workshop) => {
                    workshop.departments.forEach((dept) => {
                      if (
                        !phase.inactiveDepartments?.includes(dept.id_department)
                      ) {
                        const cacheKey = `${phase.id_phase}-${dept.id_department}`;
                        const counts = errorCountsData[cacheKey] || {};
                        Object.entries(counts).forEach(([key, value]) => {
                          if (totals.hasOwnProperty(key)) {
                            totals[key] += value || 0;
                          }
                        });
                      }
                    });
                  });

                  return (
                    <React.Fragment key={phase.id_phase}>
                      {ERROR_CATEGORIES.map((category) => (
                        <td key={category}>{totals[category]}</td>
                      ))}
                      <td>
                        {Object.values(totals).reduce(
                          (sum, count) => sum + count,
                          0,
                        )}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {reportData && (
        <>
          <div ref={scoreChartRef}>
            <ScorePercentageChart
              reportData={reportData}
              selectedPhaseOption={selectedPhaseOption}
              showOnlySIGP={showOnlySIGP}
            />
          </div>

          <div ref={knockoutChartRef}>
            <KnockoutStatsChart
              reportData={reportData}
              selectedPhaseOption={selectedPhaseOption}
              showOnlySIGP={showOnlySIGP}
            />
          </div>

          <div ref={workshopStatsRef}>
            <WorkshopStatisticsChart
              reportData={
                showOnlySIGP
                  ? { ...reportData, workshops: filteredWorkshops }
                  : reportData
              }
              selectedPhaseOption={selectedPhaseOption}
            />
          </div>

          <div ref={topErrorsRef}>
            <TopErrorsChart
              month={selectedMonth}
              year={year}
              reportData={reportData}
              selectedPhaseOption={selectedPhaseOption}
              showOnlySIGP={showOnlySIGP}
            />
          </div>

          <div ref={compareMonthsRef}>
            <CompareMonthsChart
              reportData={
                showOnlySIGP
                  ? { ...reportData, workshops: filteredWorkshops }
                  : reportData
              }
              selectedPhaseOption={selectedPhaseOption}
              previousMonthData={
                showOnlySIGP && previousMonthData
                  ? {
                      ...previousMonthData,
                      workshops: previousMonthData.workshops.filter(
                        (w) => w.workshopName === "SIGP",
                      ),
                    }
                  : previousMonthData
              }
            />
          </div>

          <div ref={imagesRef}>
            <ViolationImages
              reportData={
                showOnlySIGP
                  ? { ...reportData, workshops: filteredWorkshops }
                  : reportData
              }
              month={selectedMonth}
              year={year}
              selectedPhaseOption={selectedPhaseOption}
              onPhaseChange={handlePhaseOptionChange}
            />
          </div>
        </>
      )}

      <NavigationBubble
        scrollRefs={{
          tableRef,
          errorTableRef,
          scoreChartRef,
          knockoutChartRef,
          workshopStatsRef,
          imagesRef,
          topErrorsRef,
          compareMonthsRef,
        }}
      />

      <PhaseSelectionBubble
        phases={reportData.phases}
        selectedOption={selectedPhaseOption}
        onOptionChange={handlePhaseOptionChange}
      />
    </>
  );
}
