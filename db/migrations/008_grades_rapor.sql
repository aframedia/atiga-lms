-- ---------------------------------------------------------------------------
-- 008_grades_rapor
-- Penilaian dan rapor: nilai manual per (rombel, mapel, semester, siswa,
-- kategori, judul). KKM per mapel di school_subject. Nilai akhir per mapel
-- per semester dihitung di aplikasi: rata-rata per kategori (persen dari
-- max_score) lalu rata-rata tertimbang Tugas 30%, Kuis 20%, UTS 20%,
-- UAS 30%; kategori tanpa nilai dilewati dan bobot sisanya dinormalisasi
-- ulang. Predikat: A >= 90, B >= 80, C >= kkm, D < kkm.
-- ---------------------------------------------------------------------------

ALTER TABLE school_subject
  ADD COLUMN IF NOT EXISTS kkm TINYINT UNSIGNED NOT NULL DEFAULT 75;

CREATE TABLE IF NOT EXISTS school_grade (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_id CHAR(36) NOT NULL,
  subject_id CHAR(36) NOT NULL,
  semester_id CHAR(36) NOT NULL,
  student_id CHAR(36) NOT NULL,
  category ENUM('tugas', 'kuis', 'uts', 'uas') NOT NULL,
  title VARCHAR(100) NOT NULL,
  score DECIMAL(5, 2) NOT NULL,
  max_score DECIMAL(5, 2) NOT NULL DEFAULT 100,
  recorded_by CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_grade_class FOREIGN KEY (class_id) REFERENCES school_class (id) ON DELETE CASCADE,
  CONSTRAINT fk_grade_subject FOREIGN KEY (subject_id) REFERENCES school_subject (id) ON DELETE CASCADE,
  CONSTRAINT fk_grade_semester FOREIGN KEY (semester_id) REFERENCES school_semester (id) ON DELETE CASCADE,
  CONSTRAINT fk_grade_student FOREIGN KEY (student_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_grade_recorded_by FOREIGN KEY (recorded_by) REFERENCES users (id) ON DELETE SET NULL,
  UNIQUE KEY uq_grade_entry (class_id, subject_id, semester_id, student_id, category, title),
  INDEX idx_grade_student_semester (student_id, semester_id),
  INDEX idx_grade_class_semester (class_id, semester_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
