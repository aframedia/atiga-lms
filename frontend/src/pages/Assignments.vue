<template>
  <div class="container section">
    <h1>Assignments</h1>
    <p class="muted">Assignments from the courses you are enrolled in. Log in to see yours.</p>
    <p v-if="loading" class="muted">Loading assignments…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="assignments.length" class="cards-grid">
      <div v-for="a in assignments" :key="a.id" class="card">
        <h3>{{ a.title }}</h3>
        <p class="muted">{{ a.course_title || '' }}</p>
        <p>{{ a.description || '' }}</p>
        <p class="muted" v-if="a.due_date">Due: {{ a.due_date }}</p>
        <p class="muted" v-if="a.total_marks">Total marks: {{ a.total_marks }}</p>
        <form class="form" @submit.prevent="submitAssignment(a)">
          <label>Your submission
            <textarea v-model="drafts[String(a.id)]" class="input" rows="3" required placeholder="Write your answer or paste a link…"></textarea>
          </label>
          <button class="btn btn-primary" type="submit" :disabled="submittingId === a.id">
            {{ submittingId === a.id ? 'Submitting…' : 'Submit' }}
          </button>
        </form>
        <p v-if="messages[String(a.id)]" class="success">{{ messages[String(a.id)] }}</p>
        <p v-if="errors[String(a.id)]" class="error">{{ errors[String(a.id)] }}</p>
      </div>
    </div>
    <p v-else class="muted">No assignments yet — enroll in a course first.</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import { api, type Assignment, type Enrollment } from '../api/client'

const auth = useAuthStore()
const assignments = ref<Assignment[]>([])
const drafts = ref<Record<string, string>>({})
const messages = ref<Record<string, string>>({})
const errors = ref<Record<string, string>>({})
const submittingId = ref<number | string | null>(null)
const loading = ref(false)
const error = ref('')

async function submitAssignment(a: Assignment) {
  submittingId.value = a.id
  errors.value[String(a.id)] = ''
  try {
    await api.post(`/api/assignments/${a.id}/submit`, { content: drafts.value[String(a.id)] || '' })
    messages.value[String(a.id)] = 'Submission received.'
    drafts.value[String(a.id)] = ''
  } catch (e) {
    errors.value[String(a.id)] = e instanceof Error ? e.message : 'Submission failed'
  } finally {
    submittingId.value = null
  }
}

onMounted(async () => {
  loading.value = true
  try {
    if (!auth.isLoggedIn) {
      assignments.value = []
      return
    }
    const enrollments = await api.get<Enrollment[]>('/api/me/enrollments')
    const all: Assignment[] = []
    for (const e of enrollments) {
      if (e.course_id === undefined) continue
      try {
        const list = await api.get<Assignment[]>(`/api/courses/${e.course_id}/assignments`)
        for (const a of list) all.push({ ...a, course_title: e.course_title || a.course_title })
      } catch {
        /* course has no assignments endpoint data */
      }
    }
    assignments.value = all
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load assignments'
  } finally {
    loading.value = false
  }
})
</script>
