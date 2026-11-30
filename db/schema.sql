CREATE DATABASE IF NOT EXISTS match_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE match_db;

-- 1. Profiles (Students & Contributors)
-- Note: Replaces Supabase auth.users with a local password_hash column for standalone auth
CREATE TABLE profiles (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role ENUM('student', 'contributor') NOT NULL DEFAULT 'student',
  faculty VARCHAR(100) NULL,
  study_program VARCHAR(100) NULL,
  semester TINYINT UNSIGNED NULL,
  gpa_min DECIMAL(3, 2) NULL,
  gpa_max DECIMAL(3, 2) NULL,
  income_bracket ENUM('low', 'middle_low', 'middle', 'high') NULL,
  enrollment ENUM('active', 'leave', 'graduated') NULL DEFAULT 'active',
  clash_window_days TINYINT UNSIGNED NOT NULL DEFAULT 3,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Opportunities (Scholarships & Competitions)
CREATE TABLE opportunities (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  title VARCHAR(255) NOT NULL,
  type ENUM('scholarship', 'competition') NOT NULL,
  deadline DATETIME NOT NULL,
  source_url TEXT NOT NULL,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  is_team BOOLEAN NOT NULL DEFAULT FALSE,
  team_min TINYINT UNSIGNED NULL,
  team_max TINYINT UNSIGNED NULL,
  created_by CHAR(36) NOT NULL,
  confirmed_by CHAR(36) NULL,
  last_confirmed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_opp_created_by FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE RESTRICT,
  CONSTRAINT fk_opp_confirmed_by FOREIGN KEY (confirmed_by) REFERENCES profiles(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 3. Structured Eligibility Requirements
CREATE TABLE requirements (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  opportunity_id CHAR(36) NOT NULL,
  type ENUM(
    'gpa',
    'semester',
    'faculty',
    'enrollment',
    'income_bracket',
    'team_size',
    'free_text'
  ) NOT NULL,
  value JSON NOT NULL,
  original_text TEXT NOT NULL,
  CONSTRAINT fk_req_opportunity FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Master Document Types (Shared across checklists)
CREATE TABLE document_types (
  id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL UNIQUE,
  description TEXT NULL
) ENGINE=InnoDB;

-- 5. Opportunity Required Documents (Join table)
CREATE TABLE opportunity_documents (
  opportunity_id CHAR(36) NOT NULL,
  document_type_id SMALLINT UNSIGNED NOT NULL,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (opportunity_id, document_type_id),
  CONSTRAINT fk_opp_doc_opp FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE,
  CONSTRAINT fk_opp_doc_type FOREIGN KEY (document_type_id) REFERENCES document_types(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. Student Document Readiness (Booleans only, no file storage)
CREATE TABLE student_documents (
  user_id CHAR(36) NOT NULL,
  document_type_id SMALLINT UNSIGNED NOT NULL,
  is_ready BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, document_type_id),
  CONSTRAINT fk_stu_doc_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_stu_doc_type FOREIGN KEY (document_type_id) REFERENCES document_types(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 7. Personal Board (Saved Applications)
CREATE TABLE saved_applications (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL,
  opportunity_id CHAR(36) NOT NULL,
  status ENUM('saved', 'submitted') NOT NULL DEFAULT 'saved',
  note TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_opportunity (user_id, opportunity_id),
  CONSTRAINT fk_saved_user FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_opp FOREIGN KEY (opportunity_id) REFERENCES opportunities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. Reminder Log (7, 3, and 1 day notifications)
CREATE TABLE reminder_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  saved_application_id CHAR(36) NOT NULL,
  days_before TINYINT UNSIGNED NOT NULL,
  sent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reminder_saved FOREIGN KEY (saved_application_id) REFERENCES saved_applications(id) ON DELETE CASCADE
) ENGINE=InnoDB;