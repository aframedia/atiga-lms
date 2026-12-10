-- LMS seed data — MySQL / MariaDB
-- Fresh database assumed. Run after the migration:
--   mysql -u root -p lms < db/migrations/001_init.sql
--   mysql -u root -p lms < db/seed.sql
-- All users share the password "password123" (bcrypt hash below).
-- IDs are held in @variables so every foreign key links correctly.

USE lms;

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------
SET @cat_programming = UUID();
SET @cat_data = UUID();

-- lms_category uses INT AUTO_INCREMENT, so capture the generated ids.
-- LAST_INSERT_ID() after a multi-row INSERT returns the FIRST generated id.
INSERT INTO lms_category (name, slug, description) VALUES
  ('Programming', 'programming', 'Kursus pemrograman web dan perangkat lunak.'),
  ('Data & Databases', 'data-databases', 'Kursus basis data, SQL, dan pengelolaan data.');
SET @cat_programming_id = LAST_INSERT_ID();
SET @cat_data_id = LAST_INSERT_ID() + 1;

-- ---------------------------------------------------------------------------
-- Users (password for all five: password123)
-- ---------------------------------------------------------------------------
SET @user_admin = UUID();
SET @user_instructor = UUID();
SET @user_student1 = UUID();
SET @user_student2 = UUID();
SET @user_parent = UUID();

INSERT INTO users (id, name, email, password_hash, role) VALUES
  (@user_admin, 'Admin LMS', 'admin@lms.local',
   '$2b$10$MHLNe0PTLUl224OLxhPO2uLNGsZhGlgb4z8oPdErbKSxPSEsv92iW', 'admin'),
  (@user_instructor, 'Budi Pengajar', 'instructor@lms.local',
   '$2b$10$MHLNe0PTLUl224OLxhPO2uLNGsZhGlgb4z8oPdErbKSxPSEsv92iW', 'instructor'),
  (@user_student1, 'Ani Pelajar', 'student1@lms.local',
   '$2b$10$MHLNe0PTLUl224OLxhPO2uLNGsZhGlgb4z8oPdErbKSxPSEsv92iW', 'student'),
  (@user_student2, 'Citra Pelajar', 'student2@lms.local',
   '$2b$10$MHLNe0PTLUl224OLxhPO2uLNGsZhGlgb4z8oPdErbKSxPSEsv92iW', 'student'),
  (@user_parent, 'Dewi Orang Tua', 'parent@lms.local',
   '$2b$10$MHLNe0PTLUl224OLxhPO2uLNGsZhGlgb4z8oPdErbKSxPSEsv92iW', 'parent');

-- ---------------------------------------------------------------------------
-- Courses (course 1 free, course 2 paid — Rp 149.000)
-- ---------------------------------------------------------------------------
SET @course_web = UUID();
SET @course_db = UUID();

INSERT INTO lms_course (id, title, slug, short_introduction, description, category_id, instructor_id, status) VALUES
  (@course_web, 'Pengenalan Pemrograman Web', 'pengenalan-pemrograman-web',
   'Belajar membangun halaman web dari nol dengan HTML, CSS, dan JavaScript.',
   'Kursus pengantar pemrograman web: mulai dari struktur halaman HTML, styling dengan CSS, sampai interaktivitas dengan JavaScript dan DOM.',
   @cat_programming_id, @user_instructor, 'published'),
  (@course_db, 'Dasar Basis Data MariaDB', 'dasar-basis-data-mariadb',
   'Memahami konsep basis data relasional dan SQL dengan MariaDB.',
   'Kursus dasar basis data: model relasional, perintah SQL (SELECT, INSERT, UPDATE, DELETE), serta perancangan tabel dan relasi di MariaDB.',
   @cat_data_id, @user_instructor, 'published');

-- ---------------------------------------------------------------------------
-- Course 1 — Chapter 1: Dasar HTML & CSS (3 lessons)
-- ---------------------------------------------------------------------------
SET @chapter_web_1 = UUID();
INSERT INTO course_chapter (id, course_id, title, description, idx) VALUES
  (@chapter_web_1, @course_web, 'Dasar HTML & CSS',
   'Mengenal struktur dokumen HTML dan cara menata tampilan dengan CSS.', 0);

SET @lesson_html = UUID();
SET @lesson_css = UUID();
SET @lesson_struktur = UUID();

INSERT INTO course_lesson (id, chapter_id, course_id, title, slug, content, type, duration_minutes, idx, is_preview) VALUES
  (@lesson_html, @chapter_web_1, @course_web, 'Pengenalan HTML', 'pengenalan-html',
   'HTML (HyperText Markup Language) adalah bahasa markup untuk menyusun struktur halaman web. Pada pelajaran ini kita mengenal tag, elemen, dan atribut dasar HTML.',
   'text', 15, 0, TRUE),
  (@lesson_css, @chapter_web_1, @course_web, 'Dasar CSS', 'dasar-css',
   'CSS (Cascading Style Sheets) mengatur tampilan halaman web: warna, tipografi, tata letak, dan jarak antar elemen. Kita belajar selector, properti, dan box model.',
   'text', 20, 1, FALSE),
  (@lesson_struktur, @chapter_web_1, @course_web, 'Struktur Halaman Web', 'struktur-halaman-web',
   'Menggabungkan HTML dan CSS menjadi satu halaman web yang utuh dan rapi.',
   'video', 25, 2, FALSE);

-- ---------------------------------------------------------------------------
-- Course 1 — Chapter 2: JavaScript Dasar (2 lessons)
-- ---------------------------------------------------------------------------
SET @chapter_web_2 = UUID();
INSERT INTO course_chapter (id, course_id, title, description, idx) VALUES
  (@chapter_web_2, @course_web, 'JavaScript Dasar',
   'Membuat halaman web menjadi interaktif dengan JavaScript.', 1);

SET @lesson_variabel = UUID();
SET @lesson_fungsi = UUID();

INSERT INTO course_lesson (id, chapter_id, course_id, title, slug, content, type, duration_minutes, idx, is_preview) VALUES
  (@lesson_variabel, @chapter_web_2, @course_web, 'Variabel & Tipe Data', 'variabel-dan-tipe-data',
   'Mengenal variabel (let, const, var) dan tipe data di JavaScript: string, number, boolean, array, dan object.',
   'text', 20, 0, FALSE),
  (@lesson_fungsi, @chapter_web_2, @course_web, 'Fungsi & DOM', 'fungsi-dan-dom',
   'Menulis fungsi dan memanipulasi DOM (Document Object Model) untuk mengubah isi halaman secara dinamis.',
   'text', 25, 1, FALSE);

-- ---------------------------------------------------------------------------
-- Course 2 — Chapter 1: Pengenalan MariaDB (2 lessons)
-- ---------------------------------------------------------------------------
SET @chapter_db_1 = UUID();
INSERT INTO course_chapter (id, course_id, title, description, idx) VALUES
  (@chapter_db_1, @course_db, 'Pengenalan MariaDB',
   'Mengenal MariaDB dan perintah SQL dasar.', 0);

SET @lesson_db_intro = UUID();
SET @lesson_db_sql = UUID();

INSERT INTO course_lesson (id, chapter_id, course_id, title, slug, content, type, duration_minutes, idx, is_preview) VALUES
  (@lesson_db_intro, @chapter_db_1, @course_db, 'Apa itu Basis Data?', 'apa-itu-basis-data',
   'Basis data adalah kumpulan data yang terorganisir. MariaDB adalah sistem manajemen basis data relasional open source yang kompatibel dengan MySQL.',
   'text', 15, 0, TRUE),
  (@lesson_db_sql, @chapter_db_1, @course_db, 'Perintah SQL Dasar', 'perintah-sql-dasar',
   'Belajar perintah SQL dasar: CREATE TABLE, INSERT, SELECT, UPDATE, dan DELETE, beserta klausa WHERE dan ORDER BY.',
   'text', 25, 1, FALSE);

-- ---------------------------------------------------------------------------
-- Quiz: Kuis HTML Dasar (course 1, passing score 70, 3 questions)
-- ---------------------------------------------------------------------------
SET @quiz_html = UUID();
INSERT INTO lms_quiz (id, course_id, lesson_id, title, description, passing_score, time_limit_minutes, total_marks) VALUES
  (@quiz_html, @course_web, @lesson_html, 'Kuis HTML Dasar',
   'Uji pemahaman dasar HTML: tag, struktur dokumen, dan elemen umum.', 70, 15, 3);

-- Question 1: single choice (4 options)
SET @q1 = UUID();
INSERT INTO lms_question (id, quiz_id, question_text, question_type, marks, idx) VALUES
  (@q1, @quiz_html, 'Apa kepanjangan dari HTML?', 'single', 1, 0);

SET @q1_o1 = UUID();
SET @q1_o2 = UUID();
SET @q1_o3 = UUID();
SET @q1_o4 = UUID();
INSERT INTO lms_option (id, question_id, option_text, is_correct, idx) VALUES
  (@q1_o1, @q1, 'HyperText Markup Language', TRUE, 0),
  (@q1_o2, @q1, 'HighText Machine Language', FALSE, 1),
  (@q1_o3, @q1, 'Hyperlink and Text Markup Language', FALSE, 2),
  (@q1_o4, @q1, 'Home Tool Markup Language', FALSE, 3);

-- Question 2: single choice (4 options)
SET @q2 = UUID();
INSERT INTO lms_question (id, quiz_id, question_text, question_type, marks, idx) VALUES
  (@q2, @quiz_html, 'Tag HTML apa yang digunakan untuk membuat judul terbesar pada halaman?', 'single', 1, 1);

SET @q2_o1 = UUID();
SET @q2_o2 = UUID();
SET @q2_o3 = UUID();
SET @q2_o4 = UUID();
INSERT INTO lms_option (id, question_id, option_text, is_correct, idx) VALUES
  (@q2_o1, @q2, '<h1>', TRUE, 0),
  (@q2_o2, @q2, '<h6>', FALSE, 1),
  (@q2_o3, @q2, '<heading>', FALSE, 2),
  (@q2_o4, @q2, '<head>', FALSE, 3);

-- Question 3: true/false (2 options: Benar / Salah)
SET @q3 = UUID();
INSERT INTO lms_question (id, quiz_id, question_text, question_type, marks, idx) VALUES
  (@q3, @quiz_html, 'Elemen <p> digunakan untuk membuat paragraf.', 'true_false', 1, 2);

SET @q3_o1 = UUID();
SET @q3_o2 = UUID();
INSERT INTO lms_option (id, question_id, option_text, is_correct, idx) VALUES
  (@q3_o1, @q3, 'Benar', TRUE, 0),
  (@q3_o2, @q3, 'Salah', FALSE, 1);

-- ---------------------------------------------------------------------------
-- Assignment: Tugas: Buat Halaman Profil (course 1)
-- ---------------------------------------------------------------------------
SET @assignment_profil = UUID();
INSERT INTO lms_assignment (id, course_id, lesson_id, title, description, due_date, total_marks) VALUES
  (@assignment_profil, @course_web, @lesson_struktur, 'Tugas: Buat Halaman Profil',
   'Buat sebuah halaman profil pribadi menggunakan HTML dan CSS: foto, nama, biodata singkat, dan daftar hobi. Kumpulkan tautan atau berkas halaman Anda.',
   '2027-01-15 23:59:00', 100);

-- ---------------------------------------------------------------------------
-- Batch: Batch 1 — Web 2026 (course 1) + Ani enrolled
-- ---------------------------------------------------------------------------
SET @batch_web_1 = UUID();
INSERT INTO lms_batch (id, course_id, title, start_date, end_date, seats, status) VALUES
  (@batch_web_1, @course_web, 'Batch 1 — Web 2026', '2026-12-15', '2027-02-15', 30, 'upcoming');

INSERT INTO lms_batch_enrollment (id, batch_id, user_id, status) VALUES
  (UUID(), @batch_web_1, @user_student1, 'enrolled');

-- ---------------------------------------------------------------------------
-- Enrollment: Ani enrolled in course 1
-- ---------------------------------------------------------------------------
INSERT INTO lms_enrollment (id, user_id, course_id, batch_id, status) VALUES
  (UUID(), @user_student1, @course_web, @batch_web_1, 'enrolled');

-- ---------------------------------------------------------------------------
-- Live classes: Batch 1 — Web 2026 (course 1, taught by Budi)
-- ---------------------------------------------------------------------------
INSERT INTO lms_live_class (id, course_id, batch_id, title, description, start_time, duration_minutes, meeting_url, instructor_id) VALUES
  (UUID(), @course_web, @batch_web_1, 'Sesi Live: Dasar HTML & CSS',
   'Sesi tanya jawab dan latihan langsung seputar HTML dan CSS.',
   '2027-01-10 10:00:00', 60, 'https://meet.example.com/web-2026-sesi-1', @user_instructor),
  (UUID(), @course_web, @batch_web_1, 'Sesi Live: Pengenalan Web',
   'Sesi pembuka batch: perkenalan dan gambaran kursus.',
   '2026-12-05 10:00:00', 60, 'https://meet.example.com/web-2026-sesi-0', @user_instructor);

-- ---------------------------------------------------------------------------
-- Lesson discussions: lesson 1 "Pengenalan HTML" (course 1)
-- ---------------------------------------------------------------------------
INSERT INTO lms_discussion (id, lesson_id, user_id, parent_id, content) VALUES
  (UUID(), @lesson_html, @user_student1, NULL,
   'Halo, apakah tag <header> wajib dipakai di setiap halaman?'),
  (UUID(), @lesson_html, @user_instructor, NULL,
   'Tidak wajib — <header> dipakai untuk bagian pengantar halaman atau section. Silakan tanya lagi kalau ada yang belum jelas.');

-- ---------------------------------------------------------------------------
-- School foundation (SMP, Kurikulum Merdeka): tahun ajaran, semester, rombel,
-- mata pelajaran, siswa per kelas, dan tautan orang tua
-- ---------------------------------------------------------------------------
SET @year_2627 = UUID();
SET @semester_ganjil = UUID();
SET @class_7a = UUID();
SET @class_8a = UUID();
SET @class_9a = UUID();

INSERT INTO school_academic_year (id, name, start_date, end_date, is_active) VALUES
  (@year_2627, '2026/2027', '2026-07-01', '2027-06-30', 1);

INSERT INTO school_semester (id, academic_year_id, name, start_date, end_date, is_active) VALUES
  (@semester_ganjil, @year_2627, 'Ganjil', '2026-07-01', '2026-12-31', 1);

INSERT INTO school_class (id, academic_year_id, grade, name, homeroom_teacher_id, capacity) VALUES
  (@class_7a, @year_2627, 7, '7A', @user_instructor, 32),
  (@class_8a, @year_2627, 8, '8A', NULL, 32),
  (@class_9a, @year_2627, 9, '9A', NULL, 32);

SET @subj_mtk = UUID();
SET @subj_ipa = UUID();
SET @subj_ips = UUID();
SET @subj_bin = UUID();
SET @subj_big = UUID();
SET @subj_ppkn = UUID();
SET @subj_pai = UUID();
SET @subj_pjok = UUID();
SET @subj_sbk = UUID();
SET @subj_inf = UUID();
SET @subj_prk = UUID();

INSERT INTO school_subject (id, code, name, grade, course_id) VALUES
  (@subj_mtk, 'MTK', 'Matematika', NULL, NULL),
  (@subj_ipa, 'IPA', 'Ilmu Pengetahuan Alam', NULL, NULL),
  (@subj_ips, 'IPS', 'Ilmu Pengetahuan Sosial', NULL, NULL),
  (@subj_bin, 'BIN', 'Bahasa Indonesia', NULL, NULL),
  (@subj_big, 'BIG', 'Bahasa Inggris', NULL, NULL),
  (@subj_ppkn, 'PPKN', 'Pendidikan Pancasila', NULL, NULL),
  (@subj_pai, 'PAI', 'Pendidikan Agama Islam', NULL, NULL),
  (@subj_pjok, 'PJOK', 'Pendidikan Jasmani Olahraga dan Kesehatan', NULL, NULL),
  (@subj_sbk, 'SBK', 'Seni Budaya', NULL, NULL),
  (@subj_inf, 'INF', 'Informatika', NULL, @course_web),
  (@subj_prk, 'PRK', 'Prakarya', NULL, NULL);

INSERT INTO school_class_student (id, class_id, student_id) VALUES
  (UUID(), @class_7a, @user_student1),
  (UUID(), @class_7a, @user_student2);

INSERT INTO school_class_subject (id, class_id, subject_id, teacher_id) VALUES
  (UUID(), @class_7a, @subj_mtk, @user_instructor),
  (UUID(), @class_7a, @subj_ipa, @user_instructor),
  (UUID(), @class_7a, @subj_bin, @user_instructor),
  (UUID(), @class_7a, @subj_inf, @user_instructor);

INSERT INTO school_parent_student (id, parent_id, student_id, relationship) VALUES
  (UUID(), @user_parent, @user_student1, 'Orang Tua');

-- ---------------------------------------------------------------------------
-- Profil Lulusan (Permendikdasmen No. 10/2025 Pasal 4; Permendikdasmen
-- No. 13/2025): 8 dimensi, menggantikan P5. Penilaian: MB, SB, BSH, SAB.
-- ---------------------------------------------------------------------------
INSERT INTO school_graduate_profile_dimension (id, code, name, description, idx) VALUES
  (UUID(), 'IMAN', 'Keimanan dan ketakwaan kepada Tuhan Yang Maha Esa', 'Keyakinan teguh akan keberadaan Tuhan Yang Maha Esa dan menghayati serta mengamalkan nilai-nilai spiritual dalam kehidupan sehari-hari.', 1),
  (UUID(), 'WARGA', 'Kewargaan', 'Rasa cinta tanah air, menghargai keberagaman budaya, menaati aturan dan norma sosial, kepedulian dan tanggung jawab sosial, serta berkomitmen menyelesaikan masalah nyata terkait keberlanjutan, lingkungan, dan harmoni antar bangsa.', 2),
  (UUID(), 'NALAR', 'Penalaran kritis', 'Berpikir secara logis, analitis, dan reflektif dalam memahami, mengevaluasi, serta memproses informasi untuk menyelesaikan masalah.', 3),
  (UUID(), 'KREATIF', 'Kreativitas', 'Berpikir secara inovatif, fleksibel, dan orisinal dalam mengolah ide atau informasi untuk menciptakan solusi yang unik dan bermanfaat.', 4),
  (UUID(), 'KOLABORASI', 'Kolaborasi', 'Bekerja sama secara efektif dengan orang lain secara gotong royong untuk mencapai tujuan bersama melalui pembagian peran dan tanggung jawab.', 5),
  (UUID(), 'MANDIRI', 'Kemandirian', 'Bertanggung jawab atas proses dan hasil belajarnya sendiri, berinisiatif, mengatasi hambatan, dan menyelesaikan tugas tanpa bergantung pada orang lain.', 6),
  (UUID(), 'SEHAT', 'Kesehatan', 'Fisik yang prima, bugar, dan sehat, serta menjaga keseimbangan kesehatan mental dan fisik untuk mewujudkan kesejahteraan lahir dan batin.', 7),
  (UUID(), 'KOMUNIKASI', 'Komunikasi', 'Kemampuan komunikasi intrapribadi untuk refleksi dan antarpribadi untuk menyampaikan ide, gagasan, dan informasi baik lisan maupun tulisan serta berinteraksi secara efektif dalam berbagai situasi.', 8);

-- ---------------------------------------------------------------------------
-- Absensi harian (contoh): kelas 7A, mapel Matematika, 8–9 Desember 2026.
-- Ani hadir dua hari; Citra hadir 8 Des, sakit 9 Des. Dicatat Budi.
-- ON DUPLICATE KEY UPDATE supaya seed aman dijalankan ulang.
-- ---------------------------------------------------------------------------
INSERT INTO school_attendance (id, class_id, subject_id, date, student_id, status, note, recorded_by) VALUES
  (UUID(), @class_7a, @subj_mtk, '2026-12-08', @user_student1, 'H', NULL, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, '2026-12-08', @user_student2, 'H', NULL, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, '2026-12-09', @user_student1, 'H', NULL, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, '2026-12-09', @user_student2, 'S', 'Demam', @user_instructor)
ON DUPLICATE KEY UPDATE status = VALUES(status), note = VALUES(note), recorded_by = VALUES(recorded_by);

-- ---------------------------------------------------------------------------
-- Penilaian (contoh): kelas 7A, semester Ganjil. MTK — Ani 85/90/88/92,
-- Citra 70/65/72/68. IPA — Ani 90/85, Citra 75/70. Dicatat Budi.
-- ON DUPLICATE KEY UPDATE supaya seed aman dijalankan ulang.
-- ---------------------------------------------------------------------------
INSERT INTO school_grade (id, class_id, subject_id, semester_id, student_id, category, title, score, max_score, recorded_by) VALUES
  (UUID(), @class_7a, @subj_mtk, @semester_ganjil, @user_student1, 'tugas', 'Tugas 1', 85, 100, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, @semester_ganjil, @user_student1, 'kuis', 'Kuis 1', 90, 100, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, @semester_ganjil, @user_student1, 'uts', 'UTS', 88, 100, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, @semester_ganjil, @user_student1, 'uas', 'UAS', 92, 100, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, @semester_ganjil, @user_student2, 'tugas', 'Tugas 1', 70, 100, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, @semester_ganjil, @user_student2, 'kuis', 'Kuis 1', 65, 100, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, @semester_ganjil, @user_student2, 'uts', 'UTS', 72, 100, @user_instructor),
  (UUID(), @class_7a, @subj_mtk, @semester_ganjil, @user_student2, 'uas', 'UAS', 68, 100, @user_instructor),
  (UUID(), @class_7a, @subj_ipa, @semester_ganjil, @user_student1, 'tugas', 'Tugas 1', 90, 100, @user_instructor),
  (UUID(), @class_7a, @subj_ipa, @semester_ganjil, @user_student1, 'uts', 'UTS', 85, 100, @user_instructor),
  (UUID(), @class_7a, @subj_ipa, @semester_ganjil, @user_student2, 'tugas', 'Tugas 1', 75, 100, @user_instructor),
  (UUID(), @class_7a, @subj_ipa, @semester_ganjil, @user_student2, 'uts', 'UTS', 70, 100, @user_instructor)
ON DUPLICATE KEY UPDATE score = VALUES(score), max_score = VALUES(max_score), recorded_by = VALUES(recorded_by);

-- ---------------------------------------------------------------------------
-- Pengumuman (contoh): satu untuk seluruh sekolah (disematkan, oleh admin),
-- satu khusus kelas 7A (oleh Budi, wali kelas 7A). ID tetap supaya seed aman
-- dijalankan ulang (ON DUPLICATE KEY UPDATE).
-- ---------------------------------------------------------------------------
INSERT INTO school_announcement (id, title, body, scope, class_id, author_id, is_pinned) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'Selamat Datang di Semester Ganjil 2026/2027', 'Selamat datang di semester Ganjil tahun ajaran 2026/2027. Kegiatan belajar mengajar dimulai Senin, 14 Juli 2026. Mohon orang tua memastikan putra-putrinya hadir tepat waktu dan membawa perlengkapan belajar lengkap.', 'school', NULL, @user_admin, 1),
  ('a0000000-0000-0000-0000-000000000002', 'Pertemuan Orang Tua Kelas 7A', 'Bapak/Ibu orang tua/wali siswa kelas 7A diundang ke pertemuan orang tua pada Sabtu, 20 Desember 2026 pukul 09.00 WIB di ruang kelas 7A. Agenda: pembagian rapor tengah semester dan diskusi perkembangan belajar putra-putri Bapak/Ibu.', 'class', @class_7a, @user_instructor, 0)
ON DUPLICATE KEY UPDATE title = VALUES(title), body = VALUES(body), scope = VALUES(scope), class_id = VALUES(class_id), author_id = VALUES(author_id), is_pinned = VALUES(is_pinned);
