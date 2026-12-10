<template>
  <div class="container section">
    <div class="detail-head">
      <div>
        <h1>My Courses</h1>
        <p class="muted">Courses you teach, in any status — including drafts.</p>
      </div>
      <RouterLink v-if="canTeach" to="/instructor/courses/new" class="btn btn-primary">Create a course</RouterLink>
    </div>

    <p v-if="loading" class="muted">Loading your courses…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="!canTeach" class="card">
      <p>You need an instructor account to manage courses.</p>
      <RouterLink to="/courses" class="btn btn-primary">Browse courses</RouterLink>
    </div>
    <template v-else>
      <div class="filters">
        <select v-model="statusFilter" class="input" @change="load">
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
      </div>
      <p v-if="success" class="success">{{ success }}</p>
      <p v-if="actionError" class="error">{{ actionError }}</p>
      <div v-if="filtered.length" class="cards-grid">
        <div v-for="c in filtered" :key="c.id" class="card">
          <span :class="['badge', statusBadge(c.status)]">{{ c.status || 'draft' }}</span>
          <h3>{{ c.title }}</h3>
          <p class="muted">{{ c.short_introduction || '' }}</p>
          <p class="course-card-meta">{{ c.chapter_count ?? 0 }} chapters · {{ c.lesson_count ?? 0 }} lessons</p>
          <div class="row-actions">
            <RouterLink :to="`/instructor/courses/${c.id}/edit`" class="btn btn-primary btn-sm">Edit</RouterLink>
            <RouterLink :to="`/courses/${c.slug || c.id}`" class="btn btn-ghost btn-sm">Preview</RouterLink>
            <button
              v-if="c.status === 'published'"
              class="btn btn-ghost btn-sm"
              :disabled="acting === String(c.id)"
              @click="setStatus(c, 'unpublish')"
            >Unpublish</button>
            <button
              v-else
              class="btn btn-ghost btn-sm"
              :disabled="acting === String(c.id)"
              @click="setStatus(c, 'publish')"
            >Publish</button>
            <button
              v-if="canDelete(c)"
              class="btn btn-ghost btn-sm"
              :disabled="acting === String(c.id)"
              @click="removeCourse(c)"
            >Delete</button>
          </div>
        </div>
      </div>
      <p v-else class="muted">No courses yet. Create your first course to get started.</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, type Course } from '../api/client'

const auth = useAuthStore()
const courses = ref<Course[]>([])
const loading = ref(false)
const error = ref('')
const success = ref('')
const actionError = ref('')
const acting = ref('')
const statusFilter = ref('')

const canTeach = computed(() => auth.isInstructor)
const filtered = computed(() =>
  statusFilter.value ? courses.value.filter((c) => c.status === statusFilter.value) : courses.value,
)

function statusBadge(status?: string) {
  if (status === 'published') return 'badge-success'
  if (status === 'archived') return 'badge-archived'
  return 'badge-draft'
}

// Delete is offered for drafts/archived courses, and for published courses
// only to admins — the backend also enforces this (published courses with
// enrollments cannot be deleted by a non-admin).
function canDelete(c: Course) {
  if (c.status === 'published') return auth.isAdmin
  return true
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    await auth.fetchMe()
    if (!auth.isInstructor) return
    courses.value = await api.get<Course[]>('/api/courses/mine')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load your courses'
  } finally {
    loading.value = false
  }
}

async function setStatus(c: Course, action: 'publish' | 'unpublish') {
  acting.value = String(c.id)
  actionError.value = ''
  success.value = ''
  try {
    const updated = await api.post<Course>(`/api/courses/${c.id}/${action}`, {})
    const i = courses.value.findIndex((x) => String(x.id) === String(c.id))
    if (i >= 0) courses.value[i] = { ...courses.value[i], ...updated }
    success.value = action === 'publish' ? `"${c.title}" is now published.` : `"${c.title}" is now a draft.`
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Failed to change status'
  } finally {
    acting.value = ''
  }
}

async function removeCourse(c: Course) {
  if (!window.confirm(`Delete "${c.title}"? This cannot be undone.`)) return
  acting.value = String(c.id)
  actionError.value = ''
  success.value = ''
  try {
    await api.del(`/api/courses/${c.id}`)
    courses.value = courses.value.filter((x) => String(x.id) !== String(c.id))
    success.value = `"${c.title}" was deleted.`
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Failed to delete the course'
  } finally {
    acting.value = ''
  }
}

onMounted(load)
</script>
