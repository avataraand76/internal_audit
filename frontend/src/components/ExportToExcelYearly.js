// frontend/src/components/ExportToExcelYearly.js
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import axios from "axios";
import API_URL from "../data/api";

const EXCEL_STYLES = {
  header: {
    font: { bold: true, size: 11 },
    alignment: { horizontal: "center", vertical: "middle", wrapText: true },
    border: {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    },
  },
  workshop: {
    fill: {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "fffff3e0" },
    },
    font: { bold: true, size: 16 },
    border: {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    },
    alignment: { horizontal: "center", vertical: "middle" },
  },
  department: {
    border: {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    },
    alignment: { horizontal: "center", vertical: "middle" },
  },
  goodScore: {
    fill: {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "ffe8f5e9" },
    },
    font: {
      color: { argb: "ff009900" },
      bold: true,
      size: 14,
    },
    border: {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    },
    alignment: { horizontal: "center", vertical: "middle" },
  },
  badScore: {
    fill: {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "ffffebee" },
    },
    font: {
      color: { argb: "ffff0000" },
      bold: true,
      size: 14,
    },
    border: {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    },
    alignment: { horizontal: "center", vertical: "middle" },
  },
};

export class YearlyExcelExportService {
  constructor(year, showOnlySIGP = false) {
    this.year = year;
    this.showOnlySIGP = showOnlySIGP;
    this.workbook = new ExcelJS.Workbook();
    this.worksheet = this.workbook.addWorksheet("Yearly Report");
  }

  columnToLetter(num) {
    let letter = "";
    while (num > 0) {
      let rem = (num - 1) % 26;
      letter = String.fromCharCode(65 + rem) + letter;
      num = Math.floor((num - 1) / 26);
    }
    return letter;
  }

  async exportToExcel() {
    try {
      const monthlyData = await this.fetchAllMonthsData();
      this.addHeaders();
      await this.addWorkshopsData(monthlyData);
      this.formatWorksheet();

      const buffer = await this.workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const reportType = this.showOnlySIGP ? "SIGP" : "VLH";
      saveAs(
        blob,
        `Bao_cao_bang_diem_KSNB_${reportType}_Nam_${this.year}.xlsx`
      );

      return true;
    } catch (error) {
      console.error("Error exporting yearly Excel:", error);
      throw error;
    }
  }

  async fetchAllMonthsData() {
    const monthlyData = {};
    const fetchPromises = [];

    for (let month = 1; month <= 12; month++) {
      fetchPromises.push(
        axios
          .get(`${API_URL}/monthly-report/${month}/${this.year}`)
          .then((response) => {
            monthlyData[month] = response.data;
          })
          .catch((error) => {
            console.error(`Error fetching data for month ${month}:`, error);
            monthlyData[month] = null;
          })
      );
    }

    await Promise.all(fetchPromises);
    return monthlyData;
  }

  addHeaders() {
    const lastColumn = this.columnToLetter(15); // A to O (15 columns: STT, Bộ phận, 12 months, %TB)

    // Title
    this.worksheet.mergeCells(`A1:${lastColumn}1`);
    this.worksheet.getCell("A1").value = "BAN KIỂM SOÁT NỘI BỘ";
    this.worksheet.getCell("A1").style = {
      ...EXCEL_STYLES.header,
      font: { bold: true, size: 16 },
    };

    // Subtitle
    this.worksheet.mergeCells(`A2:${lastColumn}2`);
    const reportType = this.showOnlySIGP ? "SIGP" : "VLH";
    this.worksheet.getCell(
      "A2"
    ).value = `BẢNG TỔNG HỢP ĐIỂM KSNB CỦA CÁC BỘ PHẬN ${reportType} - NĂM ${this.year}`;
    this.worksheet.getCell("A2").style = {
      ...EXCEL_STYLES.header,
      font: { bold: true, size: 14 },
    };

    // Add empty row
    this.worksheet.addRow([]);

    // Column headers
    const headers = ["STT", "Tên bộ phận"];
    for (let month = 1; month <= 12; month++) {
      headers.push(`Tháng ${month}`);
    }
    headers.push("%TB");

    const headerRow = this.worksheet.addRow(headers);
    headerRow.eachCell((cell, colNumber) => {
      let headerStyle = {
        ...EXCEL_STYLES.header,
        fill: {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "ff1976d3" },
        },
        font: {
          ...EXCEL_STYLES.header.font,
          color: { argb: "ffffffff" },
        },
      };

      // Apply white background for STT and Bộ phận columns
      if (colNumber <= 2) {
        headerStyle = {
          ...headerStyle,
          fill: {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "ffffffff" },
          },
          font: {
            bold: true,
            color: { argb: "ff000000" },
          },
        };
      }

      // Apply purple background for %TB column
      if (colNumber === headers.length) {
        headerStyle = {
          ...headerStyle,
          fill: {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "ffba68c8" }, // Purple color
          },
        };
      }

      cell.style = headerStyle;
    });
  }

  getUniqueWorkshops(monthlyData) {
    const workshopsMap = new Map();

    // Duyệt qua dữ liệu của từng tháng
    Object.values(monthlyData).forEach((monthData) => {
      if (!monthData || !monthData.workshops) return;

      // Lọc workshops theo SIGP nếu cần
      const filteredWorkshops = this.showOnlySIGP
        ? monthData.workshops.filter((w) => w.workshopName === "SIGP")
        : monthData.workshops.filter((w) => w.workshopName !== "SIGP");

      filteredWorkshops.forEach((workshop) => {
        if (!workshopsMap.has(workshop.workshopName)) {
          workshopsMap.set(workshop.workshopName, {
            name: workshop.workshopName,
            departments: new Map(),
          });
        }

        const workshopData = workshopsMap.get(workshop.workshopName);
        workshop.departments.forEach((dept) => {
          if (!workshopData.departments.has(dept.name_department)) {
            workshopData.departments.set(dept.name_department, {
              name: dept.name_department,
              id: dept.id_department,
            });
          }
        });
      });
    });

    // Chuyển đổi Map thành array và sắp xếp
    return Array.from(workshopsMap.values()).map((workshop) => ({
      name: workshop.name,
      departments: Array.from(workshop.departments.values()).sort((a, b) => {
        // Helper function để lấy thông tin từ tên chuyền
        const getChuyenInfo = (name) => {
          const match = name?.match(/CHUYỀN\s+(.+)/i);
          if (!match) return null;

          const value = match[1];
          const numericValue = parseInt(value);
          return {
            isNumeric: !isNaN(numericValue),
            value: isNaN(numericValue) ? value : numericValue,
          };
        };

        const aInfo = getChuyenInfo(a.name);
        const bInfo = getChuyenInfo(b.name);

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
      }),
    }));
  }

  async addWorkshopsData(monthlyData) {
    const workshops = this.getUniqueWorkshops(monthlyData);
    let stt = 1;

    for (const workshop of workshops) {
      // Add workshop row with new styling - fill all columns
      const workshopData = Array(15).fill(""); // 15 columns total
      workshopData[1] = workshop.name; // Set workshop name in second column

      const workshopRow = this.worksheet.addRow(workshopData);
      workshopRow.height = 25;
      workshopRow.eachCell((cell) => {
        cell.style = EXCEL_STYLES.workshop;
      });

      // Add department rows
      for (const dept of workshop.departments) {
        const deptData = [stt, dept.name];
        let yearlyTotal = 0;
        let validMonths = 0;
        let monthlyScores = new Array(12).fill(null);

        for (let month = 1; month <= 12; month++) {
          const monthData = monthlyData[month];
          const scoreData = this.getDepartmentScore(monthData, dept.name);
          if (scoreData !== null) {
            deptData.push(`${scoreData.score}%`);
            yearlyTotal += scoreData.score;
            validMonths++;
            monthlyScores[month - 1] = scoreData;
          } else {
            deptData.push("--");
          }
        }

        const yearlyAverage =
          validMonths > 0 ? Math.round(yearlyTotal / validMonths) : "--";
        deptData.push(yearlyAverage !== "--" ? `${yearlyAverage}%` : "--");

        const deptRow = this.worksheet.addRow(deptData);
        deptRow.height = 25;
        this.styleDepartmentRow(
          deptRow,
          deptData,
          monthlyScores,
          yearlyAverage
        );
        stt++;
      }
    }
  }

  getDepartmentScore(monthData, deptName) {
    if (!monthData || !monthData.workshops) return null;

    // Lọc workshops theo SIGP nếu cần
    const filteredWorkshops = this.showOnlySIGP
      ? monthData.workshops.filter((w) => w.workshopName === "SIGP")
      : monthData.workshops.filter((w) => w.workshopName !== "SIGP");

    for (const workshop of filteredWorkshops) {
      const dept = workshop.departments.find(
        (d) => d.name_department === deptName
      );
      if (dept) {
        const avgScore = this.calculateDepartmentAverage(
          dept,
          monthData.phases
        );
        if (avgScore === null) return null;

        // Kiểm tra điểm của từng phase trong tháng
        const activePhases = dept.phases.filter((phase, index) => {
          return !monthData.phases[index]?.inactiveDepartments?.includes(
            dept.id_department
          );
        });

        const greenPhaseCount = activePhases.filter(
          (phase) => !phase.has_red_star && phase.scorePercentage >= 80
        ).length;

        const totalActivePhases = activePhases.length;

        // Nếu không có phase nào hoạt động
        if (totalActivePhases === 0) return null;

        // Kiểm tra điều kiện màu xanh
        let isGreen = false;
        if (avgScore >= 80) {
          // Chỉ xét khi điểm trung bình >= 80
          if (totalActivePhases === 1) {
            isGreen = true;
          } else if (totalActivePhases === 2) {
            isGreen = greenPhaseCount >= 1;
          } else if (totalActivePhases === 3) {
            isGreen = greenPhaseCount >= 2;
          } else {
            isGreen = greenPhaseCount >= 3;
          }
        }

        return {
          score: avgScore,
          isGreen: isGreen,
          greenPhaseCount: greenPhaseCount,
          totalActivePhases: totalActivePhases,
        };
      }
    }
    return null;
  }

  calculateDepartmentAverage(dept, phases) {
    // Kiểm tra xem có phải tấất cả các phase đều không hoạt động không
    const allPhasesInactive = dept.phases.every((phase, index) => {
      return phases[index]?.inactiveDepartments?.includes(dept.id_department);
    });

    if (allPhasesInactive) {
      return null;
    }

    const activePhases = dept.phases.filter((phase, index) => {
      return !phases[index]?.inactiveDepartments?.includes(dept.id_department);
    });

    if (activePhases.length === 0) return null;

    const sum = activePhases.reduce((acc, phase) => {
      return acc + (phase.scorePercentage || 0);
    }, 0);

    return Math.round(sum / activePhases.length);
  }

  addSummaryRow(monthlyData) {
    const summaryData = ["TỔNG KẾT"];
    let yearlyTotal = 0;
    let validMonths = 0;

    // Tính tổng kết từng tháng
    for (let month = 1; month <= 12; month++) {
      const monthData = monthlyData[month];
      if (monthData && monthData.workshops) {
        const monthlyAverage = this.calculateMonthlyAverage(monthData);
        if (monthlyAverage !== null) {
          summaryData.push(`${monthlyAverage}%`);
          yearlyTotal += monthlyAverage;
          validMonths++;
        } else {
          summaryData.push("--");
        }
      } else {
        summaryData.push("--");
      }
    }

    // Thêm trung bình năm
    const yearlyAverage =
      validMonths > 0 ? Math.round(yearlyTotal / validMonths) : "--";
    summaryData.push(yearlyAverage !== "--" ? `${yearlyAverage}%` : "--");

    const summaryRow = this.worksheet.addRow(summaryData);
    summaryRow.eachCell((cell) => {
      cell.style = EXCEL_STYLES.summary;
    });
  }

  calculateMonthlyAverage(monthData) {
    if (!monthData || !monthData.workshops) return null;

    // Lọc workshops theo SIGP nếu cần
    const filteredWorkshops = this.showOnlySIGP
      ? monthData.workshops.filter((w) => w.workshopName === "SIGP")
      : monthData.workshops.filter((w) => w.workshopName !== "SIGP");

    const allDepartments = filteredWorkshops.flatMap(
      (workshop) => workshop.departments
    );

    const departmentAverages = allDepartments
      .map((dept) => this.calculateDepartmentAverage(dept, monthData.phases))
      .filter((avg) => avg !== null);

    if (departmentAverages.length === 0) return null;

    const sum = departmentAverages.reduce((acc, avg) => acc + avg, 0);
    return Math.round(sum / departmentAverages.length);
  }

  styleDepartmentRow(row, data, monthlyScores, yearlyAverage) {
    row.eachCell((cell, colNumber) => {
      // Default style for all cells
      let cellStyle = {
        ...EXCEL_STYLES.department,
        alignment: { horizontal: "center", vertical: "middle" },
      };

      // STT column
      if (colNumber === 1) {
        cellStyle.alignment = { horizontal: "center", vertical: "middle" };
      }
      // Bộ phận column
      else if (colNumber === 2) {
        cellStyle.alignment = { horizontal: "left", vertical: "middle" };
      }
      // Monthly scores (columns 3-14)
      else if (colNumber >= 3 && colNumber <= 14) {
        const monthIndex = colNumber - 3;
        const monthScore = monthlyScores[monthIndex];
        if (monthScore) {
          cellStyle = monthScore.isGreen
            ? EXCEL_STYLES.goodScore
            : EXCEL_STYLES.badScore;
        }
      }
      // %TB column (column 15) - xác định sao xanh/đỏ cho cả năm
      else if (colNumber === 15) {
        if (yearlyAverage !== "--") {
          // Đếm số tháng có dữ liệu và số tháng đạt sao xanh
          const validMonthsCount = monthlyScores.filter(
            (monthScore) => monthScore
          ).length;
          const greenMonthsCount = monthlyScores.filter(
            (monthScore) => monthScore && monthScore.isGreen
          ).length;

          // Điều kiện sao xanh năm:
          // - Điểm trung bình năm >= 80
          // - Có ít nhất 75% số tháng có dữ liệu đạt sao xanh
          const isYearGreen =
            validMonthsCount > 0 &&
            yearlyAverage >= 80 &&
            greenMonthsCount / validMonthsCount >= 0.75;

          cellStyle = isYearGreen
            ? EXCEL_STYLES.goodScore
            : EXCEL_STYLES.badScore;
        }
      }

      cell.style = cellStyle;
    });
  }

  formatWorksheet() {
    this.worksheet.columns = [
      { width: 5 }, // STT
      { width: 30 }, // Department name
      ...Array(12).fill({ width: 15 }), // 12 months
      { width: 15 }, // Yearly average
    ];

    this.worksheet.getRow(1).height = 30; // Title
    this.worksheet.getRow(2).height = 30; // Subtitle
    this.worksheet.getRow(4).height = 30; // Headers

    this.worksheet.eachRow((row) => {
      row.height = 25;
    });
  }
}

export default YearlyExcelExportService;
