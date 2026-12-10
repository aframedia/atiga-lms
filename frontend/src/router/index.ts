import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import Home from '../pages/Home.vue'
import Courses from '../pages/Courses.vue'
import CourseDetail from '../pages/CourseDetail.vue'
import Lesson from '../pages/Lesson.vue'
import QuizPage from '../pages/QuizPage.vue'
import Login from '../pages/Login.vue'
import Register from '../pages/Register.vue'
import Profile from '../pages/Profile.vue'
import Batches from '../pages/Batches.vue'
import Dashboard from '../pages/Dashboard.vue'
import Programs from '../pages/Programs.vue'
import Assignments from '../pages/Assignments.vue'
import Quizzes from '../pages/Quizzes.vue'
import Statistics from '../pages/Statistics.vue'
import Setup from '../pages/Setup.vue'
import InstructorCourses from '../pages/InstructorCourses.vue'
import CourseBuilder from '../pages/CourseBuilder.vue'
import LiveClasses from '../pages/LiveClasses.vue'
import BatchDetail from '../pages/BatchDetail.vue'
import VerifyCertificate from '../pages/VerifyCertificate.vue'
import GraduateProfile from '../pages/GraduateProfile.vue'
import SchoolDashboard from '../pages/SchoolDashboard.vue'
import SchoolClasses from '../pages/SchoolClasses.vue'
import SchoolClassDetail from '../pages/SchoolClassDetail.vue'
import SchoolSubjects from '../pages/SchoolSubjects.vue'
import Attendance from '../pages/Attendance.vue'
import Grades from '../pages/Grades.vue'
import Rapor from '../pages/Rapor.vue'
import Announcements from '../pages/Announcements.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'Home', component: Home },
    { path: '/courses', name: 'Courses', component: Courses },
    { path: '/courses/:slug', name: 'CourseDetail', component: CourseDetail },
    { path: '/verify/:certificateId', name: 'VerifyCertificate', component: VerifyCertificate },
    { path: '/courses/:slug/lessons/:lessonId', name: 'Lesson', component: Lesson, meta: { requiresAuth: true } },
    { path: '/quizzes/:id', name: 'QuizPage', component: QuizPage },
    { path: '/login', name: 'Login', component: Login },
    { path: '/register', name: 'Register', component: Register },
    { path: '/profile', name: 'Profile', component: Profile, meta: { requiresAuth: true } },
    { path: '/batches', name: 'Batches', component: Batches },
    { path: '/batches/:id', name: 'BatchDetail', component: BatchDetail, meta: { requiresAuth: true } },
    { path: '/live-classes', name: 'LiveClasses', component: LiveClasses },
    { path: '/programs', name: 'Programs', component: Programs },
    { path: '/assignments', name: 'Assignments', component: Assignments, meta: { requiresAuth: true } },
    { path: '/quizzes', name: 'Quizzes', component: Quizzes, meta: { requiresAuth: true } },
    { path: '/statistics', name: 'Statistics', component: Statistics, meta: { requiresAuth: true } },
    { path: '/setup', name: 'Setup', component: Setup },
    { path: '/dashboard', name: 'Dashboard', component: Dashboard, meta: { requiresAuth: true } },
    { path: '/instructor/courses', name: 'InstructorCourses', component: InstructorCourses, meta: { requiresAuth: true, requiresInstructor: true } },
    { path: '/instructor/courses/new', name: 'CourseBuilderNew', component: CourseBuilder, meta: { requiresAuth: true, requiresInstructor: true } },
    { path: '/instructor/courses/:id/edit', name: 'CourseBuilderEdit', component: CourseBuilder, meta: { requiresAuth: true, requiresInstructor: true } },
    { path: '/school', name: 'SchoolDashboard', component: SchoolDashboard, meta: { requiresAuth: true, requiresSchool: true } },
    { path: '/school/classes', name: 'SchoolClasses', component: SchoolClasses, meta: { requiresAuth: true, requiresSchool: true } },
    { path: '/school/classes/:id', name: 'SchoolClassDetail', component: SchoolClassDetail, meta: { requiresAuth: true } },
    { path: '/school/subjects', name: 'SchoolSubjects', component: SchoolSubjects, meta: { requiresAuth: true, requiresSchool: true } },
    { path: '/school/graduate-profile', name: 'GraduateProfile', component: GraduateProfile, meta: { requiresAuth: true } },
    { path: '/school/attendance', name: 'Attendance', component: Attendance, meta: { requiresAuth: true, requiresSchool: true } },
    { path: '/school/grades', name: 'Grades', component: Grades, meta: { requiresAuth: true, requiresSchool: true } },
    { path: '/school/rapor', name: 'MyRapor', component: Rapor, meta: { requiresAuth: true } },
    { path: '/school/announcements', name: 'Announcements', component: Announcements, meta: { requiresAuth: true } },
    { path: '/school/students/:id/rapor', name: 'StudentRapor', component: Rapor, meta: { requiresAuth: true } },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresInstructor) {
    if (auth.isLoggedIn && !auth.user) await auth.fetchMe()
    if (!auth.isInstructor) {
      return { path: '/dashboard' }
    }
  }
  if (to.meta.requiresSchool) {
    if (auth.isLoggedIn && !auth.user) await auth.fetchMe()
    if (!auth.isInstructor) {
      return { path: '/dashboard' }
    }
  }
  return true
})

export default router
