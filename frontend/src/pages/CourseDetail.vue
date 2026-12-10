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

      <div v-if="!enrolled && isPaidCourse" class="card checkout-box">
        <h2>Checkout</h2>
        <p><strong>Price:</strong> {{ formatIDR(course.price) }}</p>
        <p v-if="pendingPayment" class="muted">
          You have a pending payment <strong>{{ pendingPayment.reference_code }}</strong> —
          {{ formatIDR(pendingPayment.final_amount) }} ({{ pendingPayment.payment_method }}).
          Pay it below to complete your enrollment.
        </p>
        <div v-if="!pendingPayment" class="form">
          <label>Coupon code (optional)
            <span class="row-actions">
              <input v-model="couponCode" class="input" placeholder="e.g. WELCOME10" />
              <button class="btn btn-ghost" type="button" :disabled="validating || !couponCode" @click="validateCoupon">
                {{ validating ? 'Checking…' : 'Validate' }}
              </button>
            </span>
          </label>
          <p v-if="couponResult?.valid" class="success">
            Coupon {{ couponResult.coupon_code }} applied: −{{ formatIDR(couponResult.discount_amount) }}.
            Total: {{ formatIDR(couponResult.final_amount) }}
          </p>
          <p v-else-if="couponMessage" class="error">{{ couponMessage }}</p>
          <label>Payment method
            <select v-model="paymentMethod" class="input">
              <option value="mock_qris">QRIS (mock)</option>
              <option value="mock_card">Card (mock)</option>
              <option value="manual_transfer">Manual transfer</option>
            </select>
          </label>
          <p class="muted">Demo checkout — no real money is charged. The mock payment simulates a successful payment.</p>
        </div>
        <div class="row-actions">
          <button class="btn btn-primary" :disabled="paying" @click="payNow">
            {{ paying ? 'Processing…' : pendingPayment ? `Pay ${formatIDR(pendingPayment.final_amount)}` : `Pay ${formatIDR(checkoutTotal)}` }}
          </button>
        </div>
        <p v-if="checkoutError" class="error">{{ checkoutError }}</p>
      </div>
      <ProgressBar v-if="enrolled" :percent="progressPercent" />
      <div v-if="enrolled" class="card cert-box">
        <h2>Certificate</h2>
        <div v-if="certificate">
          <p class="success">You have earned a certificate for this course.</p>
          <p class="muted">{{ certificate.certificate_id }} · {{ certificate.issued_at || '' }}</p>
          <div class="row-actions">
            <a v-if="certificate.pdf_url" class="btn btn-primary" :href="certificate.pdf_url" target="_blank" rel="noopener">Download PDF</a>
            <RouterLink v-if="certificate.verify_url" class="btn btn-ghost" :to="certificate.verify_url">Verify</RouterLink>
          </div>
        </div>
        <div v-else-if="progressPercent >= 100">
          <p>You have completed 100% of this course — claim your certificate.</p>
          <button class="btn btn-primary" :disabled="certClaiming" @click="claimCertificate">
            {{ certClaiming ? 'Claiming…' : 'Claim certificate' }}
          </button>
          <p v-if="certError" class="error">{{ certError }}</p>
        </div>
        <p v-else class="muted">
          Complete {{ remainingLessons }} more {{ remainingLessons === 1 ? 'lesson' : 'lessons' }} to earn your certificate ({{ progressPercent }}% complete).
        </p>
      </div>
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
import { api, formatIDR, type Certificate, type Course, type Payment, type Review } from '../api/client'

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
const certificate = ref<Certificate | null>(null)
const certClaiming = ref(false)
const certError = ref('')
const totalLessons = computed(() => {
  const chapters = course.value?.chapters || []
  return chapters.reduce((n: number, ch: any) => n + (ch.lessons?.length || 0), 0)
})
const remainingLessons = computed(() => Math.max(0, totalLessons.value - completedIds.value.length))

const enrolled = computed(() => !!(course.value?.enrolled || course.value?.is_enrolled))
const isPaidCourse = computed(() => {
  const c = course.value
  return !!c && Boolean(Number(c.is_paid)) && Number(c.price) > 0
})
const couponCode = ref('')
const couponResult = ref<{ valid: boolean; discount_amount?: number; final_amount?: number; coupon_code?: string } | null>(null)
const couponMessage = ref('')
const validating = ref(false)
const paymentMethod = ref('mock_qris')
const paying = ref(false)
const checkoutError = ref('')
const pendingPayment = ref<Payment | null>(null)
const checkoutTotal = computed(() => {
  if (couponResult.value?.valid && couponResult.value.final_amount !== undefined) return couponResult.value.final_amount
  return Number(course.value?.price || 0)
})
const instructorName = computed(() => {
  const c = course.value
  if (!c) return ''
  const i = c.instructor
  return c.instructor_name || (typeof i === 'object' && i ? i.name : typeof i === 'string' ? i : 'Instructor')
})
const priceLabel = computed(() => {
  const p = course.value?.price
  if (p === null || p === undefined || Number(p) === 0) return 'Gratis'
  return formatIDR(p)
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
      try {
        const certs = await api.get<Certificate[]>('/api/me/certificates')
        certificate.value = certs.find((ct) => String(ct.course_id) === String(course.value?.id)) || null
      } catch {
        certificate.value = null
      }
    } else if (auth.isLoggedIn && isPaidCourse.value) {
      // A pending checkout for this course can be resumed instead of
      // creating a new one.
      try {
        const payments = await api.get<Payment[]>('/api/payments/mine')
        pendingPayment.value = payments.find(
          (p) => String(p.course_id) === String(course.value?.id) && p.status === 'pending',
        ) || null
      } catch {
        pendingPayment.value = null
      }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load course'
  } finally {
    loading.value = false
  }
}

async function validateCoupon() {
  if (!course.value || !couponCode.value.trim()) return
  validating.value = true
  couponMessage.value = ''
  couponResult.value = null
  try {
    const res = await api.post<{ valid: boolean; reason?: string; discount_amount?: number; final_amount?: number; coupon_code?: string }>(
      '/api/coupons/validate',
      { code: couponCode.value.trim(), course_id: course.value.id },
    )
    if (res.valid) {
      couponResult.value = res
    } else {
      couponMessage.value = res.reason || 'Invalid coupon'
    }
  } catch (e) {
    couponMessage.value = e instanceof Error ? e.message : 'Coupon validation failed'
  } finally {
    validating.value = false
  }
}

async function payNow() {
  if (!auth.isLoggedIn) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  if (!course.value) return
  paying.value = true
  checkoutError.value = ''
  try {
    let payment = pendingPayment.value
    if (!payment) {
      payment = await api.post<Payment>(`/api/courses/${course.value.id}/checkout`, {
        coupon_code: couponResult.value?.valid ? couponCode.value.trim() : undefined,
        payment_method: paymentMethod.value,
      })
    }
    const paid = await api.post<Payment>(`/api/payments/${payment.id}/pay`, {})
    if (course.value) {
      course.value.enrolled = true
      course.value.is_enrolled = true
    }
    pendingPayment.value = null
    enrollMessage.value = `Payment completed (${paid.reference_code}) — you are enrolled.`
    progressPercent.value = await store.fetchProgress(course.value.id).catch(() => 0)
    completedIds.value = store.completedLessonIds
  } catch (e) {
    checkoutError.value = e instanceof Error ? e.message : 'Payment failed'
  } finally {
    paying.value = false
  }
}

async function claimCertificate() {
  if (!course.value) return
  certClaiming.value = true
  certError.value = ''
  try {
    certificate.value = await api.post<Certificate>(`/api/courses/${course.value.id}/certificate`, {})
  } catch (e) {
    certError.value = e instanceof Error ? e.message : 'Failed to claim certificate'
  } finally {
    certClaiming.value = false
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
