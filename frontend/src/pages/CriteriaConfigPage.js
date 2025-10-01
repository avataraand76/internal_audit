import React, { useState, useEffect, useCallback, useMemo, memo } from "react";
import axios from "axios";
import API_URL from "../data/api";
import {
  Container,
  Typography,
  Box,
  Card,
  CardContent,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Checkbox,
  FormControlLabel,
  Grid,
  Chip,
  IconButton,
  InputAdornment,
  Stack,
  Paper,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Tabs,
  Tab,
  useTheme,
  useMediaQuery,
} from "@mui/material";
import {
  Edit as EditIcon,
  ManageAccounts as ManageAccountsIcon,
  Search as SearchIcon,
  Clear as ClearIcon,
  ExpandMore as ExpandMoreIcon,
  Save as SaveIcon,
  Star as StarIcon,
  Business as BusinessIcon,
  PlayArrow as PlayArrowIcon,
  Stop as StopIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Settings as SettingsIcon,
  Add as AddIcon,
  WarningAmber as WarningAmberIcon,
} from "@mui/icons-material";
import Header from "../components/Header";

// Department Table Dialog component
const DepartmentTableDialog = memo(
  ({
    open,
    onClose,
    departments,
    selectedCriteria,
    onSave,
    isMobile,
    isEmbedded = false,
  }) => {
    const [departmentData, setDepartmentData] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
      const loadDepartmentData = async () => {
        if (open && departments && selectedCriteria) {
          try {
            // Fetch current department assignments for this criteria
            const response = await axios.get(
              `${API_URL}/criteria/${selectedCriteria.id_criteria}/departments`
            );
            const currentAssignments = response.data;

            // Create a map for quick lookup
            const assignmentMap = new Map(
              currentAssignments.map((assignment) => [
                assignment.id_department,
                assignment,
              ])
            );

            // Map all departments with their assignment status
            const initialData = departments.map((dept) => {
              const deptId = dept.id;
              const assignment = assignmentMap.get(deptId);
              const isActive =
                assignment &&
                (!assignment.stop_date ||
                  new Date(assignment.stop_date) >= new Date());

              return {
                id: deptId,
                name: dept.name,
                workshop_name: dept.workshop_name,
                isActive: isActive,
                start_date: assignment?.start_date || "",
                stop_date: assignment?.stop_date || "",
                hasAssignment: !!assignment,
              };
            });

            setDepartmentData(initialData);
          } catch (error) {
            console.error("Error loading department assignments:", error);
            // Fallback to empty assignments
            const initialData = departments.map((dept) => ({
              id: dept.id,
              name: dept.name,
              workshop_name: dept.workshop_name,
              isActive: false,
              start_date: "",
              stop_date: "",
              hasAssignment: false,
            }));
            setDepartmentData(initialData);
          }
        }
      };

      loadDepartmentData();
    }, [open, departments, selectedCriteria]);

    // Filter departments based on search term
    const filteredDepartments = useMemo(() => {
      if (!searchTerm.trim()) return departmentData;

      const searchLower = searchTerm.toLowerCase();
      return departmentData.filter(
        (dept) =>
          dept.name.toLowerCase().includes(searchLower) ||
          dept.workshop_name.toLowerCase().includes(searchLower)
      );
    }, [departmentData, searchTerm]);

    // Sort departments function (same as ReportPage)
    const sortDepartments = useCallback((departments) => {
      return [...departments].sort((a, b) => {
        // Helper function to extract number from CHUYỀN
        const getChuyenInfo = (name) => {
          const match = name?.name.match(/CHUYỀN\s+(.+)/i);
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
        return a.name?.localeCompare(b.name);
      });
    }, []);

    // Group departments by workshop
    const groupedDepartments = useMemo(() => {
      const groups = {};
      filteredDepartments.forEach((dept) => {
        if (!groups[dept.workshop_name]) {
          groups[dept.workshop_name] = [];
        }
        groups[dept.workshop_name].push(dept);
      });

      // Sort departments within each group
      Object.keys(groups).forEach((workshopName) => {
        groups[workshopName] = sortDepartments(groups[workshopName]);
      });

      return groups;
    }, [filteredDepartments, sortDepartments]);

    const handleActivate = async (deptId) => {
      if (loading) return;
      setLoading(true);

      try {
        const response = await axios.post(
          `${API_URL}/criteria-config/${selectedCriteria.id_criteria}/departments/${deptId}/activate`
        );

        // Update local state
        setDepartmentData((prev) =>
          prev.map((dept) =>
            dept.id === deptId
              ? {
                  ...dept,
                  isActive: true,
                  hasAssignment: true,
                  start_date: response.data.start_date,
                  stop_date: "",
                }
              : dept
          )
        );

        // Refresh parent data
        if (onSave) await onSave();
      } catch (error) {
        console.error("Error activating department:", error);
        alert("Lỗi khi kích hoạt bộ phận");
      } finally {
        setLoading(false);
      }
    };

    const handleDeactivate = async (deptId) => {
      if (loading) return;
      setLoading(true);

      try {
        const response = await axios.post(
          `${API_URL}/criteria-config/${selectedCriteria.id_criteria}/departments/${deptId}/deactivate`
        );

        // Update local state
        setDepartmentData((prev) =>
          prev.map((dept) =>
            dept.id === deptId
              ? {
                  ...dept,
                  isActive: false,
                  stop_date: response.data.stop_date,
                }
              : dept
          )
        );

        // Refresh parent data
        if (onSave) await onSave();
      } catch (error) {
        console.error("Error deactivating department:", error);
        alert("Lỗi khi vô hiệu hóa bộ phận");
      } finally {
        setLoading(false);
      }
    };

    const handleClose = () => {
      setDepartmentData([]);
      setSearchTerm("");
      onClose();
    };

    const handleDateChange = async (deptId, field, value) => {
      if (loading) return;

      // Update local state immediately
      setDepartmentData((prev) =>
        prev.map((dept) =>
          dept.id === deptId ? { ...dept, [field]: value } : dept
        )
      );

      // Find the department to get current assignment status
      const dept = departmentData.find((d) => d.id === deptId);
      if (!dept || !dept.hasAssignment) return;

      try {
        setLoading(true);

        // Prepare dates for API call
        const currentDept = departmentData.find((d) => d.id === deptId);
        const startDate =
          field === "start_date" ? value : currentDept.start_date;
        const stopDate = field === "stop_date" ? value : currentDept.stop_date;

        // Update via existing API
        await axios.put(
          `${API_URL}/criteria-config/${selectedCriteria.id_criteria}/departments/${deptId}`,
          {
            start_date: startDate || null,
            stop_date: stopDate || null,
          }
        );

        // Update the assignment status based on new dates
        const isActive =
          startDate && (!stopDate || new Date(stopDate) >= new Date());

        setDepartmentData((prev) =>
          prev.map((dept) =>
            dept.id === deptId ? { ...dept, isActive: isActive } : dept
          )
        );

        // Refresh parent data
        if (onSave) await onSave();
      } catch (error) {
        console.error("Error updating dates:", error);
        alert("Lỗi khi cập nhật ngày tháng");

        // Revert local changes on error
        const dept = departmentData.find((d) => d.id === deptId);
        if (dept) {
          setDepartmentData((prev) =>
            prev.map((d) =>
              d.id === deptId ? { ...d, [field]: dept[field] } : d
            )
          );
        }
      } finally {
        setLoading(false);
      }
    };

    const formatDateForInput = (dateString) => {
      if (!dateString) return "";
      try {
        // Handle MySQL date format (YYYY-MM-DD) - return as is
        if (
          typeof dateString === "string" &&
          dateString.match(/^\d{4}-\d{2}-\d{2}$/)
        ) {
          return dateString;
        }

        // Handle MySQL datetime format - extract date part only
        if (typeof dateString === "string" && dateString.includes("T")) {
          return dateString.split("T")[0];
        }

        // Fallback for other formats
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return "";

        // Use local date to avoid timezone issues
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      } catch (error) {
        console.error("Error formatting date:", dateString, error);
        return "";
      }
    };

    // If embedded, return content without Dialog wrapper
    if (isEmbedded) {
      return (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            height: "100%",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: isMobile ? 2 : 3,
              display: "flex",
              flexDirection: "column",
              height: "100%",
            }}
          >
            {/* Search - Compact */}
            <TextField
              fullWidth
              variant="outlined"
              size="small"
              placeholder="🔍 Tìm kiếm bộ phận hoặc xưởng..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              sx={{
                mb: 2,
                flexShrink: 0,
                "& .MuiOutlinedInput-root": {
                  bgcolor: "white",
                  borderRadius: 2,
                },
              }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon color="action" />
                  </InputAdornment>
                ),
                endAdornment: searchTerm && (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setSearchTerm("")}
                      edge="end"
                      size="small"
                    >
                      <ClearIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            {/* Department Table */}
            <Box
              sx={{
                flex: 1,
                overflow: "auto",
                pr: 1,
                minHeight: 0, // Important for flex child scrolling
              }}
            >
              {Object.entries(groupedDepartments).map(
                ([workshopName, depts]) => {
                  return (
                    <Paper
                      key={workshopName}
                      elevation={2}
                      sx={{
                        mb: 3,
                        borderRadius: 3,
                        overflow: "hidden",
                        border: "1px solid",
                        borderColor: "primary.light",
                      }}
                    >
                      {/* Workshop Header */}
                      <Box
                        sx={{
                          background:
                            "linear-gradient(135deg, #e3f2fd 0%, #bbdefb 100%)",
                          p: 2.5,
                          borderBottom: "1px solid",
                          borderColor: "grey.200",
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={2}>
                          <Box sx={{ flexGrow: 1 }}>
                            <Typography
                              variant="h6"
                              fontWeight="bold"
                              color="primary"
                            >
                              🏭 {workshopName}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {depts.filter((d) => d.isActive).length}/
                              {depts.length} bộ phận đang hoạt động
                            </Typography>
                          </Box>
                          <Chip
                            label={`${depts.length} bộ phận`}
                            color="primary"
                            variant="filled"
                            sx={{ fontWeight: "bold" }}
                          />
                        </Stack>
                      </Box>

                      {/* Departments Table */}
                      <Box sx={{ bgcolor: "white" }}>
                        {/* Table Header */}
                        <Grid
                          container
                          sx={{
                            bgcolor: "grey.50",
                            p: 2,
                            borderBottom: "2px solid",
                            borderColor: "grey.200",
                          }}
                        >
                          <Grid size={{ xs: 3 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                            >
                              📋 Bộ phận
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 1.5 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              Trạng thái
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 1.5 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              Hoạt động
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 2.5 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              📅 Ngày có hiệu lực
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 1.5 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              Hết hiệu lực
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 2 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              📅 Ngày hết hiệu lực
                            </Typography>
                          </Grid>
                        </Grid>

                        {/* Table Rows */}
                        {depts.map((dept, index) => (
                          <Grid
                            container
                            key={dept.id}
                            sx={{
                              p: 2,
                              borderBottom:
                                index < depts.length - 1 ? "1px solid" : "none",
                              borderColor: "grey.100",
                              bgcolor: dept.isActive
                                ? "rgba(76, 175, 80, 0.04)"
                                : dept.hasAssignment
                                ? "rgba(255, 0, 0, 0.04)"
                                : "white",
                              "&:hover": {
                                bgcolor: dept.isActive
                                  ? "rgba(76, 175, 80, 0.08)"
                                  : dept.hasAssignment
                                  ? "rgba(255, 0, 0, 0.08)"
                                  : "grey.50",
                              },
                              transition: "all 0.2s ease",
                            }}
                            alignItems="center"
                          >
                            <Grid size={{ xs: 3 }}>
                              <Typography
                                variant="body1"
                                fontWeight="bold"
                                color={
                                  dept.isActive
                                    ? "success.main"
                                    : dept.hasAssignment
                                    ? "error.main"
                                    : "text.primary"
                                }
                              >
                                {dept.name}
                              </Typography>
                            </Grid>
                            <Grid size={{ xs: 1.5 }}>
                              <Box display="flex" justifyContent="center">
                                {dept.isActive ? (
                                  <CheckCircleIcon
                                    sx={{
                                      color: "success.main",
                                      fontSize: 28,
                                    }}
                                  />
                                ) : dept.hasAssignment ? (
                                  <CancelIcon
                                    sx={{
                                      color: "error.main",
                                      fontSize: 28,
                                    }}
                                  />
                                ) : (
                                  <Box
                                    sx={{
                                      width: 28,
                                      height: 28,
                                      borderRadius: "50%",
                                      bgcolor: "grey.300",
                                    }}
                                  />
                                )}
                              </Box>
                            </Grid>
                            <Grid size={{ xs: 1.5 }}>
                              <Box display="flex" justifyContent="center">
                                <Button
                                  variant="contained"
                                  size="small"
                                  color="success"
                                  disabled={loading || dept.isActive}
                                  onClick={() => handleActivate(dept.id)}
                                  startIcon={!isMobile && <PlayArrowIcon />}
                                  sx={{
                                    minWidth: isMobile ? "70px" : "90px",
                                    fontSize: isMobile ? "0.7rem" : "0.75rem",
                                    px: isMobile ? 1 : 2,
                                  }}
                                >
                                  {isMobile ? "Hoạt động" : "Hoạt động"}
                                </Button>
                              </Box>
                            </Grid>
                            <Grid size={{ xs: 2.5 }}>
                              <Box
                                sx={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  minHeight: "40px",
                                }}
                              >
                                {dept.hasAssignment ? (
                                  <TextField
                                    type="date"
                                    variant="outlined"
                                    size="small"
                                    disabled={loading}
                                    value={formatDateForInput(dept.start_date)}
                                    onChange={(e) =>
                                      handleDateChange(
                                        dept.id,
                                        "start_date",
                                        e.target.value
                                      )
                                    }
                                    sx={{
                                      width: "100%",
                                      "& .MuiInputBase-input": {
                                        fontSize: "0.875rem",
                                        textAlign: "center",
                                      },
                                    }}
                                    InputLabelProps={{
                                      shrink: true,
                                    }}
                                  />
                                ) : (
                                  <Typography
                                    variant="body2"
                                    sx={{
                                      color: "text.secondary",
                                      fontSize: "0.875rem",
                                      textAlign: "center",
                                    }}
                                  >
                                    Chưa có
                                  </Typography>
                                )}
                              </Box>
                            </Grid>
                            <Grid size={{ xs: 1.5 }}>
                              <Box display="flex" justifyContent="center">
                                <Button
                                  variant="contained"
                                  size="small"
                                  color="error"
                                  disabled={
                                    loading ||
                                    !dept.hasAssignment ||
                                    !dept.isActive
                                  }
                                  onClick={() => handleDeactivate(dept.id)}
                                  startIcon={!isMobile && <StopIcon />}
                                  sx={{
                                    minWidth: isMobile ? "70px" : "90px",
                                    fontSize: isMobile ? "0.7rem" : "0.75rem",
                                    px: isMobile ? 1 : 2,
                                  }}
                                >
                                  {isMobile ? "Hết h.lực" : "Hết hiệu lực"}
                                </Button>
                              </Box>
                            </Grid>
                            <Grid size={{ xs: 2 }}>
                              <Box
                                sx={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  minHeight: "40px",
                                }}
                              >
                                {dept.hasAssignment ? (
                                  <TextField
                                    type="date"
                                    variant="outlined"
                                    size="small"
                                    disabled={loading}
                                    value={formatDateForInput(dept.stop_date)}
                                    onChange={(e) =>
                                      handleDateChange(
                                        dept.id,
                                        "stop_date",
                                        e.target.value
                                      )
                                    }
                                    placeholder="Vô hạn"
                                    sx={{
                                      width: "100%",
                                      "& .MuiInputBase-input": {
                                        fontSize: "0.875rem",
                                        textAlign: "center",
                                      },
                                    }}
                                    InputLabelProps={{
                                      shrink: true,
                                    }}
                                  />
                                ) : (
                                  <Typography
                                    variant="body2"
                                    sx={{
                                      color: "text.secondary",
                                      fontSize: "0.875rem",
                                      textAlign: "center",
                                    }}
                                  >
                                    Vô hạn
                                  </Typography>
                                )}
                              </Box>
                            </Grid>
                          </Grid>
                        ))}
                      </Box>
                    </Paper>
                  );
                }
              )}
            </Box>
          </Box>
        </Box>
      );
    }

    return (
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="xl"
        fullWidth
        fullScreen={isMobile}
        PaperProps={{
          sx: {
            height: isMobile ? "100vh" : "90vh",
            maxHeight: "none",
            borderRadius: isMobile ? 0 : 3,
            boxShadow: "0 20px 40px rgba(0,0,0,0.1)",
            display: "flex",
            flexDirection: "column",
            margin: isMobile ? 0 : "16px",
          },
        }}
      >
        <DialogTitle
          sx={{
            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
            color: "white",
            pb: 2,
          }}
        >
          <Grid container spacing={2} alignItems="center">
            {/* Icon và Title */}
            <Grid size={{ xs: 12, md: 4 }}>
              <Stack direction="row" spacing={2} alignItems="center">
                <Box
                  sx={{
                    p: 1,
                    borderRadius: 2,
                    bgcolor: "rgba(255,255,255,0.2)",
                  }}
                >
                  <BusinessIcon sx={{ fontSize: 24 }} />
                </Box>
                <Box>
                  <Typography variant="h6" fontWeight="bold">
                    Phân công bộ phận
                  </Typography>
                  <Typography variant="caption" sx={{ opacity: 0.9 }}>
                    Thiết lập thời gian áp dụng
                  </Typography>
                </Box>
              </Stack>
            </Grid>

            {/* Criteria Info */}
            {selectedCriteria && (
              <Grid size={{ xs: 12, md: 8 }}>
                <Paper
                  sx={{
                    p: 1.5,
                    bgcolor: "rgba(255,255,255,0.95)",
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="subtitle1"
                    color="primary"
                    fontWeight="bold"
                    noWrap
                  >
                    [{selectedCriteria.codename}]{" "}
                    {selectedCriteria.name_criteria}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {selectedCriteria.description}
                  </Typography>
                </Paper>
              </Grid>
            )}
          </Grid>
        </DialogTitle>

        <DialogContent
          sx={{
            p: 0,
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              p: isMobile ? 2 : 3,
              display: "flex",
              flexDirection: "column",
              height: "100%",
            }}
          >
            {/* Search - Compact */}
            <TextField
              fullWidth
              variant="outlined"
              size="small"
              placeholder="🔍 Tìm kiếm bộ phận hoặc xưởng..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              sx={{
                mb: 2,
                flexShrink: 0,
                "& .MuiOutlinedInput-root": {
                  bgcolor: "white",
                  borderRadius: 2,
                },
              }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon color="action" />
                  </InputAdornment>
                ),
                endAdornment: searchTerm && (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setSearchTerm("")}
                      edge="end"
                      size="small"
                    >
                      <ClearIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            {/* Department Table */}
            <Box
              sx={{
                flex: 1,
                overflow: "auto",
                pr: 1,
                minHeight: 0, // Important for flex child scrolling
              }}
            >
              {Object.entries(groupedDepartments).map(
                ([workshopName, depts]) => {
                  return (
                    <Paper
                      key={workshopName}
                      elevation={2}
                      sx={{
                        mb: 3,
                        borderRadius: 3,
                        overflow: "hidden",
                        border: "1px solid",
                        borderColor: "primary.light",
                      }}
                    >
                      {/* Workshop Header */}
                      <Box
                        sx={{
                          background:
                            "linear-gradient(135deg, #e3f2fd 0%, #bbdefb 100%)",
                          p: 2.5,
                          borderBottom: "1px solid",
                          borderColor: "grey.200",
                        }}
                      >
                        <Stack direction="row" alignItems="center" spacing={2}>
                          <Box sx={{ flexGrow: 1 }}>
                            <Typography
                              variant="h6"
                              fontWeight="bold"
                              color="primary"
                            >
                              🏭 {workshopName}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {depts.filter((d) => d.isActive).length}/
                              {depts.length} bộ phận đang hoạt động
                            </Typography>
                          </Box>
                          <Chip
                            label={`${depts.length} bộ phận`}
                            color="primary"
                            variant="filled"
                            sx={{ fontWeight: "bold" }}
                          />
                        </Stack>
                      </Box>

                      {/* Departments Table */}
                      <Box sx={{ bgcolor: "white" }}>
                        {/* Table Header */}
                        <Grid
                          container
                          sx={{
                            bgcolor: "grey.50",
                            p: 2,
                            borderBottom: "2px solid",
                            borderColor: "grey.200",
                          }}
                        >
                          <Grid size={{ xs: 3 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                            >
                              📋 Bộ phận
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 1.5 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              Trạng thái
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 1.5 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              Hoạt động
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 2.5 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              📅 Ngày có hiệu lực
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 1.5 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              Hết hiệu lực
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 2 }}>
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              textAlign="center"
                            >
                              📅 Ngày hết hiệu lực
                            </Typography>
                          </Grid>
                        </Grid>

                        {/* Table Rows */}
                        {depts.map((dept, index) => (
                          <Grid
                            container
                            key={dept.id}
                            sx={{
                              p: 2,
                              borderBottom:
                                index < depts.length - 1 ? "1px solid" : "none",
                              borderColor: "grey.100",
                              bgcolor: dept.isActive
                                ? "rgba(76, 175, 80, 0.04)"
                                : dept.hasAssignment
                                ? "rgba(255, 0, 0, 0.04)"
                                : "white",
                              "&:hover": {
                                bgcolor: dept.isActive
                                  ? "rgba(76, 175, 80, 0.08)"
                                  : dept.hasAssignment
                                  ? "rgba(255, 0, 0, 0.08)"
                                  : "grey.50",
                              },
                              transition: "all 0.2s ease",
                            }}
                            alignItems="center"
                          >
                            <Grid size={{ xs: 3 }}>
                              <Typography
                                variant="body1"
                                fontWeight="bold"
                                color={
                                  dept.isActive
                                    ? "success.main"
                                    : dept.hasAssignment
                                    ? "error.main"
                                    : "text.primary"
                                }
                              >
                                {dept.name}
                              </Typography>
                            </Grid>
                            <Grid size={{ xs: 1.5 }}>
                              <Box display="flex" justifyContent="center">
                                {dept.isActive ? (
                                  <CheckCircleIcon
                                    sx={{
                                      color: "success.main",
                                      fontSize: 28,
                                    }}
                                  />
                                ) : dept.hasAssignment ? (
                                  <CancelIcon
                                    sx={{
                                      color: "error.main",
                                      fontSize: 28,
                                    }}
                                  />
                                ) : (
                                  <Box
                                    sx={{
                                      width: 28,
                                      height: 28,
                                      borderRadius: "50%",
                                      bgcolor: "grey.300",
                                    }}
                                  />
                                )}
                              </Box>
                            </Grid>
                            <Grid size={{ xs: 1.5 }}>
                              <Box display="flex" justifyContent="center">
                                <Button
                                  variant="contained"
                                  size="small"
                                  color="success"
                                  disabled={loading || dept.isActive}
                                  onClick={() => handleActivate(dept.id)}
                                  startIcon={!isMobile && <PlayArrowIcon />}
                                  sx={{
                                    minWidth: isMobile ? "70px" : "90px",
                                    fontSize: isMobile ? "0.7rem" : "0.75rem",
                                    px: isMobile ? 1 : 2,
                                  }}
                                >
                                  {isMobile ? "Hoạt động" : "Hoạt động"}
                                </Button>
                              </Box>
                            </Grid>
                            <Grid size={{ xs: 2.5 }}>
                              <Box
                                sx={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  minHeight: "40px",
                                }}
                              >
                                {dept.hasAssignment ? (
                                  <TextField
                                    type="date"
                                    variant="outlined"
                                    size="small"
                                    disabled={loading}
                                    value={formatDateForInput(dept.start_date)}
                                    onChange={(e) =>
                                      handleDateChange(
                                        dept.id,
                                        "start_date",
                                        e.target.value
                                      )
                                    }
                                    sx={{
                                      width: "100%",
                                      "& .MuiInputBase-input": {
                                        fontSize: "0.875rem",
                                        textAlign: "center",
                                      },
                                    }}
                                    InputLabelProps={{
                                      shrink: true,
                                    }}
                                  />
                                ) : (
                                  <Typography
                                    variant="body2"
                                    sx={{
                                      color: "text.secondary",
                                      fontSize: "0.875rem",
                                      textAlign: "center",
                                    }}
                                  >
                                    Chưa có
                                  </Typography>
                                )}
                              </Box>
                            </Grid>
                            <Grid size={{ xs: 1.5 }}>
                              <Box display="flex" justifyContent="center">
                                <Button
                                  variant="contained"
                                  size="small"
                                  color="error"
                                  disabled={
                                    loading ||
                                    !dept.hasAssignment ||
                                    !dept.isActive
                                  }
                                  onClick={() => handleDeactivate(dept.id)}
                                  startIcon={!isMobile && <StopIcon />}
                                  sx={{
                                    minWidth: isMobile ? "70px" : "90px",
                                    fontSize: isMobile ? "0.7rem" : "0.75rem",
                                    px: isMobile ? 1 : 2,
                                  }}
                                >
                                  {isMobile ? "Hết h.lực" : "Hết hiệu lực"}
                                </Button>
                              </Box>
                            </Grid>
                            <Grid size={{ xs: 2 }}>
                              <Box
                                sx={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  minHeight: "40px",
                                }}
                              >
                                {dept.hasAssignment ? (
                                  <TextField
                                    type="date"
                                    variant="outlined"
                                    size="small"
                                    disabled={loading}
                                    value={formatDateForInput(dept.stop_date)}
                                    onChange={(e) =>
                                      handleDateChange(
                                        dept.id,
                                        "stop_date",
                                        e.target.value
                                      )
                                    }
                                    placeholder="Vô hạn"
                                    sx={{
                                      width: "100%",
                                      "& .MuiInputBase-input": {
                                        fontSize: "0.875rem",
                                        textAlign: "center",
                                      },
                                    }}
                                    InputLabelProps={{
                                      shrink: true,
                                    }}
                                  />
                                ) : (
                                  <Typography
                                    variant="body2"
                                    sx={{
                                      color: "text.secondary",
                                      fontSize: "0.875rem",
                                      textAlign: "center",
                                    }}
                                  >
                                    Vô hạn
                                  </Typography>
                                )}
                              </Box>
                            </Grid>
                          </Grid>
                        ))}
                      </Box>
                    </Paper>
                  );
                }
              )}
            </Box>
          </Box>
        </DialogContent>

        <DialogActions
          sx={{
            p: isMobile ? 2 : 3,
            bgcolor: "grey.50",
            borderTop: "1px solid",
            borderColor: "grey.200",
            gap: 2,
            flexShrink: 0,
          }}
        >
          <Button
            onClick={handleClose}
            variant="outlined"
            size={isMobile ? "medium" : "large"}
            fullWidth={isMobile}
            sx={{
              borderRadius: 2,
              px: isMobile ? 2 : 4,
              py: isMobile ? 1 : 1.5,
              borderWidth: 2,
              "&:hover": { borderWidth: 2 },
            }}
          >
            Đóng
          </Button>
        </DialogActions>
      </Dialog>
    );
  }
);

const CriteriaConfigPage = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  // Helper function to check if red_star is active
  const isRedStar = (redStarValue) => {
    return redStarValue === 1 || redStarValue === true;
  };

  const [criteria, setCriteria] = useState([]);
  const [departments, setDepartments] = useState([]);
  // eslint-disable-next-line
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCriteria, setSelectedCriteria] = useState(null);
  const [editingCriteria, setEditingCriteria] = useState(null);
  const [openUnifiedDialog, setOpenUnifiedDialog] = useState(false);
  const [openNewCriteriaDialog, setOpenNewCriteriaDialog] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedCategories, setExpandedCategories] = useState(new Set());
  const [sensitiveFieldsUnlocked, setSensitiveFieldsUnlocked] = useState(false);
  const [newCriteria, setNewCriteria] = useState({
    codename: "",
    name_criteria: "",
    description: "",
    failing_point_type: 0,
    red_star: 0,
    id_category: "",
  });

  useEffect(() => {
    fetchInitialData();
  }, []);

  // Helper function to refresh criteria data and update selectedCriteria
  const refreshCriteriaAndUpdateSelected = async () => {
    const [criteriaRes] = await Promise.all([
      axios.get(`${API_URL}/criteria-config`),
    ]);

    // Re-process criteria data
    const criteriaByCategory = {};
    criteriaRes.data.forEach((criterion) => {
      if (!criteriaByCategory[criterion.id_category]) {
        criteriaByCategory[criterion.id_category] = {
          id: criterion.id_category,
          name: criterion.name_category,
          criteria: [],
        };
      }

      const departments = [];
      if (criterion.id_department) {
        departments.push({
          id_department: criterion.id_department,
          name_department: criterion.name_department,
          name_workshop: criterion.name_workshop,
          start_date: criterion.start_date,
          stop_date: criterion.stop_date,
        });
      }

      const existingCriterion = criteriaByCategory[
        criterion.id_category
      ].criteria.find((c) => c.id_criteria === criterion.id_criteria);

      if (existingCriterion) {
        if (criterion.id_department) {
          existingCriterion.departments.push(departments[0]);
        }
      } else {
        criteriaByCategory[criterion.id_category].criteria.push({
          id_criteria: criterion.id_criteria,
          codename: criterion.codename,
          name_criteria: criterion.name_criteria,
          description: criterion.description,
          failing_point_type: criterion.failing_point_type,
          red_star: criterion.red_star,
          departments: criterion.id_department ? departments : [],
        });
      }
    });

    const newCriteria = Object.values(criteriaByCategory);
    setCriteria(newCriteria);

    // Update selectedCriteria with fresh data
    if (selectedCriteria) {
      const updatedCriteria = newCriteria.find((cat) =>
        cat.criteria.find((c) => c.id_criteria === selectedCriteria.id_criteria)
      );
      if (updatedCriteria) {
        const updatedCriteriaItem = updatedCriteria.criteria.find(
          (c) => c.id_criteria === selectedCriteria.id_criteria
        );
        setSelectedCriteria(updatedCriteriaItem);
      }
    }
  };

  const fetchInitialData = async () => {
    try {
      const [criteriaRes, departmentsRes, categoriesRes] = await Promise.all([
        axios.get(`${API_URL}/criteria-config`),
        axios.get(`${API_URL}/workshops`),
        axios.get(`${API_URL}/categories`),
      ]);

      // Group criteria by category
      const criteriaByCategory = {};
      criteriaRes.data.forEach((criterion) => {
        if (!criteriaByCategory[criterion.id_category]) {
          criteriaByCategory[criterion.id_category] = {
            id: criterion.id_category,
            name: criterion.name_category,
            criteria: [],
          };
        }

        // Group departments for this criterion
        const departments = [];
        if (criterion.id_department) {
          departments.push({
            id_department: criterion.id_department,
            name_department: criterion.name_department,
            name_workshop: criterion.name_workshop,
            start_date: criterion.start_date,
            stop_date: criterion.stop_date,
          });
        }

        // Check if criterion already exists in this category
        const existingCriterion = criteriaByCategory[
          criterion.id_category
        ].criteria.find((c) => c.id_criteria === criterion.id_criteria);

        if (existingCriterion) {
          // Add department to existing criterion
          if (criterion.id_department) {
            existingCriterion.departments.push(departments[0]);
          }
        } else {
          // Add new criterion
          criteriaByCategory[criterion.id_category].criteria.push({
            id_criteria: criterion.id_criteria,
            codename: criterion.codename,
            name_criteria: criterion.name_criteria,
            description: criterion.description,
            failing_point_type: criterion.failing_point_type,
            red_star: criterion.red_star,
            departments: criterion.id_department ? departments : [],
          });
        }
      });

      setCriteria(Object.values(criteriaByCategory));

      // Flatten departments from workshops
      const allDepartments = [];
      departmentsRes.data.forEach((workshop) => {
        workshop.departments.forEach((dept) => {
          allDepartments.push({
            ...dept,
            workshop_name: workshop.name,
          });
        });
      });
      setDepartments(allDepartments);
      setCategories(categoriesRes.data);
    } catch (error) {
      console.error("Error fetching initial data:", error);
      alert("Lỗi khi tải dữ liệu");
    } finally {
      setLoading(false);
    }
  };

  // Search functionality
  const removeDiacritics = useCallback((str) => {
    if (!str) return "";
    return str
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") // Remove diacritics
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D"); // Handle special case for 'd'
  }, []);

  const criterionMatchesSearch = useCallback(
    (criterion, searchTerm) => {
      const searchLower = searchTerm.toLowerCase().trim();
      const searchWithoutDiacritics = removeDiacritics(searchLower);

      // If searching for a number, match exact number in codename
      if (/^\d+$/.test(searchTerm)) {
        const codeNumber = criterion.codename.match(/\d+/)?.[0] || "";
        return codeNumber === searchTerm;
      }

      // Check if the search term matches the name, codename, or description
      return (
        removeDiacritics(criterion.name_criteria.toLowerCase()).includes(
          searchWithoutDiacritics
        ) ||
        removeDiacritics(criterion.codename.toLowerCase()).includes(
          searchWithoutDiacritics
        ) ||
        removeDiacritics(criterion.description.toLowerCase()).includes(
          searchWithoutDiacritics
        )
      );
    },
    [removeDiacritics]
  );

  const handleSearch = (event) => {
    const newSearchTerm = event.target.value;
    setSearchTerm(newSearchTerm);

    // Automatically expand categories with matching criteria
    if (newSearchTerm.trim()) {
      const categoriesToExpand = new Set();
      criteria.forEach((category) => {
        if (
          category.criteria.some((criterion) =>
            criterionMatchesSearch(criterion, newSearchTerm)
          )
        ) {
          categoriesToExpand.add(category.id);
        }
      });
      setExpandedCategories(categoriesToExpand);
    } else {
      setExpandedCategories(new Set());
    }
  };

  const handleClearSearch = () => {
    setSearchTerm("");
    setExpandedCategories(new Set());
  };

  // Filter criteria based on search term
  const filteredCriteria = useMemo(() => {
    if (!searchTerm.trim()) {
      return criteria;
    }

    return criteria
      .map((category) => ({
        ...category,
        criteria: category.criteria.filter((criterion) =>
          criterionMatchesSearch(criterion, searchTerm)
        ),
      }))
      .filter((category) => category.criteria.length > 0);
  }, [criteria, searchTerm, criterionMatchesSearch]);

  const getFailingPointTypeText = (type) => {
    switch (type) {
      case 0:
        return "Thường";
      //   case 1:
      //     return "Sao đỏ (cũ)";
      case 2:
        return "Điểm liệt";
      case 3:
        return "Điểm liệt sao đỏ";
      default:
        return "Không xác định";
    }
  };

  const getFailingPointTypeColor = (type) => {
    switch (type) {
      // case 1:
      //   return "error";
      case 2:
        return "warning";
      case 3:
        return "error";
      default:
        return "default";
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "Không xác định";
    try {
      let dateStr = dateString;

      // Extract date part if it's a datetime string
      if (typeof dateString === "string" && dateString.includes("T")) {
        dateStr = dateString.split("T")[0];
      }

      // Parse MySQL date format (YYYY-MM-DD) as local date
      if (typeof dateStr === "string" && dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
        const [year, month, day] = dateStr.split("-");
        const date = new Date(
          parseInt(year),
          parseInt(month) - 1,
          parseInt(day)
        );

        if (isNaN(date.getTime())) return "Không hợp lệ";

        return date.toLocaleDateString("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
      }

      // Fallback for other formats
      const date = new Date(dateString);
      if (isNaN(date.getTime())) return "Không hợp lệ";

      return date.toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch (error) {
      console.error("Error formatting date:", dateString, error);
      return "Lỗi hiển thị";
    }
  };

  const handleSaveCriteria = async () => {
    try {
      await axios.put(
        `${API_URL}/criteria-config/${editingCriteria.id_criteria}`,
        {
          codename: editingCriteria.codename,
          name_criteria: editingCriteria.name_criteria,
          description: editingCriteria.description,
          failing_point_type: editingCriteria.failing_point_type,
          red_star: editingCriteria.red_star,
        }
      );

      // Refresh data
      await fetchInitialData();

      // Update selected criteria with new data
      if (
        selectedCriteria &&
        selectedCriteria.id_criteria === editingCriteria.id_criteria
      ) {
        setSelectedCriteria({
          ...selectedCriteria,
          codename: editingCriteria.codename,
          name_criteria: editingCriteria.name_criteria,
          description: editingCriteria.description,
          failing_point_type: editingCriteria.failing_point_type,
          red_star: editingCriteria.red_star,
        });
      }

      alert("Cập nhật tiêu chí thành công!");
    } catch (error) {
      console.error("Error updating criteria:", error);
      alert("Lỗi khi cập nhật tiêu chí");
    }
  };

  const handleSaveDepartments = async () => {
    // Just refresh data when called from dialog
    await refreshCriteriaAndUpdateSelected();
  };

  const handleCreateCriteria = async () => {
    // Validate required fields
    if (
      !newCriteria.codename ||
      !newCriteria.name_criteria ||
      !newCriteria.id_category
    ) {
      alert(
        "Vui lòng điền đầy đủ thông tin bắt buộc: Mã tiêu chí, Tên tiêu chí và Hạng mục"
      );
      return;
    }

    try {
      // Call API to create new criteria
      await axios.post(`${API_URL}/criteria`, newCriteria);

      // Reset form
      setNewCriteria({
        codename: "",
        name_criteria: "",
        description: "",
        failing_point_type: 0,
        red_star: 0,
        id_category: "",
      });

      // Close dialog
      setOpenNewCriteriaDialog(false);

      // Refresh data
      await fetchInitialData();

      alert("Thêm tiêu chí mới thành công!");
    } catch (error) {
      console.error("Error creating criteria:", error);
      alert("Lỗi khi thêm tiêu chí mới");
    }
  };

  if (loading) {
    return (
      <Box sx={{ flexGrow: 1 }}>
        <Header />
        <Container maxWidth="lg" sx={{ mt: 4, textAlign: "center" }}>
          <Typography variant="h6" color="text.secondary">
            Đang tải dữ liệu...
          </Typography>
        </Container>
      </Box>
    );
  }

  return (
    <Box sx={{ flexGrow: 1 }}>
      <Header />
      <Paper
        elevation={3}
        sx={{
          top: 0,
          zIndex: 1100,
          backgroundColor: "background.paper",
          marginBottom: 2,
          border: "1px solid black",
        }}
      >
        <Container maxWidth="lg" sx={{ py: 2 }}>
          {/* Header */}
          <Typography
            variant={isMobile ? "h5" : "h4"}
            component="h1"
            fontWeight="bold"
            sx={{ mb: 1, textAlign: "center" }}
          >
            Cấu hình tiêu chí
          </Typography>
          <Typography
            variant="subtitle1"
            color="text.secondary"
            sx={{ mb: 3, textAlign: "center" }}
          >
            Quản lý thông tin tiêu chí và phân công bộ phận
          </Typography>

          {/* Search and Create button row */}
          <Box sx={{ display: "flex", gap: 2, alignItems: "center", mb: 2 }}>
            <TextField
              fullWidth
              variant="outlined"
              placeholder="Tìm kiếm theo mã tiêu chí, tên tiêu chí hoặc mô tả..."
              value={searchTerm}
              onChange={handleSearch}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
                endAdornment: searchTerm && (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label="clear search"
                      onClick={handleClearSearch}
                      edge="end"
                      size="small"
                    >
                      <ClearIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <Button
              variant="contained"
              color="primary"
              startIcon={<AddIcon />}
              onClick={() => setOpenNewCriteriaDialog(true)}
              sx={{
                borderRadius: 2,
                px: 3,
                py: 1,
                whiteSpace: "nowrap",
                background: "linear-gradient(135deg, #4CAF50 0%, #2E7D32 100%)",
                "&:hover": {
                  background:
                    "linear-gradient(135deg, #43A047 0%, #1B5E20 100%)",
                },
              }}
            >
              Thêm tiêu chí
            </Button>
          </Box>
        </Container>
      </Paper>

      <Container maxWidth="lg" sx={{ mt: 2 }}>
        <Stack spacing={3}>
          {/* Categories and Criteria */}
          {filteredCriteria.map((category) => (
            <Accordion
              key={category.id}
              sx={{ border: "1px solid black" }}
              expanded={expandedCategories.has(category.id)}
              onChange={() => {
                setExpandedCategories((prev) => {
                  const newExpanded = new Set(prev);
                  if (newExpanded.has(category.id)) {
                    newExpanded.delete(category.id);
                  } else {
                    newExpanded.add(category.id);
                  }
                  return newExpanded;
                });
              }}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                aria-controls={`category-${category.id}-content`}
                id={`category-${category.id}-header`}
              >
                <Typography
                  variant={isMobile ? "subtitle1" : "h6"}
                  fontWeight="bold"
                >
                  {category.name}
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={2}>
                  {category.criteria.map((criteriaItem) => (
                    <Card
                      key={criteriaItem.id_criteria}
                      sx={{
                        border: "1px solid #e1e5e9",
                        "&:hover": { boxShadow: 4 },
                      }}
                    >
                      <CardContent>
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            mb: 2,
                            flexWrap: "wrap",
                            gap: 2,
                          }}
                        >
                          <Box sx={{ flexGrow: 1 }}>
                            <Typography
                              variant={isMobile ? "h6" : "h5"}
                              component="h3"
                              fontWeight="bold"
                              sx={{ mb: 1 }}
                            >
                              [{criteriaItem.codename}]{" "}
                              {criteriaItem.name_criteria}
                              {isRedStar(criteriaItem.red_star) && (
                                <StarIcon sx={{ color: "error.main", ml: 1 }} />
                              )}
                            </Typography>
                            <Typography
                              variant="body2"
                              color="text.secondary"
                              sx={{ mb: 2 }}
                            >
                              {criteriaItem.description}
                            </Typography>
                            <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
                              <Chip
                                label={getFailingPointTypeText(
                                  criteriaItem.failing_point_type
                                )}
                                color={getFailingPointTypeColor(
                                  criteriaItem.failing_point_type
                                )}
                                size="small"
                              />
                            </Box>
                          </Box>
                          <Box sx={{ display: "flex", gap: 1, flexShrink: 0 }}>
                            <Button
                              variant="contained"
                              color="primary"
                              startIcon={<SettingsIcon />}
                              onClick={() => {
                                setSelectedCriteria(criteriaItem);
                                setEditingCriteria({
                                  id_criteria: criteriaItem.id_criteria,
                                  codename: criteriaItem.codename,
                                  name_criteria: criteriaItem.name_criteria,
                                  description: criteriaItem.description,
                                  failing_point_type:
                                    criteriaItem.failing_point_type,
                                  red_star: criteriaItem.red_star,
                                });
                                setActiveTab(0);
                                setOpenUnifiedDialog(true);
                              }}
                              size={isMobile ? "small" : "medium"}
                            >
                              Quản lý
                            </Button>
                          </Box>
                        </Box>

                        {/* Departments list */}
                        {criteriaItem.departments.length > 0 && (
                          <Box
                            sx={{
                              mt: 2,
                              pt: 2,
                              borderTop: "1px solid #ecf0f1",
                            }}
                          >
                            <Typography
                              variant="subtitle2"
                              fontWeight="bold"
                              sx={{ mb: 1 }}
                            >
                              Bộ phận được phân công:
                            </Typography>
                            <Grid container spacing={2}>
                              {criteriaItem.departments.map((dept) => (
                                <Grid
                                  size={{ xs: 12, sm: 6, md: 4 }}
                                  key={dept.id_department}
                                >
                                  <Box
                                    sx={{
                                      p: 2,
                                      bgcolor: "grey.50",
                                      borderRadius: 1,
                                      borderLeft: "4px solid",
                                      borderLeftColor: "primary.main",
                                    }}
                                  >
                                    <Typography
                                      variant="body2"
                                      fontWeight="bold"
                                      color="primary"
                                    >
                                      {dept.name_department}
                                    </Typography>
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                    >
                                      ({dept.name_workshop})
                                    </Typography>
                                    <Box sx={{ mt: 1 }}>
                                      <Typography
                                        variant="caption"
                                        display="block"
                                      >
                                        Từ: {formatDate(dept.start_date)}
                                      </Typography>
                                      <Typography
                                        variant="caption"
                                        display="block"
                                      >
                                        Đến:{" "}
                                        {dept.stop_date
                                          ? formatDate(dept.stop_date)
                                          : "Vô hạn"}
                                      </Typography>
                                    </Box>
                                  </Box>
                                </Grid>
                              ))}
                            </Grid>
                          </Box>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </Stack>
              </AccordionDetails>
            </Accordion>
          ))}
        </Stack>
      </Container>

      {/* Unified Dialog with Tabs */}
      <Dialog
        open={openUnifiedDialog}
        onClose={() => {
          setOpenUnifiedDialog(false);
          setSelectedCriteria(null);
          setEditingCriteria(null);
          setActiveTab(0);
          setSensitiveFieldsUnlocked(false);
        }}
        maxWidth="xl"
        fullWidth
        fullScreen={isMobile}
        PaperProps={{
          sx: {
            height: isMobile ? "100vh" : "90vh",
            maxHeight: "none",
            borderRadius: isMobile ? 0 : 3,
            boxShadow: "0 20px 40px rgba(0,0,0,0.1)",
            display: "flex",
            flexDirection: "column",
            margin: isMobile ? 0 : "16px",
          },
        }}
      >
        <DialogTitle
          sx={{
            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
            color: "white",
            pb: 2,
          }}
        >
          <Grid container spacing={2} alignItems="center">
            {/* Icon và Title */}
            <Grid size={{ xs: 12, md: 6 }}>
              <Stack direction="row" spacing={2} alignItems="center">
                <Box
                  sx={{
                    p: 1,
                    borderRadius: 2,
                    bgcolor: "rgba(255,255,255,0.2)",
                  }}
                >
                  <SettingsIcon sx={{ fontSize: 24 }} />
                </Box>
                <Box>
                  <Typography variant="h6" fontWeight="bold">
                    Quản lý tiêu chí
                  </Typography>
                  <Typography variant="caption" sx={{ opacity: 0.9 }}>
                    Chỉnh sửa thông tin và phân công bộ phận
                  </Typography>
                </Box>
              </Stack>
            </Grid>

            {/* Criteria Info */}
            {selectedCriteria && (
              <Grid size={{ xs: 12, md: 6 }}>
                <Paper
                  sx={{
                    p: 1.5,
                    bgcolor: "rgba(255,255,255,0.95)",
                    borderRadius: 2,
                  }}
                >
                  <Typography
                    variant="subtitle1"
                    color="primary"
                    fontWeight="bold"
                    noWrap
                  >
                    [{selectedCriteria.codename}]{" "}
                    {selectedCriteria.name_criteria}
                    {isRedStar(selectedCriteria.red_star) && (
                      <StarIcon
                        sx={{ color: "error.main", ml: 1, fontSize: 16 }}
                      />
                    )}
                  </Typography>
                </Paper>
              </Grid>
            )}
          </Grid>
        </DialogTitle>

        {/* Tabs */}
        <Box sx={{ borderBottom: 1, borderColor: "divider", bgcolor: "white" }}>
          <Tabs
            value={activeTab}
            onChange={(event, newValue) => setActiveTab(newValue)}
            aria-label="criteria management tabs"
            centered
            sx={{
              "& .MuiTab-root": {
                minHeight: 60,
                fontSize: "1rem",
                fontWeight: "medium",
                textTransform: "none",
              },
            }}
          >
            <Tab
              icon={<EditIcon />}
              iconPosition="start"
              label="Chỉnh sửa tiêu chí"
              id="tab-0"
              aria-controls="tabpanel-0"
            />
            <Tab
              icon={<ManageAccountsIcon />}
              iconPosition="start"
              label="Phân công bộ phận"
              id="tab-1"
              aria-controls="tabpanel-1"
            />
          </Tabs>
        </Box>

        <DialogContent
          sx={{
            p: 0,
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* Tab Panel 0: Edit Criteria */}
          {activeTab === 0 && (
            <Box
              sx={{
                p: isMobile ? 2 : 3,
                display: "flex",
                flexDirection: "column",
                height: "100%",
                overflow: "auto",
                minHeight: 0, // Important for flex child scrolling
              }}
            >
              <Paper
                elevation={2}
                sx={{
                  p: 3,
                  borderRadius: 3,
                  border: "1px solid",
                  borderColor: "primary.light",
                  bgcolor: "white",
                  flexShrink: 0, // Prevent paper from shrinking
                }}
              >
                <Stack spacing={3}>
                  <TextField
                    fullWidth
                    label="Mã tiêu chí"
                    variant="outlined"
                    value={editingCriteria?.codename || ""}
                    onChange={(e) =>
                      setEditingCriteria({
                        ...editingCriteria,
                        codename: e.target.value.toUpperCase(),
                      })
                    }
                    sx={{
                      "& .MuiOutlinedInput-root": {
                        borderRadius: 2,
                      },
                    }}
                  />

                  <TextField
                    fullWidth
                    label="Tên tiêu chí"
                    variant="outlined"
                    value={editingCriteria?.name_criteria || ""}
                    onChange={(e) =>
                      setEditingCriteria({
                        ...editingCriteria,
                        name_criteria: e.target.value,
                      })
                    }
                    sx={{
                      "& .MuiOutlinedInput-root": {
                        borderRadius: 2,
                      },
                    }}
                  />

                  <TextField
                    fullWidth
                    label="Mô tả"
                    variant="outlined"
                    multiline
                    rows={4}
                    value={editingCriteria?.description || ""}
                    onChange={(e) =>
                      setEditingCriteria({
                        ...editingCriteria,
                        description: e.target.value,
                      })
                    }
                    sx={{
                      "& .MuiOutlinedInput-root": {
                        borderRadius: 2,
                      },
                    }}
                  />

                  {/* Unlock Button - Above Censored Fields */}
                  {!sensitiveFieldsUnlocked && (
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "center",
                        mb: 2,
                      }}
                    >
                      <Button
                        variant="contained"
                        size="large"
                        onClick={() => setSensitiveFieldsUnlocked(true)}
                        sx={{
                          borderRadius: 3,
                          px: 4,
                          py: 1.8,
                          fontWeight: "bold",
                          fontSize: "1.1rem",
                          display: "flex",
                          alignItems: "center",
                          gap: 1.5,
                          boxShadow: "0 4px 14px rgba(255,0,0,0.4)",
                          background:
                            "linear-gradient(135deg, #f44336 0%, #b71c1c 100%)",
                          "&:hover": {
                            background:
                              "linear-gradient(135deg, #e53935 0%, #8e0000 100%)",
                            transform: "scale(1.05)",
                            boxShadow: "0 6px 16px rgba(255,0,0,0.5)",
                          },
                          transition: "all 0.3s ease",
                        }}
                      >
                        <WarningAmberIcon
                          sx={{
                            fontSize: 36,
                            color: "#FFD600",
                            filter: "drop-shadow(0 0 6px rgba(0,0,0,0.4))",
                          }}
                        />
                        2 MỤC SAU ẢNH HƯỞNG TRỰC TIẾP ĐẾN KẾT QUẢ ĐÁNH GIÁ, CÂN
                        NHẮC TRƯỚC KHI TIẾP TỤC
                      </Button>
                    </Box>
                  )}

                  {/* Sensitive Fields Section with Spoiler */}
                  <Paper
                    sx={{
                      p: 3,
                      bgcolor: sensitiveFieldsUnlocked ? "white" : "grey.100",
                      borderRadius: 2,
                      border: "2px solid",
                      borderColor: sensitiveFieldsUnlocked
                        ? "warning.main"
                        : "grey.300",
                      position: "relative",
                      filter: sensitiveFieldsUnlocked ? "none" : "blur(8px)",
                      pointerEvents: sensitiveFieldsUnlocked ? "auto" : "none",
                      transition: "all 0.3s ease",
                    }}
                  >
                    <Stack spacing={3}>
                      <FormControl
                        fullWidth
                        sx={{
                          "& .MuiOutlinedInput-root": {
                            borderRadius: 2,
                          },
                        }}
                      >
                        <InputLabel>Loại điểm liệt</InputLabel>
                        <Select
                          value={editingCriteria?.failing_point_type || 0}
                          label="Loại điểm liệt"
                          onChange={(e) =>
                            setEditingCriteria({
                              ...editingCriteria,
                              failing_point_type: parseInt(e.target.value),
                            })
                          }
                        >
                          <MenuItem value={0}>
                            <Stack
                              direction="row"
                              alignItems="center"
                              spacing={1}
                            >
                              <Box
                                sx={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: "50%",
                                  bgcolor: "grey.400",
                                }}
                              />
                              <Typography>Thường</Typography>
                            </Stack>
                          </MenuItem>
                          <MenuItem value={2}>
                            <Stack
                              direction="row"
                              alignItems="center"
                              spacing={1}
                            >
                              <Box
                                sx={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: "50%",
                                  bgcolor: "warning.main",
                                }}
                              />
                              <Typography>Điểm liệt</Typography>
                            </Stack>
                          </MenuItem>
                          <MenuItem value={3}>
                            <Stack
                              direction="row"
                              alignItems="center"
                              spacing={1}
                            >
                              <Box
                                sx={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: "50%",
                                  bgcolor: "error.main",
                                }}
                              />
                              <Typography>Điểm liệt sao đỏ</Typography>
                            </Stack>
                          </MenuItem>
                        </Select>
                      </FormControl>

                      <Paper
                        sx={{
                          p: 2,
                          bgcolor: "grey.50",
                          borderRadius: 2,
                          border: "1px solid",
                          borderColor: "grey.200",
                        }}
                      >
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={isRedStar(editingCriteria?.red_star)}
                              onChange={(e) =>
                                setEditingCriteria({
                                  ...editingCriteria,
                                  red_star: e.target.checked ? 1 : 0,
                                })
                              }
                              sx={{
                                color: "error.main",
                                "&.Mui-checked": {
                                  color: "error.main",
                                },
                              }}
                            />
                          }
                          label={
                            <Stack
                              direction="row"
                              alignItems="center"
                              spacing={1}
                            >
                              <StarIcon
                                sx={{ color: "error.main", fontSize: 18 }}
                              />
                              <Typography variant="body1" fontWeight="medium">
                                Sao đỏ
                              </Typography>
                            </Stack>
                          }
                        />
                      </Paper>
                    </Stack>
                  </Paper>
                </Stack>
              </Paper>
            </Box>
          )}

          {/* Tab Panel 1: Department Assignment */}
          {activeTab === 1 && selectedCriteria && (
            <DepartmentTableDialog
              open={true}
              onClose={() => {}}
              departments={departments}
              selectedCriteria={selectedCriteria}
              onSave={handleSaveDepartments}
              isMobile={isMobile}
              isEmbedded={true}
            />
          )}
        </DialogContent>

        <DialogActions
          sx={{
            p: isMobile ? 2 : 3,
            bgcolor: "grey.50",
            borderTop: "1px solid",
            borderColor: "grey.200",
            gap: 2,
            flexShrink: 0,
          }}
        >
          <Button
            onClick={() => {
              setOpenUnifiedDialog(false);
              setSelectedCriteria(null);
              setEditingCriteria(null);
              setActiveTab(0);
              setSensitiveFieldsUnlocked(false);
            }}
            variant="outlined"
            size={isMobile ? "medium" : "large"}
            sx={{
              borderRadius: 2,
              px: isMobile ? 2 : 4,
              py: isMobile ? 1 : 1.5,
              borderWidth: 2,
              "&:hover": { borderWidth: 2 },
              minWidth: isMobile ? "80px" : "120px",
            }}
          >
            Đóng
          </Button>
          {activeTab === 0 && (
            <Button
              onClick={handleSaveCriteria}
              variant="contained"
              size={isMobile ? "medium" : "large"}
              startIcon={<SaveIcon />}
              sx={{
                borderRadius: 2,
                px: isMobile ? 2 : 4,
                py: isMobile ? 1 : 1.5,
                background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                "&:hover": {
                  background:
                    "linear-gradient(135deg, #5a6fd8 0%, #6a4190 100%)",
                },
                minWidth: isMobile ? "80px" : "120px",
                fontWeight: "bold",
              }}
            >
              Lưu
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* New Criteria Dialog */}
      <Dialog
        open={openNewCriteriaDialog}
        onClose={() => setOpenNewCriteriaDialog(false)}
        maxWidth="md"
        fullWidth
        fullScreen={isMobile}
        PaperProps={{
          sx: {
            borderRadius: isMobile ? 0 : 3,
            boxShadow: "0 20px 40px rgba(0,0,0,0.1)",
          },
        }}
      >
        <DialogTitle
          sx={{
            background: "linear-gradient(135deg, #4CAF50 0%, #2E7D32 100%)",
            color: "white",
            pb: 2,
          }}
        >
          <Stack direction="row" spacing={2} alignItems="center">
            <Box
              sx={{
                p: 1,
                borderRadius: 2,
                bgcolor: "rgba(255,255,255,0.2)",
              }}
            >
              <AddIcon sx={{ fontSize: 24 }} />
            </Box>
            <Box>
              <Typography variant="h6" fontWeight="bold">
                Thêm tiêu chí mới
              </Typography>
              <Typography variant="caption" sx={{ opacity: 0.9 }}>
                Thêm tiêu chí đánh giá mới
              </Typography>
            </Box>
          </Stack>
        </DialogTitle>
        <DialogContent sx={{ p: isMobile ? 2 : 3, pt: 3, mt: 3 }}>
          <Stack spacing={3}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  fullWidth
                  required
                  label="Mã tiêu chí"
                  variant="outlined"
                  value={newCriteria.codename}
                  onChange={(e) =>
                    setNewCriteria({
                      ...newCriteria,
                      codename: e.target.value.toUpperCase(),
                    })
                  }
                  sx={{
                    "& .MuiOutlinedInput-root": {
                      borderRadius: 2,
                    },
                  }}
                  placeholder="Ví dụ: ATLĐ1"
                />
              </Grid>
              <Grid size={{ xs: 12, md: 6 }}>
                <FormControl
                  fullWidth
                  required
                  sx={{
                    "& .MuiOutlinedInput-root": {
                      borderRadius: 2,
                    },
                  }}
                >
                  <InputLabel>Hạng mục</InputLabel>
                  <Select
                    value={newCriteria.id_category}
                    label="Hạng mục"
                    onChange={(e) =>
                      setNewCriteria({
                        ...newCriteria,
                        id_category: e.target.value,
                      })
                    }
                  >
                    {categories.map((category) => (
                      <MenuItem key={category.id} value={category.id}>
                        {category.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>

            <TextField
              fullWidth
              required
              label="Tên tiêu chí"
              variant="outlined"
              value={newCriteria.name_criteria}
              onChange={(e) =>
                setNewCriteria({
                  ...newCriteria,
                  name_criteria: e.target.value,
                })
              }
              sx={{
                "& .MuiOutlinedInput-root": {
                  borderRadius: 2,
                },
              }}
            />

            <TextField
              fullWidth
              label="Mô tả"
              variant="outlined"
              multiline
              rows={4}
              value={newCriteria.description}
              onChange={(e) =>
                setNewCriteria({
                  ...newCriteria,
                  description: e.target.value,
                })
              }
              sx={{
                "& .MuiOutlinedInput-root": {
                  borderRadius: 2,
                },
              }}
            />

            <FormControl
              fullWidth
              sx={{
                "& .MuiOutlinedInput-root": {
                  borderRadius: 2,
                },
              }}
            >
              <InputLabel>Loại điểm liệt</InputLabel>
              <Select
                value={newCriteria.failing_point_type}
                label="Loại điểm liệt"
                onChange={(e) =>
                  setNewCriteria({
                    ...newCriteria,
                    failing_point_type: parseInt(e.target.value),
                  })
                }
              >
                <MenuItem value={0}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        bgcolor: "grey.400",
                      }}
                    />
                    <Typography>Thường</Typography>
                  </Stack>
                </MenuItem>
                <MenuItem value={2}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        bgcolor: "warning.main",
                      }}
                    />
                    <Typography>Điểm liệt</Typography>
                  </Stack>
                </MenuItem>
                <MenuItem value={3}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        bgcolor: "error.main",
                      }}
                    />
                    <Typography>Điểm liệt sao đỏ</Typography>
                  </Stack>
                </MenuItem>
              </Select>
            </FormControl>

            <Paper
              sx={{
                p: 2,
                bgcolor: "grey.50",
                borderRadius: 2,
                border: "1px solid",
                borderColor: "grey.200",
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    checked={isRedStar(newCriteria.red_star)}
                    onChange={(e) =>
                      setNewCriteria({
                        ...newCriteria,
                        red_star: e.target.checked ? 1 : 0,
                      })
                    }
                    sx={{
                      color: "error.main",
                      "&.Mui-checked": {
                        color: "error.main",
                      },
                    }}
                  />
                }
                label={
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <StarIcon sx={{ color: "error.main", fontSize: 18 }} />
                    <Typography variant="body1" fontWeight="medium">
                      Sao đỏ
                    </Typography>
                  </Stack>
                }
              />
            </Paper>
          </Stack>
        </DialogContent>
        <DialogActions
          sx={{
            p: isMobile ? 2 : 3,
            bgcolor: "grey.50",
            borderTop: "1px solid",
            borderColor: "grey.200",
            gap: 2,
          }}
        >
          <Button
            onClick={() => setOpenNewCriteriaDialog(false)}
            variant="outlined"
            size={isMobile ? "medium" : "large"}
            sx={{
              borderRadius: 2,
              px: isMobile ? 2 : 4,
              py: isMobile ? 1 : 1.5,
              borderWidth: 2,
              "&:hover": { borderWidth: 2 },
            }}
          >
            Hủy
          </Button>
          <Button
            onClick={handleCreateCriteria}
            variant="contained"
            size={isMobile ? "medium" : "large"}
            startIcon={<AddIcon />}
            sx={{
              borderRadius: 2,
              px: isMobile ? 2 : 4,
              py: isMobile ? 1 : 1.5,
              background: "linear-gradient(135deg, #4CAF50 0%, #2E7D32 100%)",
              "&:hover": {
                background: "linear-gradient(135deg, #43A047 0%, #1B5E20 100%)",
              },
              fontWeight: "bold",
            }}
          >
            Thêm tiêu chí
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CriteriaConfigPage;
