-- LMS initial schema — MySQL / MariaDB
-- Engine: InnoDB, charset utf8mb4, collation utf8mb4_unicode_ci
-- Run: mysql -u root -p lms < db/migrations/001_init.sql

CREATE DATABASE IF NOT EXISTS lms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE lms;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('student', 'instructor', 'admin') NOT NULL DEFAULT 'student',
  bio TEXT NULL,
  avatar_url VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_category
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_category (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  description TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_course
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_course (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  short_introduction TEXT NULL,
  description TEXT NULL,
  category_id INT NULL,
  instructor_id CHAR(36) NULL,
  price DECIMAL(10, 2) NOT NULL DEFAULT 0,
  is_paid BOOLEAN NOT NULL DEFAULT FALSE,
  status ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
  image VARCHAR(500) NULL,
  video_link VARCHAR(500) NULL,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_course_category FOREIGN KEY (category_id)
    REFERENCES lms_category (id) ON DELETE SET NULL,
  CONSTRAINT fk_course_instructor FOREIGN KEY (instructor_id)
    REFERENCES users (id) ON DELETE SET NULL,
  INDEX idx_course_category_id (category_id),
  INDEX idx_course_instructor_id (instructor_id),
  INDEX idx_course_status (status),
  INDEX idx_course_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- course_chapter
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS course_chapter (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  course_id CHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  idx INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_chapter_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  INDEX idx_chapter_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- course_lesson
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS course_lesson (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  chapter_id CHAR(36) NOT NULL,
  course_id CHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL,
  content LONGTEXT NULL,
  type ENUM('video', 'text', 'quiz', 'assignment') NOT NULL DEFAULT 'text',
  video_url VARCHAR(500) NULL,
  duration_minutes INT NOT NULL DEFAULT 0,
  idx INT NOT NULL DEFAULT 0,
  is_preview BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_lesson_chapter FOREIGN KEY (chapter_id)
    REFERENCES course_chapter (id) ON DELETE CASCADE,
  CONSTRAINT fk_lesson_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  INDEX idx_lesson_chapter_id (chapter_id),
  INDEX idx_lesson_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_batch (defined before lms_enrollment so its FK resolves)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_batch (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  course_id CHAR(36) NOT NULL,
  title VARCHAR(255) NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  seats INT NOT NULL DEFAULT 30,
  status ENUM('upcoming', 'ongoing', 'completed', 'cancelled') NOT NULL DEFAULT 'upcoming',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_batch_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  INDEX idx_batch_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_enrollment
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_enrollment (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL,
  course_id CHAR(36) NOT NULL,
  batch_id CHAR(36) NULL,
  status ENUM('enrolled', 'completed', 'dropped') NOT NULL DEFAULT 'enrolled',
  enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_enrollment_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollment_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollment_batch FOREIGN KEY (batch_id)
    REFERENCES lms_batch (id) ON DELETE SET NULL,
  UNIQUE KEY uq_enrollment_user_course (user_id, course_id),
  INDEX idx_enrollment_user_id (user_id),
  INDEX idx_enrollment_course_id (course_id),
  INDEX idx_enrollment_batch_id (batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_course_progress
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_course_progress (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL,
  course_id CHAR(36) NOT NULL,
  lesson_id CHAR(36) NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_progress_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_lesson FOREIGN KEY (lesson_id)
    REFERENCES course_lesson (id) ON DELETE CASCADE,
  UNIQUE KEY uq_progress_user_lesson (user_id, lesson_id),
  INDEX idx_progress_user_id (user_id),
  INDEX idx_progress_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_quiz
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_quiz (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  course_id CHAR(36) NULL,
  lesson_id CHAR(36) NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  passing_score INT NOT NULL DEFAULT 70,
  time_limit_minutes INT NULL,
  total_marks INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_quiz_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  CONSTRAINT fk_quiz_lesson FOREIGN KEY (lesson_id)
    REFERENCES course_lesson (id) ON DELETE CASCADE,
  INDEX idx_quiz_course_id (course_id),
  INDEX idx_quiz_lesson_id (lesson_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_question
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_question (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  quiz_id CHAR(36) NOT NULL,
  question_text TEXT NOT NULL,
  question_type ENUM('single', 'multiple', 'true_false') NOT NULL DEFAULT 'single',
  marks INT NOT NULL DEFAULT 1,
  idx INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_question_quiz FOREIGN KEY (quiz_id)
    REFERENCES lms_quiz (id) ON DELETE CASCADE,
  INDEX idx_question_quiz_id (quiz_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_option
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_option (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  question_id CHAR(36) NOT NULL,
  option_text TEXT NOT NULL,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  idx INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_option_question FOREIGN KEY (question_id)
    REFERENCES lms_question (id) ON DELETE CASCADE,
  INDEX idx_option_question_id (question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_quiz_submission
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_quiz_submission (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  quiz_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  score DECIMAL(5, 2) NOT NULL DEFAULT 0,
  total_marks INT NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  answers JSON NULL,
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_quiz_submission_quiz FOREIGN KEY (quiz_id)
    REFERENCES lms_quiz (id) ON DELETE CASCADE,
  CONSTRAINT fk_quiz_submission_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  INDEX idx_quiz_submission_quiz_id (quiz_id),
  INDEX idx_quiz_submission_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_assignment
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_assignment (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  course_id CHAR(36) NOT NULL,
  lesson_id CHAR(36) NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  due_date DATETIME NULL,
  total_marks INT NOT NULL DEFAULT 100,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_assignment_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  CONSTRAINT fk_assignment_lesson FOREIGN KEY (lesson_id)
    REFERENCES course_lesson (id) ON DELETE SET NULL,
  INDEX idx_assignment_course_id (course_id),
  INDEX idx_assignment_lesson_id (lesson_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_assignment_submission
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_assignment_submission (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  assignment_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  content LONGTEXT NULL,
  file_url VARCHAR(500) NULL,
  grade DECIMAL(5, 2) NULL,
  feedback TEXT NULL,
  status ENUM('submitted', 'graded', 'returned') NOT NULL DEFAULT 'submitted',
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_assignment_submission_assignment FOREIGN KEY (assignment_id)
    REFERENCES lms_assignment (id) ON DELETE CASCADE,
  CONSTRAINT fk_assignment_submission_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_assignment_submission (assignment_id, user_id),
  INDEX idx_assignment_submission_assignment_id (assignment_id),
  INDEX idx_assignment_submission_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_batch_enrollment
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_batch_enrollment (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  batch_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  status ENUM('enrolled', 'completed', 'dropped') NOT NULL DEFAULT 'enrolled',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_batch_enrollment_batch FOREIGN KEY (batch_id)
    REFERENCES lms_batch (id) ON DELETE CASCADE,
  CONSTRAINT fk_batch_enrollment_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_batch_enrollment_batch_user (batch_id, user_id),
  INDEX idx_batch_enrollment_batch_id (batch_id),
  INDEX idx_batch_enrollment_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_certificate
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_certificate (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL,
  course_id CHAR(36) NOT NULL,
  certificate_id VARCHAR(50) NOT NULL UNIQUE,
  issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_certificate_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_certificate_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  UNIQUE KEY uq_certificate_user_course (user_id, course_id),
  INDEX idx_certificate_user_id (user_id),
  INDEX idx_certificate_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_course_review
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_course_review (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  course_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_review_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  CONSTRAINT fk_review_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_review_course_user (course_id, user_id),
  INDEX idx_review_course_id (course_id),
  INDEX idx_review_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_program
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_program (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  title VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL UNIQUE,
  description TEXT NULL,
  status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_program_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_program_course
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_program_course (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  program_id CHAR(36) NOT NULL,
  course_id CHAR(36) NOT NULL,
  idx INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_program_course_program FOREIGN KEY (program_id)
    REFERENCES lms_program (id) ON DELETE CASCADE,
  CONSTRAINT fk_program_course_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  UNIQUE KEY uq_program_course (program_id, course_id),
  INDEX idx_program_course_program_id (program_id),
  INDEX idx_program_course_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- lms_live_class
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lms_live_class (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  course_id CHAR(36) NOT NULL,
  batch_id CHAR(36) NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NULL,
  start_time DATETIME NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 60,
  meeting_url VARCHAR(500) NULL,
  instructor_id CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_live_class_course FOREIGN KEY (course_id)
    REFERENCES lms_course (id) ON DELETE CASCADE,
  CONSTRAINT fk_live_class_batch FOREIGN KEY (batch_id)
    REFERENCES lms_batch (id) ON DELETE SET NULL,
  CONSTRAINT fk_live_class_instructor FOREIGN KEY (instructor_id)
    REFERENCES users (id) ON DELETE SET NULL,
  INDEX idx_live_class_course_id (course_id),
  INDEX idx_live_class_batch_id (batch_id),
  INDEX idx_live_class_instructor_id (instructor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
