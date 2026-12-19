// frontend/src/components/ExportToImagePDF.js
import React, { useState, useEffect } from "react";
import { Button, Checkbox, Modal } from "antd";
import { PictureOutlined, StarFilled } from "@ant-design/icons";
import logoVLH from "../assets/logo_vlh.jpg";

const StarIcon = ({ color }) => (
  <StarFilled style={{ fontSize: 14, marginLeft: 4, color }} />
);

const ExportToImagePDF = ({
  reportData,
  month,
  year,
  isSIGPOnly,
  convertToGdriveImageUrl,
  violationImages,
}) => {
  const [isExporting, setIsExporting] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  // State cho error dialog
  const [errorDialog, setErrorDialog] = useState({
    open: false,
    title: "",
    message: "",
  });

  // State cho các tùy chọn
  const [selectedPhases, setSelectedPhases] = useState([]);
  const [selectedWorkshops, setSelectedWorkshops] = useState([]);
  const [selectedDepartments, setSelectedDepartments] = useState([]);

  // State cho filter sao
  const [filterGreenStarOnly, setFilterGreenStarOnly] = useState(false);
  const [filterRedStarOnly, setFilterRedStarOnly] = useState(false);

  // State để lưu mapping department -> phases khi dùng star filter
  const [starFilterMapping, setStarFilterMapping] = useState({});

  // Add orientation state
  const [orientation, setOrientation] = useState("landscape");

  // Reset selections when dialog opens
  useEffect(() => {
    if (isDialogOpen) {
      setSelectedPhases([]);
      setSelectedWorkshops([]);
      setSelectedDepartments([]);
      setFilterGreenStarOnly(false);
      setFilterRedStarOnly(false);
      setStarFilterMapping({});
    }
  }, [isDialogOpen]);

  // Get available workshops based on SIGP mode
  const availableWorkshops = (reportData?.workshops || []).filter(
    (workshop) => {
      return isSIGPOnly
        ? workshop.workshopName === "SIGP"
        : workshop.workshopName !== "SIGP";
    }
  );

  // Get all departments with workshop info
  const availableDepartments = availableWorkshops.flatMap((w) =>
    w.departments.map((d) => ({
      ...d,
      workshopName: w.workshopName,
    }))
  );

  // Handle workshop selection
  const handleWorkshopChange = (workshopName) => {
    const workshop = availableWorkshops.find(
      (w) => w.workshopName === workshopName
    );

    // Check if workshop has data for selected phases
    if (!workshopHasDataForPhases(workshop, selectedPhases)) {
      return; // Don't allow selection if no data
    }

    const isCurrentlySelected = selectedWorkshops.includes(workshopName);
    const newSelectedWorkshops = isCurrentlySelected
      ? selectedWorkshops.filter((w) => w !== workshopName)
      : [...selectedWorkshops, workshopName];

    setSelectedWorkshops(newSelectedWorkshops);

    // Auto-select/deselect all departments in this workshop that have data
    if (workshop) {
      const workshopDeptIds = workshop.departments
        .filter((dept) =>
          departmentHasDataForPhases(
            workshop.workshopName,
            dept.name_department,
            selectedPhases
          )
        )
        .map((d) => d.id_department);

      if (isCurrentlySelected) {
        // Remove all departments of this workshop
        setSelectedDepartments((prev) =>
          prev.filter((deptId) => !workshopDeptIds.includes(deptId))
        );
      } else {
        // Add all departments of this workshop that have data
        setSelectedDepartments((prev) => [
          ...new Set([...prev, ...workshopDeptIds]),
        ]);
      }
    }
  };

  // Handle department selection
  const handleDepartmentChange = (departmentId) => {
    const dept = availableDepartments.find(
      (d) => d.id_department === departmentId
    );

    // Check if department has data for selected phases
    if (
      !departmentHasDataForPhases(
        dept.workshopName,
        dept.name_department,
        selectedPhases
      )
    ) {
      return; // Don't allow selection if no data
    }

    const newSelectedDepartments = selectedDepartments.includes(departmentId)
      ? selectedDepartments.filter((d) => d !== departmentId)
      : [...selectedDepartments, departmentId];

    setSelectedDepartments(newSelectedDepartments);

    // Update workshop selection based on department selection
    if (dept) {
      const workshop = availableWorkshops.find(
        (w) => w.workshopName === dept.workshopName
      );
      if (workshop) {
        const workshopDeptIds = workshop.departments
          .filter((d) =>
            departmentHasDataForPhases(
              workshop.workshopName,
              d.name_department,
              selectedPhases
            )
          )
          .map((d) => d.id_department);
        const selectedDeptInWorkshop = newSelectedDepartments.filter((id) =>
          workshopDeptIds.includes(id)
        );

        // If all available departments in workshop are selected, select the workshop
        if (
          selectedDeptInWorkshop.length === workshopDeptIds.length &&
          workshopDeptIds.length > 0
        ) {
          if (!selectedWorkshops.includes(dept.workshopName)) {
            setSelectedWorkshops((prev) => [...prev, dept.workshopName]);
          }
        } else {
          // If not all departments are selected, deselect the workshop
          setSelectedWorkshops((prev) =>
            prev.filter((w) => w !== dept.workshopName)
          );
        }
      }
    }
  };

  // Handle phase selection
  const handlePhaseChange = (phaseName) => {
    const newSelectedPhases = selectedPhases.includes(phaseName)
      ? selectedPhases.filter((p) => p !== phaseName)
      : [...selectedPhases, phaseName];

    setSelectedPhases(newSelectedPhases);

    // Auto-remove workshops and departments that don't have data for the new phase selection
    if (newSelectedPhases.length > 0) {
      // Remove workshops that don't have data
      const validWorkshops = selectedWorkshops.filter((workshopName) => {
        const workshop = availableWorkshops.find(
          (w) => w.workshopName === workshopName
        );
        return (
          workshop && workshopHasDataForPhases(workshop, newSelectedPhases)
        );
      });
      setSelectedWorkshops(validWorkshops);

      // Remove departments that don't have data
      const validDepartments = selectedDepartments.filter((deptId) => {
        const dept = availableDepartments.find(
          (d) => d.id_department === deptId
        );
        return (
          dept &&
          departmentHasDataForPhases(
            dept.workshopName,
            dept.name_department,
            newSelectedPhases
          )
        );
      });
      setSelectedDepartments(validDepartments);

      // Apply star filter if any filter is active
      if (filterGreenStarOnly || filterRedStarOnly) {
        // Re-apply star filter completely with new phases
        setTimeout(
          () =>
            applyStarFilter(
              filterGreenStarOnly,
              filterRedStarOnly,
              newSelectedPhases
            ),
          0
        );
      }
    } else {
      // If no phases selected, clear star filters
      setFilterGreenStarOnly(false);
      setFilterRedStarOnly(false);
      setStarFilterMapping({});
    }
  };

  // Handle clear all phases
  const handleClearAllPhases = () => {
    setSelectedPhases([]);
    // Clear star filters when no phases selected
    setFilterGreenStarOnly(false);
    setFilterRedStarOnly(false);
    setStarFilterMapping({});
  };

  // Handle select all phases
  const handleSelectAllPhases = () => {
    const allPhaseNames =
      reportData?.phases?.map((phase) => phase.name_phase) || [];
    setSelectedPhases(allPhaseNames);
  };

  // Handle select all workshops and departments
  const handleSelectAllWorkshops = () => {
    // Only select workshops that have data for selected phases
    const availableWorkshopsWithData = availableWorkshops.filter((workshop) =>
      workshopHasDataForPhases(workshop, selectedPhases)
    );

    const allWorkshopNames = availableWorkshopsWithData.map(
      (w) => w.workshopName
    );
    const allDepartmentIds = availableWorkshopsWithData.flatMap((w) =>
      w.departments
        .filter((dept) =>
          departmentHasDataForPhases(
            w.workshopName,
            dept.name_department,
            selectedPhases
          )
        )
        .map((d) => d.id_department)
    );

    setSelectedWorkshops(allWorkshopNames);
    setSelectedDepartments(allDepartmentIds);
  };

  // Handle clear all workshops and departments
  const handleClearAllWorkshops = () => {
    setSelectedWorkshops([]);
    setSelectedDepartments([]);
  };

  // Handle star filter changes
  const handleGreenStarFilterChange = (checked) => {
    setFilterGreenStarOnly(checked);
    if (checked) {
      setFilterRedStarOnly(false); // Uncheck red star filter
      applyStarFilter(true, false);
    } else {
      setStarFilterMapping({}); // Clear mapping when unchecked
    }
  };

  const handleRedStarFilterChange = (checked) => {
    setFilterRedStarOnly(checked);
    if (checked) {
      setFilterGreenStarOnly(false); // Uncheck green star filter
      applyStarFilter(false, true);
    } else {
      setStarFilterMapping({}); // Clear mapping when unchecked
    }
  };

  // Handle orientation change to ensure only one is selected
  const handleOrientationChange = (newOrientation) => {
    setOrientation(newOrientation);
  };

  const applyStarFilter = (
    greenOnly,
    redOnly,
    phasesToCheck = selectedPhases
  ) => {
    if (phasesToCheck.length === 0) return;

    const filteredDepartments = [];
    const mapping = {};

    availableWorkshops.forEach((workshop) => {
      workshop.departments.forEach((dept) => {
        const deptData = findDepartmentData(dept.id_department);
        if (deptData) {
          // Check if department has data for the phases to check
          const hasData = departmentHasDataForPhases(
            workshop.workshopName,
            dept.name_department,
            phasesToCheck
          );

          if (hasData) {
            const matchingPhases = [];

            // Check each phase for this department
            phasesToCheck.forEach((phaseName) => {
              const phaseIndex = reportData?.phases?.findIndex(
                (p) => p.name_phase === phaseName
              );
              if (phaseIndex !== -1 && deptData.phases[phaseIndex]) {
                const phaseData = deptData.phases[phaseIndex];
                const isInactive =
                  reportData?.inactiveDepartments?.[
                    reportData.phases[phaseIndex]?.id_phase
                  ]?.[deptData.id_department];

                if (!isInactive) {
                  const hasGreenStar =
                    !phaseData.has_red_star && phaseData.scorePercentage >= 80;
                  const hasRedStar =
                    phaseData.has_red_star || phaseData.scorePercentage < 80;

                  if ((greenOnly && hasGreenStar) || (redOnly && hasRedStar)) {
                    matchingPhases.push(phaseName);
                  }
                }
              }
            });

            // If department has matching phases, add it to selection
            if (matchingPhases.length > 0) {
              filteredDepartments.push(dept.id_department);
              mapping[dept.id_department] = matchingPhases;
            }
          }
        }
      });
    });

    setSelectedDepartments(filteredDepartments);
    setSelectedWorkshops([]); // Clear workshop selections when using star filter
    setStarFilterMapping(mapping);
  };

  // Helper function to show error dialog
  const showErrorDialog = (title, message) => {
    setErrorDialog({
      open: true,
      title,
      message,
    });
  };

  // Helper function to create header HTML
  const createHeaderHTML = (title) => {
    return `
      <div class="header-row">
        <div class="company-logo">
          <img src="${logoVLH}" />
        </div>
        <div class="company-name">CÔNG TY TNHH MAY<br/>VIỆT LONG HƯNG</div>
      </div>
      <div class="report-title">${title}</div>
    `;
  };

  // Helper function to create images HTML
  const createImagesHTML = (images, convertToGdriveImageUrl) => {
    const beforeUrls = images.before
      ? convertToGdriveImageUrl(images.before)
      : [];
    const afterUrls = images.after ? convertToGdriveImageUrl(images.after) : [];

    return {
      html: `
        <div class="criteria-title">${images.codename} - ${
        images.criterionName
      }</div>
        <div class="images-content">
          <div class="images-row">
            <div class="image-column">
              <div class="image-header violation-label">Ảnh vi phạm:</div>
              <!-- Ghi chú vi phạm -->
              <div class="note-section violation-note">
                <div class="note-header">Ghi chú vi phạm:</div>
                <div class="note-content">${
                  images.note_before || "Không có ghi chú vi phạm"
                }</div>
              </div>
              <div class="images-grid">
                ${
                  beforeUrls.length > 0
                    ? beforeUrls
                        .map(
                          (url) => `
                    <div class="image-wrapper">
                      <img src="${url}" alt="Ảnh vi phạm"/>
                    </div>`
                        )
                        .join("")
                    : '<div class="no-image">Không có ảnh vi phạm</div>'
                }
              </div>
            </div>
            
            <div class="image-column">
              <div class="image-header fix-label">Ảnh sau khắc phục:</div>
              <!-- Ghi chú khắc phục -->
              <div class="note-section remediation-note">
                <div class="note-header">Ghi chú khắc phục:</div>
                <div class="note-content">${
                  images.note_after || "Không có ghi chú khắc phục"
                }</div>
              </div>
              <div class="images-grid">
                ${
                  afterUrls.length > 0
                    ? afterUrls
                        .map(
                          (url) => `
                    <div class="image-wrapper">
                      <img src="${url}" alt="Ảnh khắc phục"/>
                    </div>`
                        )
                        .join("")
                    : '<div class="no-image">Không có ảnh khắc phục</div>'
                }
              </div>
            </div>
          </div>
        </div>
      `,
      urls: [...beforeUrls, ...afterUrls],
    };
  };

  // Helper function to preload images
  const preloadImages = (urls) => {
    return urls.map((url) => {
      const img = new Image();
      return new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
        img.src = url;
      });
    });
  };

  // Helper function to create and setup print container
  const createPrintContainer = (containerId, headerTitle) => {
    const printContainer = document.createElement("div");
    printContainer.id = containerId;
    document.body.appendChild(printContainer);

    // Add header
    const header = document.createElement("div");
    header.className = "pdf-header";
    header.innerHTML = createHeaderHTML(headerTitle);
    printContainer.appendChild(header);

    // Add content container
    const content = document.createElement("div");
    content.className = "print-content";
    printContainer.appendChild(content);

    return { printContainer, content };
  };

  // Helper function to check if a workshop/department has data for selected phases
  const hasDataForPhases = (workshopName, departmentName, selectedPhases) => {
    if (
      !violationImages[workshopName] ||
      !violationImages[workshopName][departmentName]
    ) {
      return false;
    }

    // Check if any of the selected phases have data for this department
    return selectedPhases.some((phaseName) => {
      const phaseData =
        violationImages[workshopName][departmentName][phaseName];
      return phaseData && Object.keys(phaseData).length > 0;
    });
  };

  // Helper function to check if a workshop has any data for selected phases
  const workshopHasDataForPhases = (workshop, selectedPhases) => {
    if (selectedPhases.length === 0) return true; // If no phases selected, all workshops are available

    return workshop.departments.some((dept) =>
      hasDataForPhases(
        workshop.workshopName,
        dept.name_department,
        selectedPhases
      )
    );
  };

  // Helper function to check if a department has data for selected phases
  const departmentHasDataForPhases = (
    workshopName,
    departmentName,
    selectedPhases
  ) => {
    if (selectedPhases.length === 0) return true; // If no phases selected, all departments are available

    return hasDataForPhases(workshopName, departmentName, selectedPhases);
  };

  const getDepartmentStarColors = (dept, selectedPhases) => {
    if (!dept.phases || selectedPhases.length === 0) return [];

    const starData = [];

    // Use original phase order from reportData instead of selectedPhases order
    reportData?.phases?.forEach((phase, phaseIndex) => {
      if (selectedPhases.includes(phase.name_phase)) {
        if (dept.phases[phaseIndex]) {
          const phaseData = dept.phases[phaseIndex];
          const isInactive =
            reportData?.inactiveDepartments?.[phase.id_phase]?.[
              dept.id_department
            ];

          if (!isInactive) {
            // Individual phase star color logic
            const showGreenStar =
              !phaseData.has_red_star && phaseData.scorePercentage >= 80;
            starData.push({
              phaseNumber: phaseIndex + 1, // Phase number (1, 2, 3, 4)
              color: showGreenStar ? "#009900" : "#FF0000",
              isGreen: showGreenStar,
            });
          }
        }
      }
    });

    return starData;
  };

  // Helper function to find department data from reportData
  const findDepartmentData = (departmentId) => {
    for (const workshop of availableWorkshops) {
      const dept = workshop.departments.find(
        (d) => d.id_department === departmentId
      );
      if (dept) {
        return dept;
      }
    }
    return null;
  };

  // Main export function
  const handleExportPDF = async () => {
    if (isExporting) return;
    setIsExporting(true);

    try {
      // Basic validation
      if (
        selectedPhases.length === 0 ||
        (selectedWorkshops.length === 0 && selectedDepartments.length === 0)
      ) {
        showErrorDialog(
          "Lỗi lựa chọn",
          "Vui lòng chọn ít nhất một đợt kiểm tra và một xưởng/bộ phận để xuất PDF hình ảnh"
        );
        return;
      }

      // Create PDF title with phases in original order
      const orderedSelectedPhases =
        reportData?.phases
          ?.filter((phase) => selectedPhases.includes(phase.name_phase))
          .map((phase) => phase.name_phase) || [];

      // Create phase title with each phase on a new line
      const phaseTitle =
        orderedSelectedPhases.length > 0
          ? orderedSelectedPhases.join("<br/>")
          : "";

      const pdfTitle = isSIGPOnly
        ? `BÁO CÁO KHẮC PHỤC<br/>KIỂM SOÁT HỆ THỐNG TUÂN THỦ SIGP<br/>${phaseTitle}`
        : `BÁO CÁO KHẮC PHỤC<br/>KIỂM SOÁT HỆ THỐNG TUÂN THỦ<br/>${phaseTitle}`;

      // Filter violation images by custom selection
      const filteredData = filterDataByCustomSelection(
        violationImages,
        selectedPhases,
        selectedWorkshops,
        selectedDepartments,
        availableDepartments
      );

      // Proceed with export directly
      await proceedWithExport(filteredData, pdfTitle);
    } catch (error) {
      console.error("Error exporting PDF:", error);
      showErrorDialog(
        "Lỗi xuất PDF",
        "Có lỗi xảy ra khi xuất PDF. Vui lòng thử lại."
      );
    } finally {
      setTimeout(() => {
        setIsExporting(false);
      }, 1000);
    }
  };

  // Separate function to handle the actual export process
  const proceedWithExport = async (filteredData, pdfTitle) => {
    try {
      const { printContainer, content } = createPrintContainer(
        "print-container-custom-images",
        pdfTitle
      );
      const loadImagePromises = [];

      // Generate content based on filtered data in original order
      const orderedWorkshops =
        reportData?.workshops
          ?.filter((workshop) => filteredData[workshop.workshopName])
          .map((workshop) => workshop.workshopName) || [];

      orderedWorkshops.forEach((workshopName) => {
        const departments = filteredData[workshopName];
        if (!departments) return;

        // Create workshop section
        const workshopSection = document.createElement("div");
        workshopSection.className = "workshop-section";
        workshopSection.innerHTML = `<div class="workshop-title">${workshopName}</div>`;

        // Get departments in original order for this workshop
        const workshop = reportData.workshops.find(
          (w) => w.workshopName === workshopName
        );
        const orderedDepartments =
          workshop?.departments
            ?.filter((dept) => departments[dept.name_department])
            .map((dept) => dept.name_department) || [];

        orderedDepartments.forEach((deptName) => {
          const phases = departments[deptName];
          if (!phases) return;

          const deptSection = document.createElement("div");
          deptSection.className = "department-section";
          deptSection.innerHTML = `<div class="department-title">${deptName}</div>`;

          // Get phases in original order
          const orderedPhases =
            reportData?.phases
              ?.filter((phase) => phases[phase.name_phase])
              .map((phase) => phase.name_phase) || [];

          orderedPhases.forEach((phaseName) => {
            const criteria = phases[phaseName];
            if (!criteria) return;

            const phaseSection = document.createElement("div");
            phaseSection.className = "phase-section";
            phaseSection.innerHTML = `<div class="phase-title">${phaseName}</div>`;

            Object.entries(criteria).forEach(([criteriaId, images]) => {
              const criteriaSection = document.createElement("div");
              criteriaSection.className = "criteria-section";

              const { html, urls } = createImagesHTML(
                images,
                convertToGdriveImageUrl
              );
              criteriaSection.innerHTML = html;

              // Preload images
              loadImagePromises.push(...preloadImages(urls));

              // Set data attribute for department name with workshop name and phase name included
              criteriaSection.setAttribute(
                "data-department-name",
                `${workshopName} - ${deptName} - ${phaseName}`
              );
              phaseSection.appendChild(criteriaSection);
            });
            deptSection.appendChild(phaseSection);
          });
          workshopSection.appendChild(deptSection);
        });
        content.appendChild(workshopSection);
      });

      // Wait for all images to load
      await Promise.all(loadImagePromises);

      // Add print styles
      const style = document.createElement("style");
      style.id = "print-styles-custom-images";
      style.textContent = getPrintStyles();
      document.head.appendChild(style);

      // Set filename
      const filePrefix = isSIGPOnly
        ? "Bao_cao_khac_phuc_kiem_soat_he_thong_tuan_thu_SIGP_thang"
        : "Bao_cao_khac_phuc_kiem_soat_he_thong_tuan_thu_thang";
      document.title = `${filePrefix}_${month}_${year}`;

      // Print
      window.print();

      // Cleanup
      document.head.removeChild(style);
      document.body.removeChild(printContainer);

      // Close dialog after successful export
      setIsDialogOpen(false);
    } catch (error) {
      console.error("Error exporting PDF:", error);
      showErrorDialog(
        "Lỗi xuất PDF",
        "Có lỗi xảy ra khi xuất PDF. Vui lòng thử lại."
      );
    }
  };

  // Filter functions
  const filterDataByPhases = (data, phases) => {
    const filtered = {};

    // Get phases in original order from reportData
    const orderedPhases =
      reportData?.phases
        ?.filter((phase) => phases.includes(phase.name_phase))
        .map((phase) => phase.name_phase) || [];

    Object.entries(data).forEach(([workshopName, departments]) => {
      const filteredDepartments = {};
      Object.entries(departments).forEach(([deptName, phaseData]) => {
        const filteredPhases = {};
        // Use ordered phases instead of the selection order
        orderedPhases.forEach((phaseName) => {
          if (phaseData[phaseName]) {
            filteredPhases[phaseName] = phaseData[phaseName];
          }
        });
        if (Object.keys(filteredPhases).length > 0) {
          filteredDepartments[deptName] = filteredPhases;
        }
      });
      if (Object.keys(filteredDepartments).length > 0) {
        filtered[workshopName] = filteredDepartments;
      }
    });
    return filtered;
  };

  const filterDataByWorkshops = (data, workshops) => {
    const filtered = {};

    // Get workshops in original order from reportData
    const orderedWorkshops =
      reportData?.workshops
        ?.filter((workshop) => workshops.includes(workshop.workshopName))
        .map((workshop) => workshop.workshopName) || [];

    // Use ordered workshops instead of the selection order
    orderedWorkshops.forEach((workshopName) => {
      if (data[workshopName]) {
        filtered[workshopName] = data[workshopName];
      }
    });
    return filtered;
  };

  const filterDataByDepartments = (
    data,
    departmentIds,
    availableDepartments
  ) => {
    const filtered = {};
    const selectedDeptNames = availableDepartments
      .filter((d) => departmentIds.includes(d.id_department))
      .map((d) => ({ name: d.name_department, workshop: d.workshopName }));

    // Group selected departments by workshop
    const deptsByWorkshop = {};
    selectedDeptNames.forEach((dept) => {
      if (!deptsByWorkshop[dept.workshop]) {
        deptsByWorkshop[dept.workshop] = [];
      }
      deptsByWorkshop[dept.workshop].push(dept.name);
    });

    // Process each workshop that has selected departments
    Object.entries(deptsByWorkshop).forEach(([workshopName, deptNames]) => {
      if (data[workshopName]) {
        const filteredDepartments = {};

        // Add only the selected departments from this workshop
        deptNames.forEach((deptName) => {
          if (data[workshopName][deptName]) {
            filteredDepartments[deptName] = data[workshopName][deptName];
          }
        });

        if (Object.keys(filteredDepartments).length > 0) {
          filtered[workshopName] = filteredDepartments;
        }
      }
    });

    return filtered;
  };

  const filterDataByCustomSelection = (
    data,
    phases,
    workshops,
    departmentIds,
    availableDepartments
  ) => {
    let filtered = data;

    // If both workshops and departments are selected, we need to handle them differently
    if (workshops.length > 0 && departmentIds.length > 0) {
      // First filter by workshops
      filtered = filterDataByWorkshops(filtered, workshops);
      // Then filter by departments within those workshops
      filtered = filterDataByDepartments(
        filtered,
        departmentIds,
        availableDepartments
      );
    } else if (workshops.length > 0) {
      // Only workshops selected
      filtered = filterDataByWorkshops(filtered, workshops);
    } else if (departmentIds.length > 0) {
      // Only departments selected - filter by departments directly
      filtered = filterDataByDepartments(
        filtered,
        departmentIds,
        availableDepartments
      );
    }

    // Filter by phases if selected
    if (phases.length > 0) {
      filtered = filterDataByPhases(filtered, phases);
    }

    // Apply star filter mapping if active
    if (
      (filterGreenStarOnly || filterRedStarOnly) &&
      Object.keys(starFilterMapping).length > 0
    ) {
      filtered = filterDataByStarFilter(filtered, starFilterMapping);
    }

    return filtered;
  };

  const filterDataByStarFilter = (data, mapping) => {
    const filtered = {};

    Object.entries(data).forEach(([workshopName, departments]) => {
      const filteredDepartments = {};

      Object.entries(departments).forEach(([deptName, phases]) => {
        // Find department ID for this department name
        const dept = availableDepartments.find(
          (d) => d.name_department === deptName
        );
        if (dept && mapping[dept.id_department]) {
          const allowedPhases = mapping[dept.id_department];
          const filteredPhases = {};

          // Only include phases that are in the mapping for this department
          Object.entries(phases).forEach(([phaseName, criteria]) => {
            if (allowedPhases.includes(phaseName)) {
              filteredPhases[phaseName] = criteria;
            }
          });

          if (Object.keys(filteredPhases).length > 0) {
            filteredDepartments[deptName] = filteredPhases;
          }
        }
      });

      if (Object.keys(filteredDepartments).length > 0) {
        filtered[workshopName] = filteredDepartments;
      }
    });

    return filtered;
  };

  // Hàm tạo CSS cho print
  const getPrintStyles = () => {
    const isLandscape = orientation === "landscape";

    return `
      @media print {
        @page {
          size: ${orientation};
          margin: 15mm;
        }

        /* Reset styles */
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        /* Hide everything except print container */
        body * {
          visibility: hidden;
        }

        body > *:not(#print-container-custom-images) {
          display: none !important;
        }

        #print-container-custom-images, 
        #print-container-custom-images * {
          visibility: visible;
        }

        #print-container-custom-images {
          display: block !important;
          width: 100% !important;
          position: absolute;
          left: 0;
          top: 0;
          background: white !important;
        }

        /* Headers */
        .pdf-header {
          position: relative;
          width: 100%;
          text-align: center;
          page-break-after: always;
          background-color: white;
          padding: ${isLandscape ? "20mm 15mm" : "30mm 20mm"};
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: ${isLandscape ? "10mm" : "15mm"};
        }

        .header-row {
          display: flex !important;
          align-items: center !important;
          gap: 10mm !important;
          margin-bottom: ${isLandscape ? "15mm" : "20mm"} !important;
        }

        .company-logo {
          width: auto !important;
        }

        .company-logo img {
          width: 20mm !important;
          height: 20mm !important;
          object-fit: contain !important;
        }

        .company-name {
          font-size: 18pt !important;
          font-weight: bold !important;
          text-transform: uppercase !important;
          letter-spacing: 0.5pt !important;
          text-align: left !important;
        }

        .report-title {
          font-size: 24pt !important;
          font-weight: bold !important;
          line-height: ${isLandscape ? "1.8" : "2"} !important;
          margin: 0 auto !important;
          max-width: 100% !important;
          text-align: center !important;
        }

        .report-title br {
          display: block !important;
          margin: ${isLandscape ? "3mm 0" : "5mm 0"} !important;
          content: "" !important;
        }

        /* Ensure content starts on a new page */
        .print-content {
          page-break-before: always;
        }

        /* Workshop section - hide the title */
        .workshop-section {
          break-inside: avoid;
          page-break-inside: avoid;
        }

        .workshop-title {
          display: none;
        }

        /* Department section */
        .department-section {
          page-break-before: always;
          position: relative;
        }

        /* Hide original department title since we'll show it in criteria sections */
        .department-title {
          display: none;
        }

        /* Phase section */
        .phase-section {
          page-break-inside: avoid;
        }

        /* Hide phase title since it's redundant */
        .phase-title {
          display: none;
        }

        /* Criteria section */
        .criteria-section {
          page-break-before: always;
          page-break-inside: avoid;
          margin-bottom: ${isLandscape ? "6mm" : "8mm"} !important;
        }
        
        /* Show combined workshop-department header before each criteria section */
        .criteria-section::before {
          content: attr(data-department-name);
          display: block;
          background-color: #9c27b0 !important;
          color: white !important;
          padding: 2mm !important;
          margin: 0 0 3mm 0 !important;
          border-radius: 2mm !important;
          font-size: 14pt !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          font-weight: bold !important;
        }
        
        /* Apply proper spacing between criteria sections */
        .criteria-section:not(:first-of-type) {
          margin-top: 2mm !important;
        }

        .criteria-title {
          background-color: #f5f5f5 !important;
          padding: 2mm !important;
          margin: 0 0 2mm 0 !important;
          border-radius: 2mm !important;
          font-size: 12pt !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          page-break-after: avoid;
          font-weight: bold !important;
        }

        /* Note sections */
        .note-section {
          margin: ${isLandscape ? "2mm 0" : "3mm 0"} !important;
          padding: 2mm !important;
          border-radius: 2mm !important;
          page-break-inside: avoid !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }

        .violation-note {
          background-color: #ffebee !important;
          border: 3px solid #ffcdd2 !important;
        }

        .remediation-note {
          background-color: #e8f5e9 !important;
          border: 3px solid #c8e6c9 !important;
        }

        .note-header {
          font-weight: bold !important;
          font-size: 10pt !important;
          margin-bottom: 1mm !important;
          color: #000 !important;
        }

        .note-content {
          font-size: 9pt !important;
          line-height: 1.4 !important;
          color: #000 !important;
          word-wrap: break-word !important;
          white-space: pre-wrap !important;
          overflow-wrap: break-word !important;
        }

        /* Images content layout */
        .images-content {
          margin-top: ${isLandscape ? "2mm" : "4mm"} !important;
        }

        .images-row {
          display: flex !important;
          gap: ${isLandscape ? "6mm" : "4mm"} !important;
          margin-bottom: ${isLandscape ? "4mm" : "8mm"} !important;
        }

        .image-column {
          flex: 1 !important;
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }

        /* Image header (labels) */
        .image-header {
          background-color: #f5f5f5 !important;
          padding: 2mm 4mm !important;
          margin: 0 0 2mm 0 !important;
          border-radius: 2mm !important;
          font-weight: bold !important;
          display: block !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }

        .violation-label {
          color: #d32f2f !important;
          border: 4px solid #d32f2f !important;
        }

        .fix-label {
          color: #2e7d32 !important;
          border: 4px solid #2e7d32 !important;
        }

        /* Images grid */
        .images-grid {
          display: grid !important;
          grid-template-columns: repeat(${
            isLandscape ? "3" : "2"
          }, 1fr) !important;
          gap: ${isLandscape ? "2mm" : "3mm"} !important;
          margin: 0 !important;
          padding: 2mm !important;
          background-color: #ffffff !important;
          border-radius: 2mm !important;
        }

        /* Image wrapper styles */
        .image-wrapper {
          width: ${isLandscape ? "35mm" : "45mm"} !important;
          height: ${isLandscape ? "35mm" : "45mm"} !important;
          background-color: white !important;
          border: 1px solid #e0e0e0 !important;
          border-radius: 1mm !important;
          overflow: hidden !important;
        }

        .image-wrapper img {
          width: 100% !important;
          height: 100% !important;
          object-fit: contain !important;
        }

        .no-image {
          width: ${isLandscape ? "35mm" : "45mm"} !important;
          height: ${isLandscape ? "35mm" : "45mm"} !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
          background-color: #f5f5f5 !important;
          border: 1px dashed #ccc !important;
          border-radius: 2mm !important;
          color: #666 !important;
          font-style: italic !important;
          text-align: center !important;
          padding: 2mm !important;
          font-size: ${isLandscape ? "8pt" : "9pt"} !important;
        }
      }
    `;
  };

  // Handlers cho menu
  const handleExportClick = () => {
    setIsDialogOpen(true);
  };

  const handleDialogClose = () => {
    setIsDialogOpen(false);
  };

  // Check if export button should be enabled
  const isExportEnabled = () => {
    return (
      selectedPhases.length > 0 &&
      (selectedWorkshops.length > 0 || selectedDepartments.length > 0)
    );
  };

  return (
    <>
      <Button
        type="primary"
        onClick={handleExportClick}
        disabled={isExporting}
        icon={<PictureOutlined />}
      >
        {isExporting ? "Đang xuất PDF hình ảnh..." : "Xuất PDF hình ảnh"}
      </Button>

      <Modal
        open={isDialogOpen}
        onCancel={handleDialogClose}
        title="Tùy chọn xuất PDF hình ảnh vi phạm/khắc phục"
        width={1200}
        centered
        zIndex={1050}
        styles={{
          body: { maxHeight: "calc(100vh - 180px)", overflowY: "auto" },
        }}
        footer={
          <Button
            type="primary"
            onClick={handleExportPDF}
            loading={isExporting}
            disabled={isExporting || !isExportEnabled()}
          >
            {isExporting ? "Đang xuất PDF hình ảnh..." : "Xuất PDF hình ảnh"}
          </Button>
        }
      >
        <div className="tw-flex tw-flex-col tw-gap-4 tw-py-2">
          {/* Export Instructions */}
          <div className="tw-p-3 tw-rounded tw-border tw-border-solid tw-border-blue-200 tw-bg-blue-50">
            <strong>Hướng dẫn:</strong> Chọn ít nhất một đợt kiểm tra và một
            xưởng/bộ phận để xuất PDF hình ảnh vi phạm/khắc phục. Khi chọn bộ
            phận lớn, tất cả bộ phận con trong đó sẽ được tự động chọn.
          </div>

          {/* Page Orientation Selection */}
          <div className="tw-p-3 tw-rounded tw-border tw-border-solid tw-border-gray-200">
            <div className="tw-font-semibold tw-mb-2">Định hướng trang:</div>
            <div className="tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-2">
              <Checkbox
                checked={orientation === "portrait"}
                onChange={() => handleOrientationChange("portrait")}
              >
                Dọc (Portrait)
              </Checkbox>
              <Checkbox
                checked={orientation === "landscape"}
                onChange={() => handleOrientationChange("landscape")}
              >
                Ngang (Landscape)
              </Checkbox>
            </div>
            <div className="tw-mt-2 tw-italic tw-text-gray-500">
              {orientation === "landscape"
                ? "Định hướng ngang - Tối ưu cho nhiều ảnh (3 cột), kích thước ảnh nhỏ hơn"
                : "Định hướng dọc - Tối ưu cho ít ảnh (2 cột), kích thước ảnh lớn hơn"}
            </div>
          </div>

          {/* Phase Selection */}
          <div className="tw-p-3 tw-rounded tw-border tw-border-solid tw-border-gray-200">
            <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-mb-3">
              <span className="tw-font-semibold">Chọn đợt kiểm tra</span>
              <div className="tw-flex tw-gap-2">
                <Button
                  size="small"
                  onClick={handleSelectAllPhases}
                  disabled={
                    selectedPhases.length === reportData?.phases?.length
                  }
                >
                  Chọn tất cả
                </Button>
                <Button
                  size="small"
                  danger
                  onClick={handleClearAllPhases}
                  disabled={selectedPhases.length === 0}
                >
                  Bỏ chọn tất cả
                </Button>
              </div>
            </div>
            <div className="tw-grid tw-grid-cols-1 sm:tw-grid-cols-2 md:tw-grid-cols-4 tw-gap-2">
              {reportData?.phases?.map((phase) => (
                <Checkbox
                  key={phase.id_phase}
                  checked={selectedPhases.includes(phase.name_phase)}
                  onChange={() => handlePhaseChange(phase.name_phase)}
                >
                  {phase.name_phase}
                </Checkbox>
              ))}
            </div>

            {/* Star Filter Options */}
            {selectedPhases.length > 0 && (
              <div className="tw-mt-3 tw-p-3 tw-rounded tw-bg-gray-50">
                <div className="tw-font-semibold tw-mb-2">
                  Lọc theo màu sao:
                </div>
                <div className="tw-grid tw-grid-cols-1 sm:tw-grid-cols-2 tw-gap-2">
                  <Checkbox
                    checked={filterGreenStarOnly}
                    onChange={(e) =>
                      handleGreenStarFilterChange(e.target.checked)
                    }
                  >
                    <StarIcon color="#009900" /> Chỉ chọn bộ phận có sao xanh
                  </Checkbox>
                  <Checkbox
                    checked={filterRedStarOnly}
                    onChange={(e) =>
                      handleRedStarFilterChange(e.target.checked)
                    }
                  >
                    <StarIcon color="#FF0000" /> Chỉ chọn bộ phận có sao đỏ
                  </Checkbox>
                </div>
              </div>
            )}
          </div>

          {/* Workshop and Department Selection */}
          <div className="tw-p-3 tw-rounded tw-border tw-border-solid tw-border-gray-200">
            <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-mb-3">
              <span className="tw-font-semibold">
                Chọn xưởng/phòng ban và bộ phận
              </span>
              <div className="tw-flex tw-gap-2">
                <Button
                  size="small"
                  onClick={handleSelectAllWorkshops}
                  disabled={
                    selectedPhases.length === 0 || // Disable if no phases selected
                    selectedWorkshops.length ===
                      availableWorkshops.filter((workshop) =>
                        workshopHasDataForPhases(workshop, selectedPhases)
                      ).length
                  }
                >
                  Chọn tất cả
                </Button>
                <Button
                  size="small"
                  danger
                  onClick={handleClearAllWorkshops}
                  disabled={
                    selectedWorkshops.length === 0 &&
                    selectedDepartments.length === 0
                  }
                >
                  Bỏ chọn tất cả
                </Button>
              </div>
            </div>

            <div className="tw-flex tw-flex-col tw-gap-3">
              {availableWorkshops.map((workshop) => {
                const workshopHasData = workshopHasDataForPhases(
                  workshop,
                  selectedPhases
                );

                return (
                  <div
                    key={workshop.workshopName}
                    className="tw-p-3 tw-rounded tw-border tw-border-solid tw-border-gray-200"
                    style={{ opacity: workshopHasData ? 1 : 0.5 }}
                  >
                    {/* Workshop Header */}
                    <Checkbox
                      className="tw-mb-2"
                      checked={selectedWorkshops.includes(
                        workshop.workshopName
                      )}
                      onChange={() =>
                        handleWorkshopChange(workshop.workshopName)
                      }
                      disabled={!workshopHasData}
                    >
                      <span className="tw-font-semibold">
                        {workshop.workshopName}
                        {!workshopHasData && " (Không có dữ liệu)"}
                      </span>
                    </Checkbox>

                    {/* Departments */}
                    <div className="tw-grid tw-grid-cols-1 sm:tw-grid-cols-2 md:tw-grid-cols-4 tw-gap-2 tw-pl-4">
                      {workshop.departments.map((dept) => {
                        const deptHasData = departmentHasDataForPhases(
                          workshop.workshopName,
                          dept.name_department,
                          selectedPhases
                        );

                        // Find department data from reportData for star colors
                        const deptData = findDepartmentData(dept.id_department);

                        return (
                          <Checkbox
                            key={dept.id_department}
                            checked={selectedDepartments.includes(
                              dept.id_department
                            )}
                            onChange={() =>
                              handleDepartmentChange(dept.id_department)
                            }
                            disabled={!deptHasData}
                          >
                            {dept.name_department}
                            {!deptHasData && " (Không có dữ liệu)"}
                            {deptHasData &&
                              selectedPhases.length > 0 &&
                              deptData && (
                                <span className="tw-ml-1">
                                  (
                                  {getDepartmentStarColors(
                                    deptData,
                                    selectedPhases
                                  ).map((star, index) => (
                                    <span
                                      key={index}
                                      className="tw-inline-flex tw-items-center tw-mr-1 tw-text-sm"
                                    >
                                      {star.phaseNumber}
                                      <StarIcon color={star.color} />
                                    </span>
                                  ))}
                                  )
                                </span>
                              )}
                          </Checkbox>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Items Summary */}
          {(selectedPhases.length > 0 ||
            selectedWorkshops.length > 0 ||
            selectedDepartments.length > 0) && (
            <div className="tw-flex tw-flex-col tw-gap-1 tw-p-3 tw-rounded tw-border tw-border-solid tw-border-green-300">
              <div className="tw-font-semibold tw-text-green-700">Đã chọn:</div>

              {/* Page Orientation Info */}
              <div>
                <strong>Định hướng trang:</strong>{" "}
                {orientation === "landscape"
                  ? "Ngang (Landscape)"
                  : "Dọc (Portrait)"}
                <span className="tw-ml-2 tw-italic tw-text-gray-500 tw-text-xs">
                  (
                  {orientation === "landscape"
                    ? "3 cột ảnh, kích thước nhỏ hơn"
                    : "2 cột ảnh, kích thước lớn hơn"}
                  )
                </span>
              </div>

              {selectedPhases.length > 0 && (
                <div>
                  <strong>Đợt kiểm tra:</strong>{" "}
                  {reportData?.phases
                    ?.filter((phase) =>
                      selectedPhases.includes(phase.name_phase)
                    )
                    .map((phase) => phase.name_phase)
                    .join(", ") || ""}
                </div>
              )}

              {/* Star Filter Info */}
              {(filterGreenStarOnly || filterRedStarOnly) && (
                <div>
                  <strong>Lọc theo sao:</strong>
                  {filterGreenStarOnly && (
                    <>
                      <StarIcon color="#009900" /> Chỉ sao xanh
                    </>
                  )}
                  {filterRedStarOnly && (
                    <>
                      <StarIcon color="#FF0000" /> Chỉ sao đỏ
                    </>
                  )}
                </div>
              )}

              {selectedWorkshops.length > 0 && (
                <div>
                  <strong>Xưởng/Phòng ban:</strong>{" "}
                  {reportData?.workshops
                    ?.filter((workshop) =>
                      selectedWorkshops.includes(workshop.workshopName)
                    )
                    .map((workshop) => workshop.workshopName)
                    .join(", ") || ""}
                </div>
              )}
              {selectedDepartments.length > 0 && (
                <div>
                  <strong>Bộ phận:</strong> {selectedDepartments.length} bộ phận
                  được chọn (
                  {availableDepartments
                    .filter((dept) =>
                      selectedDepartments.includes(dept.id_department)
                    )
                    .map((dept) => dept.name_department)
                    .join(", ")}
                  )
                  {(filterGreenStarOnly || filterRedStarOnly) &&
                    Object.keys(starFilterMapping).length > 0 && (
                      <span className="tw-ml-2 tw-italic tw-text-gray-500 tw-text-sm">
                        (chỉ xuất đợt có sao tương ứng)
                      </span>
                    )}
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Error Dialog */}
      <Modal
        open={errorDialog.open}
        onCancel={() =>
          setErrorDialog({ open: false, title: "", message: "" })
        }
        title={<span className="tw-text-red-500">{errorDialog.title}</span>}
        width={600}
        zIndex={1060}
        footer={
          <Button
            type="primary"
            autoFocus
            onClick={() =>
              setErrorDialog({ open: false, title: "", message: "" })
            }
          >
            Đóng
          </Button>
        }
      >
        {errorDialog.message}
      </Modal>
    </>
  );
};

export default ExportToImagePDF;
