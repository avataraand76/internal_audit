// frontend/src/components/WorkshopStatisticsChart.js
import React from "react";
import { Paper, Typography, Box } from "@mui/material";
import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import ChartDataLabels from "chartjs-plugin-datalabels";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ChartDataLabels
);

// Thêm constant DEPARTMENT_GROUPS vào đầu file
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
  },
};

const WorkshopStatisticsChart = ({ reportData, selectedPhaseOption }) => {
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

  // Kiểm tra xem đang ở chế độ SIGP
  const isSIGPOnly = reportData.workshops.every(
    (w) => w.workshopName === "SIGP"
  );

  // Lọc workshops dựa trên isSIGPOnly
  const workshopGroups = isSIGPOnly
    ? [DEPARTMENT_GROUPS.SIGP]
    : [
        DEPARTMENT_GROUPS.XUONG_1,
        DEPARTMENT_GROUPS.XUONG_2,
        DEPARTMENT_GROUPS.XUONG_3,
        DEPARTMENT_GROUPS.XUONG_4,
      ];

  // Helper function to get departments by IDs
  const getDepartmentsByIds = (ids) => {
    return reportData.workshops
      .flatMap((w) => w.departments)
      .filter((d) => ids.includes(d.id_department));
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

  // Calculate total active departments and green star departments
  const calculateTotalStats = () => {
    let totalActiveDepts = 0;
    let totalGreenStarDepts = 0;

    workshopGroups.forEach((group) => {
      const departments = getDepartmentsByIds(group.id);

      departments.forEach((dept) => {
        if (selectedPhaseOption === "month") {
          // Logic hiện tại cho toàn bộ tháng
          const isActive = dept.phases.some((phase, phaseIndex) => {
            return !reportData.phases[
              phaseIndex
            ]?.inactiveDepartments?.includes(dept.id_department);
          });

          if (isActive) {
            totalActiveDepts++;
            const activePhases = dept.phases.filter((phase, index) => {
              return !reportData.phases[index]?.inactiveDepartments?.includes(
                dept.id_department
              );
            });

            if (activePhases.length > 0) {
              const avgScore = Math.round(
                activePhases.reduce((acc, phase) => {
                  return acc + (phase.scorePercentage || 0);
                }, 0) / activePhases.length
              );

              if (hasGreenStar(dept, avgScore)) {
                totalGreenStarDepts++;
              }
            }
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
              totalActiveDepts++;
              if (!phase.has_red_star && phase.scorePercentage >= 80) {
                totalGreenStarDepts++;
              }
            }
          }
        }
      });
    });

    return {
      totalActiveDepts,
      totalGreenStarDepts,
      percentage: Math.round((totalGreenStarDepts / totalActiveDepts) * 100),
    };
  };

  // Calculate green star departments with inactive check
  const calculateGreenStarDepts = () => {
    let greenStarDepts = [];

    workshopGroups.forEach((group) => {
      const departments = getDepartmentsByIds(group.id);

      departments.forEach((dept) => {
        if (selectedPhaseOption === "month") {
          // Logic hiện tại cho toàn bộ tháng
          const isActive = dept.phases.some((phase, phaseIndex) => {
            return !reportData.phases[
              phaseIndex
            ]?.inactiveDepartments?.includes(dept.id_department);
          });

          if (isActive) {
            const activePhases = dept.phases.filter((phase, index) => {
              return !reportData.phases[index]?.inactiveDepartments?.includes(
                dept.id_department
              );
            });

            if (activePhases.length > 0) {
              const avgScore = Math.round(
                activePhases.reduce((acc, phase) => {
                  return acc + (phase.scorePercentage || 0);
                }, 0) / activePhases.length
              );

              if (hasGreenStar(dept, avgScore)) {
                greenStarDepts.push({
                  workshopName: group.title,
                  deptName: dept.name_department,
                  score: avgScore,
                  greenPhases: activePhases.filter(
                    (phase) =>
                      !phase.has_red_star && phase.scorePercentage >= 80
                  ).length,
                });
              }
            }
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
              if (phase.scorePercentage >= 80 && !phase.has_red_star) {
                greenStarDepts.push({
                  workshopName: group.title,
                  deptName: dept.name_department,
                  score: phase.scorePercentage,
                  greenPhases: 1,
                });
              }
            }
          }
        }
      });
    });

    return greenStarDepts;
  };

  // Calculate error statistics with inactive check
  const calculateAverageErrorStats = () => {
    const workshopErrors = workshopGroups
      .map((group) => {
        const departments = getDepartmentsByIds(group.id);
        let activeDepartments = 0;
        let knockoutsByDept = new Map();

        const errorCounts = {
          ATLĐ: { deptCount: 0 },
          PNKL: { deptCount: 0 },
          QMS: { deptCount: 0 },
          TTNV: { deptCount: 0 },
        };

        departments.forEach((dept) => {
          if (selectedPhaseOption === "month") {
            // Logic hiện tại cho toàn bộ tháng
            const isActive = dept.phases.some((phase, phaseIndex) => {
              return !reportData.phases[
                phaseIndex
              ]?.inactiveDepartments?.includes(dept.id_department);
            });

            if (isActive) {
              activeDepartments++;
              const deptKnockouts = new Set();

              dept.phases.forEach((phase, phaseIndex) => {
                const isPhaseActive = !reportData.phases[
                  phaseIndex
                ]?.inactiveDepartments?.includes(dept.id_department);

                if (isPhaseActive && phase.knockoutTypes) {
                  const knockouts = phase.knockoutTypes
                    .split(",")
                    .map((k) => k.trim());

                  knockouts.forEach((knockout) => {
                    if (knockout.includes("An toàn lao động"))
                      deptKnockouts.add("ATLĐ");
                    if (knockout.includes("Phòng ngừa kim loại"))
                      deptKnockouts.add("PNKL");
                    if (knockout.includes("QMS")) deptKnockouts.add("QMS");
                    if (knockout.includes("Trật tự nội vụ"))
                      deptKnockouts.add("TTNV");
                  });
                }
              });

              deptKnockouts.forEach((type) => {
                errorCounts[type].deptCount++;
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
                  const knockouts = phase.knockoutTypes
                    .split(",")
                    .map((k) => k.trim());

                  knockouts.forEach((knockout) => {
                    if (knockout.includes("An toàn lao động"))
                      deptKnockouts.add("ATLĐ");
                    if (knockout.includes("Phòng ngừa kim loại"))
                      deptKnockouts.add("PNKL");
                    if (knockout.includes("QMS")) deptKnockouts.add("QMS");
                    if (knockout.includes("Trật tự nội vụ"))
                      deptKnockouts.add("TTNV");
                  });

                  if (deptKnockouts.size > 0) {
                    knockoutsByDept.set(dept.id_department, deptKnockouts);
                    deptKnockouts.forEach((type) => {
                      errorCounts[type].deptCount++;
                    });
                  }
                }
              }
            }
          }
        });

        return {
          counts: errorCounts,
          activeDepartments,
        };
      })
      .filter(Boolean);

    const totalCounts = {
      ATLĐ: 0,
      PNKL: 0,
      QMS: 0,
      TTNV: 0,
    };

    let totalActiveDepartments = 0;

    // Sum up all counts and active departments
    workshopErrors.forEach((workshop) => {
      Object.keys(totalCounts).forEach((key) => {
        totalCounts[key] += workshop.counts[key].deptCount;
      });
      totalActiveDepartments += workshop.activeDepartments;
    });

    // Calculate percentages based on total counts divided by total active departments
    const averages = {
      ATLĐ: 0,
      PNKL: 0,
      QMS: 0,
      TTNV: 0,
    };

    Object.keys(averages).forEach((key) => {
      averages[key] = Math.round(
        (totalCounts[key] / totalActiveDepartments) * 100
      );
    });

    return {
      averages,
      totalCounts,
      totalActiveDepartments,
    };
  };

  const greenStarDepts = calculateGreenStarDepts();
  const totalStats = calculateTotalStats();
  const errorStats = calculateAverageErrorStats();

  // Configuration for Green Star chart
  const greenStarChartData = {
    labels: [
      ...greenStarDepts.map((d) => `${d.deptName} (${d.workshopName})`),
      "TỔNG TỶ LỆ % ĐẠT SAO XANH",
    ],
    datasets: [
      {
        label: "Điểm đạt được",
        data: [...greenStarDepts.map((d) => d.score), totalStats.percentage],
        backgroundColor: (context) => {
          // Use a different color for the total column
          return context.index === greenStarDepts.length
            ? "#FFD700"
            : "#009900";
        },
        borderColor: (context) => {
          return context.index === greenStarDepts.length ? "#000" : "#009900";
        },
        borderWidth: 2,
        barThickness: 40,
      },
    ],
  };

  // Configuration for Average Error Statistics chart
  const errorChartData = {
    labels: [
      "An toàn lao động",
      "Phòng ngừa kim loại",
      "QMS",
      "Trật tự nội vụ",
    ],
    datasets: [
      {
        data: [
          errorStats.averages.ATLĐ,
          errorStats.averages.PNKL,
          errorStats.averages.QMS,
          errorStats.averages.TTNV,
        ],
        backgroundColor: ["#42A5F5", "#ffc000", "#FF5722", "#4CAF50"],
        borderColor: ["#1976D2", "#FFA000", "#E64A19", "#388E3C"],
        borderWidth: 1,
        barThickness: 60,
      },
    ],
  };

  // Options for Green Star chart
  const greenStarOptions = {
    indexAxis: "x",
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        position: "nearest",
        mode: "index",
        callbacks: {
          label: (context) => {
            if (context.dataIndex === greenStarDepts.length) {
              return [
                `Tổng tỷ lệ: ${context.parsed.y}%`,
                `Số bộ phận đạt: ${totalStats.totalGreenStarDepts}`,
                `Tổng số bộ phận: ${totalStats.totalActiveDepts}`,
              ];
            }
            return `Điểm đạt: ${context.parsed.y}%`;
          },
        },
      },
      datalabels: {
        display: true,
        color: "#000",
        anchor: "end",
        align: "end",
        offset: -6,
        font: {
          size: 13,
          weight: "bold",
        },
        formatter: (value, context) => {
          if (context.dataIndex === greenStarDepts.length) {
            return `${value}% (${totalStats.totalGreenStarDepts}/${totalStats.totalActiveDepts})`;
          }
          return `${value}%`;
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        ticks: {
          stepSize: 20,
          callback: (value) => `${value}%`,
        },
        title: {
          display: true,
          text: "Điểm đạt (%)",
          font: {
            weight: "bold",
          },
        },
      },
      x: {
        ticks: {
          maxRotation: 45,
          minRotation: 45,
          font: {
            size: 12,
          },
        },
        grid: {
          display: false,
        },
      },
    },
  };

  // Options for Error Statistics chart
  const errorOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        position: "nearest",
        mode: "index",
        callbacks: {
          label: (context) => {
            const labels = [];
            const typeMap = {
              0: "ATLĐ",
              1: "PNKL",
              2: "QMS",
              3: "TTNV",
            };
            const type = typeMap[context.dataIndex];
            labels.push(`Tỷ lệ: ${context.parsed.y}%`);
            labels.push(
              `Số bộ phận không đạt: ${errorStats.totalCounts[type]}`
            );
            labels.push(
              `Tổng số bộ phận hoạt động: ${errorStats.totalActiveDepartments}`
            );
            return labels;
          },
        },
      },
      datalabels: {
        display: true,
        color: "#000",
        anchor: "end",
        align: "end",
        offset: -6,
        font: {
          size: 13,
          weight: "bold",
        },
        formatter: (value, context) => {
          const typeMap = {
            0: "ATLĐ",
            1: "PNKL",
            2: "QMS",
            3: "TTNV",
          };
          const type = typeMap[context.dataIndex];
          return `${value}% (${errorStats.totalCounts[type]}/${errorStats.totalActiveDepartments})`;
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        ticks: {
          stepSize: 20,
          callback: (value) => `${value}%`,
        },
        title: {
          display: true,
          text: "Tỷ lệ (%)",
          font: {
            weight: "bold",
          },
        },
      },
      x: {
        ticks: {
          font: {
            weight: "bold",
          },
        },
      },
    },
  };

  return (
    <Box sx={{ width: "100%", mt: 4, mb: 4 }}>
      <Typography
        variant="h5"
        align="center"
        sx={{ fontWeight: "bold", mb: 2, mt: 4 }}
      >
        {isSIGPOnly
          ? "THỐNG KÊ SAO XANH VÀ % ĐIỂM LIỆT CÁC BỘ PHẬN SIGP"
          : "THỐNG KÊ SAO XANH VÀ % ĐIỂM LIỆT CÁC BỘ PHẬN / 4 XƯỞNG"}
      </Typography>

      {/* Green Star Statistics */}
      <Paper
        elevation={3}
        sx={{ p: 3, mb: 4 }}
        data-chart-id="green-star-chart"
      >
        <Typography
          variant="h5"
          align="center"
          sx={{
            fontWeight: "bold",
            mb: 3,
          }}
        >
          {isSIGPOnly
            ? `BỘ PHẬN ĐẠT SAO XANH SIGP${getPhaseTitle()}`
            : `BỘ PHẬN ĐẠT SAO XANH / 4 XƯỞNG${getPhaseTitle()}`}
        </Typography>
        <Box
          sx={{
            height: "500px",
            maxHeight: "500px",
            position: "relative",
            overflowX: "auto",
            overflowY: "hidden",
          }}
        >
          <Box
            sx={{
              height: "100%",
              minWidth: `${Math.max((greenStarDepts.length + 1) * 80, 100)}px`,
              position: "relative",
            }}
          >
            <Bar data={greenStarChartData} options={greenStarOptions} />
          </Box>
        </Box>
      </Paper>

      {/* Average Error Statistics */}
      <Paper elevation={3} sx={{ p: 3 }} data-chart-id="error-stats-chart">
        <Typography
          variant="h5"
          align="center"
          sx={{
            fontWeight: "bold",
            mb: 3,
          }}
        >
          {isSIGPOnly
            ? `% HẠNG MỤC ĐIỂM LIỆT CÁC BỘ PHẬN SIGP${getPhaseTitle()}`
            : `% HẠNG MỤC ĐIỂM LIỆT CÁC BỘ PHẬN / 4 XƯỞNG${getPhaseTitle()}`}
        </Typography>
        <Box sx={{ height: 400 }}>
          <Bar data={errorChartData} options={errorOptions} />
        </Box>
      </Paper>
    </Box>
  );
};

export default WorkshopStatisticsChart;
