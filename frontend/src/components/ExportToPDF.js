// frontend/src/components/ExportToPDF.js
export default class ExportToPDF {
  constructor(
    month,
    year,
    selectedPhaseOption = "month",
    reportData = { phases: [] }
  ) {
    this.month = month;
    this.year = year;
    this.selectedPhaseOption = selectedPhaseOption;
    this.reportData = reportData;
  }

  addPrintStyles() {
    const style = document.createElement("style");
    style.id = "print-styles";
    style.textContent = `
      @media print {
        @page {
          size: landscape;
          margin: 8mm;
        }

        body {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          background-color: white !important;
        }

        body > *:not(#print-container) {
          display: none !important;
        }

        #print-container {
          display: block !important;
          width: 100% !important;
          background: white !important;
          box-sizing: border-box !important;
        }

        .chart-page {
          page-break-before: always;
          page-break-inside: avoid;
          min-height: calc(100vh - 16mm) !important;
          width: 100% !important;
          display: flex !important;
          flex-direction: column !important;
          justify-content: center !important;
          align-items: center !important;
          box-sizing: border-box !important;
          padding: 0 !important;
        }

        .chart-page:first-child {
          page-break-before: avoid;
        }

        .chart-title {
          font-size: 20pt !important;
          font-weight: bold !important;
          text-align: center !important;
          margin: 0 0 10mm 0 !important;
          color: black !important;
          display: block !important;
          width: 100% !important;
        }

        .chart-container {
          width: 98% !important;
          height: 82vh !important;
          display: flex !important;
          justify-content: center !important;
          align-items: center !important;
          margin: 0 auto !important;
          box-sizing: border-box !important;
        }

        canvas {
          max-width: 100% !important;
          max-height: 100% !important;
          height: auto !important;
          display: block !important;
          margin: 0 auto !important;
        }

        [data-chart-id="green-star-chart"] .chart-container,
        [data-chart-id="error-stats-chart"] .chart-container {
          height: 85vh !important;
        }

        /* Remove other titles */
        .MuiTypography-root:not(.chart-title) {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  removePrintStyles() {
    document.getElementById("print-styles")?.remove();
    document.getElementById("print-container")?.remove();
  }

  getPhaseTitle() {
    if (!this.selectedPhaseOption || this.selectedPhaseOption === "month") {
      return "";
    }

    try {
      const phaseId = this.selectedPhaseOption.split("-")[1];
      const phase = this.reportData?.phases?.find(
        (p) => p.id_phase === parseInt(phaseId)
      );
      return phase ? ` - ${phase.name_phase}` : "";
    } catch (error) {
      console.error("Error getting phase title:", error);
      return "";
    }
  }

  getChartTitle(elementId) {
    // Log ID để debug
    console.log("Processing chart ID:", elementId);

    // Kiểm tra xem có phải chế độ SIGP không (có thể truyền qua constructor)
    const isSIGPOnly = this.charts?.some((chart) =>
      chart.dataset.chartId?.includes("sigp")
    );

    // Map chart IDs
    const titles = {
      // Main workshop score charts
      "score-chart-xuong1": `% ĐIỂM ĐẠT - MÀU SAO XƯỞNG 1${this.getPhaseTitle()}`,
      "score-chart-xuong2": `% ĐIỂM ĐẠT - MÀU SAO XƯỞNG 2${this.getPhaseTitle()}`,
      "score-chart-xuong3": `% ĐIỂM ĐẠT - MÀU SAO XƯỞNG 3${this.getPhaseTitle()}`,
      "score-chart-xuong4": `% ĐIỂM ĐẠT - MÀU SAO XƯỞNG 4${this.getPhaseTitle()}`,
      "score-chart-support": `% ĐIỂM ĐẠT - MÀU SAO XƯỞNG CẮT, KHO TP, KHO NPL${this.getPhaseTitle()}`,
      "score-chart-phongban": `% ĐIỂM ĐẠT - MÀU SAO PHÒNG BAN${this.getPhaseTitle()}`,
      "score-chart-sigp": `% ĐIỂM ĐẠT - MÀU SAO SIGP${this.getPhaseTitle()}`,

      // Knockout charts
      "knockout-chart-xuong1": `HẠNG MỤC ĐIỂM LIỆT XƯỞNG 1${this.getPhaseTitle()}`,
      "knockout-chart-xuong2": `HẠNG MỤC ĐIỂM LIỆT XƯỞNG 2${this.getPhaseTitle()}`,
      "knockout-chart-xuong3": `HẠNG MỤC ĐIỂM LIỆT XƯỞNG 3${this.getPhaseTitle()}`,
      "knockout-chart-xuong4": `HẠNG MỤC ĐIỂM LIỆT XƯỞNG 4${this.getPhaseTitle()}`,
      "knockout-chart-sigp": `HẠNG MỤC ĐIỂM LIỆT SIGP${this.getPhaseTitle()}`,

      // Workshop stats
      "green-star-chart": isSIGPOnly
        ? `BỘ PHẬN ĐẠT SAO XANH SIGP${this.getPhaseTitle()}`
        : `BỘ PHẬN ĐẠT SAO XANH / 4 XƯỞNG${this.getPhaseTitle()}`,
      "error-stats-chart": isSIGPOnly
        ? `% HẠNG MỤC ĐIỂM LIỆT CÁC BỘ PHẬN SIGP${this.getPhaseTitle()}`
        : `% HẠNG MỤC ĐIỂM LIỆT CÁC BỘ PHẬN / 4 XƯỞNG${this.getPhaseTitle()}`,

      // Top errors chart
      "top-errors-chart": isSIGPOnly
        ? `TOP 10 LỖI SIGP${this.getPhaseTitle()}`
        : `TOP 10 LỖI${this.getPhaseTitle()}`,

      // Compare Months Chart
      "compare-months-chart": isSIGPOnly
        ? `SO SÁNH ĐIỂM CÁC BỘ PHẬN SIGP${this.getPhaseTitle()}`
        : `SO SÁNH ĐIỂM CÁC BỘ PHẬN / 4 XƯỞNG${this.getPhaseTitle()}`,
    };

    return titles[elementId] || elementId;
  }

  async captureChart(chartElement, title) {
    return new Promise((resolve) => {
      const canvas = chartElement.querySelector("canvas");
      if (!canvas) {
        resolve(null);
        return;
      }

      // Create page container
      const pageContainer = document.createElement("div");
      pageContainer.className = "chart-page";

      // Add title
      const titleElement = document.createElement("div");
      titleElement.className = "chart-title";
      titleElement.textContent = title;
      pageContainer.appendChild(titleElement);

      // Create chart container
      const chartContainer = document.createElement("div");
      chartContainer.className = "chart-container";

      // Clone canvas
      const newCanvas = canvas.cloneNode(true);
      const ctx = newCanvas.getContext("2d");
      ctx.drawImage(canvas, 0, 0);
      chartContainer.appendChild(newCanvas);

      pageContainer.appendChild(chartContainer);
      resolve(pageContainer);
    });
  }

  async createPrintContainer(refs) {
    const container = document.createElement("div");
    container.id = "print-container";
    container.style.display = "none";

    // Lưu tất cả charts để kiểm tra mode
    this.charts = [
      ...refs.scoreChartRef.current.querySelectorAll(".MuiCard-root"),
      ...refs.knockoutChartRef.current.querySelectorAll(".MuiCard-root"),
      ...refs.workshopStatsRef.current.querySelectorAll(
        ".MuiCard-root, .MuiPaper-root"
      ),
      ...refs.topErrorsRef.current.querySelectorAll(".MuiPaper-root"),
    ];

    // Capture Score Charts (6 charts)
    const scoreCharts =
      refs.scoreChartRef.current.querySelectorAll(".MuiCard-root");
    for (const chart of scoreCharts) {
      const chartId = chart.dataset.chartId || "score-chart";
      const chartPage = await this.captureChart(
        chart,
        this.getChartTitle(chartId)
      );
      if (chartPage) container.appendChild(chartPage);
    }

    // Capture Knockout Charts (4 charts)
    const knockoutCharts =
      refs.knockoutChartRef.current.querySelectorAll(".MuiCard-root");
    for (const chart of knockoutCharts) {
      const chartId = chart.dataset.chartId || "knockout-chart";
      const chartPage = await this.captureChart(
        chart,
        this.getChartTitle(chartId)
      );
      if (chartPage) container.appendChild(chartPage);
    }

    // Capture Workshop Stats Charts (2 charts)
    const workshopCharts = refs.workshopStatsRef.current.querySelectorAll(
      ".MuiCard-root, .MuiPaper-root"
    );
    for (const chart of workshopCharts) {
      const chartId = chart.dataset.chartId || "workshop-chart";
      const chartPage = await this.captureChart(
        chart,
        this.getChartTitle(chartId)
      );
      if (chartPage) container.appendChild(chartPage);
    }

    // Capture Top Errors Chart if ref exists
    const topErrorsChart =
      refs.topErrorsRef.current.querySelectorAll(".MuiPaper-root");
    for (const chart of topErrorsChart) {
      const chartId = chart.dataset.chartId || "top-errors-chart";
      const chartPage = await this.captureChart(
        chart,
        this.getChartTitle(chartId)
      );
      if (chartPage) container.appendChild(chartPage);
    }

    // Capture Compare Months Chart with comparison mode
    if (refs.compareMonthsRef.current) {
      // Tìm nút "So sánh tháng trước"
      const compareButton =
        refs.compareMonthsRef.current.querySelector("button");
      if (compareButton) {
        // Kiểm tra nếu chưa bật chế độ so sánh thì click nút
        const isComparing = compareButton.textContent.includes("Ẩn so sánh");
        if (!isComparing) {
          compareButton.click();
        }

        // Đợi một chút để chart cập nhật
        await new Promise((resolve) => setTimeout(resolve, 500));

        // Capture chart
        const chart =
          refs.compareMonthsRef.current.querySelector(".MuiPaper-root");
        if (chart) {
          const chartPage = await this.captureChart(
            chart,
            this.getChartTitle("compare-months-chart")
          );
          if (chartPage) container.appendChild(chartPage);
        }

        // Trả lại trạng thái ban đầu nếu đã thay đổi
        if (!isComparing) {
          compareButton.click();
        }
      }
    }

    document.body.appendChild(container);
    return container;
  }

  async generatePdf(refs) {
    return new Promise((resolve) => {
      try {
        setTimeout(async () => {
          await this.createPrintContainer(refs);
          this.addPrintStyles();

          const handleAfterPrint = () => {
            window.removeEventListener("afterprint", handleAfterPrint);
            this.removePrintStyles();
            resolve();
          };
          window.addEventListener("afterprint", handleAfterPrint);

          // Đổi tên file theo chế độ
          const isSIGPOnly = this.charts?.some((chart) =>
            chart.dataset.chartId?.includes("sigp")
          );
          const filePrefix = isSIGPOnly
            ? "Bao_cao_bieu_do_KSNB_SIGP"
            : "Bao_cao_bieu_do_KSNB_VLH";
          document.title = `${filePrefix}_Thang_${this.month}_${this.year}`;

          setTimeout(() => {
            window.print();
          }, 500);
        }, 1000);
      } catch (error) {
        console.error("Error during PDF generation:", error);
        this.removePrintStyles();
        resolve();
      }
    });
  }

  validateRefs(refs) {
    const requiredRefs = [
      "scoreChartRef",
      "knockoutChartRef",
      "workshopStatsRef",
      "topErrorsRef",
    ];
    return requiredRefs.every((ref) => refs[ref]?.current);
  }
}
