// frontend/src/components/KnockoutStatsChart.js
import React from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  LineElement,
  PointElement,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { Card, CardContent, Typography, Box } from "@mui/material";
import ChartDataLabels from "chartjs-plugin-datalabels";

// Đăng ký các components cần thiết
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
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
    chartId: "knockout-chart-xuong1",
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
    chartId: "knockout-chart-xuong2",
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
    chartId: "knockout-chart-xuong3",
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
    chartId: "knockout-chart-xuong4",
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
    chartId: "knockout-chart-sigp",
  },
};

// Chart component cho thống kê điểm liệt
const KnockoutStatsChart = ({
  reportData,
  selectedPhaseOption,
  showOnlySIGP,
}) => {
  // Helper function to get phase title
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

  const calculateKnockoutStats = (departmentIds) => {
    const stats = {
      ATLĐ: { count: 0, total: 0 },
      PNKL: { count: 0, total: 0 },
      QMS: { count: 0, total: 0 },
      TTNV: { count: 0, total: 0 },
    };

    // Đếm số department hoạt động
    let activeDepartments = 0;
    // Map để theo dõi loại điểm liệt của mỗi department
    let knockoutsByDept = new Map();

    // Lọc departments theo departmentIds
    const departments = reportData.workshops
      .flatMap((w) => w.departments)
      .filter((d) => departmentIds.includes(d.id_department));

    departments.forEach((dept) => {
      if (selectedPhaseOption === "month") {
        // Logic hiện tại cho toàn bộ tháng
        const isActive = dept.phases.some((phase, phaseIndex) => {
          return !reportData.phases[phaseIndex]?.inactiveDepartments?.includes(
            dept.id_department
          );
        });

        if (isActive) {
          activeDepartments++;
          // Sử dụng Set để lưu unique knockout types cho mỗi department
          const deptKnockouts = new Set();

          dept.phases.forEach((phase, phaseIndex) => {
            const isPhaseActive = !reportData.phases[
              phaseIndex
            ]?.inactiveDepartments?.includes(dept.id_department);

            if (isPhaseActive && phase.knockoutTypes) {
              const knockoutList = phase.knockoutTypes
                .split(",")
                .map((type) => type.trim());
              knockoutList.forEach((type) => {
                if (type.includes("An toàn lao động"))
                  deptKnockouts.add("ATLĐ");
                if (type.includes("Phòng ngừa kim loại"))
                  deptKnockouts.add("PNKL");
                if (type.includes("QMS")) deptKnockouts.add("QMS");
                if (type.includes("Trật tự nội vụ")) deptKnockouts.add("TTNV");
              });
            }
          });

          // Lưu các loại knockout unique của department
          knockoutsByDept.set(dept.id_department, Array.from(deptKnockouts));
          deptKnockouts.forEach((type) => {
            stats[type].count++;
          });
        }
      } else {
        // Logic cho phase cụ thể
        const phaseId = parseInt(selectedPhaseOption.split("-")[1]);
        const phaseIndex = dept.phases.findIndex(
          (p, index) => reportData.phases[index].id_phase === phaseId
        );

        if (phaseIndex !== -1) {
          const phase = dept.phases[phaseIndex];
          const isPhaseActive = !reportData.phases[
            phaseIndex
          ]?.inactiveDepartments?.includes(dept.id_department);

          if (isPhaseActive) {
            activeDepartments++;
            const deptKnockouts = new Set();

            if (phase.knockoutTypes) {
              const knockoutList = phase.knockoutTypes
                .split(",")
                .map((type) => type.trim());
              knockoutList.forEach((type) => {
                if (type.includes("An toàn lao động"))
                  deptKnockouts.add("ATLĐ");
                if (type.includes("Phòng ngừa kim loại"))
                  deptKnockouts.add("PNKL");
                if (type.includes("QMS")) deptKnockouts.add("QMS");
                if (type.includes("Trật tự nội vụ")) deptKnockouts.add("TTNV");
              });

              knockoutsByDept.set(
                dept.id_department,
                Array.from(deptKnockouts)
              );
              deptKnockouts.forEach((type) => {
                stats[type].count++;
              });
            }
          }
        }
      }
    });

    // Tính tỷ lệ phần trăm dựa trên số department hoạt động
    if (activeDepartments > 0) {
      Object.keys(stats).forEach((key) => {
        const deptsWithThisKnockout = Array.from(
          knockoutsByDept.values()
        ).filter((knockouts) => knockouts.includes(key)).length;
        stats[key].total = Math.round(
          (deptsWithThisKnockout / activeDepartments) * 100
        );
      });
    }

    return {
      ...stats,
      _meta: {
        activeDepartments,
      },
    };
  };

  // Lọc và render charts dựa vào showOnlySIGP
  const renderCharts = () => {
    const groups = Object.entries(DEPARTMENT_GROUPS)
      .filter(([key]) => (showOnlySIGP ? key === "SIGP" : key !== "SIGP"))
      .map(([key, group]) => ({
        name: group.title,
        stats: calculateKnockoutStats(group.id),
        chartId: group.chartId,
      }));

    return (
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: showOnlySIGP ? "1fr" : "repeat(2, 1fr)",
          gap: 2,
        }}
      >
        {groups.map((group) => (
          <Card key={group.chartId} data-chart-id={group.chartId}>
            <CardContent>
              <Typography
                variant="h6"
                component="div"
                align="center"
                color="#000"
                sx={{ fontWeight: "bold", mb: 2 }}
              >
                HẠNG MỤC ĐIỂM LIỆT {group.name}
                {getPhaseTitle()}
              </Typography>
              <Box sx={{ height: "400px" }}>
                <Bar
                  data={createChartConfig(group).data}
                  options={createChartConfig(group).options}
                />
              </Box>
            </CardContent>
          </Card>
        ))}
      </Box>
    );
  };

  // Cấu hình cho từng biểu đồ riêng biệt
  const createChartConfig = (workshop) => {
    const stats = workshop.stats;
    // Lọc bỏ các labels không xác định và _meta
    const labels = Object.keys(stats).filter(
      (key) => key !== "_meta" && stats[key].count > 0
    );
    const data = labels.map((key) => stats[key].count);

    // Map hiển thị tên đầy đủ
    const labelMap = {
      ATLĐ: "An toàn lao động",
      PNKL: "Phòng ngừa kim loại",
      QMS: "QMS",
      TTNV: "Trật tự nội vụ",
    };

    const backgroundColors = {
      ATLĐ: "#42A5F5",
      PNKL: "#ffc000",
      QMS: "#FF5722",
      TTNV: "#4CAF50",
    };

    const chartData = {
      // Chỉ hiển thị các labels đã được lọc và map với tên đầy đủ
      labels: labels.filter(Boolean).map((label) => labelMap[label] || label),
      datasets: [
        {
          data,
          backgroundColor: labels.map((label) => backgroundColors[label]),
          borderWidth: 1,
          barThickness: 40,
        },
      ],
    };

    const options = {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      scales: {
        x: {
          beginAtZero: true,
          ticks: {
            stepSize: 1,
            color: "#000",
          },
          title: {
            display: true,
            text: "Số lượng bộ phận bị điểm liệt",
            color: "#000",
            font: { size: 14 },
          },
        },
        y: {
          ticks: {
            color: "#000",
            font: {
              size: 13,
              weight: "bold",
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
            label: (context) => {
              const dataIndex = context.dataIndex;
              const key = labels[dataIndex];
              const value = stats[key].count;
              const percentage = stats[key].total;
              const activeDepts = stats._meta?.activeDepartments || 0;
              return [
                `Số lượng: ${value}`,
                `Tỷ lệ: ${percentage}%`,
                `Trên tổng số: ${activeDepts} bộ phận đang hoạt động`,
              ];
            },
          },
        },
        datalabels: {
          display: true,
          color: "#000",
          anchor: "center",
          align: "center",
          offset: 0,
          font: {
            size: 13,
            weight: "bold",
          },
          formatter: (value, context) => {
            if (value === 0) return "";

            const dataIndex = context.dataIndex;
            const key = labels[dataIndex];
            const percentage = stats[key]?.total;
            return percentage !== undefined
              ? `${value} (${percentage}%)`
              : value;
          },
        },
      },
    };

    return { data: chartData, options };
  };

  return (
    <Box sx={{ width: "100%", mt: 1 }}>
      <Typography
        variant="h5"
        align="center"
        sx={{ fontWeight: "bold", mb: 2, mt: 4 }}
      >
        THỐNG KÊ ĐIỂM LIỆT THEO HẠNG MỤC
      </Typography>
      {renderCharts()}
    </Box>
  );
};

export default KnockoutStatsChart;
