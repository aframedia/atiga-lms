<template>
  <div class="container section">
    <h1>Statistics</h1>
    <p v-if="loading" class="muted">Loading statistics…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else>
      <div class="cards-grid">
        <div v-for="(value, key) in scalarStats" :key="key" class="card stat-card">
          <span class="stat-label">{{ formatKey(key) }}</span>
          <span class="stat-value">{{ value }}</span>
        </div>
      </div>
      <div v-if="progress.length" class="section">
        <h2>Progress per course</h2>
        <div class="cards-grid">
          <div v-for="p in progress" :key="p.course_id" class="card">
            <h3>{{ p.course_title }}</h3>
            <ProgressBar :percent="p.percent" />
            <p class="muted">{{ p.completed_lessons }} / {{ p.total_lessons }} lessons</p>
            <RouterLink :to="`/courses/${p.course_slug}`">Continue</RouterLink>
          </div>
        </div>
      </div>
      <p v-if="!Object.keys(scalarStats).length && !progress.length" class="muted">No statistics available yet.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import ProgressBar from '../components/ProgressBar.vue'
import { useAuthStore } from '../stores/auth'
import { api } from '../api/client'

interface CourseProgress {
  course_id: number | string
  course_title: string
  course_slug: string
  total_lessons: number
  completed_lessons: number
  percent: number
}

const auth = useAuthStore()
const stats = ref<Record<string, unknown>>({})
const progress = ref<CourseProgress[]>([])
const loading = ref(false)
const error = ref('')

const scalarStats = computed(() => {
  const out: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(stats.value)) {
    if (typeof v === 'number' || typeof v === 'string') out[k] = v
  }
  return out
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
    const data = await api.get<Record<string, unknown>>(endpoint)
    stats.value = data && typeof data === 'object' ? data : {}
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load statistics'
  }
  if (role === 'student') {
    try {
      progress.value = await api.get<CourseProgress[]>('/api/me/progress')
    } catch {
      progress.value = []
    }
  }
  loading.value = false
})
</script>
