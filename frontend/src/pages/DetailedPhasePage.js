// frontend/src/pages/DetailedPhasePage.js
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  Card,
  Collapse,
  DatePicker,
  Drawer,
  Input,
  Menu,
  Modal,
  Popover,
  Segmented,
  Select,
  Spin,
  Tag,
  message,
} from "antd";
import dayjs from "dayjs";
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  DownOutlined,
  EditOutlined,
  FileAddOutlined,
  PictureOutlined,
  SearchOutlined,
  StarFilled,
  ZoomInOutlined,
} from "@ant-design/icons";
import axios from "axios";
import API_URL from "../data/api";
import ImageHandler from "../components/ImageHandler";
import LoadingOverlay from "../components/LoadingOverlay";
import ScoreBubble from "../components/ScoreBubble";
import { useIsMobile } from "../hooks/useMediaQuery";

// Ảnh chọn từ máy có sẵn `file`; ảnh chụp bằng camera chỉ có data URL nên phải đổi ra file
const appendImages = async (formData, images) => {
  for (const image of images) {
    let file;
    if (image.file) {
      file = image.file;
    } else if (image.url && image.url.startsWith("data:image")) {
      const response = await fetch(image.url);
      const blob = await response.blob();
      file = new File([blob], image.name, { type: "image/jpeg" });
    }

    if (file) {
      formData.append("photos", file);
    }
  }
};

const CRITERIA_FILTER_OPTIONS = [
  { value: "all", label: "Tất cả tiêu chí" },
  {
    value: "failed",
    label: <span className="tw-text-red-500">Tiêu chí không đạt</span>,
  },
  {
    value: "failing_point",
    label: <span className="tw-text-red-700">Tiêu chí điểm liệt</span>,
  },
];

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  {
    value: "fixed",
    label: <span className="tw-text-green-600">Đã khắc phục</span>,
  },
  {
    value: "notFixed",
    label: <span className="tw-text-orange-500">Chưa khắc phục</span>,
  },
];

// Tiêu chí điểm liệt loại 2, theo id hạng mục
const TYPE_TWO_GROUPS = [
  { categoryId: 1, label: "ATLĐ" },
  { categoryId: 5, label: "QMS" },
  { categoryId: 6, label: "TTNV" },
];

const renderFixStatusTag = (status) => (
  <Tag
    color={status === "ĐÃ KHẮC PHỤC" ? "#389e0d" : "#fa8c16"}
    className="!tw-m-0"
  >
    {status || "CHƯA KHẮC PHỤC"}
  </Tag>
);

const renderKnockoutRow = (label, codes, colorClass) => (
  <div key={label} className="tw-flex tw-items-start tw-gap-2 tw-text-sm">
    <span className="tw-text-gray-500 tw-shrink-0 tw-w-[170px]">
      Tiêu chí điểm liệt {label}:
    </span>
    <span className={`tw-min-w-0 tw-break-words ${colorClass}`}>
      {codes?.length > 0 ? codes.join(", ") : "Không có"}
    </span>
  </div>
);

const DetailedPhasePage = () => {
  const { phaseId } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [phase, setPhase] = useState(null);
  const [expandedCategories, setExpandedCategories] = useState(new Set());
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedCriterion, setSelectedCriterion] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [workshops, setWorkshops] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const isMobile = useIsMobile();
  const [openWorkshops, setOpenWorkshops] = useState({});
  // Công ty đang xem trong menu chọn bộ phận; null = theo bộ phận đang chọn
  const [pickerCompany, setPickerCompany] = useState(null);
  const [departmentPickerOpen, setDepartmentPickerOpen] = useState(false);
  const [totalPoint, setTotalPoint] = useState(100);
  const [totalCriteria, setTotalCriteria] = useState({ total: 0 });
  const [failedCriteria, setFailedCriteria] = useState({});
  const [hasRedStar, setHasRedStar] = useState(false);
  const [hasAbsoluteKnockout, setHasAbsoluteKnockout] = useState(false);
  const [redStarCriteria, setRedStarCriteria] = useState([]);
  const [absoluteKnockoutCriteria, setAbsoluteKnockoutCriteria] = useState([]);
  const [selectedImages, setSelectedImages] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [allCategories, setAllCategories] = useState([]);
  const [criterionStatus, setCriterionStatus] = useState("");
  const [criteriaStatuses, setCriteriaStatuses] = useState({});
  const [showNotFixed, setShowNotFixed] = useState(true);
  const [showFixed, setShowFixed] = useState(true);
  const [criterionImages, setCriterionImages] = useState({
    before: [],
    after: [],
  });
  const [phaseTimeLimit, setPhaseTimeLimit] = useState({
    start: null,
    end: null,
  });
  const [showTimeLimitDialog, setShowTimeLimitDialog] = useState(false);
  const [pendingScore, setPendingScore] = useState(null);
  const [newStartDate, setNewStartDate] = useState("");
  const [newEndDate, setNewEndDate] = useState("");
  const [timeLimitError, setTimeLimitError] = useState("");
  const [typeTwoCriteria, setTypeTwoCriteria] = useState([]);
  const [hasTypeTwoQMS, setHasTypeTwoQMS] = useState(false);
  const [hasTypeTwoATLD, setHasTypeTwoATLD] = useState(false);
  const [hasTypeTwoTTNV, setHasTypeTwoTTNV] = useState(false);
  const [criteriaFilter, setCriteriaFilter] = useState("all");
  const [failingTypeTwoCounts, setFailingTypeTwoCounts] = useState({
    atld: 0,
    qms: 0,
    ttnv: 0,
  });
  const [showImageLimitWarning, setShowImageLimitWarning] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [imageToDelete, setImageToDelete] = useState(null);
  // Add new state for image preview
  const [previewImage, setPreviewImage] = useState(null);
  const [showPreviewDialog, setShowPreviewDialog] = useState(false);

  // Add state for notes
  const [noteBefore, setNoteBefore] = useState("");
  const [noteAfter, setNoteAfter] = useState("");
  const [existingNotes, setExistingNotes] = useState({
    note_before: "",
    note_after: "",
  });

  // Add helper function to convert URLs to thumbnails
  const convertToThumbnailUrl = (url) => {
    if (!url) return "";
    if (url.includes("drive.google.com/file/d/")) {
      const fileId = url.match(/\/d\/(.*?)\/|\/d\/(.*?)$/);
      if (fileId) {
        return `https://drive.google.com/thumbnail?id=${
          fileId[1] || fileId[2]
        }&sz=w2000`;
      }
    }
    return url;
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const storedUser = JSON.parse(localStorage.getItem("user"));
        if (!storedUser) {
          console.error("User information not found");
          message.error(
            "Không thể tải thông tin người dùng. Vui lòng đăng nhập lại."
          );
          navigate("/login");
          return;
        }
        setUser(storedUser);

        // Kiểm tra các role của user
        const [supervisorResponse, adminResponse] = await Promise.all([
          axios.get(`${API_URL}/check-supervisor/${storedUser.id_user}`),
          axios.get(`${API_URL}/check-admin/${storedUser.id_user}`),
        ]);

        setIsSupervisor(supervisorResponse.data.isSupervisor);
        setIsAdmin(adminResponse.data.isAdmin);

        // Fetch phase details
        const phaseResponse = await axios.get(`${API_URL}/phases/${phaseId}`);
        setPhase(phaseResponse.data);
        setPhaseTimeLimit({
          start: phaseResponse.data.time_limit_start
            ? new Date(phaseResponse.data.time_limit_start)
            : null,
          end: phaseResponse.data.time_limit_end
            ? new Date(phaseResponse.data.time_limit_end)
            : null,
        });

        // Fetch workshops theo user ID, including phaseId in query
        const workshopsResponse = await axios.get(
          `${API_URL}/workshops/${storedUser.id_user}?phaseId=${phaseId}`
        );
        setWorkshops(workshopsResponse.data);

        // Nếu là user supervised, tự động chọn workshop đầu tiên
        if (workshopsResponse.data.length === 1) {
          setOpenWorkshops({ [workshopsResponse.data[0].id]: true });
          if (workshopsResponse.data[0].departments.length === 1) {
            setSelectedDepartment(workshopsResponse.data[0].departments[0]);
          }
        }
      } catch (error) {
        console.error("Error fetching data:", error);
        message.error("Đã xảy ra lỗi khi tải dữ liệu. Vui lòng thử lại sau.");
      }
    };

    fetchData();
  }, [navigate, phaseId]);

  useEffect(() => {
    const fetchFailedCriteria = async () => {
      if (phaseId) {
        try {
          const response = await axios.get(
            `${API_URL}/failed-check/${phaseId}`
          );
          const newFailedCriteria = {};
          response.data.forEach((item) => {
            if (!newFailedCriteria[item.id_department]) {
              newFailedCriteria[item.id_department] = new Set();
            }
            newFailedCriteria[item.id_department].add(item.id_criteria);
          });
          setFailedCriteria(newFailedCriteria);
        } catch (error) {
          console.error("Error fetching failed criteria:", error);
        }
      }
    };

    fetchFailedCriteria();
  }, [phaseId]);

  // Add a new useEffect to fetch categories when department changes
  useEffect(() => {
    const fetchCategoriesForDepartment = async () => {
      if (selectedDepartment && user) {
        try {
          let response;
          if (isSupervisor) {
            response = await axios.get(
              `${API_URL}/categories/${user.id_user}/${selectedDepartment.id}?phaseId=${phaseId}`
            );
          } else {
            response = await axios.get(
              `${API_URL}/supervised-categories/${user.id_user}/${selectedDepartment.id}?phaseId=${phaseId}`
            );
          }
          setAllCategories(response.data);
          setExpandedCategories(new Set());
        } catch (error) {
          console.error("Error fetching categories for department:", error);
          message.error(
            "Không thể tải danh sách hạng mục cho bộ phận này. Vui lòng thử lại sau."
          );
        }
      }
    };

    fetchCategoriesForDepartment();
  }, [selectedDepartment, user, isSupervisor, phaseId]);

  useEffect(() => {
    const fetchTotalPoint = async () => {
      if (selectedDepartment && phaseId) {
        try {
          const response = await axios.get(
            `${API_URL}/total-point/${phaseId}/${selectedDepartment.id}`
          );
          setTotalPoint(response.data.total_point);
          setHasRedStar(response.data.has_red_star);
          setHasTypeTwoQMS(response.data.has_type_two_qms);
          setHasTypeTwoATLD(response.data.has_type_two_atld);
          setHasTypeTwoTTNV(response.data.has_type_two_ttnv);
          setHasAbsoluteKnockout(response.data.has_type_three);
          setFailingTypeTwoCounts({
            atld: response.data.failing_type2_counts?.[1] || 0,
            qms: response.data.failing_type2_counts?.[5] || 0,
            ttnv: response.data.failing_type2_counts?.[6] || 0,
          });
        } catch (error) {
          console.error("Error fetching total point:", error);
        }
      }
    };

    const fetchTotalCriteria = async () => {
      if (selectedDepartment) {
        try {
          const response = await axios.get(
            `${API_URL}/total-criteria/${selectedDepartment.id}?phaseId=${phaseId}`
          );
          setTotalCriteria((prev) => ({
            ...prev,
            total: response.data.total_criteria,
            [selectedDepartment.id]:
              failedCriteria[selectedDepartment.id]?.size || 0,
          }));
        } catch (error) {
          console.error("Error fetching total criteria count:", error);
        }
      }
    };

    fetchTotalPoint();
    fetchTotalCriteria();
  }, [selectedDepartment, phaseId, failedCriteria]);

  useEffect(() => {
    const fetchKnockoutCriteria = async () => {
      if (selectedDepartment && phaseId) {
        try {
          const response = await axios.get(
            `${API_URL}/knockout-criteria/${phaseId}/${selectedDepartment.id}`
          );
          setRedStarCriteria(response.data.redStar);
          setTypeTwoCriteria(response.data.typeTwo);
          setAbsoluteKnockoutCriteria(response.data.PNKL);
        } catch (error) {
          console.error("Error fetching knockout criteria:", error);
        }
      }
    };

    fetchKnockoutCriteria();
  }, [selectedDepartment, phaseId]);

  // fetch status of criteria of department
  useEffect(() => {
    const fetchCriteriaStatuses = async (departmentId) => {
      try {
        const response = await axios.get(
          `${API_URL}/criteria-statuses/${phaseId}/${departmentId}`
        );
        const statuses = {};
        response.data.forEach((item) => {
          statuses[item.id_criteria] = item.status_phase_details;
        });
        setCriteriaStatuses(statuses);
      } catch (error) {
        console.error("Error fetching criteria statuses:", error);
      }
    };

    if (selectedDepartment) {
      fetchCriteriaStatuses(selectedDepartment.id);
    }
  }, [selectedDepartment, phaseId]);

  // check time limit
  const isWithinTimeLimit = () => {
    if (!phaseTimeLimit.start || !phaseTimeLimit.end) return true;
    const now = new Date();
    return now >= phaseTimeLimit.start && now <= phaseTimeLimit.end;
  };

  const handleTimeLimitUpdate = async () => {
    if (!newStartDate || !newEndDate) {
      setTimeLimitError("Vui lòng chọn cả ngày bắt đầu và kết thúc");
      return;
    }

    if (new Date(newEndDate) <= new Date(newStartDate)) {
      setTimeLimitError("Ngày kết thúc phải sau ngày bắt đầu");
      return;
    }

    // Close dialog immediately
    setShowTimeLimitDialog(false);

    // Set loading state
    setIsUploading(true);

    try {
      // Standardize time to 00:00:00 for start date and 23:59:59 for end date
      const standardizeDate = (dateString, isEndDate = false) => {
        if (!dateString) return null;
        const date = new Date(dateString);
        if (isEndDate) {
          date.setHours(23, 59, 59, 0); // Thời gian kết thúc: 23:59:59.000
        } else {
          date.setHours(0, 0, 0, 0); // Thời gian bắt đầu: 00:00:00.000
        }
        return date.toISOString();
      };

      // Cập nhật thời hạn trong database
      await axios.put(`${API_URL}/phases/${phaseId}`, {
        name_phase: phase.name_phase,
        time_limit_start: standardizeDate(newStartDate, false),
        time_limit_end: standardizeDate(newEndDate, true),
      });

      // Cập nhật state local
      setPhaseTimeLimit({
        start: new Date(standardizeDate(newStartDate, false)),
        end: new Date(standardizeDate(newEndDate, true)),
      });

      // Process pending score if exists
      if (pendingScore) {
        const scoreData = {
          id_department: selectedDepartment.id,
          id_criteria: selectedCriterion.id,
          id_phase: phaseId,
          id_user: user.id_user,
          is_fail: pendingScore === "không đạt" ? 1 : 0,
          date_updated: new Date().toISOString(),
          status_phase_details:
            pendingScore === "không đạt" ? "CHƯA KHẮC PHỤC" : null,
          clearBefore: pendingScore === "đạt",
          note_before: isSupervisor ? noteBefore.trim() : undefined, // Add supervisor note
        };

        // Save the score
        await axios.post(`${API_URL}/phase-details`, scoreData);

        // Handle image upload if needed
        if (pendingScore === "không đạt" && selectedImages.length > 0) {
          const formData = new FormData();
          await appendImages(formData, selectedImages);

          formData.append("phase", phase?.name_phase || "");
          formData.append("department", selectedDepartment?.name || "");
          formData.append("criteria", selectedCriterion?.codename || "");
          formData.append("isRemediation", "false");
          // Add IDs for counting existing images
          formData.append("phaseId", phaseId);
          formData.append("departmentId", selectedDepartment.id);
          formData.append("criterionId", selectedCriterion.id);

          const uploadResponse = await axios.post(
            `${API_URL}/upload`,
            formData,
            {
              headers: {
                "Content-Type": "multipart/form-data",
              },
            }
          );

          if (uploadResponse.data.success) {
            const imageUrls = uploadResponse.data.uploadedFiles.map(
              (file) => file.webViewLink
            );

            await axios.post(`${API_URL}/save-image-urls`, {
              id_department: selectedDepartment.id,
              id_criteria: selectedCriterion.id,
              id_phase: phaseId,
              imageUrls: imageUrls,
            });
          }
        }

        // Update failed criteria state
        setFailedCriteria((prev) => {
          const newFailedCriteria = { ...prev };
          if (!newFailedCriteria[selectedDepartment.id]) {
            newFailedCriteria[selectedDepartment.id] = new Set();
          }
          if (pendingScore === "không đạt") {
            newFailedCriteria[selectedDepartment.id].add(selectedCriterion.id);
          } else {
            newFailedCriteria[selectedDepartment.id].delete(
              selectedCriterion.id
            );
          }
          return newFailedCriteria;
        });

        // Điểm đã lưu xong: lỗi tải lại không được báo thành lỗi gia hạn.
        // Số tiêu chí không đạt tự cập nhật theo failedCriteria.
        try {
          await refreshScoreSummary();
        } catch (error) {
          console.error("Error updating info card:", error);
        }
      }

      // Reset all states
      setPendingScore(null);
      setNewStartDate("");
      setNewEndDate("");
      setTimeLimitError("");
      handleCloseDialog();
    } catch (error) {
      console.error("Error updating time limits:", error);
      message.error("Có lỗi xảy ra khi cập nhật thời hạn. Vui lòng thử lại.");
    } finally {
      setIsUploading(false);
    }
  };

  // fetch criterion status
  const fetchCriterionStatus = async (departmentId, criterionId) => {
    try {
      const response = await axios.get(
        `${API_URL}/phase-details-status/${phaseId}/${departmentId}/${criterionId}`
      );
      setCriterionStatus(response.data.status_phase_details || "");
    } catch (error) {
      console.error("Error fetching criterion status:", error);
      setCriterionStatus("");
    }
  };

  // fetch images
  const fetchCriterionImages = async (departmentId, criterionId) => {
    try {
      const response = await axios.get(
        `${API_URL}/phase-details-images/${phaseId}/${departmentId}/${criterionId}`
      );
      const { imgURL_before, imgURL_after } = response.data;
      setCriterionImages({
        before: imgURL_before
          ? imgURL_before.split("; ").filter((url) => url)
          : [],
        after: imgURL_after
          ? imgURL_after.split("; ").filter((url) => url)
          : [],
      });
    } catch (error) {
      console.error("Error fetching criterion images:", error);
      setCriterionImages({ before: [], after: [] });
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  const handleCriterionClick = (criterion) => {
    setSelectedCriterion(criterion);
    if (selectedDepartment) {
      fetchCriterionStatus(selectedDepartment.id, criterion.id);
      fetchCriterionImages(selectedDepartment.id, criterion.id);
      fetchCriterionNotes(selectedDepartment.id, criterion.id);
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setSelectedCriterion(null);
    handleClearImages(); // Clear images when closing the dialog
    // Clear notes when closing dialog
    setNoteBefore("");
    setNoteAfter("");
    setExistingNotes({ note_before: "", note_after: "" });
  };

  const handleDepartmentClose = () => {
    setDepartmentPickerOpen(false);
  };

  const handleWorkshopClick = (workshopId) => {
    setOpenWorkshops((prev) => {
      const newOpenWorkshops = { ...prev };
      Object.keys(newOpenWorkshops).forEach((key) => {
        if (key !== workshopId.toString()) {
          newOpenWorkshops[key] = false;
        }
      });
      newOpenWorkshops[workshopId] = !prev[workshopId];
      return newOpenWorkshops;
    });
  };

  const handleDepartmentSelect = (dept) => {
    setSelectedDepartment(dept);
    setSearchTerm(""); // Clear the search term
    setExpandedCategories(new Set()); // Reset expanded categories
    handleDepartmentClose();
  };

  const handleClearImages = () => {
    setSelectedImages([]);
  };

  const handleRemediate = async () => {
    if (!selectedImages.length) {
      message.warning("Vui lòng chụp hoặc tải ảnh lên trước khi khắc phục.");
      return;
    }

    setIsUploading(true);

    try {
      // Tránh gọi API nhiều lần
      if (isUploading) return;

      const formData = new FormData();

      await appendImages(formData, selectedImages);

      // Add all required info
      formData.append("phase", phase?.name_phase || "");
      formData.append("department", selectedDepartment?.name || "");
      formData.append("criteria", selectedCriterion?.codename || "");
      formData.append("isRemediation", "true");
      // Add IDs for counting existing images
      formData.append("phaseId", phaseId);
      formData.append("departmentId", selectedDepartment.id);
      formData.append("criterionId", selectedCriterion.id);

      // Upload images to Google Drive
      const response = await axios.post(`${API_URL}/upload`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      if (response.data.success) {
        // Save note_after to database (always save, even if empty)
        await axios.post(`${API_URL}/save-note-after`, {
          id_department: selectedDepartment.id,
          id_criteria: selectedCriterion.id,
          id_phase: phaseId,
          note_after: noteAfter.trim(),
        });

        // Reset state sau khi upload thành công
        setSelectedImages([]);
        setIsUploading(false);
        // Refresh data nếu cần
        if (selectedDepartment && selectedCriterion) {
          await fetchCriterionStatus(
            selectedDepartment.id,
            selectedCriterion.id
          );
          await fetchCriterionImages(
            selectedDepartment.id,
            selectedCriterion.id
          );
          // Fetch notes to show updated notes
          await fetchCriterionNotes(
            selectedDepartment.id,
            selectedCriterion.id
          );
        }
      }

      // Cập nhật criteriaStatuses
      setCriteriaStatuses((prev) => ({
        ...prev,
        [selectedCriterion.id]: "ĐÃ KHẮC PHỤC",
      }));

      // Cập nhật lại allCategories để refresh trạng thái
      const updatedCategories = allCategories.map((category) => ({
        ...category,
        criteria: category.criteria.map((criterion) =>
          criterion.id === selectedCriterion.id
            ? { ...criterion, status_phase_details: "ĐÃ KHẮC PHỤC" }
            : criterion
        ),
      }));
      setAllCategories(updatedCategories);
    } catch (error) {
      console.error("Upload error:", error);
      message.error("Không thể tải ảnh lên. Vui lòng thử lại.");
    } finally {
      setIsUploading(false);
    }
  };

  const searchPlaceholder = isSupervisor
    ? "Tìm kiếm theo mã tiêu chí, tên tiêu chí hoặc nội dung..."
    : "Tìm kiếm trong các tiêu chí không đạt...";

  const renderDepartmentMenuContent = () => {
    const sortDepartments = (departments) => {
      return [...departments].sort((a, b) => {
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
        return a.name.localeCompare(b.name);
      });
    };

    // Chia theo công ty (VLH / SIGP). Dữ liệu cũ không có công ty thì chỉ có một nhóm,
    // không hiện nút chọn.
    const companyOf = (workshop) => workshop.company || "Khác";
    const companies = [...new Set(workshops.map(companyOf))];
    const selectedWorkshop = workshops.find((workshop) =>
      workshop.departments.some((dept) => dept.id === selectedDepartment?.id)
    );
    const activeCompany =
      [pickerCompany, selectedWorkshop && companyOf(selectedWorkshop)].find(
        (name) => companies.includes(name)
      ) ?? companies[0];
    const visibleWorkshops = workshops.filter(
      (workshop) => companyOf(workshop) === activeCompany
    );

    const menu = (
      <Menu
        mode="inline"
        className="!tw-border-0"
        inlineIndent={12}
        openKeys={visibleWorkshops
          .filter((workshop) => openWorkshops[workshop.id])
          .map((workshop) => `workshop-${workshop.id}`)}
        selectedKeys={
          selectedDepartment ? [`department-${selectedDepartment.id}`] : []
        }
        items={visibleWorkshops.map((workshop) => ({
          key: `workshop-${workshop.id}`,
          label: (
            <span className="tw-font-semibold tw-uppercase">
              {workshop.name}
            </span>
          ),
          onTitleClick: () => handleWorkshopClick(workshop.id),
          children: sortDepartments(workshop.departments).map((dept) => ({
            key: `department-${dept.id}`,
            label: dept.name,
            title: dept.name,
            // Tên dài thì xuống dòng thay vì bị cắt
            className:
              "!tw-h-auto !tw-whitespace-normal !tw-leading-6 !tw-py-2",
            onClick: () => handleDepartmentSelect(dept),
          })),
        }))}
      />
    );

    return (
      <>
        {companies.length > 1 && (
          <div className="tw-sticky tw-top-0 tw-z-10 tw-bg-white tw-p-2">
            <Segmented
              block
              aria-label="Công ty"
              options={companies}
              value={activeCompany}
              onChange={setPickerCompany}
            />
          </div>
        )}
        {menu}
      </>
    );
  };

  // Render workshop/department menu
  const renderDepartmentMenu = () => {
    const trigger = (
      <Button
        className="tw-w-full md:tw-w-auto md:tw-min-w-[220px] !tw-justify-between"
        icon={<DownOutlined />}
        iconPosition="end"
        onClick={isMobile ? () => setDepartmentPickerOpen(true) : undefined}
      >
        <span className="tw-truncate">
          {selectedDepartment ? selectedDepartment.name : "Chọn bộ phận"}
        </span>
      </Button>
    );

    if (isMobile) {
      return (
        <>
          {trigger}
          <Drawer
            title="Chọn bộ phận"
            placement="bottom"
            height="75%"
            zIndex={1050}
            open={departmentPickerOpen}
            onClose={handleDepartmentClose}
            styles={{ body: { padding: 8 } }}
          >
            {renderDepartmentMenuContent()}
          </Drawer>
        </>
      );
    }

    return (
      <Popover
        trigger="click"
        placement="bottomRight"
        arrow={false}
        open={departmentPickerOpen}
        onOpenChange={setDepartmentPickerOpen}
        styles={{ body: { padding: 4 } }}
        content={
          <div className="tw-w-[320px] tw-max-h-[60vh] tw-overflow-y-auto">
            {renderDepartmentMenuContent()}
          </div>
        }
      >
        {trigger}
      </Popover>
    );
  };

  // Update the Card content in your JSX to use selectedDepartment
  const renderInfoCard = () => {
    const isLowScore = hasRedStar || !(totalPoint >= 80);
    return (
      <Card size="small">
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-3">
          <div className="tw-min-w-0">
            <h3 className="tw-text-lg tw-font-semibold tw-m-0">
              Thông tin chung
            </h3>
            <div className="tw-text-base tw-font-semibold tw-text-[#1677ff] tw-break-words">
              {selectedDepartment
                ? selectedDepartment.name
                : "Chưa chọn bộ phận"}
            </div>
            <div className="tw-text-sm tw-text-gray-500">
              Số tiêu chí không đạt:{" "}
              {selectedDepartment
                ? totalCriteria[selectedDepartment.id] || 0
                : 0}
              {isSupervisor && ` / ${totalCriteria.total || 0}`}
            </div>
          </div>

          <div className="tw-flex tw-items-center tw-gap-2 tw-shrink-0">
            <span
              className="tw-text-3xl tw-font-bold tw-leading-none"
              style={{ color: isLowScore ? "#FF0000" : undefined }}
            >
              {totalPoint}%
            </span>
            <StarFilled
              style={{
                fontSize: 32,
                color: isLowScore ? "#FF0000" : "#4CAF50",
              }}
            />
          </div>
        </div>

        {/* Danh sách tiêu chí điểm liệt (loại 1 - sao đỏ không còn dùng nữa) */}
        <div className="tw-mt-3 tw-pt-3 tw-border-0 tw-border-t tw-border-solid tw-border-gray-200 tw-flex tw-flex-col tw-gap-1">
          <div className="tw-text-sm tw-font-medium">
            Danh sách các tiêu chí điểm liệt:
          </div>
          {TYPE_TWO_GROUPS.map(({ categoryId, label }) =>
            renderKnockoutRow(
              label,
              typeTwoCriteria
                ?.filter((c) => c.id_category === categoryId)
                .map((c) => c.codename),
              "tw-text-orange-500"
            )
          )}
          {/* Tiêu chí PNKL loại 3 */}
          {renderKnockoutRow(
            "PNKL",
            absoluteKnockoutCriteria?.map((c) => c.codename),
            "tw-text-red-700"
          )}
        </div>

        {/* Các thông báo vi phạm */}
        {(hasTypeTwoATLD ||
          hasTypeTwoQMS ||
          hasTypeTwoTTNV ||
          hasAbsoluteKnockout) && (
          <div className="tw-mt-3 tw-flex tw-flex-col tw-gap-2">
            {hasTypeTwoATLD && (
              <Alert
                type="warning"
                showIcon
                message={`Phát hiện vi phạm ATLĐ - Trừ ${failingTypeTwoCounts.atld} điểm (tổng số tiêu chí điểm liệt ATLĐ)`}
              />
            )}
            {hasTypeTwoQMS && (
              <Alert
                type="warning"
                showIcon
                message={`Phát hiện vi phạm QMS - Trừ ${failingTypeTwoCounts.qms} điểm (tổng số tiêu chí điểm liệt QMS)`}
              />
            )}
            {hasTypeTwoTTNV && (
              <Alert
                type="warning"
                showIcon
                message={`Phát hiện vi phạm TTNV - Trừ ${failingTypeTwoCounts.ttnv} điểm (tổng số tiêu chí điểm liệt TTNV)`}
              />
            )}
            {hasAbsoluteKnockout && (
              <Alert
                type="error"
                showIcon
                message="Phát hiện vi phạm PNKL - Trừ tất cả điểm hạng mục PNKL"
              />
            )}
          </div>
        )}
      </Card>
    );
  };

  // Tải lại điểm và danh sách điểm liệt sau khi chấm
  const refreshScoreSummary = async () => {
    const { data: point } = await axios.get(
      `${API_URL}/total-point/${phaseId}/${selectedDepartment.id}`
    );
    setTotalPoint(point.total_point);
    setHasRedStar(point.has_red_star);
    setHasTypeTwoATLD(point.has_type_two_atld);
    setHasTypeTwoQMS(point.has_type_two_qms);
    setHasTypeTwoTTNV(point.has_type_two_ttnv);
    setHasAbsoluteKnockout(point.has_type_three);
    setFailingTypeTwoCounts({
      atld: point.failing_type2_counts?.[1] || 0,
      qms: point.failing_type2_counts?.[5] || 0,
      ttnv: point.failing_type2_counts?.[6] || 0,
    });

    const { data: knockout } = await axios.get(
      `${API_URL}/knockout-criteria/${phaseId}/${selectedDepartment.id}`
    );
    setRedStarCriteria(knockout.redStar);
    setTypeTwoCriteria(knockout.typeTwo);
    setAbsoluteKnockoutCriteria(knockout.PNKL);
  };

  const handleSearch = (event) => {
    const newSearchTerm = event.target.value;
    setSearchTerm(newSearchTerm);

    // Automatically expand categories with matching criteria
    if (newSearchTerm.trim()) {
      const categoriesToExpand = new Set();
      allCategories.forEach((category) => {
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
        removeDiacritics(criterion.name.toLowerCase()).includes(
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

  // Update the filteredCategories memo to include search filtering
  const filteredCategories = useMemo(() => {
    let processedCategories = allCategories;

    processedCategories = allCategories
      .map((category) => ({
        ...category,
        criteria: category.criteria.filter((criterion) => {
          const isFailed = failedCriteria[selectedDepartment?.id]?.has(
            criterion.id
          );
          const isFixed = criteriaStatuses[criterion.id] === "ĐÃ KHẮC PHỤC";

          // Apply supervisor filters
          if (isSupervisor) {
            // Apply criteria type filter
            switch (criteriaFilter) {
              case "failed":
                if (!isFailed) return false;
                break;
              case "failing_point":
                if (!criterion.failingPointType) return false;
                break;
              // case "ttnv":
              //   if (criterion.failingPointType !== 1) return false;
              //   break;
              // case "atlđ":
              //   if (
              //     !(
              //       criterion.failingPointType === 2 &&
              //       criterion.id_category === 1
              //     )
              //   )
              //     return false;
              //   break;
              // case "qms":
              //   if (
              //     !(
              //       criterion.failingPointType === 2 &&
              //       criterion.id_category === 5
              //     )
              //   )
              //     return false;
              //   break;
              // case "pnkl":
              //   if (criterion.failingPointType !== 3) return false;
              //   break;
              default:
                return true;
            }

            // Apply status filters
            if (showFixed && !showNotFixed) return isFailed && isFixed;
            if (!showFixed && showNotFixed) return isFailed && !isFixed;
            if (!showFixed && !showFixed) return false;
          } else {
            // For non-supervisor users
            if (!isFailed) return false;
            if (isFixed && !showFixed) return false;
            if (!isFixed && !showNotFixed) return false;
          }

          return true;
        }),
      }))
      .filter((category) => category.criteria.length > 0);

    // Apply search filter if there's a search term
    if (searchTerm.trim()) {
      return processedCategories
        .map((category) => ({
          ...category,
          criteria: category.criteria.filter((criterion) =>
            criterionMatchesSearch(criterion, searchTerm)
          ),
        }))
        .filter((category) => category.criteria.length > 0);
    }

    return processedCategories;
  }, [
    allCategories,
    searchTerm,
    isSupervisor,
    failedCriteria,
    selectedDepartment,
    criteriaStatuses,
    showFixed,
    showNotFixed,
    criteriaFilter,
    criterionMatchesSearch,
  ]);

  const handleCriteriaFilterChange = (value) => {
    setCriteriaFilter(value);
    setExpandedCategories(new Set(allCategories.map((cat) => cat.id)));
  };

  const formatDateForInput = (date) => {
    return date.toISOString().split("T")[0];
  };

  const handleScore = async (score) => {
    if (!selectedCriterion || !selectedDepartment || !user) {
      console.error("Missing required data for scoring");
      return;
    }

    // Nếu supervisor đang chấm không đạt và đã hết thời hạn, hiện dialog cập nhật thời hạn
    if (isSupervisor && score === "không đạt" && !isWithinTimeLimit()) {
      setPendingScore(score);
      setShowTimeLimitDialog(true);
      setNewStartDate(formatDateForInput(new Date()));
      setNewEndDate(
        formatDateForInput(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))
      ); // Mặc định 7 ngày
      return;
    }

    setIsUploading(score === "không đạt" && selectedImages.length > 0);

    try {
      // Nếu supervisor chấm "Đạt" và có ảnh vi phạm, xóa tất cả ảnh vi phạm trước
      if (
        isSupervisor &&
        score === "đạt" &&
        criterionImages.before.length > 0
      ) {
        try {
          // Xóa tất cả ảnh vi phạm
          await axios.delete(
            `${API_URL}/delete-image/${phaseId}/${selectedDepartment.id}/${selectedCriterion.id}/before/all`,
            {
              headers: {
                "Content-Type": "application/json",
              },
            }
          );

          // Cập nhật state local để xóa ảnh vi phạm
          setCriterionImages((prev) => ({
            ...prev,
            before: [],
          }));
        } catch (deleteError) {
          console.error("Error deleting violation images:", deleteError);
          // Không dừng lại nếu xóa ảnh thất bại, vẫn tiếp tục lưu điểm
          console.warn(
            "Failed to delete violation images, but continuing with scoring"
          );
        }
      }

      // Prepare score data
      const scoreData = {
        id_department: selectedDepartment.id,
        id_criteria: selectedCriterion.id,
        id_phase: phaseId,
        id_user: user.id_user,
        is_fail: score === "không đạt" ? 1 : 0,
        date_updated: new Date().toISOString(),
        status_phase_details: score === "không đạt" ? "CHƯA KHẮC PHỤC" : null,
        clearBefore: score === "đạt",
        note_before: isSupervisor ? noteBefore.trim() : undefined, // Add supervisor note
      };

      // Save the score
      await axios.post(`${API_URL}/phase-details`, scoreData);

      // Handle image upload if necessary
      if (score === "không đạt" && selectedImages.length > 0) {
        const formData = new FormData();

        await appendImages(formData, selectedImages);

        // Add phase, department, criteria info
        formData.append("phase", phase?.name_phase || "");
        formData.append("department", selectedDepartment?.name || "");
        formData.append("criteria", selectedCriterion?.codename || "");
        formData.append("isRemediation", "false");
        // Add IDs for counting existing images
        formData.append("phaseId", phaseId);
        formData.append("departmentId", selectedDepartment.id);
        formData.append("criterionId", selectedCriterion.id);

        // Upload images to Google Drive
        const uploadResponse = await axios.post(`${API_URL}/upload`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        if (uploadResponse.data.success) {
          const imageUrls = uploadResponse.data.uploadedFiles.map(
            (file) => file.webViewLink
          );
          await axios.post(`${API_URL}/save-image-urls`, {
            id_department: selectedDepartment.id,
            id_criteria: selectedCriterion.id,
            id_phase: phaseId,
            imageUrls: imageUrls,
          });
        }
      }

      // Update local states for realtime feedback
      const updateLocalStates = async () => {
        try {
          await refreshScoreSummary();

          // Update failed criteria state
          setFailedCriteria((prev) => {
            const newFailedCriteria = { ...prev };
            if (!newFailedCriteria[selectedDepartment.id]) {
              newFailedCriteria[selectedDepartment.id] = new Set();
            }
            if (score === "không đạt") {
              newFailedCriteria[selectedDepartment.id].add(
                selectedCriterion.id
              );
            } else {
              newFailedCriteria[selectedDepartment.id].delete(
                selectedCriterion.id
              );
            }
            return newFailedCriteria;
          });

          // Update total criteria count
          setTotalCriteria((prev) => ({
            ...prev,
            [selectedDepartment.id]:
              score === "không đạt"
                ? (prev[selectedDepartment.id] || 0) + 1
                : Math.max(0, (prev[selectedDepartment.id] || 0) - 1),
          }));

          // Update criteria statuses
          const statusResponse = await axios.get(
            `${API_URL}/criteria-statuses/${phaseId}/${selectedDepartment.id}`
          );
          const statuses = {};
          statusResponse.data.forEach((item) => {
            statuses[item.id_criteria] = item.status_phase_details;
          });
          setCriteriaStatuses(statuses);
        } catch (error) {
          console.error("Error updating local states:", error);
          throw error;
        }
      };

      await updateLocalStates();

      // Refresh images and notes after all operations are complete
      if (selectedDepartment && selectedCriterion) {
        try {
          await fetchCriterionImages(
            selectedDepartment.id,
            selectedCriterion.id
          );
          await fetchCriterionNotes(
            selectedDepartment.id,
            selectedCriterion.id
          );
        } catch (refreshError) {
          console.error("Error refreshing criterion data:", refreshError);
          // Don't throw error, just log it as this is just for UI refresh
        }
      }

      setIsUploading(false);
      handleCloseDialog();
    } catch (error) {
      console.error("Error in handleScore:", error);
      setIsUploading(false);
      message.error(
        "Có lỗi xảy ra khi lưu điểm hoặc tải ảnh lên. Vui lòng thử lại."
      );
    }
  };

  const handleSupplementaryUpload = async () => {
    // Prevent double submission
    if (isUploading) return;

    try {
      setIsUploading(true);

      // Save note_before first if supervisor has entered any note
      if (isSupervisor && noteBefore.trim()) {
        await axios.post(`${API_URL}/save-note-before`, {
          id_department: selectedDepartment.id,
          id_criteria: selectedCriterion.id,
          id_phase: phaseId,
          note_before: noteBefore.trim(),
        });
      }

      const formData = new FormData();

      // Thêm ảnh vào formData
      await appendImages(formData, selectedImages);

      // Thêm thông tin khác
      formData.append("phase", phase?.name_phase || "");
      formData.append("department", selectedDepartment?.name || "");
      formData.append("criteria", selectedCriterion?.codename || "");
      formData.append("isRemediation", "false"); // hoặc "true" tùy trường hợp
      formData.append("phaseId", phaseId);
      formData.append("departmentId", selectedDepartment.id);
      formData.append("criterionId", selectedCriterion.id);

      // Gọi API một lần duy nhất
      const response = await axios.post(`${API_URL}/upload`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      if (response.data.success) {
        // Reset state sau khi upload thành công
        setSelectedImages([]);
        // Refresh data
        await fetchCriterionImages(selectedDepartment.id, selectedCriterion.id);
        // Refresh notes to show updated notes
        await fetchCriterionNotes(selectedDepartment.id, selectedCriterion.id);
      }
    } catch (error) {
      console.error("Upload error:", error);
      message.error("Không thể tải ảnh lên. Vui lòng thử lại.");
    } finally {
      setIsUploading(false);
    }
  };

  // Add handler for image preview
  const handlePreviewImage = (url, title, type, index) => {
    setPreviewImage({ url, title, type, index });
    setShowPreviewDialog(true);
  };

  if (!phase) {
    return (
      <div className="tw-flex tw-justify-center tw-py-16">
        <Spin size="large" />
      </div>
    );
  }

  const handleBack = () => {
    navigate("/create-phase"); // Adjust this path according to your routing setup
  };

  // Add function to fetch criterion notes
  const fetchCriterionNotes = async (departmentId, criterionId) => {
    try {
      const response = await axios.get(
        `${API_URL}/criterion-notes/${phaseId}/${departmentId}/${criterionId}`
      );
      setExistingNotes({
        note_before: response.data.note_before || "",
        note_after: response.data.note_after || "",
      });
      setNoteBefore(response.data.note_before || "");
      setNoteAfter(response.data.note_after || "");
    } catch (error) {
      console.error("Error fetching criterion notes:", error);
      setExistingNotes({ note_before: "", note_after: "" });
      setNoteBefore("");
      setNoteAfter("");
    }
  };

  const handleStatusFilterChange = (value) => {
    switch (value) {
      case "all":
        setShowFixed(true);
        setShowNotFixed(true);
        break;
      case "fixed":
        setShowFixed(true);
        setShowNotFixed(false);
        break;
      case "notFixed":
        setShowFixed(false);
        setShowNotFixed(true);
        break;
      default:
        setShowFixed(false);
        setShowNotFixed(false);
    }
  };

  // Collapse trả về key dạng chuỗi, còn expandedCategories giữ id gốc của hạng mục
  const handleCategoriesToggle = (openKeys) => {
    setExpandedCategories(
      new Set(
        allCategories
          .map((category) => category.id)
          .filter((id) => openKeys.includes(String(id)))
      )
    );
  };

  const handleTimeLimitClose = () => {
    setShowTimeLimitDialog(false);
    setPendingScore(null);
    setNewStartDate("");
    setNewEndDate("");
    setTimeLimitError("");
  };

  const handleConfirmDeleteImage = async () => {
    if (imageToDelete) {
      try {
        // Nếu là user thường hoặc admin xóa ảnh khắc phục cuối cùng
        if (
          (!isSupervisor || isAdmin) &&
          imageToDelete.type === "after" &&
          criterionImages.after.length === 1
        ) {
          // Gọi API để cập nhật trạng thái tiêu chí thành chưa khắc phục
          await axios.post(`${API_URL}/update-criterion-status`, {
            phaseId,
            departmentId: selectedDepartment.id,
            criterionId: selectedCriterion.id,
            status: false, // false = chưa khắc phục
          });

          // Cập nhật trạng thái local
          setCriterionStatus("CHƯA KHẮC PHỤC");
          setCriteriaStatuses((prev) => ({
            ...prev,
            [selectedCriterion.id]: "CHƯA KHẮC PHỤC",
          }));

          // Cập nhật allCategories để refresh trạng thái
          setAllCategories((prevCategories) =>
            prevCategories.map((category) => ({
              ...category,
              criteria: category.criteria.map((criterion) =>
                criterion.id === selectedCriterion.id
                  ? {
                      ...criterion,
                      status_phase_details: "CHƯA KHẮC PHỤC",
                    }
                  : criterion
              ),
            }))
          );

          // Xóa ghi chú khắc phục trong state
          setNoteAfter("");
          setExistingNotes((prev) => ({
            ...prev,
            note_after: "",
          }));
        }

        // Xóa ảnh
        await axios.delete(
          `${API_URL}/delete-image/${phaseId}/${selectedDepartment.id}/${selectedCriterion.id}/${imageToDelete.type}/${imageToDelete.index}`,
          {
            headers: {
              "Content-Type": "application/json",
            },
          }
        );

        // Refresh images after deletion
        await fetchCriterionImages(selectedDepartment.id, selectedCriterion.id);

        // Refresh notes after deletion
        await fetchCriterionNotes(selectedDepartment.id, selectedCriterion.id);

        setShowDeleteDialog(false);
        setShowPreviewDialog(false);
      } catch (error) {
        console.error("Error deleting image:", error);
        if (error.response) {
          // Nếu server trả về lỗi
          message.error(
            error.response.data.message ||
              "Không thể xóa ảnh. Vui lòng thử lại."
          );
        } else if (error.request) {
          // Nếu không nhận được response
          message.error(
            "Không thể kết nối đến server. Vui lòng kiểm tra kết nối mạng."
          );
        } else {
          // Lỗi khác
          message.error("Có lỗi xảy ra. Vui lòng thử lại.");
        }
      }
    }
  };

  const isCriterionFailed = (criterion) =>
    failedCriteria[selectedDepartment?.id]?.has(criterion?.id);

  const renderCriterionCard = (criterion) => {
    const isFailed = isCriterionFailed(criterion);
    return (
      <Card
        key={criterion.id}
        size="small"
        hoverable
        style={
          isFailed
            ? { border: "2px solid #FF0000", background: "#FFEBEE" }
            : undefined
        }
        onClick={() => handleCriterionClick(criterion)}
      >
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-1 tw-mb-1">
          <span className="tw-text-xs tw-text-gray-500">
            Mã: {criterion.codename}
          </span>
          <div className="tw-flex tw-flex-wrap tw-gap-1">
            {criterion.failingPointType > 0 && (
              <Tag
                color={criterion.failingPointType === 3 ? "red" : "orange"}
                className="!tw-m-0"
              >
                {criterion.failingPointType === 3
                  ? "Điểm liệt sao đỏ"
                  : "Điểm liệt"}
              </Tag>
            )}
            {isFailed && renderFixStatusTag(criteriaStatuses[criterion.id])}
          </div>
        </div>
        <div className="tw-font-semibold tw-break-words">{criterion.name}</div>
        <div className="tw-text-sm tw-text-gray-500 tw-break-words">
          {criterion.description}
        </div>
      </Card>
    );
  };

  const renderImageLinks = (heading, label, type, urls) =>
    urls.length > 0 && (
      <div>
        <div className="tw-font-semibold tw-mb-1">{heading}</div>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          {urls.map((url, index) => (
            <Button
              key={index}
              icon={<PictureOutlined />}
              onClick={() =>
                handlePreviewImage(url, `${label} ${index + 1}`, type, index)
              }
            >
              {label} {index + 1}
            </Button>
          ))}
        </div>
      </div>
    );

  const renderExistingNote = (label, note, color) =>
    note && (
      <div
        className="tw-rounded-md tw-border tw-border-solid tw-px-3 tw-py-2"
        style={{ borderColor: color }}
      >
        <div className="tw-text-sm tw-font-semibold" style={{ color }}>
          {label}
        </div>
        <div className="tw-text-sm tw-whitespace-pre-wrap tw-break-words">
          {note}
        </div>
      </div>
    );

  const renderNoteInput = ({
    id,
    label,
    placeholder,
    hint,
    value,
    setValue,
  }) => (
    <div>
      <label htmlFor={id} className="tw-block tw-font-semibold tw-mb-1">
        <EditOutlined className="tw-mr-2 tw-text-[#1677ff]" />
        {label}
      </label>
      <Input.TextArea
        id={id}
        rows={5}
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          const newValue = e.target.value;
          const lineBreaks = (newValue.match(/\n/g) || []).length;
          if (lineBreaks <= 4 || !newValue.includes("\n")) {
            setValue(newValue);
          }
        }}
      />
      <div className="tw-text-xs tw-text-gray-500 tw-mt-1">{hint}</div>
    </div>
  );

  const renderCriterionBody = () => (
    <div className="tw-flex tw-flex-col tw-gap-4">
      <div className="tw-break-words">{selectedCriterion.description}</div>

      {/* Hiển thị thông tin về thời hạn khắc phục */}
      {phaseTimeLimit.start && phaseTimeLimit.end && (
        <div
          className={`tw-text-sm ${
            isWithinTimeLimit() ? "tw-text-gray-500" : "tw-text-red-500"
          }`}
        >
          Thời hạn khắc phục: {formatDate(phaseTimeLimit.start)} -{" "}
          {formatDate(phaseTimeLimit.end)}
          {!isWithinTimeLimit() && (
            <div className="tw-font-semibold">Đã hết thời hạn khắc phục</div>
          )}
        </div>
      )}

      {renderImageLinks(
        "Hình ảnh vi phạm:",
        "Hình ảnh vi phạm",
        "before",
        criterionImages.before
      )}
      {renderImageLinks(
        "Hình ảnh đã khắc phục:",
        "Hình ảnh khắc phục",
        "after",
        criterionImages.after
      )}

      {/* Hiển thị ghi chú hiện có */}
      {(existingNotes.note_before || existingNotes.note_after) && (
        <div className="tw-flex tw-flex-col tw-gap-2">
          <div className="tw-font-semibold">Ghi chú hiện có:</div>
          {renderExistingNote(
            "Ghi chú vi phạm:",
            existingNotes.note_before,
            "#FF0000"
          )}
          {renderExistingNote(
            "Ghi chú khắc phục:",
            existingNotes.note_after,
            "#389e0d"
          )}
        </div>
      )}

      {/* Form ghi chú cho supervisor */}
      {isSupervisor &&
        renderNoteInput({
          id: "note-before",
          label: "Ghi chú vi phạm",
          placeholder: "Nhập ghi chú về vi phạm, yêu cầu khắc phục...",
          hint: "Ghi chú này sẽ được lưu khi chấm không đạt/lưu bổ sung",
          value: noteBefore,
          setValue: setNoteBefore,
        })}

      {/* Form ghi chú cho user thường */}
      {!isSupervisor &&
        isCriterionFailed(selectedCriterion) &&
        isWithinTimeLimit() &&
        renderNoteInput({
          id: "note-after",
          label: "Ghi chú khắc phục",
          placeholder: "Nhập ghi chú về khắc phục, biện pháp khắc phục...",
          hint: "Ghi chú này sẽ được lưu khi khắc phục",
          value: noteAfter,
          setValue: setNoteAfter,
        })}

      {/* Hiển thị ImageHandler cho supervisor hoặc user trong thời hạn */}
      {(isSupervisor ||
        (isCriterionFailed(selectedCriterion) && isWithinTimeLimit())) && (
        <div className="tw-flex tw-flex-col tw-gap-2">
          <div className="tw-font-semibold">
            {isSupervisor
              ? "Chụp/tải lên hình ảnh vi phạm:"
              : "Chụp/tải lên hình ảnh khắc phục:"}
          </div>
          {showImageLimitWarning && (
            <Alert
              type="error"
              showIcon
              message="Chỉ được phép tải lên tối đa 20 hình ảnh. Vui lòng xóa bớt hình ảnh."
            />
          )}
          <ImageHandler
            onImagesChange={(updatedImages) => {
              setSelectedImages(updatedImages);
              setShowImageLimitWarning(updatedImages.length > 20);
            }}
            images={selectedImages}
            disabled={isUploading}
          />
        </div>
      )}
    </div>
  );

  const renderCriterionFooter = () => (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
      {/* Bổ sung ảnh button - chỉ hiển thị cho supervisor khi:
          1. Tiêu chí không đạt
          2. Chưa khắc phục
          3. Còn trong thời hạn khắc phục */}
      {isSupervisor &&
        isCriterionFailed(selectedCriterion) &&
        criterionStatus !== "ĐÃ KHẮC PHỤC" &&
        isWithinTimeLimit() && (
          <Button
            icon={<FileAddOutlined />}
            onClick={() => handleSupplementaryUpload()}
            disabled={
              isUploading ||
              selectedImages.length === 0 ||
              showImageLimitWarning
            }
          >
            Lưu bổ sung
          </Button>
        )}

      {/* Các nút điều khiển chính */}
      <div className="tw-flex tw-gap-2 tw-ml-auto">
        <Button onClick={handleCloseDialog} disabled={isUploading}>
          Hủy
        </Button>

        {isSupervisor ? (
          // Các nút cho supervisor
          isCriterionFailed(selectedCriterion) ? (
            <Button
              color="green"
              variant="solid"
              onClick={() => handleScore("đạt")}
              disabled={
                isUploading ||
                criterionStatus === "ĐÃ KHẮC PHỤC" ||
                !isWithinTimeLimit()
              }
            >
              Đạt
            </Button>
          ) : (
            <Button
              type="primary"
              danger
              onClick={() => handleScore("không đạt")}
              disabled={isUploading || showImageLimitWarning}
            >
              Không đạt
            </Button>
          )
        ) : (
          // Nút cho user thường - chỉ hiển thị nếu trong thời hạn
          isCriterionFailed(selectedCriterion) &&
          isWithinTimeLimit() && (
            <Button
              type="primary"
              onClick={handleRemediate}
              disabled={
                isUploading ||
                selectedImages.length === 0 ||
                showImageLimitWarning
              }
            >
              Khắc phục
            </Button>
          )
        )}
      </div>
    </div>
  );

  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      {/* Header với Back button, Title, và Department selector */}
      <div className="tw-flex tw-flex-col md:tw-flex-row md:tw-items-center tw-gap-3">
        <div className="tw-flex tw-items-center tw-gap-2 tw-flex-1 tw-min-w-0">
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            onClick={handleBack}
            aria-label="Quay lại"
          />
          <h2 className="tw-text-xl tw-font-bold tw-m-0 tw-min-w-0 tw-break-words">
            {phase?.name_phase}
          </h2>
        </div>
        {renderDepartmentMenu()}
      </div>

      {renderInfoCard()}

      <Card size="small">
        <div className="tw-flex tw-flex-col md:tw-flex-row md:tw-flex-wrap md:tw-items-center tw-gap-3">
          {/* Thanh tìm kiếm */}
          <Input
            className="md:tw-flex-1 md:tw-min-w-[260px]"
            prefix={<SearchOutlined className="tw-text-gray-400" />}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            value={searchTerm}
            onChange={handleSearch}
            allowClear
          />

          {/* Criteria Type Filter (chỉ hiển thị cho supervisor) */}
          {isSupervisor && (
            <div className="tw-flex tw-items-center tw-gap-2">
              <label
                htmlFor="criteria-filter"
                className="tw-text-sm tw-text-gray-500 tw-shrink-0 tw-w-[104px] md:tw-w-auto"
              >
                Lọc tiêu chí:
              </label>
              <Select
                id="criteria-filter"
                className="tw-flex-1 md:tw-flex-none md:tw-w-[190px]"
                value={criteriaFilter}
                onChange={handleCriteriaFilterChange}
                options={CRITERIA_FILTER_OPTIONS}
              />
            </div>
          )}

          {/* Status Filter */}
          <div className="tw-flex tw-items-center tw-gap-2">
            <label
              htmlFor="status-filter"
              className="tw-text-sm tw-text-gray-500 tw-shrink-0 tw-w-[104px] md:tw-w-auto"
            >
              Lọc trạng thái:
            </label>
            <Select
              id="status-filter"
              className="tw-flex-1 md:tw-flex-none md:tw-w-[190px]"
              value={
                showFixed && showNotFixed
                  ? "all"
                  : showFixed
                    ? "fixed"
                    : "notFixed"
              }
              onChange={handleStatusFilterChange}
              options={STATUS_FILTER_OPTIONS}
            />
          </div>
        </div>
      </Card>

      {/* Phần Hạng mục chấm điểm */}
      <h3 className="tw-text-lg tw-font-semibold tw-m-0">
        Hạng mục và tiêu chí chấm điểm
      </h3>

      {filteredCategories.length > 0 && (
        <Collapse
          bordered={false}
          className="!tw-bg-transparent tw-flex tw-flex-col tw-gap-3"
          activeKey={[...expandedCategories]}
          onChange={handleCategoriesToggle}
          items={filteredCategories.map((category) => ({
            key: category.id,
            label: <span className="tw-font-semibold">{category.name}</span>,
            style: {
              background: "#fff",
              border: "1px solid #f0f0f0",
              borderRadius: 8,
            },
            children: (
              <div className="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 xl:tw-grid-cols-3 tw-gap-3 tw-pt-2">
                {category.criteria.map(renderCriterionCard)}
              </div>
            ),
          }))}
        />
      )}

      <ScoreBubble
        score={totalPoint}
        hasRedStar={hasRedStar}
        hasTypeTwoATLD={hasTypeTwoATLD}
        hasTypeTwoQMS={hasTypeTwoQMS}
        hasTypeTwoTTNV={hasTypeTwoTTNV}
        hasAbsoluteKnockout={hasAbsoluteKnockout}
        departmentName={selectedDepartment?.name || ""}
        failedCount={totalCriteria[selectedDepartment?.id] || 0}
        totalCriteria={totalCriteria.total || 0}
        redStarCriteria={redStarCriteria?.map((c) => c.codename) || []}
        typeTwoCriteria={
          typeTwoCriteria?.map((c) => ({
            code: c.codename,
            category: c.id_category,
            count:
              c.id_category === 1
                ? typeTwoCriteria.filter((x) => x.id_category === 1).length
                : c.id_category === 5
                  ? typeTwoCriteria.filter((x) => x.id_category === 5).length
                  : c.id_category === 6
                    ? typeTwoCriteria.filter((x) => x.id_category === 6).length
                    : 0,
          })) || []
        }
        pnklCriteria={absoluteKnockoutCriteria?.map((c) => c.codename) || []}
      />

      {/* zIndex: hộp thoại mở sau nằm trên hộp mở trước */}
      {/* Dialog chi tiết tiêu chí */}
      <Modal
        open={openDialog}
        zIndex={1050}
        onCancel={!isUploading ? handleCloseDialog : undefined}
        closable={!isUploading}
        destroyOnClose
        width={640}
        style={isMobile ? { top: 0, paddingBottom: 0 } : { top: 40 }}
        styles={{
          // Phần thân tự cuộn để các nút ở chân luôn trong tầm bấm
          content: {
            display: "flex",
            flexDirection: "column",
            ...(isMobile
              ? { height: "calc(100dvh - 16px)", padding: 16 }
              : { maxHeight: "calc(100dvh - 80px)" }),
          },
          body: {
            flex: "1 1 auto",
            minHeight: 0,
            overflowY: "auto",
            margin: "0 -8px",
            padding: "0 8px",
          },
        }}
        title={
          selectedCriterion && (
            <div className="tw-pr-8">
              <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-mb-1">
                <span className="tw-text-xs tw-font-normal tw-text-gray-500">
                  Mã: {selectedCriterion.codename}
                </span>
                {isCriterionFailed(selectedCriterion) &&
                  renderFixStatusTag(criterionStatus)}
              </div>
              <div className="tw-break-words">{selectedCriterion.name}</div>
            </div>
          )
        }
        footer={selectedCriterion && renderCriterionFooter()}
      >
        {selectedCriterion && renderCriterionBody()}
      </Modal>
      {isUploading && <LoadingOverlay />}

      {/* Dialog xem ảnh */}
      <Modal
        open={showPreviewDialog}
        onCancel={() => setShowPreviewDialog(false)}
        zIndex={1100}
        title={previewImage?.title || ""}
        width={900}
        style={{ top: isMobile ? 8 : 40 }}
        styles={{ content: isMobile ? { padding: 16 } : {} }}
        footer={
          <div className="tw-flex tw-flex-wrap tw-justify-end tw-gap-2">
            {/* Chỉ hiển thị nút xóa nếu còn trong thời hạn */}
            {isWithinTimeLimit() && // Admin có thể xóa tất cả ảnh
              (isAdmin ||
                // Supervisor có thể xóa ảnh before nếu chưa có ảnh after
                (previewImage?.type === "before" &&
                  isSupervisor &&
                  criterionImages.after.length === 0) ||
                // User thường có thể xóa ảnh after
                (previewImage?.type === "after" && !isSupervisor)) && (
                <Button
                  danger
                  className="tw-mr-auto"
                  icon={<DeleteOutlined />}
                  onClick={() => {
                    setImageToDelete(previewImage);
                    setShowDeleteDialog(true);
                  }}
                >
                  Xóa ảnh
                </Button>
              )}
            <Button
              icon={!isMobile && <ZoomInOutlined />}
              onClick={() =>
                previewImage?.url && window.open(previewImage.url, "_blank")
              }
              disabled={!previewImage?.url}
            >
              Phóng to ảnh
            </Button>
            <Button type="primary" onClick={() => setShowPreviewDialog(false)}>
              Đóng
            </Button>
          </div>
        }
      >
        {previewImage?.url && (
          <div className="tw-flex tw-items-center tw-justify-center tw-h-[60vh] md:tw-h-[500px] tw-bg-gray-100 tw-rounded-md tw-overflow-hidden">
            <img
              src={convertToThumbnailUrl(previewImage.url)}
              alt={previewImage.title || ""}
              className="tw-max-w-full tw-max-h-full tw-object-contain"
            />
          </div>
        )}
      </Modal>

      {/* Dialog cập nhật thời hạn */}
      <Modal
        open={showTimeLimitDialog}
        onCancel={handleTimeLimitClose}
        zIndex={1100}
        title="Cập nhật thời hạn khắc phục"
        okText="Gia hạn"
        cancelText="Hủy"
        onOk={handleTimeLimitUpdate}
      >
        <div className="tw-flex tw-flex-col tw-gap-3">
          <div>Đã hết thời hạn khắc phục. Vui lòng cập nhật thời hạn mới:</div>
          {timeLimitError && (
            <Alert type="error" showIcon message={timeLimitError} />
          )}
          <div>
            <label htmlFor="time-limit-start" className="tw-block tw-mb-1">
              Ngày bắt đầu khắc phục
            </label>
            <DatePicker
              id="time-limit-start"
              className="tw-w-full"
              format="DD/MM/YYYY"
              value={newStartDate ? dayjs(newStartDate) : null}
              onChange={(date) =>
                setNewStartDate(date ? date.format("YYYY-MM-DD") : "")
              }
            />
          </div>
          <div>
            <label htmlFor="time-limit-end" className="tw-block tw-mb-1">
              Ngày kết thúc khắc phục
            </label>
            <DatePicker
              id="time-limit-end"
              className="tw-w-full"
              format="DD/MM/YYYY"
              value={newEndDate ? dayjs(newEndDate) : null}
              minDate={newStartDate ? dayjs(newStartDate) : undefined}
              onChange={(date) =>
                setNewEndDate(date ? date.format("YYYY-MM-DD") : "")
              }
            />
          </div>
        </div>
      </Modal>

      {/* Dialog xác nhận xóa ảnh */}
      <Modal
        open={showDeleteDialog}
        onCancel={() => setShowDeleteDialog(false)}
        zIndex={1150}
        title={
          <span className="tw-text-red-500">
            <DeleteOutlined className="tw-mr-2" />
            Xác nhận xóa ảnh
          </span>
        }
        okText="Xóa"
        okButtonProps={{ danger: true }}
        cancelText="Hủy"
        onOk={handleConfirmDeleteImage}
      >
        <div className="tw-flex tw-flex-col tw-gap-3">
          <div className="tw-text-base">
            Bạn có chắc chắn muốn xóa {imageToDelete?.title}?
          </div>

          {/* Cảnh báo khi xóa ảnh khắc phục cuối cùng */}
          {!isSupervisor &&
            imageToDelete?.type === "after" &&
            criterionImages.after.length === 1 && (
              <Alert
                type="warning"
                showIcon
                message="Đây là ảnh khắc phục duy nhất. Nếu xóa, tiêu chí này sẽ chuyển về trạng thái chưa khắc phục và ghi chú khắc phục cũng sẽ bị xóa."
              />
            )}

          {/* Cảnh báo đặc biệt cho admin */}
          {isAdmin && (
            <Alert
              type="info"
              showIcon
              message="Với quyền Admin, bạn có thể xóa bất kỳ ảnh nào. Hãy cân nhắc kỹ trước khi xóa."
            />
          )}

          {/* Thông báo không thể hoàn tác */}
          <Alert
            type="error"
            showIcon
            message="Lưu ý: Hành động này không thể hoàn tác!"
          />
        </div>
      </Modal>
    </div>
  );
};

export default DetailedPhasePage;
