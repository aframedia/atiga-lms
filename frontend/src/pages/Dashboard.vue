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
    <p v-if="!loading && !Object.keys(stats).length && !error" class="muted">No stats available yet.</p>
    <div class="dashboard-links">
      <RouterLink v-if="auth.isInstructor" to="/instructor/courses/new" class="btn btn-primary">Create a course</RouterLink>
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
import { api } from '../api/client'

const auth = useAuthStore()
const stats = ref<Record<string, unknown>>({})
const loading = ref(false)
const error = ref('')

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
  } finally {
    loading.value = false
  }
})
</script>
