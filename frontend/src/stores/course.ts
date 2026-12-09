import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api, type Course } from '../api/client'

export const useCourseStore = defineStore('course', () => {
  const courses = ref<Course[]>([])
  const currentCourse = ref<Course | null>(null)
  const loading = ref(false)
  const progress = ref<Record<string, number>>({})
  const completedLessonIds = ref<Array<number | string>>([])

  async function fetchCourses(params?: Record<string, string | number>) {
    loading.value = true
    try {
      const qs = params ? `?${new URLSearchParams(Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)]))).toString()}` : ''
      const data = await api.get<Course[] | { courses: Course[] }>(`/api/courses${qs}`, false)
      courses.value = Array.isArray(data) ? data : ((data as { courses?: Course[] }).courses ?? [])
      return courses.value
    } finally {
      loading.value = false
    }
  }

  async function fetchCourse(slug: string) {
    loading.value = true
    try {
      const data = await api.get<Course>(`/api/courses/${slug}`, false)
      currentCourse.value = data
      return data
    } finally {
      loading.value = false
    }
  }

  async function enroll(courseId: number | string) {
    const res = await api.post<{ enrolled?: boolean; message?: string }>(`/api/courses/${courseId}/enroll`, {})
    if (currentCourse.value) {
      currentCourse.value.enrolled = true
      currentCourse.value.is_enrolled = true
    }
    return res
  }

  async function fetchProgress(courseId: number | string) {
    const data = await api.get<{ percent?: number; progress?: number; completed_lesson_ids?: Array<number | string>; completed?: Array<number | string> }>(`/api/courses/${courseId}/progress`)
    const pct = data.percent ?? data.progress ?? 0
    progress.value[String(courseId)] = pct
    completedLessonIds.value = data.completed_lesson_ids ?? data.completed ?? []
    return pct
  }

  return { courses, currentCourse, loading, progress, completedLessonIds, fetchCourses, fetchCourse, enroll, fetchProgress }
})
