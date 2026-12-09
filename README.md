# LMS

A learning management system: courses with chapters and lessons, batches,
quizzes, assignments, certificates, programs, and live classes. Built as a
monorepo with a Bun + Hono API backend and a Vue 3 + Vite frontend, backed by
MariaDB/MySQL running natively on the host.

The structure is adapted conceptually from Frappe LMS
(Course → Chapter → Lesson, Batch, Quiz, Assignment, Certificate, Program),
not copied.

## Stack

| Layer | Tech |
| --- | --- |
| Runtime / backend | Bun, Hono |
| Frontend | Vue 3 + Vite |
| Database | MariaDB / MySQL (native install) |
| Auth | JWT |

## Structure

```
lms/
├── db/
│   ├── migrations/
│   │   └── 001_init.sql      # Full schema (users, courses, chapters, lessons,
│   │                         # enrollments, quizzes, assignments, batches,
│   │                         # certificates, reviews, programs, live classes)
│   └── seed.sql              # Demo categories, users, courses, quiz, assignment, batch
├── scripts/
│   └── setup.sh              # Create DB + migrate + seed (native mysql client)
├── backend/                  # Hono API (owned by another agent)
├── frontend/                 # Vue 3 app (owned by another agent)
├── .env.example
├── .gitignore
└── README.md
```

## Prerequisites

- [Bun](https://bun.sh) (`bun --version`)
- MariaDB/MySQL server + client, installed natively
- `mysql` client on your `PATH`

## Setup

### 1. Install MariaDB natively

Ubuntu/Debian:

```bash
sudo apt update && sudo apt install mariadb-server mariadb-client
sudo mariadb-secure-installation
sudo mysql -e "CREATE DATABASE lms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

macOS:

```bash
brew install mariadb && brew services start mariadb
mysql -u root -e "CREATE DATABASE lms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

### 2. Install dependencies

```bash
bun install   # in backend/
bun install   # in frontend/
```

### 3. Configure environment

```bash
cp .env.example .env
```

Edit `.env` — at minimum set your real `DB_PASSWORD` and a long random
`JWT_SECRET`. Defaults assume MariaDB on `localhost:3306`, database `lms`,
user `root`.

### 4. Migrate and seed (from `backend/`)

```bash
cd backend
bun run db:migrate   # applies db/migrations/001_init.sql
bun run db:seed      # loads db/seed.sql
```

Or run everything (create DB + migrate + seed) in one go:

```bash
./scripts/setup.sh
```

The script uses the native `mysql` client (`mysql -u root -p ...`); set
`MYSQL_PWD` to skip the password prompt, or `MYSQL_FLAGS` for extra flags
(e.g. `MYSQL_FLAGS="-h 127.0.0.1"`).

### 5. Run (two terminals)

```bash
cd backend && bun run dev      # API on http://localhost:3000
cd frontend && bun run dev     # app on http://localhost:5173
```

- Backend API: http://localhost:3000
- Frontend: http://localhost:5173

### 6. Log in with a seed account

All seed accounts use the password `password123`:

| Email | Name | Role |
| --- | --- | --- |
| admin@lms.local | Admin LMS | admin |
| instructor@lms.local | Budi Pengajar | instructor |
| student1@lms.local | Ani Pelajar | student |
| student2@lms.local | Citra Pelajar | student |

Seed content: two published courses — *Pengenalan Pemrograman Web*
(2 chapters, 5 lessons) and *Dasar Basis Data MariaDB* (1 chapter, 2 lessons)
— plus a quiz (*Kuis HTML Dasar*, 3 questions), an assignment
(*Tugas: Buat Halaman Profil*), and *Batch 1 — Web 2026* with Ani enrolled.

## API endpoints (summary)

The backend exposes a REST API under `/api` (see `backend/` for the full
route list). The main resources:

- `GET /health` — liveness check; works without a database connection
- Auth: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- Courses: `GET /api/courses`, `GET /api/courses/:slug`, `POST /api/courses` (instructor/admin)
- Chapters & lessons: nested under courses, e.g. `GET /api/courses/:id/chapters`, `GET /api/lessons/:id`
- Enrollments: `POST /api/courses/:id/enroll`, `GET /api/my-courses`
- Progress: `POST /api/lessons/:id/complete`
- Quizzes: `GET /api/quizzes/:id`, `POST /api/quizzes/:id/submit`
- Assignments: `GET /api/assignments/:id`, `POST /api/assignments/:id/submit`
- Batches: `GET /api/batches`, `POST /api/batches/:id/enroll`
- Certificates, reviews, programs, live classes: `GET /api/...` per resource

## Notes

- `/health` works without a database; if the database is unreachable, API
  routes that need it return a clear error instead of hanging.
- Database errors are reported with a clear message (check `DB_HOST`,
  `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` in `.env`).
- The seed uses fixed bcrypt hashes for `password123`; change all seed
  passwords before any real deployment.
- `bun.lockb` is tracked in git (it is not in `.gitignore`).
