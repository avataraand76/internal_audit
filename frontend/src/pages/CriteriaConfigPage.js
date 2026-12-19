import React, { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
import { Button, Collapse, Empty, Input, Spin, Table, Tag, message } from "antd";
import {
  PlusOutlined,
  SearchOutlined,
  SettingOutlined,
  StarFilled,
} from "@ant-design/icons";
import API_URL from "../data/api";
import CreateCriteriaModal from "../components/criteria/CreateCriteriaModal";
import ManageCriteriaModal from "../components/criteria/ManageCriteriaModal";
import { useIsMobile } from "../hooks/useMediaQuery";

const CriteriaConfigPage = () => {
  const isMobile = useIsMobile();

  // Helper function to check if red_star is active
  const isRedStar = (redStarValue) => {
    return redStarValue === 1 || redStarValue === true;
  };

  const [criteria, setCriteria] = useState([]);
  const [departments, setDepartments] = useState([]);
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
      message.error("Lỗi khi tải dữ liệu");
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

      message.success("Cập nhật tiêu chí thành công!");
    } catch (error) {
      console.error("Error updating criteria:", error);
      message.error("Lỗi khi cập nhật tiêu chí");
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
      message.warning(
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

      message.success("Thêm tiêu chí mới thành công!");
    } catch (error) {
      console.error("Error creating criteria:", error);
      message.error("Lỗi khi thêm tiêu chí mới");
    }
  };

  const openManageDialog = (criteriaItem) => {
    setSelectedCriteria(criteriaItem);
    setEditingCriteria({
      id_criteria: criteriaItem.id_criteria,
      codename: criteriaItem.codename,
      name_criteria: criteriaItem.name_criteria,
      description: criteriaItem.description,
      failing_point_type: criteriaItem.failing_point_type,
      red_star: criteriaItem.red_star,
    });
    setActiveTab(0);
    setOpenUnifiedDialog(true);
  };

  const closeManageDialog = () => {
    setOpenUnifiedDialog(false);
    setSelectedCriteria(null);
    setEditingCriteria(null);
    setActiveTab(0);
    setSensitiveFieldsUnlocked(false);
  };

  // antd Collapse trả về khóa dạng chuỗi, đổi lại thành id hạng mục
  const handleExpandChange = (keys) => {
    setExpandedCategories(
      new Set(
        criteria
          .filter((category) => keys.includes(String(category.id)))
          .map((category) => category.id)
      )
    );
  };

  const renderNameAndDescription = (criteriaItem) => (
    <>
      <div className="tw-font-semibold">
        {isMobile && `[${criteriaItem.codename}] `}
        {criteriaItem.name_criteria}
        {isRedStar(criteriaItem.red_star) && (
          <StarFilled aria-label="Sao đỏ" className="tw-ml-2 tw-text-red-500" />
        )}
      </div>
      <div className="tw-text-gray-500">{criteriaItem.description}</div>
    </>
  );

  const renderFailingPointType = (criteriaItem) => (
    <Tag
      className="tw-m-0"
      color={getFailingPointTypeColor(criteriaItem.failing_point_type)}
    >
      {getFailingPointTypeText(criteriaItem.failing_point_type)}
    </Tag>
  );

  const renderManageButton = (criteriaItem) => (
    <Button
      size="small"
      icon={<SettingOutlined />}
      onClick={() => openManageDialog(criteriaItem)}
    >
      Quản lý
    </Button>
  );

  const renderDepartments = (criteriaItem) => (
    <>
      <div className="tw-mb-2 tw-text-xs tw-text-gray-500">
        Bộ phận được phân công:
      </div>
      <div className="tw-grid tw-grid-cols-1 tw-gap-2 sm:tw-grid-cols-2 lg:tw-grid-cols-3 xl:tw-grid-cols-4">
        {criteriaItem.departments.map((dept) => (
          <div
            key={dept.id_department}
            className="tw-rounded tw-border tw-border-solid tw-border-gray-200 tw-bg-white tw-px-3 tw-py-2 tw-text-xs"
          >
            <div>
              <span className="tw-font-semibold">{dept.name_department}</span>{" "}
              <span className="tw-text-gray-500">({dept.name_workshop})</span>
            </div>
            <div className="tw-text-gray-500">
              Từ: {formatDate(dept.start_date)} · Đến:{" "}
              {dept.stop_date ? formatDate(dept.stop_date) : "Vô hạn"}
            </div>
          </div>
        ))}
      </div>
    </>
  );

  const columns = [
    {
      title: "Mã tiêu chí",
      dataIndex: "codename",
      width: 120,
      render: (codename) => <span className="tw-font-semibold">{codename}</span>,
    },
    {
      title: "Tên tiêu chí",
      key: "name",
      render: (_, criteriaItem) => renderNameAndDescription(criteriaItem),
    },
    {
      title: "Loại điểm liệt",
      key: "failing_point_type",
      width: 150,
      render: (_, criteriaItem) => renderFailingPointType(criteriaItem),
    },
    {
      title: "",
      key: "action",
      width: 120,
      align: "right",
      render: (_, criteriaItem) => renderManageButton(criteriaItem),
    },
  ];

  const renderCriteriaList = (criteriaList) =>
    isMobile ? (
      <div className="tw-flex tw-flex-col tw-gap-3">
        {criteriaList.map((criteriaItem) => (
          <div
            key={criteriaItem.id_criteria}
            className="tw-rounded-lg tw-border tw-border-solid tw-border-gray-200 tw-p-3"
          >
            {renderNameAndDescription(criteriaItem)}
            <div className="tw-mt-2 tw-flex tw-items-center tw-justify-between tw-gap-2">
              {renderFailingPointType(criteriaItem)}
              {renderManageButton(criteriaItem)}
            </div>
            {criteriaItem.departments.length > 0 && (
              <div className="tw-mt-3 tw-border-0 tw-border-t tw-border-solid tw-border-gray-200 tw-pt-3">
                {renderDepartments(criteriaItem)}
              </div>
            )}
          </div>
        ))}
      </div>
    ) : (
      <Table
        rowKey="id_criteria"
        size="small"
        tableLayout="fixed"
        columns={columns}
        dataSource={criteriaList}
        pagination={false}
        // Danh sách bộ phận luôn hiện ngay dưới tiêu chí
        expandable={{
          showExpandColumn: false,
          expandedRowKeys: criteriaList
            .filter((criteriaItem) => criteriaItem.departments.length > 0)
            .map((criteriaItem) => criteriaItem.id_criteria),
          expandedRowRender: renderDepartments,
        }}
      />
    );

  if (loading) {
    return (
      <div className="tw-flex tw-flex-col tw-items-center tw-gap-3 tw-py-16 tw-text-gray-500">
        <Spin />
        Đang tải dữ liệu...
      </div>
    );
  }

  return (
    <div>
      <div className="tw-mb-4 tw-flex tw-flex-col tw-gap-3 lg:tw-flex-row lg:tw-items-center lg:tw-justify-between">
        <div>
          <h2 className="tw-m-0 tw-text-xl tw-font-bold">Cấu hình tiêu chí</h2>
          <div className="tw-text-gray-500">
            Quản lý thông tin tiêu chí và phân công bộ phận
          </div>
        </div>
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          <Input
            allowClear
            className="tw-w-full sm:tw-w-[400px]"
            prefix={<SearchOutlined />}
            placeholder="Tìm kiếm theo mã tiêu chí, tên tiêu chí hoặc mô tả..."
            value={searchTerm}
            onChange={handleSearch}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setOpenNewCriteriaDialog(true)}
          >
            Thêm tiêu chí
          </Button>
        </div>
      </div>

      {filteredCriteria.length > 0 ? (
        <Collapse
          className="tw-bg-white"
          activeKey={[...expandedCategories].map(String)}
          onChange={handleExpandChange}
          items={filteredCriteria.map((category) => ({
            key: String(category.id),
            label: <span className="tw-font-semibold">{category.name}</span>,
            children: renderCriteriaList(category.criteria),
          }))}
        />
      ) : (
        <Empty className="tw-rounded-lg tw-bg-white tw-py-10" />
      )}

      <ManageCriteriaModal
        open={openUnifiedDialog}
        onClose={closeManageDialog}
        selectedCriteria={selectedCriteria}
        editingCriteria={editingCriteria}
        onEditingChange={(changes) =>
          setEditingCriteria({ ...editingCriteria, ...changes })
        }
        onSave={handleSaveCriteria}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        sensitiveFieldsUnlocked={sensitiveFieldsUnlocked}
        onUnlockSensitiveFields={() => setSensitiveFieldsUnlocked(true)}
        departments={departments}
        onSaveDepartments={handleSaveDepartments}
        isRedStar={isRedStar}
        isMobile={isMobile}
      />

      <CreateCriteriaModal
        open={openNewCriteriaDialog}
        onClose={() => setOpenNewCriteriaDialog(false)}
        newCriteria={newCriteria}
        onChange={(changes) => setNewCriteria({ ...newCriteria, ...changes })}
        onCreate={handleCreateCriteria}
        categories={categories}
        isRedStar={isRedStar}
        isMobile={isMobile}
      />
    </div>
  );
};

export default CriteriaConfigPage;
