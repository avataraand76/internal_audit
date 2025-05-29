// frontend/src/components/ViolationImages.js
import React, { useState, useEffect, useRef } from "react";
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Typography,
  Box,
  Grid,
  Paper,
  Button,
  ButtonGroup,
  IconButton,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import axios from "axios";
import API_URL from "../data/api";
import ZoomOutMapIcon from "@mui/icons-material/ZoomOutMap";
import ExportToImagePDF from "./ExportToImagePDF";

// Component ImageFrame cho việc hiển thị ảnh
const ImageFrame = ({ src, title, type }) => {
  const [isVisible, setIsVisible] = useState(false);

  // Thêm hàm chuyển đổi URL cho nút phóng to
  const convertToGoogleDriveViewUrl = (url) => {
    if (!url) return null;
    if (url.includes("drive.google.com/file/d/")) {
      const fileId = url.match(/\/d\/(.*?)\/|\/d\/(.*?)$/);
      if (fileId) {
        return `https://drive.google.com/file/d/${fileId[1] || fileId[2]}/view`;
      }
    }
    return url;
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      {
        root: null,
        rootMargin: "0px",
        threshold: 0.1,
      }
    );

    const element = document.getElementById(`frame-${src}`);
    if (element) {
      observer.observe(element);
    }

    return () => {
      if (element) {
        observer.unobserve(element);
      }
    };
  }, [src]);

  if (!src) {
    return (
      <Box
        sx={{
          width: "300px",
          height: "300px",
          backgroundColor: "grey.100",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 1,
          border: "1px dashed rgba(0, 0, 0, 0.2)",
        }}
      >
        <Typography color="text.secondary">
          {type === "before"
            ? "Không có hình ảnh vi phạm"
            : "Không có hình ảnh khắc phục"}
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      id={`frame-${src}`}
      sx={{
        width: "300px",
        height: "300px",
        backgroundColor: "grey.100",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        borderRadius: 1,
        overflow: "hidden",
      }}
    >
      {!isVisible ? (
        <Typography>Đang tải...</Typography>
      ) : (
        <>
          <img
            src={src}
            alt={title}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
            }}
          />
          <Box
            sx={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              bgcolor: "rgba(0, 0, 0, 0.6)",
              color: "white",
              p: 1,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Box sx={{ display: "flex", gap: 1 }}>
              <IconButton
                size="small"
                sx={{ color: "white" }}
                onClick={() => {
                  const originalUrl = src
                    .replace("thumbnail?id=", "file/d/")
                    .replace("&sz=w2000", "/view");
                  window.open(
                    convertToGoogleDriveViewUrl(originalUrl),
                    "_blank"
                  );
                }}
              >
                <ZoomOutMapIcon />
              </IconButton>
            </Box>
          </Box>
        </>
      )}
    </Box>
  );
};

const ViolationImages = ({
  reportData,
  month,
  year,
  selectedPhaseOption,
  onPhaseChange,
}) => {
  const imagesRef = useRef(null);
  const [violationImages, setViolationImages] = useState({});
  const [allViolationImages, setAllViolationImages] = useState({});
  const [expandedWorkshop, setExpandedWorkshop] = useState(false);
  const [expandedDepartment, setExpandedDepartment] = useState(false);
  const [selectedPhase, setSelectedPhase] = useState(null);

  // Thêm kiểm tra chế độ SIGP
  const isSIGPOnly = reportData.workshops.every(
    (w) => w.workshopName === "SIGP"
  );

  // Hàm chuyển đổi URL cho iframe
  const convertToIframeSrc = (url) => {
    if (!url) return null;
    const urls = url.split(";").map((u) => u.trim());
    return urls
      .map((url) => {
        if (url.includes("drive.google.com/file/d/")) {
          const fileId = url.match(/\/d\/(.*?)\/|\/d\/(.*?)$/);
          if (fileId) {
            return `https://drive.google.com/thumbnail?id=${
              fileId[1] || fileId[2]
            }&sz=w2000`;
          }
        }
        return url;
      })
      .filter(Boolean);
  };

  // Hàm chuyển đổi URL cho ảnh trong PDF
  const convertToGdriveImageUrl = (url) => {
    if (!url) return null;
    const urls = url.split(";").map((u) => u.trim());
    return urls
      .map((url) => {
        if (url.includes("drive.google.com/file/d/")) {
          const fileId = url.match(/\/d\/(.*?)\/|\/d\/(.*?)$/);
          if (fileId) {
            // Sử dụng URL thumbnail với kích thước lớn
            return `https://drive.google.com/thumbnail?id=${
              fileId[1] || fileId[2]
            }&sz=w2000`;
          }
        }
        return url;
      })
      .filter(Boolean);
  };

  // Cập nhật useEffect cho việc thay đổi phase
  useEffect(() => {
    if (selectedPhaseOption && selectedPhaseOption.startsWith("phase-")) {
      const phaseName = reportData.phases.find(
        (phase) => `phase-${phase.id_phase}` === selectedPhaseOption
      )?.name_phase;

      if (phaseName) {
        setSelectedPhase(phaseName);
        setExpandedWorkshop(false);
        setExpandedDepartment(false);
      }
    }
  }, [selectedPhaseOption, reportData.phases]);

  // Thêm useEffect mới để xử lý khi reportData thay đổi
  useEffect(() => {
    if (reportData?.phases && reportData.phases.length > 0) {
      // Nếu đã có selectedPhase, giữ nguyên giá trị đó
      if (!selectedPhase) {
        setSelectedPhase(reportData.phases[0].name_phase);
      }
    }
  }, [reportData, selectedPhase]);

  // Thêm useEffect mới để fetch tất cả dữ liệu ảnh vi phạm
  useEffect(() => {
    const fetchAllViolationImages = async () => {
      try {
        const response = await axios.get(
          `${API_URL}/get-all-violation-images/${month}/${year}`
        );
        setAllViolationImages(response.data);
      } catch (error) {
        console.error("Error fetching all violation images:", error);
        setAllViolationImages({});
      }
    };

    if (month && year) {
      fetchAllViolationImages();
    }
  }, [month, year]);

  // Tối ưu hàm fetchViolationImages bằng cách sử dụng allViolationImages
  useEffect(() => {
    const processViolationImages = () => {
      if (!allViolationImages || Object.keys(allViolationImages).length === 0) {
        setViolationImages({});
        return;
      }

      const imagesData = {};

      try {
        // Lọc chỉ các workshop cần hiển thị
        const workshopsToProcess = reportData.workshops.filter((workshop) => {
          return isSIGPOnly
            ? workshop.workshopName === "SIGP"
            : workshop.workshopName !== "SIGP";
        });

        // Xử lý dữ liệu từ allViolationImages
        workshopsToProcess.forEach((workshop) => {
          const workshopName = workshop.workshopName;

          if (allViolationImages[workshopName]) {
            imagesData[workshopName] = {};

            workshop.departments.forEach((dept) => {
              const deptName = dept.name_department;

              if (allViolationImages[workshopName][deptName]) {
                imagesData[workshopName][deptName] = {};

                reportData.phases.forEach((phase) => {
                  const phaseName = phase.name_phase;

                  // Kiểm tra department có inactive không
                  const isDepartmentInactive =
                    reportData.inactiveDepartments?.[phase.id_phase]?.[
                      dept.id_department
                    ];

                  if (
                    !isDepartmentInactive &&
                    allViolationImages[workshopName][deptName][phaseName] &&
                    Object.keys(
                      allViolationImages[workshopName][deptName][phaseName]
                    ).length > 0
                  ) {
                    imagesData[workshopName][deptName][phaseName] =
                      allViolationImages[workshopName][deptName][phaseName];
                  }
                });

                // Xóa department nếu không có phase nào có ảnh
                if (
                  Object.keys(imagesData[workshopName][deptName]).length === 0
                ) {
                  delete imagesData[workshopName][deptName];
                }
              }
            });

            // Xóa workshop nếu không có department nào có ảnh
            if (Object.keys(imagesData[workshopName]).length === 0) {
              delete imagesData[workshopName];
            }
          }
        });

        setViolationImages(imagesData);
      } catch (error) {
        console.error("Error in processViolationImages:", error);
        setViolationImages({});
      }
    };

    if (
      reportData.workshops?.length > 0 &&
      reportData.phases?.length > 0 &&
      allViolationImages
    ) {
      processViolationImages();
    }
  }, [reportData, isSIGPOnly, allViolationImages]);

  // Lọc workshops theo phase đã chọn
  const getFilteredWorkshops = () => {
    const filtered = {};

    Object.entries(violationImages).forEach(([workshopName, departments]) => {
      const filteredDepartments = {};

      Object.entries(departments).forEach(([deptName, phases]) => {
        if (phases[selectedPhase]) {
          filteredDepartments[deptName] = phases;
        }
      });

      if (Object.keys(filteredDepartments).length > 0) {
        filtered[workshopName] = filteredDepartments;
      }
    });

    return filtered;
  };

  // Render images cho từng section
  const renderImages = (images, type) => {
    const urls = images ? convertToIframeSrc(images) : null;
    if (!urls) {
      return (
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Box sx={{ mb: 2 }}>
            <ImageFrame type={type} />
          </Box>
        </Grid>
      );
    }

    return urls.map((src, index) => (
      <Grid size={{ xs: 12, sm: 6, md: 3 }} key={index}>
        <Box sx={{ mb: 2 }}>
          <ImageFrame
            src={src}
            title={`${
              type === "before" ? "Ảnh vi phạm" : "Ảnh sau khắc phục"
            } ${index + 1}`}
            type={type}
          />
        </Box>
      </Grid>
    ));
  };

  const filteredWorkshops = getFilteredWorkshops();

  // Thêm handler cho việc thay đổi phase trong ViolationImages
  const handlePhaseChange = (newPhase) => {
    setSelectedPhase(newPhase);
    // Tìm phase ID tương ứng và cập nhật selectedPhaseOption
    const phase = reportData.phases.find((p) => p.name_phase === newPhase);
    if (phase) {
      onPhaseChange(`phase-${phase.id_phase}`);
    }
  };

  // Add scroll function with dynamic delay
  const scrollToElement = (id) => {
    const element = document.getElementById(id);
    if (element) {
      // Get the content element (AccordionDetails)
      const contentElement = element.querySelector(".MuiAccordionDetails-root");
      if (!contentElement) return;

      // Calculate delay based on content height
      // Use a base delay of 200ms plus additional time based on content height
      // Assuming roughly 100px can be animated in 100ms
      const contentHeight = contentElement.scrollHeight;
      const baseDelay = 300;
      const heightBasedDelay = Math.min(
        Math.floor(contentHeight / 100) * 100,
        1200
      );
      const totalDelay = baseDelay + heightBasedDelay;

      setTimeout(() => {
        const yOffset = -20;
        const y =
          element.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({
          top: y,
          behavior: "smooth",
        });
      }, totalDelay);
    }
  };

  // Return main component UI
  return (
    <Box ref={imagesRef} sx={{ width: "100%", mt: 4, mb: 4 }}>
      <Typography
        variant="h5"
        align="center"
        sx={{ fontWeight: "bold", mb: 2, mt: 4 }}
      >
        HÌNH ẢNH VI PHẠM/KHẮC PHỤC
      </Typography>

      {Object.keys(violationImages).length === 0 ? (
        <Paper elevation={3} sx={{ p: 3 }}>
          <Typography variant="body1" align="center" color="text.secondary">
            {isSIGPOnly
              ? "Không có hình ảnh vi phạm nào của SIGP"
              : "Không có hình ảnh vi phạm nào của VLH"}
          </Typography>
        </Paper>
      ) : (
        <Paper elevation={3} sx={{ p: 3 }}>
          {/* Phase Selection Buttons */}
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 3,
            }}
          >
            <ButtonGroup variant="contained" color="primary">
              {reportData.phases.map((phase) => (
                <Button
                  key={phase.id_phase}
                  onClick={() => handlePhaseChange(phase.name_phase)}
                  variant={
                    selectedPhase === phase.name_phase
                      ? "contained"
                      : "outlined"
                  }
                  sx={{
                    backgroundColor:
                      selectedPhase === phase.name_phase
                        ? "primary.main"
                        : "transparent",
                    "&:hover": {
                      backgroundColor:
                        selectedPhase === phase.name_phase
                          ? "primary.dark"
                          : "primary.light",
                    },
                  }}
                >
                  {phase.name_phase}
                </Button>
              ))}
            </ButtonGroup>

            <ExportToImagePDF
              reportData={reportData}
              month={month}
              year={year}
              isSIGPOnly={isSIGPOnly}
              convertToGdriveImageUrl={convertToGdriveImageUrl}
              violationImages={allViolationImages}
            />
          </Box>

          {/* Render Workshops */}
          {Object.entries(filteredWorkshops).map(
            ([workshopName, departments], workshopIndex) => (
              <Accordion
                key={workshopName}
                id={`workshop-${workshopIndex}`}
                expanded={expandedWorkshop === workshopIndex}
                onChange={() => {
                  setExpandedWorkshop(
                    expandedWorkshop === workshopIndex ? false : workshopIndex
                  );
                  if (expandedWorkshop !== workshopIndex) {
                    scrollToElement(`workshop-${workshopIndex}`);
                  }
                }}
                sx={{ mb: 2 }}
              >
                <AccordionSummary
                  expandIcon={<ExpandMoreIcon />}
                  sx={{
                    backgroundColor: "primary.light",
                    "&:hover": {
                      backgroundColor: "primary.main",
                      color: "white",
                    },
                  }}
                >
                  <Typography sx={{ fontWeight: "bold" }}>
                    {workshopName}
                  </Typography>
                </AccordionSummary>
                <AccordionDetails>
                  {Object.entries(departments).map(
                    ([deptName, phases], deptIndex) => (
                      <Accordion
                        key={deptName}
                        id={`dept-${workshopIndex}-${deptIndex}`}
                        expanded={
                          expandedDepartment === `${workshopIndex}-${deptIndex}`
                        }
                        onChange={() => {
                          setExpandedDepartment(
                            expandedDepartment ===
                              `${workshopIndex}-${deptIndex}`
                              ? false
                              : `${workshopIndex}-${deptIndex}`
                          );
                          if (
                            expandedDepartment !==
                            `${workshopIndex}-${deptIndex}`
                          ) {
                            scrollToElement(
                              `dept-${workshopIndex}-${deptIndex}`
                            );
                          }
                        }}
                        sx={{ ml: 2, mb: 2 }}
                      >
                        <AccordionSummary
                          expandIcon={<ExpandMoreIcon />}
                          sx={{
                            backgroundColor: "secondary.light",
                            "&:hover": {
                              backgroundColor: "secondary.main",
                              color: "white",
                            },
                          }}
                        >
                          <Typography sx={{ fontWeight: "bold" }}>
                            {deptName}
                          </Typography>
                        </AccordionSummary>
                        <AccordionDetails>
                          {phases[selectedPhase] && (
                            <Box sx={{ ml: 2 }}>
                              {Object.entries(phases[selectedPhase]).map(
                                ([criteriaId, images]) => (
                                  <Box key={criteriaId} sx={{ mb: 4 }}>
                                    <Typography
                                      sx={{
                                        backgroundColor: "grey.100",
                                        p: 2,
                                        borderRadius: 1,
                                        fontWeight: "bold",
                                        mb: 2,
                                      }}
                                    >
                                      {images.codename} - {images.criterionName}
                                    </Typography>

                                    {/* Hiển thị ghi chú vi phạm */}
                                    <Box
                                      sx={{
                                        mb: 3,
                                        p: 2,
                                        border: "3px solid #FF0000",
                                        borderRadius: 1,
                                        opacity: images.note_before ? 1 : 0.7,
                                      }}
                                    >
                                      <Typography
                                        variant="subtitle1"
                                        sx={{
                                          fontWeight: "bold",
                                          color: "#FF0000",
                                          mb: 1,
                                        }}
                                      >
                                        Ghi chú vi phạm:
                                      </Typography>
                                      <Typography
                                        variant="body1"
                                        sx={{
                                          fontStyle: images.note_before
                                            ? "normal"
                                            : "italic",
                                          color: images.note_before
                                            ? "text.primary"
                                            : "text.secondary",
                                          whiteSpace: "pre-wrap",
                                          wordBreak: "break-word",
                                        }}
                                      >
                                        {images.note_before ||
                                          "Không có ghi chú về vi phạm"}
                                      </Typography>
                                    </Box>

                                    <Box sx={{ mb: 3 }}>
                                      <Typography
                                        variant="subtitle2"
                                        sx={{
                                          fontWeight: "bold",
                                          color: "error.main",
                                          fontSize: 20,
                                          mb: 2,
                                        }}
                                      >
                                        Ảnh vi phạm:
                                      </Typography>
                                      <Box
                                        sx={{
                                          display: "grid",
                                          gridTemplateColumns:
                                            "repeat(auto-fill, minmax(300px, 1fr))",
                                          gap: 2,
                                          mt: 1,
                                        }}
                                      >
                                        {renderImages(images.before, "before")}
                                      </Box>
                                    </Box>

                                    {/* Hiển thị ghi chú khắc phục */}
                                    <Box
                                      sx={{
                                        mb: 3,
                                        p: 2,
                                        border: "3px solid #4CAF50",
                                        borderRadius: 1,
                                        opacity: images.note_after ? 1 : 0.7,
                                      }}
                                    >
                                      <Typography
                                        variant="subtitle1"
                                        sx={{
                                          fontWeight: "bold",
                                          color: "#4CAF50",
                                          mb: 1,
                                        }}
                                      >
                                        Ghi chú khắc phục:
                                      </Typography>
                                      <Typography
                                        variant="body1"
                                        sx={{
                                          fontStyle: images.note_after
                                            ? "normal"
                                            : "italic",
                                          color: images.note_after
                                            ? "text.primary"
                                            : "text.secondary",
                                          whiteSpace: "pre-wrap",
                                          wordBreak: "break-word",
                                        }}
                                      >
                                        {images.note_after ||
                                          "Không có ghi chú về khắc phục"}
                                      </Typography>
                                    </Box>

                                    <Box>
                                      <Typography
                                        variant="subtitle2"
                                        sx={{
                                          fontWeight: "bold",
                                          color: "success.main",
                                          fontSize: 20,
                                          mb: 2,
                                        }}
                                      >
                                        Ảnh sau khắc phục:
                                      </Typography>
                                      <Box
                                        sx={{
                                          display: "grid",
                                          gridTemplateColumns:
                                            "repeat(auto-fill, minmax(300px, 1fr))",
                                          gap: 2,
                                          mt: 1,
                                        }}
                                      >
                                        {renderImages(images.after, "after")}
                                      </Box>
                                    </Box>
                                  </Box>
                                )
                              )}
                            </Box>
                          )}
                        </AccordionDetails>
                      </Accordion>
                    )
                  )}
                </AccordionDetails>
              </Accordion>
            )
          )}
        </Paper>
      )}
    </Box>
  );
};

export default ViolationImages;
