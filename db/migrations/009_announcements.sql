-- ---------------------------------------------------------------------------
-- Pengumuman untuk orang tua (009)
-- scope 'school' = seluruh sekolah, scope 'class' = satu rombel (class_id).
-- Pembuat: admin, atau wali kelas untuk rombelnya sendiri (ditegakkan di API).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_announcement (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  scope ENUM('school', 'class') NOT NULL DEFAULT 'school',
  class_id CHAR(36) NULL,
  author_id CHAR(36) NULL,
  is_pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_announcement_class FOREIGN KEY (class_id)
    REFERENCES school_class (id) ON DELETE CASCADE,
  CONSTRAINT fk_announcement_author FOREIGN KEY (author_id)
    REFERENCES users (id) ON DELETE SET NULL,
  INDEX idx_announcement_scope_class (scope, class_id),
  INDEX idx_announcement_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
