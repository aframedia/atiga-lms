-- ---------------------------------------------------------------------------
-- 002_discussions_uploads
-- Lesson discussions (one-level replies) and file uploads.
-- Applied after 001_init.sql by `bun run db:migrate`.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS lms_discussion (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  lesson_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  parent_id CHAR(36) NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_discussion_lesson FOREIGN KEY (lesson_id)
    REFERENCES course_lesson (id) ON DELETE CASCADE,
  CONSTRAINT fk_discussion_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_discussion_parent FOREIGN KEY (parent_id)
    REFERENCES lms_discussion (id) ON DELETE CASCADE,
  INDEX idx_discussion_lesson_id (lesson_id),
  INDEX idx_discussion_user_id (user_id),
  INDEX idx_discussion_parent_id (parent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lms_upload (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL UNIQUE,
  mime_type VARCHAR(100) NULL,
  size_bytes INT NOT NULL,
  assignment_id CHAR(36) NULL,
  lesson_id CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_upload_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_upload_assignment FOREIGN KEY (assignment_id)
    REFERENCES lms_assignment (id) ON DELETE SET NULL,
  CONSTRAINT fk_upload_lesson FOREIGN KEY (lesson_id)
    REFERENCES course_lesson (id) ON DELETE SET NULL,
  INDEX idx_upload_user_id (user_id),
  INDEX idx_upload_assignment_id (assignment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
