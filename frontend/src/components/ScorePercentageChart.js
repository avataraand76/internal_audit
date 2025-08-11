// frontend/src/components/ScorePercentageChart.js
import React from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { Card, CardContent, Typography, Box } from "@mui/material";
import ChartDataLabels from "chartjs-plugin-datalabels";

// Đăng ký các components cần thiết
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ChartDataLabels
);

const DEPARTMENT_GROUPS = {
  XUONG_1: {
    id: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 74, 75], // id của các bộ phận thuộc xưởng 1
    // 1-CHUYỀN 1
    // 2-CHUYỀN 2
    // 3-CHUYỀN 3
    // 4-CHUYỀN 4
    // 5-CHUYỀN 5
    // 6-CHUYỀN 6
    // 7-CHUYỀN 7
    // 8-CHUYỀN 8
    // 9-CHUYỀN 9
    // 10-CHUYỀN 10
    // 11-NGOÀI CHUYỀN MAY X1
    // 74-CHUYỀN 10.01
    // 75-CHUYỀN CHUYÊN DÙNG - XƯỞNG 1
    title: "XƯỞNG 1",
    chartId: "score-chart-xuong1",
  },
  XUONG_2: {
    id: [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 76], // id của các bộ phận thuộc xưởng 2
    // 12-CHUYỀN 11
    // 13-CHUYỀN 12
    // 14-CHUYỀN 20.01
    // 15-CHUYỀN 13
    // 16-CHUYỀN 14
    // 17-CHUYỀN 15
    // 18-CHUYỀN 16
    // 19-CHUYỀN 17
    // 20-CHUYỀN 18
    // 21-CHUYỀN 19
    // 22-CHUYỀN 20
    // 23-CHUYỀN HOÀN THÀNH - XƯỞNG 2
    // 24-NGOÀI CHUYỀN MAY X2
    // 76-CHUYỀN CHUYÊN DÙNG - XƯỞNG 2
    title: "XƯỞNG 2",
    chartId: "score-chart-xuong2",
  },
  XUONG_3: {
    id: [25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 77], // id của các bộ phận thuộc xưởng 3
    // 25-CHUYỀN 21
    // 26-CHUYỀN 22
    // 27-CHUYỀN 23
    // 28-CHUYỀN 24
    // 29-CHUYỀN 25
    // 30-CHUYỀN 26
    // 31-CHUYỀN 27
    // 32-CHUYỀN 28
    // 33-CHUYỀN 29
    // 34-CHUYỀN 30
    // 35-NGOÀI CHUYỀN MAY X3
    // 77-CHUYỀN CHUYÊN DÙNG - XƯỞNG 3
    title: "XƯỞNG 3",
    chartId: "score-chart-xuong3",
  },
  XUONG_4: {
    id: [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49], // id của các bộ phận thuộc xưởng 4
    // 36-CHUYỀN 31
    // 37-CHUYỀN 32
    // 38-CHUYỀN 33
    // 39-CHUYỀN 34
    // 40-CHUYỀN 35
    // 41-CHUYỀN 36
    // 42-CHUYỀN 37
    // 43-CHUYỀN 38
    // 44-CHUYỀN 39
    // 45-CHUYỀN 40
    // 46-CHUYỀN CHUYÊN DÙNG - XƯỞNG 4
    // 47-CHUYỀN HOÀN THÀNH 1 - XƯỞNG 4
    // 48-CHUYỀN HOÀN THÀNH 2 - XƯỞNG 4
    // 49-NGOÀI CHUYỀN MAY X4
    title: "XƯỞNG 4",
    chartId: "score-chart-xuong4",
  },
  SUPPORT: {
    id: [50, 57, 58], // id của Kho, Cắt
    // 50-XƯỞNG CẮT
    // 57-KHO THÀNH PHẨM
    // 58-KHO NGUYÊN PHỤ LIỆU
    title: "XƯỞNG CẮT, KHO TP, KHO NPL",
    chartId: "score-chart-khocat",
  },
  OFFICE: {
    id: [51, 52, 53, 54, 55, 56, 59, 60, 61, 62, 63], // id của các phòng ban
    // 51-PHÒNG NHÂN SỰ
    // 52-PHÒNG HÀNH CHÍNH QUẢN TRỊ
    // 53-BẢO VỆ
    // 54-NHÀ ĂN
    // 55-PHÒNG KẾ TOÁN
    // 56-PHÒNG KẾ HOẠCH
    // 59-PHÒNG KỸ THUẬT
    // 60-MAY MẪU
    // 61-PHÒNG QA
    // 62-PHÒNG CN-LEAN
    // 63-BỘ PHẬN CƠ ĐIỆN
    title: "PHÒNG BAN",
    chartId: "score-chart-phongban",
  },
  SIGP: {
    id: [64, 65, 66, 67, 68, 69, 70, 71, 72, 73], // id của các bộ phận SIGP
    // 64-SAMPLE
    // 65-QC
    // 66-IN TAY
    // 67-IN MÁY
    // 68-LASER-PADPRINT
    // 69-PHÒNG MÀU
    // 70-PHÒNG KHUNG
    // 71-RỬA KHUNG
    // 72-KHO
    // 73-CƠ ĐIỆN
    title: "SIGP",
    chartId: "score-chart-sigp",
  },
};

// Chart component được định nghĩa trước
const Chart = ({ title, data, groupType }) => {
  const chartId =
    DEPARTMENT_GROUPS[groupType]?.chartId || "score-chart-default";

  // console.log("Chart title:", title); // Debug log
  // console.log("Chart ID:", chartId); // Debug log

  const chartData = {
    labels: data.map((item) => item.name),
    datasets: [
      {
        data: data.map((item) => item.percentage),
        backgroundColor: data.map((item) => item.color),
        borderColor: data.map((item) =>
          item.isTotal ? "#000" : "transparent"
        ),
        borderWidth: data.map((item) => (item.isTotal ? 2 : 0)),
        barThickness: 40,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        ticks: {
          stepSize: 20,
          color: "#000",
          callback: (value) => `${value}%`,
        },
        title: {
          display: true,
          color: "#000",
          text: "Điểm đạt (%)",
          font: {
            size: 12,
            weight: "bold",
          },
        },
      },
      x: {
        ticks: {
          autoSkip: false,
          maxRotation: 45,
          minRotation: 45,
          color: "#000",
          font: function (context) {
            const index = context.index;
            // Kiểm tra xem label có phải là "TỔNG XƯỞNG" không
            const isTotal = data[index]?.isTotal;
            return {
              size: isTotal ? 16 : 13,
              weight: isTotal ? "bold" : "normal",
            };
          },
          callback: function (value, index) {
            return this.getLabelForValue(value);
          },
        },
      },
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        position: "nearest",
        mode: "index",
        callbacks: {
          label: function (context) {
            return `Điểm đạt: ${context.parsed.y}%`;
          },
          title: function (context) {
            return `Bộ phận: ${context[0].label}`;
          },
        },
      },
      datalabels: {
        display: true,
        color: "#000",
        // Hiển thị label bên trên cột
        anchor: "end",
        align: "end",

        // Hiển thị label ở giữa cột
        // anchor: "center",
        // align: "center",

        offset: -6,
        font: {
          size: 13,
          weight: "bold",
        },
        formatter: function (value) {
          return value + "%";
        },
      },
    },
  };

  return (
    <Card sx={{ width: "100%", mt: 4 }} data-chart-id={chartId}>
      <CardContent>
        <Typography
          variant="h6"
          component="div"
          align="center"
          color="#000"
          sx={{ fontWeight: "bold", mb: 2 }}
        >
          {title}
        </Typography>
        <Box
          sx={{
            width: "100%",
            height: "400px",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Bar data={chartData} options={options} />
        </Box>
      </CardContent>
    </Card>
  );
};

const WorkshopScoreChart = ({
  reportData,
  selectedPhaseOption,
  showOnlySIGP,
}) => {
  function calculateDepartmentAverage(dept) {
    const allPhasesInactive = dept.phases.every((phase, index) => {
      return reportData.phases[index]?.inactiveDepartments?.includes(
        dept.id_department
      );
    });

    if (allPhasesInactive) {
      return null;
    }

    const activePhases = dept.phases.filter((phase, index) => {
      return !reportData.phases[index]?.inactiveDepartments?.includes(
        dept.id_department
      );
    });

    if (activePhases.length === 0) return null;

    const sum = activePhases.reduce((acc, phase) => {
      return acc + (phase.scorePercentage || 0);
    }, 0);

    return Math.round(sum / activePhases.length);
  }

  const calculateWorkshopAverage = (departments) => {
    const activeDepartments = departments
      .map(calculateDepartmentAverage)
      .filter((avg) => avg !== null);

    if (activeDepartments.length === 0) return null;

    const sum = activeDepartments.reduce((acc, avg) => acc + avg, 0);
    return Math.round(sum / activeDepartments.length);
  };

  const calculatePhaseScore = (dept, phaseId) => {
    const phase = dept.phases.find(
      (p, index) => reportData.phases[index].id_phase === parseInt(phaseId)
    );

    if (!phase) return null;

    const phaseIndex = dept.phases.findIndex(
      (p, index) => reportData.phases[index].id_phase === parseInt(phaseId)
    );

    const isInactive = reportData.phases[
      phaseIndex
    ]?.inactiveDepartments?.includes(dept.id_department);

    if (isInactive) return null;

    return phase.scorePercentage;
  };

  // Helper function to determine if a department has green star
  const hasGreenStar = (dept, avgScore) => {
    const activePhases = dept.phases.filter((phase, index) => {
      return !reportData.phases[index]?.inactiveDepartments?.includes(
        dept.id_department
      );
    });

    const totalActivePhases = activePhases.length;
    const greenPhaseCount = activePhases.filter(
      (phase) => !phase.has_red_star && phase.scorePercentage >= 80
    ).length;

    // Nếu chỉ có 1 đợt
    if (totalActivePhases === 1) {
      return true; // Luôn xanh
    }
    // Nếu có 2 đợt
    else if (totalActivePhases === 2) {
      return greenPhaseCount >= 1 && avgScore >= 80;
    }
    // Nếu có 3 đợt
    else if (totalActivePhases === 3) {
      return greenPhaseCount >= 2 && avgScore >= 80;
    }
    // Nếu có 4 đợt trở lên
    else {
      return greenPhaseCount >= 3 && avgScore >= 80;
    }
  };

  const calculateWorkshopPhaseAverage = (departments, phaseId) => {
    const activeDepartments = departments
      .map((dept) => calculatePhaseScore(dept, phaseId))
      .filter((score) => score !== null);

    if (activeDepartments.length === 0) return null;

    const sum = activeDepartments.reduce((acc, score) => acc + score, 0);
    return Math.round(sum / activeDepartments.length);
  };

  const getWorkshopType = (department) => {
    const deptId = department.id_department;

    for (const [groupKey, groupData] of Object.entries(DEPARTMENT_GROUPS)) {
      if (groupData.id.includes(deptId)) {
        return groupKey;
      }
    }
    return "";
  };

  const groupedData = reportData.workshops.reduce((acc, workshop) => {
    workshop.departments.forEach((dept) => {
      const group = getWorkshopType(dept);
      if (group) {
        if (!acc[group]) {
          acc[group] = [];
        }
        acc[group].push(dept);
      }
    });
    return acc;
  }, {});

  const createChartData = (departments, isMainWorkshop = false) => {
    let allData = [];
    const activeDepartments = departments.filter((dept) => {
      if (selectedPhaseOption === "month") {
        const average = calculateDepartmentAverage(dept);
        return average !== null;
      } else {
        const phaseId = selectedPhaseOption.split("-")[1];
        const score = calculatePhaseScore(dept, parseInt(phaseId));
        return score !== null;
      }
    });

    activeDepartments.forEach((dept) => {
      let score;
      let isGreen;

      if (selectedPhaseOption === "month") {
        score = calculateDepartmentAverage(dept);
        isGreen = hasGreenStar(dept, score);
      } else {
        const phaseId = selectedPhaseOption.split("-")[1];
        score = calculatePhaseScore(dept, parseInt(phaseId));
        const phase = dept.phases.find(
          (p, index) => reportData.phases[index].id_phase === parseInt(phaseId)
        );
        isGreen = !phase.has_red_star && score >= 80;
      }

      allData.push({
        name: dept.name_department,
        percentage: score,
        color: isGreen ? "#009900" : "#FF0000",
      });
    });

    // Thêm cột tổng cho xưởng chính
    if (isMainWorkshop) {
      let workshopAverage;
      if (selectedPhaseOption === "month") {
        workshopAverage = calculateWorkshopAverage(departments);
      } else {
        const phaseId = selectedPhaseOption.split("-")[1];
        workshopAverage = calculateWorkshopPhaseAverage(
          departments,
          parseInt(phaseId)
        );
      }

      if (workshopAverage !== null) {
        allData.push({
          name: `TỔNG`,
          percentage: workshopAverage,
          color: "#FFD700",
          isTotal: true,
        });
      }
    }

    return allData;
  };

  // Add helper function to get phase title
  const getPhaseTitle = () => {
    if (selectedPhaseOption === "month") {
      return "";
    } else {
      const phaseId = selectedPhaseOption.split("-")[1];
      const phase = reportData.phases.find(
        (p) => p.id_phase === parseInt(phaseId)
      );
      return ` - ${phase.name_phase}`;
    }
  };

  return (
    <Box sx={{ width: "100%" }}>
      <Typography
        variant="h5"
        align="center"
        sx={{ fontWeight: "bold", mb: 2, mt: 4 }}
      >
        THỐNG KÊ % ĐIỂM ĐẠT - MÀU SAO
      </Typography>
      {Object.entries(groupedData)
        .filter(([group]) => {
          // Nếu showOnlySIGP = true thì chỉ hiện SIGP
          // Nếu showOnlySIGP = false thì hiện tất cả trừ SIGP
          return showOnlySIGP ? group === "SIGP" : group !== "SIGP";
        })
        .map(([group, departments]) => (
          <Chart
            key={group}
            title={`% ĐIỂM ĐẠT - MÀU SAO ${
              DEPARTMENT_GROUPS[group].title
            }${getPhaseTitle()}`}
            data={createChartData(departments, group.startsWith("XUONG_"))}
            groupType={group}
          />
        ))}
    </Box>
  );
};

export default WorkshopScoreChart;
