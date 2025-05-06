// frontend/src/components/CompareMonthsChart.js
import React, { useState } from "react";
import { Paper, Typography, Box, Button } from "@mui/material";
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
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ChartDataLabels
);

const CompareMonthsChart = ({
  reportData,
  selectedPhaseOption,
  previousMonthData,
}) => {
  const [showComparison, setShowComparison] = useState(false);

  // Kiểm tra xem đang ở chế độ SIGP
  const isSIGPOnly = reportData.workshops.every(
    (w) => w.workshopName === "SIGP"
  );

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

  // Điều chỉnh danh sách workshops dựa trên chế độ
  const workshops = isSIGPOnly
    ? ["SIGP"]
    : ["XƯỞNG 1", "XƯỞNG 2", "XƯỞNG 3", "XƯỞNG 4"];

  // Helper function to extract number from CHUYỀN
  const getChuyenInfo = (name) => {
    const match = name.match(/CHUYỀN\s+(.+)/i);
    if (!match) return null;

    // Kiểm tra xem phần sau CHUYỀN có phải là số không
    const value = match[1];
    const numericValue = parseInt(value);
    return {
      isNumeric: !isNaN(numericValue),
      value: isNaN(numericValue) ? value : numericValue,
    };
  };

  // Helper function to calculate average score for a dataset
  const calculateAverageScore = (data, selectedPhase = null) => {
    if (!data || !data.workshops) return null;

    // Lọc workshop theo mode hiện tại (SIGP hoặc 4 xưởng)
    const filteredWorkshops = isSIGPOnly
      ? data.workshops.filter((w) => w.workshopName === "SIGP")
      : data.workshops.filter((w) =>
          /^XƯỞNG\s+[1-4]$/i.test(w.workshopName.trim())
        );

    const departments = filteredWorkshops.flatMap((w) => w.departments);
    let totalScore = 0;
    let activeCount = 0;

    departments.forEach((dept) => {
      if (selectedPhaseOption === "month") {
        const activePhases = dept.phases.filter((phase, index) => {
          return !data.phases[index]?.inactiveDepartments?.includes(
            dept.id_department
          );
        });

        if (activePhases.length > 0) {
          totalScore += Math.round(
            activePhases.reduce((acc, phase) => {
              return acc + (phase.scorePercentage || 0);
            }, 0) / activePhases.length
          );
          activeCount++;
        }
      } else {
        // Khi chọn đợt cụ thể
        const phaseId = parseInt(selectedPhaseOption.split("-")[1]);

        // Tìm index của đợt hiện tại trong tháng này
        const currentPhaseIndex = reportData.phases.findIndex(
          (p) => p.id_phase === phaseId
        );

        if (
          currentPhaseIndex !== -1 &&
          currentPhaseIndex < dept.phases.length
        ) {
          const phase = dept.phases[currentPhaseIndex];
          const isPhaseActive = !data.phases[
            currentPhaseIndex
          ]?.inactiveDepartments?.includes(dept.id_department);

          if (isPhaseActive && phase && phase.scorePercentage !== null) {
            totalScore += phase.scorePercentage;
            activeCount++;
          }
        }
      }
    });

    return activeCount > 0 ? Math.round(totalScore / activeCount) : null;
  };

  // Calculate statistics for all departments
  const calculateDepartmentStats = () => {
    let allDepts = [];
    let totalActiveDepts = 0;
    let totalScore = 0;

    workshops.forEach((workshopName) => {
      const workshop = reportData.workshops.find(
        (w) => w.workshopName.trim() === workshopName
      );
      if (!workshop) return;

      workshop.departments.forEach((dept) => {
        if (selectedPhaseOption === "month") {
          // Logic cho toàn bộ tháng
          const activePhases = dept.phases.filter((phase, index) => {
            return !reportData.phases[index]?.inactiveDepartments?.includes(
              dept.id_department
            );
          });

          if (activePhases.length > 0) {
            totalActiveDepts++;
            const avgScore = Math.round(
              activePhases.reduce((acc, phase) => {
                return acc + (phase.scorePercentage || 0);
              }, 0) / activePhases.length
            );

            // Tính số đợt đạt sao xanh
            const greenPhaseCount = activePhases.filter(
              (phase) => !phase.has_red_star && phase.scorePercentage >= 80
            ).length;

            // Xác định màu sao dựa trên số đợt hoạt động
            let isGreenStar = false;
            const totalActivePhases = activePhases.length;

            // Nếu chỉ có 1 đợt
            if (totalActivePhases === 1) {
              isGreenStar = true; // Luôn xanh
            }
            // Nếu có 2 đợt
            else if (totalActivePhases === 2) {
              isGreenStar = greenPhaseCount >= 1 && avgScore >= 80;
            }
            // Nếu có 3 đợt
            else if (totalActivePhases === 3) {
              isGreenStar = greenPhaseCount >= 2 && avgScore >= 80;
            }
            // Nếu có 4 đợt trở lên
            else {
              isGreenStar = greenPhaseCount >= 3 && avgScore >= 80;
            }

            totalScore += avgScore;
            allDepts.push({
              workshopName: workshopName,
              deptName: dept.name_department,
              score: avgScore,
              isGreenStar: isGreenStar,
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
              totalActiveDepts++;
              totalScore += phase.scorePercentage;
              allDepts.push({
                workshopName: workshopName,
                deptName: dept.name_department,
                score: phase.scorePercentage,
                isGreenStar: !phase.has_red_star && phase.scorePercentage >= 80,
              });
            }
          }
        }
      });
    });

    // Sort departments by workshop order and then by department name
    allDepts.sort((a, b) => {
      // First sort by workshop order
      const workshopOrder = {
        "XƯỞNG 1": 1,
        "XƯỞNG 2": 2,
        "XƯỞNG 3": 3,
        "XƯỞNG 4": 4,
        SIGP: 5,
      };

      if (a.workshopName !== b.workshopName) {
        return workshopOrder[a.workshopName] - workshopOrder[b.workshopName];
      }

      // Then sort by department name
      const aInfo = getChuyenInfo(a.deptName);
      const bInfo = getChuyenInfo(b.deptName);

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
      return a.deptName.localeCompare(b.deptName);
    });

    return {
      departments: allDepts,
      totalActiveDepts,
      averageScore: Math.round(totalScore / totalActiveDepts),
    };
  };

  const stats = calculateDepartmentStats();

  // Add function to handle comparison toggle
  const handleComparisonToggle = () => {
    setShowComparison(!showComparison);
  };

  // Add function to create diagonal pattern
  const createDiagonalPattern = (color) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const size = 10;
    canvas.width = size;
    canvas.height = size;

    // Vẽ background
    ctx.fillStyle = "rgba(255, 255, 255, 0)";
    ctx.fillRect(0, 0, size, size);

    // Vẽ đường chéo
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, size);
    ctx.stroke();

    return ctx.createPattern(canvas, "repeat");
  };

  // Add helper function to determine star color
  const hasGreenStar = (dept, avgScore, data) => {
    const activePhases = dept.phases.filter((phase, index) => {
      return !data.phases[index]?.inactiveDepartments?.includes(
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

  // Modify chart data to include patterns for previous month
  const chartData = {
    labels: [
      ...stats.departments.map((d) => `${d.deptName} (${d.workshopName})`),
      isSIGPOnly ? "ĐIỂM TRUNG BÌNH SIGP" : "ĐIỂM TRUNG BÌNH 4 XƯỞNG",
    ],
    datasets: [
      // Add previous month data first when comparison is enabled
      ...(showComparison && previousMonthData
        ? [
            {
              label: "Tháng trước",
              data: [
                ...stats.departments.map((dept) => {
                  const prevDept = previousMonthData.workshops
                    .flatMap((w) => w.departments)
                    .find((d) => d.name_department === dept.deptName);

                  if (!prevDept) return null;

                  if (selectedPhaseOption === "month") {
                    const activePhases = prevDept.phases.filter(
                      (phase, index) => {
                        return !previousMonthData.phases[
                          index
                        ]?.inactiveDepartments?.includes(
                          prevDept.id_department
                        );
                      }
                    );

                    if (activePhases.length === 0) return null;

                    const avgScore = Math.round(
                      activePhases.reduce((acc, phase) => {
                        return acc + (phase.scorePercentage || 0);
                      }, 0) / activePhases.length
                    );

                    return avgScore;
                  } else {
                    // Khi chọn đợt cụ thể
                    const phaseId = parseInt(selectedPhaseOption.split("-")[1]);

                    // Tìm index của đợt hiện tại
                    const currentPhaseIndex = reportData.phases.findIndex(
                      (p) => p.id_phase === phaseId
                    );

                    // Sử dụng cùng index để lấy đợt tương ứng của tháng trước
                    if (
                      currentPhaseIndex !== -1 &&
                      currentPhaseIndex < prevDept.phases.length
                    ) {
                      const phase = prevDept.phases[currentPhaseIndex];
                      const isPhaseActive = !previousMonthData.phases[
                        currentPhaseIndex
                      ]?.inactiveDepartments?.includes(prevDept.id_department);

                      if (
                        isPhaseActive &&
                        phase &&
                        phase.scorePercentage !== null
                      ) {
                        return phase.scorePercentage;
                      }
                    }
                    return null;
                  }
                }),
                // Tính điểm trung bình tháng trước
                calculateAverageScore(previousMonthData, true),
              ],
              backgroundColor: (context) => {
                if (context.dataIndex === stats.departments.length) {
                  return createDiagonalPattern("rgba(255, 215, 0, 0.8)");
                }

                const dept = stats.departments[context.dataIndex];
                const prevDept = previousMonthData.workshops
                  .flatMap((w) => w.departments)
                  .find((d) => d.name_department === dept.deptName);

                if (!prevDept) return "rgba(25, 118, 210, 0.4)";

                let score;
                let isGreenStar = false;

                if (selectedPhaseOption === "month") {
                  // Logic cho toàn bộ tháng - giữ nguyên logic sao xanh/đỏ
                  const activePhases = prevDept.phases.filter(
                    (phase, index) =>
                      !previousMonthData.phases[
                        index
                      ]?.inactiveDepartments?.includes(prevDept.id_department)
                  );

                  if (activePhases.length > 0) {
                    score = Math.round(
                      activePhases.reduce(
                        (acc, phase) => acc + (phase.scorePercentage || 0),
                        0
                      ) / activePhases.length
                    );

                    // Tính số đợt xanh
                    const greenPhaseCount = activePhases.filter(
                      (phase) =>
                        !phase.has_red_star && phase.scorePercentage >= 80
                    ).length;

                    // Logic xác định sao xanh/đỏ
                    if (activePhases.length === 1) {
                      isGreenStar = true; // Luôn xanh với 1 đợt
                    } else if (activePhases.length === 2) {
                      isGreenStar = greenPhaseCount >= 1 && score >= 80;
                    } else if (activePhases.length === 3) {
                      isGreenStar = greenPhaseCount >= 2 && score >= 80;
                    } else {
                      isGreenStar = greenPhaseCount >= 3 && score >= 80;
                    }
                  }
                } else {
                  // Logic cho đợt cụ thể - chỉ dựa vào điểm và red_star của đợt đó
                  const currentPhaseIndex = reportData.phases.findIndex(
                    (p) =>
                      p.id_phase === parseInt(selectedPhaseOption.split("-")[1])
                  );
                  if (
                    currentPhaseIndex !== -1 &&
                    currentPhaseIndex < prevDept.phases.length
                  ) {
                    const phase = prevDept.phases[currentPhaseIndex];
                    if (
                      phase &&
                      !previousMonthData.phases[
                        currentPhaseIndex
                      ]?.inactiveDepartments?.includes(prevDept.id_department)
                    ) {
                      score = phase.scorePercentage;
                      isGreenStar = !phase.has_red_star && score >= 80;
                    }
                  }
                }

                if (score === null) return "rgba(25, 118, 210, 0.4)";
                return createDiagonalPattern(
                  isGreenStar ? "rgba(0, 153, 0, 0.8)" : "rgba(255, 0, 0, 0.8)"
                );
              },
              borderColor: "rgba(25, 118, 210, 0.8)",
              borderWidth: 1,
              barThickness: 30,
              barPercentage: 0.8,
            },
          ]
        : []),
      // Current month data
      {
        label: "Điểm đạt được",
        data: [...stats.departments.map((d) => d.score), stats.averageScore],
        backgroundColor: (context) => {
          if (context.index === stats.departments.length) {
            return "#FFD700"; // Gold color for average
          }
          const dept = stats.departments[context.index];
          return dept.isGreenStar ? "#009900" : "#FF0000";
        },
        borderColor: (context) => {
          if (context.index === stats.departments.length) {
            return "#000";
          }
          const dept = stats.departments[context.index];
          return dept.isGreenStar ? "#009900" : "#FF0000";
        },
        borderWidth: 2,
        barThickness: 30,
        barPercentage: 0.8,
      },
    ],
  };

  // Update chart options to handle comparison
  const chartOptions = {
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
            if (context.datasetIndex === 0 && showComparison) {
              return `Tháng trước: ${context.parsed.y}%`;
            }
            if (context.dataIndex === stats.departments.length) {
              return [
                `Điểm trung bình: ${context.parsed.y}%`,
                `Tổng số bộ phận: ${stats.totalActiveDepts}`,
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
          if (context.dataIndex === stats.departments.length) {
            return `${value}%`;
          }
          return `${value}%`;
        },
      },
    },
    scales: {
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
        categoryPercentage: 0.8, // Add this to control spacing between groups
        barPercentage: 0.9, // Add this to control spacing within groups
      },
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
    },
  };

  return (
    <Box sx={{ width: "100%", mt: 4, mb: 4 }}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 2,
        }}
      >
        <Typography variant="h5" align="center" sx={{ fontWeight: "bold" }}>
          {isSIGPOnly
            ? "TỔNG HỢP ĐIỂM CÁC BỘ PHẬN SIGP"
            : "TỔNG HỢP ĐIỂM CÁC BỘ PHẬN / 4 XƯỞNG"}
        </Typography>
        {previousMonthData && (
          <Button
            variant="contained"
            color="primary"
            startIcon={<CompareArrowsIcon />}
            onClick={handleComparisonToggle}
            sx={{ ml: 2 }}
          >
            {showComparison ? "Ẩn so sánh" : "So sánh tháng trước"}
          </Button>
        )}
      </Box>

      <Paper elevation={3} sx={{ p: 3, mb: 4 }}>
        <Typography
          variant="h5"
          align="center"
          sx={{
            fontWeight: "bold",
            mb: 3,
          }}
        >
          {isSIGPOnly
            ? `ĐIỂM CÁC BỘ PHẬN SIGP${getPhaseTitle()}`
            : `ĐIỂM CÁC BỘ PHẬN / 4 XƯỞNG${getPhaseTitle()}`}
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
              minWidth: `${Math.max(
                (stats.departments.length + 1) * 80,
                100
              )}px`,
              position: "relative",
            }}
          >
            <Bar data={chartData} options={chartOptions} />
          </Box>
        </Box>
      </Paper>
    </Box>
  );
};

export default CompareMonthsChart;
