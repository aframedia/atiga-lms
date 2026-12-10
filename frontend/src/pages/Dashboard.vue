<template>
  <div class="container section">
    <h1>Dashboard</h1>
    <p class="muted">Welcome, {{ auth.user?.name || 'learner' }} ({{ auth.user?.role || 'student' }})</p>
    <p v-if="loading" class="muted">Loading stats…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else class="cards-grid">
      <div v-for="(value, key) in scalarStats" :key="key" class="card stat-card">
        <span class="stat-label">{{ formatKey(key) }}</span>
        <span class="stat-value">{{ value }}</span>
      </div>
    </div>
    <div v-if="courseList.length" class="section">
      <h2>My courses</h2>
      <div class="cards-grid">
        <div v-for="c in courseList" :key="c.id" class="card">
          <h3>{{ c.title }}</h3>
          <RouterLink :to="`/courses/${c.slug || c.id}`">Open course</RouterLink>
        </div>
      </div>
    </div>
    <div v-if="auth.isParent && children.length" class="section" id="children">
      <h2>Anak Saya</h2>
      <div class="cards-grid">
        <div v-for="ch in children" :key="ch.student_id" class="card">
          <h3>{{ ch.student_name }}</h3>
          <p class="muted">{{ ch.relationship || 'Orang Tua' }} · {{ ch.class_name ? `Kelas ${ch.class_name}` : 'Belum masuk kelas' }}{{ ch.academic_year_name ? ` · ${ch.academic_year_name}` : '' }}</p>
        </div>
      </div>
    </div>
    <div v-if="myClass" class="section">
      <h2>Kelas Saya</h2>
      <div class="cards-grid">
        <div class="card">
          <span class="badge badge-draft">Kelas {{ myClass.grade }}</span>
          <h3>{{ myClass.name }}</h3>
          <p class="muted">{{ myClass.academic_year_name || '' }} · {{ myClass.student_count ?? 0 }} siswa</p>
          <p v-if="myClass.homeroom_teacher_name" class="muted">Wali kelas: {{ myClass.homeroom_teacher_name }}</p>
          <RouterLink :to="`/school/classes/${myClass.id}`" class="btn btn-primary btn-sm">Buka kelas</RouterLink>
        </div>
      </div>
    </div>
    <div v-if="liveClasses.length" class="section">
      <h2>Upcoming live classes</h2>
      <div class="cards-grid">
        <div v-for="lc in liveClasses" :key="lc.id" class="card">
          <span :class="['badge', lc.status === 'live' ? 'badge-success' : 'badge-draft']">{{ lc.status === 'live' ? 'Live now' : 'Scheduled' }}</span>
          <h3>{{ lc.title }}</h3>
          <p class="muted">{{ lc.course_title || '' }}{{ lc.batch_title ? ` · ${lc.batch_title}` : '' }}</p>
          <p>{{ formatLiveDate(lc.start_time) }} · {{ lc.duration_minutes ?? 60 }} min</p>
          <RouterLink to="/live-classes">View all live classes</RouterLink>
        </div>
      </div>
    </div>
    <p v-if="!loading && !Object.keys(stats).length && !error" class="muted">No stats available yet.</p>
    <div class="dashboard-links">
      <RouterLink v-if="auth.isInstructor" to="/school" class="btn btn-primary">Sekolah</RouterLink>
      <RouterLink v-if="auth.isInstructor" to="/instructor/courses/new" class="btn btn-primary">Create a course</RouterLink>
      <RouterLink v-if="auth.isInstructor" to="/instructor/coupons" class="btn btn-ghost">Coupons &amp; sales</RouterLink>
      <RouterLink to="/payments" class="btn btn-ghost">My payments</RouterLink>
      <RouterLink to="/courses" class="btn btn-primary">Browse courses</RouterLink>
      <RouterLink to="/profile" class="btn btn-ghost">My profile</RouterLink>
      <RouterLink to="/batches" class="btn btn-ghost">Batches</RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, type Child, type LiveClass, type SchoolClass } from '../api/client'

const auth = useAuthStore()
const stats = ref<Record<string, unknown>>({})
const liveClasses = ref<LiveClass[]>([])
const children = ref<Child[]>([])
const myClass = ref<SchoolClass | null>(null)
const loading = ref(false)
const error = ref('')

function formatLiveDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// instructor stats include course_list (array) — keep stat cards scalar-only
const scalarStats = computed(() => {
  const out: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(stats.value)) {
    if (typeof v === 'number' || typeof v === 'string') out[k] = v
  }
  return out
})
const courseList = computed(() => {
  const list = stats.value.course_list
  return Array.isArray(list) ? (list as Array<{ id: number | string; title: string; slug?: string }>) : []
})

function formatKey(key: string) {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

onMounted(async () => {
  loading.value = true
  await auth.fetchMe()
  const role = auth.user?.role || 'student'
  const endpoint = role === 'admin' ? '/api/stats/overview' : role === 'instructor' ? '/api/stats/instructor' : '/api/stats/student'
  try {
    const data = await api.get<Record<string, string | number>>(endpoint)
    stats.value = data && typeof data === 'object' ? data : {}
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load stats'
  }
  try {
    const mine = await api.get<LiveClass[]>('/api/my-live-classes')
    liveClasses.value = mine.filter((lc) => lc.status !== 'ended').slice(0, 3)
  } catch {
    liveClasses.value = []
  }
  if (auth.isParent) {
    try {
      children.value = await api.get<Child[]>('/api/school/my-children')
    } catch {
      children.value = []
    }
  }
  if (role === 'student') {
    try {
      const classes = await api.get<SchoolClass[]>('/api/school/classes')
      myClass.value = classes[0] ?? null
    } catch {
      myClass.value = null
    }
  }
  loading.value = false
})
</script>
