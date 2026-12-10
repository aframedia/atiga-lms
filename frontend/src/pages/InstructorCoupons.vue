<template>
  <div class="container section">
    <div class="detail-head">
      <div>
        <h1>Coupons &amp; Sales</h1>
        <p class="muted">Create discount coupons for your courses and track course sales.</p>
      </div>
      <button class="btn btn-primary" @click="showCreate = !showCreate">
        {{ showCreate ? 'Cancel' : 'Create coupon' }}
      </button>
    </div>

    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="success" class="success">{{ success }}</p>

    <div v-if="showCreate" class="card">
      <h2>Create coupon</h2>
      <form class="form" @submit.prevent="createCoupon">
        <label>Code
          <input v-model="form.code" class="input" required minlength="3" maxlength="50" placeholder="e.g. WELCOME20" />
        </label>
        <label>Discount type
          <select v-model="form.discount_type" class="input">
            <option value="percent">Percent (%)</option>
            <option value="fixed">Fixed amount (Rp)</option>
          </select>
        </label>
        <label>Discount value
          <input v-model.number="form.discount_value" type="number" min="1" :max="form.discount_type === 'percent' ? 100 : undefined" class="input" required />
        </label>
        <label>Max uses (optional, blank = unlimited)
          <input v-model.number="form.max_uses" type="number" min="1" class="input" />
        </label>
        <label>Course (optional, blank = all courses)
          <select v-model="form.course_id" class="input">
            <option value="">All courses</option>
            <option v-for="c in myCourses" :key="c.id" :value="c.id">{{ c.title }}</option>
          </select>
        </label>
        <label>Valid from (optional)
          <input v-model="form.valid_from" type="datetime-local" class="input" />
        </label>
        <label>Valid until (optional)
          <input v-model="form.valid_until" type="datetime-local" class="input" />
        </label>
        <button class="btn btn-primary" type="submit" :disabled="saving">{{ saving ? 'Saving…' : 'Create coupon' }}</button>
        <p v-if="formError" class="error">{{ formError }}</p>
      </form>
    </div>

    <h2>Coupons</h2>
    <p v-if="loading" class="muted">Loading coupons…</p>
    <div v-else-if="coupons.length" class="cards-grid">
      <div v-for="cp in coupons" :key="cp.id" class="card">
        <span :class="['badge', cp.is_active ? 'badge-success' : 'badge-archived']">{{ cp.is_active ? 'Active' : 'Inactive' }}</span>
        <h3>{{ cp.code }}</h3>
        <p>
          {{ cp.discount_type === 'percent' ? `${cp.discount_value}% off` : `${formatIDR(cp.discount_value)} off` }}
          · Used {{ cp.used_count }}{{ cp.max_uses ? ` / ${cp.max_uses}` : '' }}
        </p>
        <p class="muted">{{ cp.course_title ? `Course: ${cp.course_title}` : 'All courses' }}</p>
        <p class="muted" v-if="cp.valid_until">Valid until {{ formatDate(cp.valid_until) }}</p>
        <div class="row-actions">
          <button class="btn btn-ghost" @click="toggleCoupon(cp)">
            {{ cp.is_active ? 'Deactivate' : 'Activate' }}
          </button>
          <button class="btn btn-ghost" :disabled="cp.used_count > 0" @click="deleteCoupon(cp)">
            Delete
          </button>
        </div>
        <p v-if="cp.used_count > 0" class="muted">Cannot delete — already used.</p>
      </div>
    </div>
    <p v-else class="muted">No coupons yet.</p>

    <h2>Course sales</h2>
    <label>Course
      <select v-model="salesCourseId" class="input" @change="loadSales">
        <option value="" disabled>Select a course</option>
        <option v-for="c in myCourses" :key="c.id" :value="c.id">{{ c.title }}</option>
      </select>
    </label>
    <p v-if="salesLoading" class="muted">Loading sales…</p>
    <div v-else-if="sales">
      <p>
        <strong>{{ sales.summary.total_completed }} completed payments</strong>
        · Total revenue: <strong>{{ formatIDR(sales.summary.total_revenue) }}</strong>
      </p>
      <div v-if="sales.payments.length" class="cards-grid">
        <div v-for="p in sales.payments" :key="p.id" class="card">
          <span :class="['badge', `status-${p.status}`]">{{ p.status }}</span>
          <h3>{{ p.student_name || p.student_email || 'Student' }}</h3>
          <p class="muted">{{ p.reference_code }} · {{ p.payment_method || '' }}</p>
          <p>
            {{ formatIDR(p.amount) }}
            <span v-if="Number(p.discount_amount) > 0"> − {{ formatIDR(p.discount_amount) }}</span>
            = <strong>{{ formatIDR(p.final_amount) }}</strong>
          </p>
          <p class="muted" v-if="p.created_at">{{ formatDate(p.created_at) }}</p>
        </div>
      </div>
      <p v-else class="muted">No payments for this course yet.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, formatIDR, type Coupon, type Course, type CourseSales } from '../api/client'

const coupons = ref<Coupon[]>([])
const myCourses = ref<Course[]>([])
const loading = ref(false)
const error = ref('')
const success = ref('')
const showCreate = ref(false)
const saving = ref(false)
const formError = ref('')
const form = ref({
  code: '',
  discount_type: 'percent' as 'percent' | 'fixed',
  discount_value: 10,
  max_uses: null as number | null,
  course_id: '',
  valid_from: '',
  valid_until: '',
})
const salesCourseId = ref('')
const sales = ref<CourseSales | null>(null)
const salesLoading = ref(false)

/** datetime-local value -> MySQL DATETIME, keeping the local wall-clock time. */
function toMysqlDatetime(value: string): string {
  return value.length === 16 ? `${value.replace('T', ' ')}:00` : value.replace('T', ' ')
}

function formatDate(value: string) {  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [couponList, courses] = await Promise.all([
      api.get<Coupon[]>('/api/coupons'),
      api.get<Course[]>('/api/courses/mine'),
    ])
    coupons.value = couponList
    myCourses.value = courses
    if (courses.length && !salesCourseId.value) {
      salesCourseId.value = String(courses[0].id)
      await loadSales()
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load coupons'
  } finally {
    loading.value = false
  }
}

async function loadSales() {
  if (!salesCourseId.value) return
  salesLoading.value = true
  try {
    sales.value = await api.get<CourseSales>(`/api/courses/${salesCourseId.value}/payments`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load sales'
    sales.value = null
  } finally {
    salesLoading.value = false
  }
}

async function createCoupon() {
  saving.value = true
  formError.value = ''
  success.value = ''
  try {
    const created = await api.post<Coupon>('/api/coupons', {
      code: form.value.code,
      discount_type: form.value.discount_type,
      discount_value: form.value.discount_value,
      max_uses: form.value.max_uses || undefined,
      course_id: form.value.course_id || undefined,
      valid_from: form.value.valid_from ? toMysqlDatetime(form.value.valid_from) : undefined,
      valid_until: form.value.valid_until ? toMysqlDatetime(form.value.valid_until) : undefined,
    })
    coupons.value = [created, ...coupons.value]
    success.value = `Coupon ${created.code} created.`
    showCreate.value = false
    form.value = { code: '', discount_type: 'percent', discount_value: 10, max_uses: null, course_id: '', valid_from: '', valid_until: '' }
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to create coupon'
  } finally {
    saving.value = false
  }
}

async function toggleCoupon(cp: Coupon) {
  try {
    const updated = await api.patch<Coupon>(`/api/coupons/${cp.id}`, { is_active: !cp.is_active })
    cp.is_active = updated.is_active
    success.value = `Coupon ${cp.code} ${updated.is_active ? 'activated' : 'deactivated'}.`
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to update coupon'
  }
}

async function deleteCoupon(cp: Coupon) {
  if (!confirm(`Delete coupon ${cp.code}?`)) return
  try {
    await api.del(`/api/coupons/${cp.id}`)
    coupons.value = coupons.value.filter((c) => String(c.id) !== String(cp.id))
    success.value = `Coupon ${cp.code} deleted.`
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to delete coupon'
  }
}

onMounted(load)
</script>
