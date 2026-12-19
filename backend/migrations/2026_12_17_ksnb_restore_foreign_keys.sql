-- Tạo lại các khoá ngoại đã xoá trong 2026_12_17_ksnb_user_type_audit_columns.sql
-- (nguyên văn định nghĩa trước khi xoá). Sẽ lỗi nếu dữ liệu đã có dòng mồ côi.
ALTER TABLE `tb_criteria` ADD CONSTRAINT `tb_criteria_ibfk_1` FOREIGN KEY (`id_category`) REFERENCES `tb_category` (`id_category`);
ALTER TABLE `tb_department`
  ADD CONSTRAINT `tb_department_ibfk_1` FOREIGN KEY (`id_workshop`) REFERENCES `tb_workshop` (`id_workshop`),
  ADD CONSTRAINT `tb_department_ibfk_2` FOREIGN KEY (`id_sync_bo_phan`) REFERENCES `sync_data_hi_time_sheet`.`sync_bo_phan` (`id`);
ALTER TABLE `tb_department_criteria`
  ADD CONSTRAINT `tb_department_criteria_ibfk_1` FOREIGN KEY (`id_department`) REFERENCES `tb_department` (`id_department`),
  ADD CONSTRAINT `tb_department_criteria_ibfk_2` FOREIGN KEY (`id_criteria`) REFERENCES `tb_criteria` (`id_criteria`);
ALTER TABLE `tb_inactive_department`
  ADD CONSTRAINT `tb_inactive_department_ibfk_1` FOREIGN KEY (`id_department`) REFERENCES `tb_department` (`id_department`),
  ADD CONSTRAINT `tb_inactive_department_ibfk_2` FOREIGN KEY (`id_phase`) REFERENCES `tb_phase` (`id_phase`);
ALTER TABLE `tb_phase_details`
  ADD CONSTRAINT `tb_phase_details_ibfk_1` FOREIGN KEY (`id_department`) REFERENCES `tb_department` (`id_department`),
  ADD CONSTRAINT `tb_phase_details_ibfk_2` FOREIGN KEY (`id_criteria`) REFERENCES `tb_criteria` (`id_criteria`),
  ADD CONSTRAINT `tb_phase_details_ibfk_3` FOREIGN KEY (`id_phase`) REFERENCES `tb_phase` (`id_phase`),
  ADD CONSTRAINT `tb_phase_details_ibfk_4` FOREIGN KEY (`id_user`) REFERENCES `tb_user` (`id_user`);
ALTER TABLE `tb_role`
  ADD CONSTRAINT `tb_role_ibfk_1` FOREIGN KEY (`id_user`) REFERENCES `tb_user` (`id_user`),
  ADD CONSTRAINT `tb_role_ibfk_2` FOREIGN KEY (`id_permission`) REFERENCES `tb_permission` (`id_permission`);
ALTER TABLE `tb_total_point`
  ADD CONSTRAINT `tb_total_point_ibfk_1` FOREIGN KEY (`id_department`) REFERENCES `tb_department` (`id_department`),
  ADD CONSTRAINT `tb_total_point_ibfk_2` FOREIGN KEY (`id_phase`) REFERENCES `tb_phase` (`id_phase`);
ALTER TABLE `tb_user_supervised`
  ADD CONSTRAINT `tb_user_supervised_ibfk_1` FOREIGN KEY (`id_workshop`) REFERENCES `tb_workshop` (`id_workshop`),
  ADD CONSTRAINT `tb_user_supervised_ibfk_2` FOREIGN KEY (`id_user`) REFERENCES `tb_user` (`id_user`);
ALTER TABLE `tb_user_supervisor`
  ADD CONSTRAINT `tb_user_supervisor_ibfk_1` FOREIGN KEY (`id_category`) REFERENCES `tb_category` (`id_category`),
  ADD CONSTRAINT `tb_user_supervisor_ibfk_2` FOREIGN KEY (`id_user`) REFERENCES `tb_user` (`id_user`);
ALTER TABLE `tb_workshop` ADD CONSTRAINT `tb_workshop_ibfk_1` FOREIGN KEY (`id_sync_phong_ban`) REFERENCES `sync_data_hi_time_sheet`.`sync_phong_ban` (`id`);
