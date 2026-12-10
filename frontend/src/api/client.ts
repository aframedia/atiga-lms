const API = import.meta.env.VITE_API_URL || ''

export interface User {
  id: number | string
  name: string
  email: string
  role?: string
}

export interface Lesson {
  id: number | string
  chapter_id?: number | string
  course_id?: number | string
  title: string
  slug?: string
  content?: string | null
  type?: 'video' | 'text' | 'quiz' | 'assignment' | string
  video_url?: string | null
  duration_minutes?: number | null
  duration?: number | null
  idx?: number
  order?: number
  is_preview?: boolean | number
  is_completed?: boolean
  completed?: boolean
}

export interface Chapter {
  id: number | string
  course_id?: number | string
  title: string
  description?: string | null
  idx?: number
  order?: number
  lessons?: Lesson[]
}

export interface Course {
  id: number | string
  slug: string
  title: string
  short_introduction?: string
  description?: string
  image?: string | null
  image_url?: string | null
  video_link?: string | null
  featured?: boolean | number
  status?: string
  instructor_id?: number | string
  instructor_name?: string
  instructor?: User | string | null
  category_id?: number | string
  category_name?: string
  category?: { id?: number | string; name?: string } | string | null
  chapters?: Chapter[]
  chapter_count?: number
  lesson_count?: number
  enrolled?: boolean
  is_enrolled?: boolean
}

export interface QuizOption {
  id: number | string
  question_id?: number | string
  option_text: string
  idx?: number
}

export interface QuizQuestion {
  id: number | string
  quiz_id?: number | string
  question_text: string
  question?: string
  question_type?: 'single' | 'multiple' | 'true_false' | string
  marks?: number
  idx?: number
  options?: QuizOption[]
  choices?: string[]
}

export interface Quiz {
  id: number | string
  course_id?: number | string
  lesson_id?: number | string | null
  course_title?: string
  course_slug?: string
  title: string
  description?: string
  passing_score?: number
  time_limit_minutes?: number | null
  total_marks?: number
  question_count?: number
  questions?: QuizQuestion[]
}

export interface AiSummary {
  lesson_id: number | string
  summary: string
  key_points: string[]
  model?: string
  generated_at?: string
  cached?: boolean
}

export interface AiQuizOption {
  option_text: string
  is_correct: boolean
}

export interface AiQuizQuestion {
  question_text: string
  question_type: 'single' | 'true_false' | string
  options: AiQuizOption[]
}

export interface AiQuizPreview {
  lesson_id?: number | string
  saved: boolean
  count: number
  questions: AiQuizQuestion[]
  quiz?: Quiz
}

export interface Category {
  id: number | string
  name: string
  slug?: string
}

export interface Batch {
  id: number | string
  name: string
  title?: string
  description?: string
  start_date?: string
  end_date?: string
  seats?: number | null
  status?: string
  enrolled_count?: number
  course_id?: number | string
  course_title?: string
  course_slug?: string
  enrolled?: boolean
}

export interface LiveClass {
  id: number | string
  course_id?: number | string
  batch_id?: number | string | null
  title: string
  description?: string | null
  start_time: string
  duration_minutes?: number | null
  meeting_url?: string | null
  instructor_id?: number | string | null
  course_title?: string
  batch_title?: string
  instructor_name?: string
  status?: 'scheduled' | 'live' | 'ended' | string
}

export interface Review {
  id: number | string
  user_name?: string
  rating?: number
  review?: string
  comment?: string
  content?: string
  created_at?: string
}

export interface Enrollment {
  id: number | string
  course_id?: number | string
  course?: Course | null
  course_title?: string
  course_slug?: string
  slug?: string
  status?: string
  progress?: number
  created_at?: string
}

export interface Certificate {
  id: number | string
  certificate_id?: string
  course_id?: number | string
  course_title?: string
  course_slug?: string
  course?: Course | null
  issued_at?: string
  certificate_url?: string | null
  pdf_url?: string | null
  verify_url?: string | null
  code?: string
}

export interface Program {
  id: number | string
  title: string
  slug: string
  description?: string | null
  status?: string
  course_count?: number
  courses?: Course[]
}

export interface Assignment {
  id: number | string
  course_id?: number | string
  course_title?: string
  lesson_id?: number | string | null
  title: string
  description?: string | null
  due_date?: string | null
  total_marks?: number
}

export interface AssignmentSubmission {
  id: number | string
  assignment_id?: number | string
  user_id?: number | string
  student_name?: string
  student_email?: string
  content?: string | null
  file_url?: string | null
  status?: string
  grade?: number | null
  feedback?: string | null
  submitted_at?: string
}

export interface Discussion {
  id: number | string
  lesson_id?: number | string
  user_id?: number | string
  user_name?: string
  user_role?: string
  parent_id?: number | string | null
  content: string
  created_at?: string
  updated_at?: string
  replies?: Discussion[]
}

export interface Upload {
  id: number | string
  url: string
  original_name: string
  size_bytes?: number
  mime_type?: string | null
  assignment_id?: number | string | null
  lesson_id?: number | string | null
  created_at?: string
}

export interface SchoolYear {
  id: number | string
  name: string
  start_date?: string | null
  end_date?: string | null
  is_active?: boolean | number
  active_semester?: SchoolSemester | null
}

export interface SchoolSemester {
  id: number | string
  academic_year_id?: number | string
  name: 'Ganjil' | 'Genap' | string
  start_date?: string | null
  end_date?: string | null
  is_active?: boolean | number
}

export interface SchoolClassStudent {
  student_id: number | string
  student_name?: string
  student_email?: string
  created_at?: string
}

export interface SchoolClassSubject {
  subject_id: number | string
  subject_code?: string
  subject_name?: string
  subject_grade?: number | null
  kkm?: number | null
  teacher_id?: number | string | null
  teacher_name?: string | null
}

export interface SchoolClass {
  id: number | string
  academic_year_id?: number | string
  academic_year_name?: string
  grade: number
  name: string
  homeroom_teacher_id?: number | string | null
  homeroom_teacher_name?: string | null
  capacity?: number
  student_count?: number
  subject_count?: number
  is_homeroom?: boolean | number
  students?: SchoolClassStudent[]
  subjects?: SchoolClassSubject[]
}

export interface SchoolSubject {
  id: number | string
  code: string
  name: string
  grade?: number | null
  description?: string | null
  course_id?: number | string | null
  course_title?: string | null
  kkm?: number | null
}

export interface Child {
  student_id: number | string
  student_name?: string
  student_email?: string
  relationship?: string
  class_id?: number | string | null
  class_name?: string | null
  grade?: number | null
  academic_year_name?: string | null
}

export interface GraduateProfileLevel {
  code: 'MB' | 'SB' | 'BSH' | 'SAB' | string
  label: string
}

export interface GraduateProfileDimension {
  id: number | string
  code: string
  name: string
  description: string
  idx?: number
  level?: 'MB' | 'SB' | 'BSH' | 'SAB' | null
  level_label?: string | null
  note?: string | null
  assessed_at?: string | null
  assessed_by_name?: string | null
}

export interface GraduateProfileAssessment {
  level: 'MB' | 'SB' | 'BSH' | 'SAB' | string
  note?: string | null
  assessed_at?: string | null
  assessed_by_name?: string | null
}

export interface GraduateProfileMatrixStudent {
  student_id: number | string
  student_name?: string
  student_email?: string
  assessments: Record<string, GraduateProfileAssessment>
}

export interface GraduateProfileMatrix {
  class: { id: number | string; name: string; grade: number }
  semester: SchoolSemester
  dimensions: GraduateProfileDimension[]
  levels: GraduateProfileLevel[]
  students: GraduateProfileMatrixStudent[]
}

export interface GraduateProfileStudent {
  student: { id: number | string; name: string; email: string }
  semester: SchoolSemester
  levels: GraduateProfileLevel[]
  dimensions: GraduateProfileDimension[]
}

export type AttendanceStatus = 'H' | 'S' | 'I' | 'A'

export const ATTENDANCE_STATUSES: Array<{ code: AttendanceStatus; label: string }> = [
  { code: 'H', label: 'Hadir' },
  { code: 'S', label: 'Sakit' },
  { code: 'I', label: 'Izin' },
  { code: 'A', label: 'Alpa' },
]

export interface AttendanceMatrixStudent {
  student_id: number | string
  student_name?: string
  student_email?: string
  status?: AttendanceStatus | null
  note?: string | null
  recorded_by_name?: string | null
}

export interface AttendanceMatrix {
  class: { id: number | string; name: string; grade: number }
  date: string
  subject_id?: number | string | null
  subjects: SchoolClassSubject[]
  students: AttendanceMatrixStudent[]
}

export interface AttendanceRecapStudent {
  student_id: number | string
  student_name?: string
  student_email?: string
  H: number
  S: number
  I: number
  A: number
  total: number
  percent_present: number
}

export interface AttendanceRecap {
  class: { id: number | string; name: string; grade: number }
  semester: SchoolSemester
  subject_id?: number | string | null
  students: AttendanceRecapStudent[]
}

export interface AttendanceRecord {
  date: string
  status: AttendanceStatus
  note?: string | null
  subject_code?: string
  subject_name?: string
  class_name?: string
  class_grade?: number
  recorded_by_name?: string | null
}

export interface AttendanceSummary {
  H: number
  S: number
  I: number
  A: number
  total: number
  percent_present: number
}

export interface AttendanceStudent {
  student: { id: number | string; name: string; email: string }
  semester: SchoolSemester
  summary: AttendanceSummary
  records: AttendanceRecord[]
}

/** Format an ISO/DATETIME string as an Indonesian date, e.g. "1 Juli 2026". */
export function formatDateID(value: string | null | undefined): string {
  if (!value) return ''
  // A 'YYYY-MM-DD' value is a calendar date, not an instant: format its
  // components directly so no timezone can shift the day (a stored 2026-07-01
  // used to display as 30 Juni 2026 once it had passed through UTC).
  const only = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (only) {
    const d = new Date(Number(only[1]), Number(only[2]) - 1, Number(only[3]))
    if (Number.isNaN(d.getTime())) return ''
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(d)
  }
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  // Always render in Asia/Jakarta: the API returns DATETIME values as UTC ISO
  // strings (e.g. a stored 2026-07-01 00:00 becomes 2026-06-30T17:00:00.000Z),
  // and formatting in the viewer's local timezone would shift the day back.
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(d)
}

export type GradeCategory = 'tugas' | 'kuis' | 'uts' | 'uas'

/** Format an ISO/DATETIME string as an Indonesian date + time, e.g. "10 Desember 2026, 09.00". Always Asia/Jakarta. */
export function formatDateTimeID(value: string | null | undefined): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(d)
}

export interface Announcement {
  id: number | string
  title: string
  body: string
  scope: 'school' | 'class'
  class_id?: number | string | null
  class_name?: string | null
  author_id?: number | string | null
  author_name?: string | null
  is_pinned: boolean | number
  created_at?: string
  updated_at?: string
}

export const GRADE_CATEGORIES: Array<{ code: GradeCategory; label: string }> = [
  { code: 'tugas', label: 'Tugas' },
  { code: 'kuis', label: 'Kuis' },
  { code: 'uts', label: 'UTS' },
  { code: 'uas', label: 'UAS' },
]

export const GRADE_WEIGHTS: Record<GradeCategory, number> = {
  tugas: 0.3,
  kuis: 0.2,
  uts: 0.2,
  uas: 0.3,
}

export interface GradeRow {
  id: number | string
  subject_id: number | string
  category: GradeCategory | string
  title: string
  score: number
  max_score: number
  recorded_by?: number | string | null
  recorded_by_name?: string | null
}

export interface GradeMatrixStudent {
  student_id: number | string
  student_name?: string
  student_email?: string
  grades: GradeRow[]
}

export interface GradeMatrix {
  class: { id: number | string; name: string; grade: number }
  semester: SchoolSemester
  subject_id?: number | string | null
  category?: string | null
  subjects: SchoolClassSubject[]
  students: GradeMatrixStudent[]
}

export interface FinalScoreSubject {
  subject_id: number | string
  subject_code?: string
  subject_name?: string
  kkm: number
  final: number | null
  predicate: string | null
  description: string | null
  tuntas: boolean | null
  categories: Record<GradeCategory, number | null>
}

export interface FinalScoresSubjectInfo {
  subject_id: number | string
  subject_code?: string
  subject_name?: string
  kkm: number
  teacher_name?: string | null
}

export interface FinalScoresStudent {
  student_id: number | string
  student_name?: string
  student_email?: string
  subjects: FinalScoreSubject[]
}

export interface FinalScores {
  class: { id: number | string; name: string; grade: number }
  semester: SchoolSemester
  weights: Record<GradeCategory, number>
  subjects: FinalScoresSubjectInfo[]
  students: FinalScoresStudent[]
}

export interface RaporSubject extends FinalScoreSubject {
  teacher_name?: string | null
}

export interface Rapor {
  student: { id: number | string; name: string; email: string }
  class: {
    id: number | string
    name: string
    grade: number
    academic_year_name?: string | null
    homeroom_teacher_name?: string | null
  }
  semester: SchoolSemester & { academic_year_name?: string | null }
  subjects: RaporSubject[]
  attendance: AttendanceSummary
  graduate_profile: GraduateProfileDimension[]
}

export function unwrap<T>(json: unknown): T {
  if (json && typeof json === 'object' && 'data' in (json as Record<string, unknown>)) {
    return (json as Record<string, unknown>).data as T
  }
  return json as T
}

interface RequestOptions {
  method?: string
  body?: unknown
  auth?: boolean
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = opts
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (auth) {
    const token = localStorage.getItem('lms_token')
    if (token) headers['Authorization'] = `Bearer ${token}`
  }
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  let json: unknown = null
  try {
    json = await res.json()
  } catch {
    json = null
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`
    if (json && typeof json === 'object') {
      const rec = json as Record<string, unknown>
      if (typeof rec.message === 'string') msg = rec.message
      else if (typeof rec.error === 'string') msg = rec.error
    }
    throw new Error(msg)
  }
  return unwrap<T>(json)
}

export const api = {
  get: <T>(path: string, auth = true) => request<T>(path, { method: 'GET', auth }),
  post: <T>(path: string, body?: unknown, auth = true) => request<T>(path, { method: 'POST', body, auth }),
  patch: <T>(path: string, body?: unknown, auth = true) => request<T>(path, { method: 'PATCH', body, auth }),
  del: <T>(path: string, auth = true) => request<T>(path, { method: 'DELETE', auth }),
}

/** Upload one file as multipart/form-data. Returns the created upload record
 * (its `url` is the /uploads/<stored_name> path). */
export async function uploadFile(file: File, opts: { assignmentId?: number | string; lessonId?: number | string } = {}): Promise<Upload> {
  const form = new FormData()
  form.append('file', file)
  if (opts.assignmentId !== undefined) form.append('assignment_id', String(opts.assignmentId))
  if (opts.lessonId !== undefined) form.append('lesson_id', String(opts.lessonId))
  const headers: Record<string, string> = {}
  const token = localStorage.getItem('lms_token')
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(`${API}/api/uploads`, { method: 'POST', headers, body: form })
  let json: unknown = null
  try {
    json = await res.json()
  } catch {
    json = null
  }
  if (!res.ok) {
    let msg = `Upload failed (${res.status})`
    if (json && typeof json === 'object') {
      const rec = json as Record<string, unknown>
      if (typeof rec.error === 'string') msg = rec.error
      else if (typeof rec.message === 'string') msg = rec.message
    }
    throw new Error(msg)
  }
  return unwrap<Upload>(json)
}

/** Download a protected /uploads/* file with the auth token and save it
 * under its original filename. */
export async function downloadUpload(url: string, filename: string): Promise<void> {
  const headers: Record<string, string> = {}
  const token = localStorage.getItem('lms_token')
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(`${API}${url}`, { headers })
  if (!res.ok) {
    let msg = `Download failed (${res.status})`
    try {
      const json = (await res.json()) as Record<string, unknown>
      if (typeof json.error === 'string') msg = json.error
    } catch {
      /* keep the status message */
    }
    throw new Error(msg)
  }
  const blob = await res.blob()
  const objectUrl = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = objectUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(objectUrl)
}

export default api
