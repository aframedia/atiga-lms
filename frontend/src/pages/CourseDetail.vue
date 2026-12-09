<template>
  <div class="container section">
    <p v-if="loading" class="muted">Loading course…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="course">
      <div class="detail-head">
        <div>
          <h1>{{ course.title }}</h1>
          <p class="muted">{{ course.short_introduction || '' }}</p>
          <p><strong>Instructor:</strong> {{ instructorName }} &nbsp;·&nbsp; <strong>Price:</strong> {{ priceLabel }}</p>
        </div>
        <div class="detail-actions">
          <button v-if="!enrolled" class="btn btn-primary" :disabled="enrolling" @click="onEnroll">
            {{ enrolling ? 'Enrolling…' : 'Enroll now' }}
          </button>
          <span v-else class="badge badge-success">Enrolled</span>
        </div>
      </div>
      <p v-if="enrollMessage" class="success">{{ enrollMessage }}</p>
      <p v-if="enrollError" class="error">{{ enrollError }}</p>
      <ProgressBar v-if="enrolled" :percent="progressPercent" />
      <p>{{ course.description || '' }}</p>
      <h2>Course outline</h2>
      <CourseOutline :chapters="course.chapters || []" :course-slug="course.slug" :completed-ids="completedIds" />

      <h2>Reviews</h2>
      <div v-if="reviews.length">
        <div v-for="r in reviews" :key="r.id" class="review">
          <strong>{{ r.user_name || 'Student' }}</strong>
          <span v-if="r.rating"> — {{ r.rating }}/5</span>
          <p>{{ r.review || r.comment || r.content || '' }}</p>
        </div>
      </div>
      <p v-else class="muted">No reviews yet.</p>

      <form v-if="enrolled" class="form review-form" @submit.prevent="submitReview">
        <h3>Write a review</h3>
        <label>Rating
          <select v-model.number="reviewRating" class="input">
            <option :value="5">5</option><option :value="4">4</option><option :value="3">3</option><option :value="2">2</option><option :value="1">1</option>
          </select>
        </label>
        <label>Comment
          <textarea v-model="reviewComment" class="input" rows="3" required></textarea>
        </label>
        <p v-if="reviewError" class="error">{{ reviewError }}</p>
        <button class="btn btn-primary" type="submit">Submit review</button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CourseOutline from '../components/CourseOutline.vue'
import ProgressBar from '../components/ProgressBar.vue'
import { useCourseStore } from '../stores/course'
import { useAuthStore } from '../stores/auth'
import { api, type Course, type Review } from '../api/client'

const route = useRoute()
const router = useRouter()
const store = useCourseStore()
const auth = useAuthStore()
const course = ref<Course | null>(null)
const loading = ref(false)
const error = ref('')
const reviews = ref<Review[]>([])
const enrolling = ref(false)
const enrollMessage = ref('')
const enrollError = ref('')
const progressPercent = ref(0)
const completedIds = ref<Array<number | string>>([])
const reviewRating = ref(5)
const reviewComment = ref('')
const reviewError = ref('')

const enrolled = computed(() => !!(course.value?.enrolled || course.value?.is_enrolled))
const instructorName = computed(() => {
  const c = course.value
  if (!c) return ''
  const i = c.instructor
  return c.instructor_name || (typeof i === 'object' && i ? i.name : typeof i === 'string' ? i : 'Instructor')
})
const priceLabel = computed(() => {
  const p = course.value?.price
  if (p === null || p === undefined || Number(p) === 0) return 'Gratis'
  return `Rp ${Number(p).toLocaleString('id-ID')}`
})

async function load() {
  const slug = String(route.params.slug || '')
  loading.value = true
  error.value = ''
  try {
    course.value = await store.fetchCourse(slug)
    // backend returns { avg_rating, count, reviews } for reviews
    try {
      const data = await api.get<{ reviews?: Review[] } | Review[]>(`/api/courses/${course.value.id}/reviews`, false)
      reviews.value = Array.isArray(data) ? data : (data.reviews ?? [])
    } catch {
      reviews.value = []
    }
    // backend course detail has no enrolled flag; check my enrollments
    if (auth.isLoggedIn) {
      try {
        const mine = await api.get<Array<{ course_id?: number | string }>>('/api/me/enrollments')
        if (mine.some((e) => String(e.course_id) === String(course.value?.id))) {
          if (course.value) {
            course.value.enrolled = true
            course.value.is_enrolled = true
          }
        }
      } catch {
        /* not enrolled or endpoint unavailable */
      }
    }
    if (enrolled.value) {
      try {
        progressPercent.value = await store.fetchProgress(course.value.id)
        completedIds.value = store.completedLessonIds
      } catch {
        progressPercent.value = 0
      }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load course'
  } finally {
    loading.value = false
  }
}

async function onEnroll() {
  if (!auth.isLoggedIn) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  if (!course.value) return
  enrolling.value = true
  enrollError.value = ''
  try {
    await store.enroll(course.value.id)
    enrollMessage.value = 'Enrolled successfully.'
    progressPercent.value = await store.fetchProgress(course.value.id).catch(() => 0)
    completedIds.value = store.completedLessonIds
  } catch (e) {
    enrollError.value = e instanceof Error ? e.message : 'Enrollment failed'
  } finally {
    enrolling.value = false
  }
}

async function submitReview() {
  if (!course.value) return
  reviewError.value = ''
  try {
    await api.post(`/api/courses/${course.value.id}/reviews`, { rating: reviewRating.value, review: reviewComment.value })
    reviewComment.value = ''
    const data = await api.get<{ reviews?: Review[] } | Review[]>(`/api/courses/${course.value.id}/reviews`, false).catch(() => null)
    if (data) reviews.value = Array.isArray(data) ? data : (data.reviews ?? reviews.value)
  } catch (e) {
    reviewError.value = e instanceof Error ? e.message : 'Failed to submit review'
  }
}

onMounted(load)
watch(() => route.params.slug, load)
</script>
