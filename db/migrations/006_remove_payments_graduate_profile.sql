-- ---------------------------------------------------------------------------
-- 006_remove_payments_graduate_profile
-- 1. Remove the payment feature (does not fit a school LMS):
--    drop the payment/coupon tables and the price/is_paid course columns.
-- 2. Profil Lulusan (Permendikdasmen No. 10/2025 tentang Standar Kompetensi
--    Lulusan, Pasal 4, dan Permendikdasmen No. 13/2025): P5 is replaced by
--    kokurikuler activities and the Profil Pelajar Pancasila became Profil
--    Lulusan with 8 dimensions, assessed on 4 levels (MB, SB, BSH, SAB).
-- ---------------------------------------------------------------------------

-- --- 1. Payments removal ---------------------------------------------------
DROP TABLE IF EXISTS lms_payment;
DROP TABLE IF EXISTS lms_coupon;
ALTER TABLE lms_course DROP COLUMN IF EXISTS price, DROP COLUMN IF EXISTS is_paid;

-- --- 2. Profil Lulusan ------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_graduate_profile_dimension (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  idx INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS school_graduate_profile_assessment (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  student_id CHAR(36) NOT NULL,
  dimension_id CHAR(36) NOT NULL,
  semester_id CHAR(36) NOT NULL,
  level ENUM('MB', 'SB', 'BSH', 'SAB') NOT NULL,
  note TEXT NULL,
  assessed_by CHAR(36) NULL,
  assessed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_gp_assessment_student FOREIGN KEY (student_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_gp_assessment_dimension FOREIGN KEY (dimension_id)
    REFERENCES school_graduate_profile_dimension (id) ON DELETE CASCADE,
  CONSTRAINT fk_gp_assessment_semester FOREIGN KEY (semester_id)
    REFERENCES school_semester (id) ON DELETE CASCADE,
  CONSTRAINT fk_gp_assessment_assessor FOREIGN KEY (assessed_by)
    REFERENCES users (id) ON DELETE SET NULL,
  UNIQUE KEY uq_gp_assessment (student_id, dimension_id, semester_id),
  INDEX idx_gp_assessment_student_id (student_id),
  INDEX idx_gp_assessment_dimension_id (dimension_id),
  INDEX idx_gp_assessment_semester_id (semester_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
