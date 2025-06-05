// frontend/src/components/TopErrorsChart.js
import React, { useState, useEffect } from "react";
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";
import { Pie } from "react-chartjs-2";
import { Typography, Box, Paper } from "@mui/material";
import ChartDataLabels from "chartjs-plugin-datalabels";
import API_URL from "../data/api";

ChartJS.register(ArcElement, Tooltip, Legend, ChartDataLabels);

const TopErrorsChart = ({
  month,
  year,
  selectedPhaseOption,
  reportData,
  showOnlySIGP,
}) => {
  const [topErrors, setTopErrors] = useState([]);
  const [showLabels, setShowLabels] = useState(false);

  useEffect(() => {
    const fetchTopErrors = async () => {
      try {
        let url = `${API_URL}/top-errors/${month}/${year}`;
        const params = new URLSearchParams();

        // Thêm phaseId vào query nếu đang chọn một đợt cụ thể
        if (
          selectedPhaseOption &&
          selectedPhaseOption !== "month" &&
          selectedPhaseOption.includes("-")
        ) {
          const phaseId = selectedPhaseOption.split("-")[1];
          params.append("phaseId", phaseId);
        }

        // Thêm filter workshop type
        if (showOnlySIGP) {
          params.append("workshopType", "SIGP");
        } else {
          params.append("workshopType", "VLH");
        }

        // Thêm params vào URL nếu có
        if (params.toString()) {
          url += `?${params.toString()}`;
        }

        const response = await fetch(url);
        const data = await response.json();
        setTopErrors(data);
        // Reset labels khi có dữ liệu mới
        setShowLabels(false);
      } catch (error) {
        console.error("Error fetching top errors:", error);
        setTopErrors([]);
      }
    };

    fetchTopErrors();
  }, [month, year, selectedPhaseOption, showOnlySIGP]);

  const baseChartData = {
    labels: topErrors.map(
      (error) => `${error.codename} (${error.error_count})`
    ),
    datasets: [
      {
        data: topErrors.map((error) => error.error_rate),
        backgroundColor: topErrors.map((_, index) => {
          const hue = 360 * (index / topErrors.length);
          return `hsl(${hue}, 70%, 60%)`;
        }),
        borderColor: "white",
        borderWidth: 2,
      },
    ],
  };

  // Shared legend configuration
  const getLegendConfig = () => ({
    display: true,
    position: "right",
    onClick: () => {},
    labels: {
      font: {
        size: 18,
        weight: "bold",
      },
      padding: 20,
      generateLabels: (chart) => {
        const datasets = chart.data.datasets;
        return datasets[0].data.map((value, index) => ({
          text: `${chart.data.labels[index]}\n${topErrors[index].name_category}`,
          fillStyle: datasets[0].backgroundColor[index],
          hidden: false,
          lineCap: "butt",
          lineDash: [],
          lineDashOffset: 0,
          lineJoin: "miter",
          lineWidth: 1,
          strokeStyle: datasets[0].borderColor,
          pointStyle: "circle",
          datasetIndex: 0,
          index: index,
        }));
      },
    },
  });

  // Shared tooltip configuration
  const getTooltipConfig = () => ({
    callbacks: {
      title: (tooltipItems) => {
        const index = tooltipItems[0].dataIndex;
        const error = topErrors[index];
        return [
          `Hạng mục: ${error.name_category}`,
          `Mã tiêu chí: ${error.codename}`,
          `Tên tiêu chí: ${error.name_criteria}`,
        ];
      },
      label: (context) => {
        const error = topErrors[context.dataIndex];
        return [
          `Tỷ lệ: ${error.error_rate}%`,
          `Số lần vi phạm: ${error.error_count}`,
          `Số bộ phận vi phạm: ${error.departments.length}`,
        ];
      },
      afterBody: (tooltipItems) => {
        const index = tooltipItems[0].dataIndex;
        const error = topErrors[index];
        return [
          "",
          "Các bộ phận:",
          ...error.departments.map((dept) => `- ${dept}`),
        ];
      },
    },
  });

  // Options cho chart không có labels (animation ban đầu)
  const initialOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: 1000,
      easing: "easeInOutQuart",
      onComplete: (chart) => {
        // Hiển thị labels sau khi animation hoàn toàn xong
        setTimeout(() => {
          setShowLabels(true);
        }, 200);
      },
    },
    plugins: {
      legend: getLegendConfig(),
      tooltip: getTooltipConfig(),
      datalabels: {
        display: false, // Không hiển thị labels trong chart ban đầu
      },
    },
  };

  // Datalabels configuration
  const getDataLabelsConfig = () => ({
    display: true,
    color: "black",
    font: {
      weight: "bold",
      size: 18,
    },
    formatter: (value, context) => {
      const error = topErrors[context.dataIndex];
      return `${error.error_count} (${error.error_rate}%)`;
    },
    anchor: "center",
    align: "center",
    rotation: (context) => {
      const chart = context.chart;
      const meta = chart.getDatasetMeta(0);

      // Kiểm tra an toàn để đảm bảo chart đã được render đầy đủ
      if (!meta || !meta.data || !meta.data[context.dataIndex]) {
        return 0; // Trả về 0 độ nếu chưa có dữ liệu
      }

      const arc = meta.data[context.dataIndex];

      // Kiểm tra xem arc có các thuộc tính cần thiết không
      if (
        typeof arc.startAngle === "undefined" ||
        typeof arc.endAngle === "undefined"
      ) {
        return 0; // Trả về 0 độ nếu chưa có góc
      }

      const { startAngle, endAngle } = arc;
      const midAngle = (startAngle + endAngle) / 2; // Góc giữa của phần biểu đồ
      let rotation = (midAngle * 180) / Math.PI; // Chuyển đổi radian sang độ

      // Điều chỉnh góc để chữ không bị lật ngược
      const normalizedAngle = (rotation + 360) % 360; // Chuẩn hóa góc về khoảng 0-360
      if (normalizedAngle > 90 && normalizedAngle < 270) {
        rotation += 180; // Xoay thêm 180 độ nếu góc nằm ở nửa bên trái (90° đến 270°)
      }

      return rotation;
    },
    padding: {
      top: 5,
      bottom: 5,
    },
  });

  // Options cho chart có labels (sau khi animation xong)
  const finalOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false, // Không có animation cho chart thứ 2
    plugins: {
      legend: getLegendConfig(),
      tooltip: getTooltipConfig(),
      datalabels: getDataLabelsConfig(),
    },
  };

  return (
    <Box sx={{ width: "100%", mt: 4, mb: 4 }}>
      <Typography
        variant="h5"
        align="center"
        sx={{ fontWeight: "bold", mb: 2, mt: 4 }}
      >
        THỐNG KÊ TOP 10 LỖI VI PHẠM
      </Typography>

      <Paper elevation={3} sx={{ p: 3 }} data-chart-id="top-errors-chart">
        <Typography
          variant="h5"
          align="center"
          sx={{
            fontWeight: "bold",
            mb: 3,
          }}
        >
          {showOnlySIGP ? "TOP 10 LỖI SIGP" : "TOP 10 LỖI"}
          {selectedPhaseOption !== "month" &&
            reportData?.phases &&
            ` - ${
              reportData.phases.find(
                (p) =>
                  p.id_phase === parseInt(selectedPhaseOption.split("-")[1])
              )?.name_phase || ""
            }`}
        </Typography>
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            height: "500px",
          }}
        >
          {topErrors.length > 0 ? (
            showLabels ? (
              <Pie key="final" data={baseChartData} options={finalOptions} />
            ) : (
              <Pie
                key="initial"
                data={baseChartData}
                options={initialOptions}
              />
            )
          ) : (
            <Typography variant="h6" color="text.secondary">
              Không có dữ liệu
            </Typography>
          )}
        </Box>
      </Paper>
    </Box>
  );
};

export default TopErrorsChart;
