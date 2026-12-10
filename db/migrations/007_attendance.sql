-- ---------------------------------------------------------------------------
-- 007_attendance
-- Absensi harian per pertemuan mapel: satu baris per siswa per
-- (rombel, mapel, tanggal). Status: H (Hadir), S (Sakit), I (Izin),
-- A (Alpa). Dicatat wali kelas, guru mapel yang bersangkutan, atau admin.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS school_attendance (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_id CHAR(36) NOT NULL,
  subject_id CHAR(36) NOT NULL,
  date DATE NOT NULL,
  student_id CHAR(36) NOT NULL,
  status ENUM('H', 'S', 'I', 'A') NOT NULL,
  note VARCHAR(255) NULL,
  recorded_by CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_attendance_class FOREIGN KEY (class_id) REFERENCES school_class (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_subject FOREIGN KEY (subject_id) REFERENCES school_subject (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_student FOREIGN KEY (student_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendance_recorded_by FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL,
  UNIQUE KEY uq_attendance_meeting (class_id, subject_id, date, student_id),
  INDEX idx_attendance_student_date (student_id, date),
  INDEX idx_attendance_class_date (class_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
