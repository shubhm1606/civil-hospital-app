-- 002_indexes_and_relations.sql
-- Run against an existing Laravel MySQL/MariaDB database AFTER taking a full mysqldump backup.
-- Check for existing columns/indexes before running manually if your MySQL version lacks IF NOT EXISTS.

ALTER TABLE `users`
  ADD COLUMN `permissions` TEXT NULL DEFAULT NULL AFTER `role`;

ALTER TABLE `pasient_details`
  ADD COLUMN `relation` VARCHAR(10) NULL DEFAULT NULL AFTER `fatherhusband`,
  ADD COLUMN `relation_name` VARCHAR(255) NULL DEFAULT NULL AFTER `relation`,
  ADD COLUMN `created_by_user_id` BIGINT UNSIGNED NULL DEFAULT NULL AFTER `tags`,
  ADD COLUMN `created_by_name` VARCHAR(255) NULL DEFAULT NULL AFTER `created_by_user_id`;

-- Performance indexes for 126k+ OPD rows
CREATE INDEX `idx_pasient_opdId` ON `pasient_details` (`opdId`);
CREATE INDEX `idx_pasient_sr` ON `pasient_details` (`sr`);
CREATE INDEX `idx_pasient_pdate` ON `pasient_details` (`pdate`);
CREATE INDEX `idx_pasient_pdate_charges` ON `pasient_details` (`pdate`, `charges`, `tags`);
CREATE INDEX `idx_pasient_pdate_desease` ON `pasient_details` (`pdate`, `desease`);
CREATE INDEX `idx_pasient_mobileno` ON `pasient_details` (`mobileno`);
CREATE INDEX `idx_pasient_created_by_name` ON `pasient_details` (`created_by_name`);

CREATE INDEX `idx_ipd_opdnumber` ON `ipd_details` (`opdnumber`);
CREATE INDEX `idx_ipd_ipdno` ON `ipd_details` (`ipdno`);
CREATE INDEX `idx_ipd_date` ON `ipd_details` (`ipd_date`);

-- Initialize or raise document_counters safely from existing MAX values
INSERT INTO `document_counters` (`name`, `current_value`, `created_at`, `updated_at`)
VALUES
  ('opd', COALESCE((SELECT MAX(`opdId`) FROM `pasient_details`), 0), NOW(), NOW()),
  ('opd_serial', COALESCE((SELECT MAX(`sr`) FROM `pasient_details`), 0), NOW(), NOW()),
  ('ipd', COALESCE((SELECT MAX(`ipdno`) FROM `ipd_details`), 0), NOW(), NOW()),
  ('ipd_serial', COALESCE((SELECT MAX(`sr_no`) FROM `ipd_details`), 0), NOW(), NOW())
ON DUPLICATE KEY UPDATE
  `current_value` = GREATEST(`document_counters`.`current_value`, VALUES(`current_value`)),
  `updated_at` = NOW();
