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
            <textarea v-model="drafts[String(a.id)]" class="input" rows="3" placeholder="Write your answer or paste a link…"></textarea>
          </label>
          <label>Attach a file <span class="muted">(optional, max 10 MB: pdf, doc, docx, txt, md, png, jpg, zip)</span>
            <input type="file" class="input" @change="onFilePicked(a, $event)" />
          </label>
          <p v-if="pickedFiles[String(a.id)]" class="muted">Selected: {{ pickedFiles[String(a.id)]?.name }}</p>
          <button class="btn btn-primary" type="submit" :disabled="submittingId === a.id">
            {{ submittingId === a.id ? 'Submitting…' : 'Submit' }}
          </button>
        </form>
        <p v-if="submittedFiles[String(a.id)]" class="muted">
          Submitted file:
          <a href="#" @click.prevent="downloadFile(submittedFiles[String(a.id)]!)">{{ submittedFiles[String(a.id)]?.original_name }}</a>
        </p>
        <p v-if="messages[String(a.id)]" class="success">{{ messages[String(a.id)] }}</p>
        <p v-if="errors[String(a.id)]" class="error">{{ errors[String(a.id)] }}</p>
        <div v-if="isInstructor && submissions[String(a.id)]?.length">
          <h4>Submissions</h4>
          <div v-for="s in submissions[String(a.id)]" :key="s.id" class="review">
            <strong>{{ s.student_name || s.student_email || 'Student' }}</strong>
            <span class="muted"> · {{ s.status || '' }}<span v-if="s.grade !== null && s.grade !== undefined"> · Grade: {{ s.grade }}</span></span>
            <p v-if="s.content">{{ s.content }}</p>
            <p v-if="s.file_url" class="muted">
              File:
              <a href="#" @click.prevent="downloadFile({ id: String(s.file_url), url: String(s.file_url), original_name: String(s.file_url).split('/').pop() || 'file' })">{{ String(s.file_url).split('/').pop() }}</a>
            </p>
            <p v-if="s.feedback" class="muted">Feedback: {{ s.feedback }}</p>
          </div>
        </div>
      </div>
    </div>
    <p v-else class="muted">No assignments yet — enroll in a course first.</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import { api, downloadUpload, uploadFile, type Assignment, type AssignmentSubmission, type Enrollment, type Upload } from '../api/client'

const auth = useAuthStore()
const assignments = ref<Assignment[]>([])
const drafts = ref<Record<string, string>>({})
const pickedFiles = ref<Record<string, File | null>>({})
const submittedFiles = ref<Record<string, Upload | null>>({})
const submissions = ref<Record<string, AssignmentSubmission[]>>({})
const messages = ref<Record<string, string>>({})
const errors = ref<Record<string, string>>({})
const submittingId = ref<number | string | null>(null)
const loading = ref(false)
const error = ref('')

const isInstructor = computed(() => auth.user?.role === 'instructor' || auth.user?.role === 'admin')

function onFilePicked(a: Assignment, event: Event) {
  const input = event.target as HTMLInputElement
  pickedFiles.value[String(a.id)] = input.files && input.files.length ? input.files[0] : null
}

async function downloadFile(upload: Upload) {
  try {
    await downloadUpload(upload.url, upload.original_name)
  } catch (e) {
    errors.value['download'] = e instanceof Error ? e.message : 'Download failed'
  }
}

async function submitAssignment(a: Assignment) {
  const key = String(a.id)
  const content = (drafts.value[key] || '').trim()
  const file = pickedFiles.value[key]
  if (!content && !file) {
    errors.value[key] = 'Write an answer or attach a file.'
    return
  }
  submittingId.value = a.id
  errors.value[key] = ''
  try {
    let uploaded: Upload | null = null
    if (file) {
      uploaded = await uploadFile(file, { assignmentId: a.id })
      submittedFiles.value[key] = uploaded
    }
    const sub = await api.post<AssignmentSubmission>(`/api/assignments/${a.id}/submit`, {
      content: content || null,
      file_url: uploaded ? uploaded.url : null,
    })
    if (sub.file_url && uploaded) submittedFiles.value[key] = uploaded
    messages.value[key] = 'Submission received.'
    drafts.value[key] = ''
    pickedFiles.value[key] = null
    if (isInstructor.value) await loadSubmissions(a)
  } catch (e) {
    errors.value[key] = e instanceof Error ? e.message : 'Submission failed'
  } finally {
    submittingId.value = null
  }
}

async function loadSubmissions(a: Assignment) {
  try {
    submissions.value[String(a.id)] = await api.get<AssignmentSubmission[]>(`/api/assignments/${a.id}/submissions`)
  } catch {
    submissions.value[String(a.id)] = []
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
    const seen = new Set<string>()
    const addAssignments = async (courseId: number | string, courseTitle?: string) => {
      try {
        const list = await api.get<Assignment[]>(`/api/courses/${courseId}/assignments`)
        for (const a of list) {
          if (seen.has(String(a.id))) continue
          seen.add(String(a.id))
          all.push({ ...a, course_title: courseTitle || a.course_title })
        }
      } catch {
        /* course has no assignments endpoint data */
      }
    }
    for (const e of enrollments) {
      if (e.course_id === undefined) continue
      await addAssignments(e.course_id, e.course_title)
    }
    // Instructors are not "enrolled" in their own courses, so also load
    // assignments from the courses they teach.
    if (isInstructor.value) {
      try {
        const mine = await api.get<{ id: number | string; title: string }[]>('/api/courses/mine')
        for (const c of mine) await addAssignments(c.id, c.title)
      } catch {
        /* instructor course list unavailable */
      }
    }
    assignments.value = all
    if (isInstructor.value) {
      for (const a of all) await loadSubmissions(a)
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load assignments'
  } finally {
    loading.value = false
  }
})
</script>
