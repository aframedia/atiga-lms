-- ---------------------------------------------------------------------------
-- 005_school_foundation.sql — SMP school foundation (Kurikulum Merdeka)
-- Academic years, semesters, classes (rombel), subjects, class subjects,
-- class students, parent links, and the 'parent' user role.
-- ---------------------------------------------------------------------------

-- users.role gains 'parent'. MariaDB 10.11 supports MODIFY on ENUM with
-- existing rows as long as the new set is a superset of the old one.
ALTER TABLE users MODIFY role ENUM('student', 'instructor', 'admin', 'parent') NOT NULL DEFAULT 'student';

-- ---------------------------------------------------------------------------
-- school_academic_year
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_academic_year (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  name VARCHAR(20) NOT NULL UNIQUE,
  start_date DATE NULL,
  end_date DATE NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- school_semester
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_semester (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  academic_year_id CHAR(36) NOT NULL,
  name ENUM('Ganjil', 'Genap') NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_semester_year FOREIGN KEY (academic_year_id)
    REFERENCES school_academic_year (id) ON DELETE CASCADE,
  UNIQUE KEY uq_semester_year_name (academic_year_id, name),
  INDEX idx_semester_year_id (academic_year_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- school_class (rombel)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_class (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  academic_year_id CHAR(36) NOT NULL,
  grade INT NOT NULL CHECK (grade BETWEEN 7 AND 9),
  name VARCHAR(20) NOT NULL,
  homeroom_teacher_id CHAR(36) NULL,
  capacity INT NOT NULL DEFAULT 32,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_class_year FOREIGN KEY (academic_year_id)
    REFERENCES school_academic_year (id) ON DELETE CASCADE,
  CONSTRAINT fk_class_homeroom FOREIGN KEY (homeroom_teacher_id)
    REFERENCES users (id) ON DELETE SET NULL,
  UNIQUE KEY uq_class_year_name (academic_year_id, name),
  INDEX idx_class_year_id (academic_year_id),
  INDEX idx_class_homeroom_id (homeroom_teacher_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- school_class_student
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_class_student (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_id CHAR(36) NOT NULL,
  student_id CHAR(36) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_class_student_class FOREIGN KEY (class_id)
    REFERENCES school_class (id) ON DELETE CASCADE,
  CONSTRAINT fk_class_student_user FOREIGN KEY (student_id)
    REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_class_student (class_id, student_id),
  INDEX idx_class_student_class_id (class_id),
  INDEX idx_class_student_student_id (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- school_subject
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_subject (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  grade INT NULL,
  description TEXT NULL,
  course_id CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_subject_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE SET NULL,
  INDEX idx_subject_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- school_class_subject
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_class_subject (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_id CHAR(36) NOT NULL,
  subject_id CHAR(36) NOT NULL,
  teacher_id CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_class_subject_class FOREIGN KEY (class_id)
    REFERENCES school_class (id) ON DELETE CASCADE,
  CONSTRAINT fk_class_subject_subject FOREIGN KEY (subject_id)
    REFERENCES school_subject (id) ON DELETE CASCADE,
  CONSTRAINT fk_class_subject_teacher FOREIGN KEY (teacher_id)
    REFERENCES users (id) ON DELETE SET NULL,
  UNIQUE KEY uq_class_subject (class_id, subject_id),
  INDEX idx_class_subject_class_id (class_id),
  INDEX idx_class_subject_subject_id (subject_id),
  INDEX idx_class_subject_teacher_id (teacher_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- school_parent_student
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_parent_student (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  parent_id CHAR(36) NOT NULL,
  student_id CHAR(36) NOT NULL,
  relationship VARCHAR(50) NOT NULL DEFAULT 'Orang Tua',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_parent_link_parent FOREIGN KEY (parent_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_parent_link_student FOREIGN KEY (student_id)
    REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_parent_student (parent_id, student_id),
  INDEX idx_parent_link_parent_id (parent_id),
  INDEX idx_parent_link_student_id (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
