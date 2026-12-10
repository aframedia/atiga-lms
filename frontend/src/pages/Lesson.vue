<template>
  <div class="container section">
    <p v-if="loading" class="muted">Memuat pelajaran…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="lesson">
      <RouterLink :to="`/courses/${slug}`" class="muted">&larr; Kembali ke mapel</RouterLink>
      <h1>{{ lesson.title }}</h1>
      <ProgressBar :percent="progressPercent" />
      <div v-if="lesson.video_url" class="video">
        <a :href="lesson.video_url" target="_blank" rel="noopener">Tonton video</a>
      </div>
      <div class="lesson-content">{{ lesson.content || 'Belum ada konten untuk pelajaran ini.' }}</div>
      <div class="ai-box">
        <div class="ai-box-header">
          <h3>Ringkasan AI</h3>
          <span class="ai-label">AI offline — ringkasan ekstraktif dari isi lesson</span>
        </div>
        <p v-if="aiSummaryLoading" class="muted">Membuat ringkasan…</p>
        <p v-else-if="aiSummaryError" class="error">{{ aiSummaryError }}</p>
        <div v-else-if="aiSummary">
          <p>{{ aiSummary.summary }}</p>
          <p v-if="aiSummary.key_points?.length" class="ai-keypoints">
            <span v-for="kp in aiSummary.key_points" :key="kp" class="badge ai-keypoint">{{ kp }}</span>
          </p>
          <p class="muted ai-meta">Dibuat oleh {{ aiSummary.model || 'AI offline' }} · {{ aiSummary.cached ? 'tersimpan' : 'baru dibuat' }}</p>
        </div>
        <div class="lesson-actions">
          <button class="btn btn-ghost btn-sm" :disabled="aiSummaryLoading" @click="loadAiSummary(false)">
            {{ aiSummary ? 'Lihat ringkasan' : 'Buat ringkasan' }}
          </button>
          <button v-if="auth.isInstructor" class="btn btn-ghost btn-sm" :disabled="aiSummaryLoading" @click="loadAiSummary(true)">
            Buat ulang ringkasan
          </button>
        </div>
      </div>
      <div v-if="auth.isInstructor" class="ai-box">
        <div class="ai-box-header">
          <h3>Kuis AI</h3>
          <span class="ai-label">AI offline — soal dibuat dari istilah di lesson ini</span>
        </div>
        <p v-if="aiQuizzes.length" class="muted">
          Kuis AI yang sudah disimpan:
          <span v-for="q in aiQuizzes" :key="String(q.id)">
            <RouterLink :to="`/quizzes/${q.id}`">{{ q.title }} ({{ q.question_count }} soal)</RouterLink>
            {{ ' ' }}
          </span>
        </p>
        <div class="lesson-actions">
          <label class="muted">Jumlah soal
            <select v-model.number="aiNumQuestions" class="input ai-select">
              <option v-for="n in 5" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <button class="btn btn-primary btn-sm" :disabled="aiQuizLoading" @click="generateAiQuiz">
            {{ aiQuizLoading ? 'Membuat…' : 'Generate kuis' }}
          </button>
        </div>
        <p v-if="aiQuizError" class="error">{{ aiQuizError }}</p>
        <div v-if="aiQuizPreview" class="ai-preview">
          <div v-for="(q, qi) in aiQuizPreview.questions" :key="qi" class="ai-question">
            <p><strong>{{ qi + 1 }}. {{ q.question_text }}</strong></p>
            <ul class="ai-options">
              <li v-for="(o, oi) in q.options" :key="oi" :class="{ 'ai-correct': o.is_correct }">
                {{ o.option_text }} <span v-if="o.is_correct" class="success">✓ benar</span>
              </li>
            </ul>
          </div>
          <div v-if="!aiQuizPreview.saved" class="lesson-actions">
            <button class="btn btn-primary btn-sm" :disabled="aiSaving" @click="saveAiQuiz">
              {{ aiSaving ? 'Menyimpan…' : 'Simpan sebagai kuis' }}
            </button>
          </div>
          <p v-if="aiQuizPreview.saved && savedQuizId" class="success">
            Kuis tersimpan. <RouterLink :to="`/quizzes/${savedQuizId}`">Buka kuis &rarr;</RouterLink>
          </p>
        </div>
      </div>
      <div class="lesson-actions">
        <button class="btn btn-primary" :disabled="completing || isCompleted" @click="markComplete">
          {{ isCompleted ? 'Selesai ✓' : completing ? 'Menyimpan…' : 'Tandai Selesai' }}
        </button>
        <RouterLink v-if="nextLesson" :to="`/courses/${slug}/lessons/${nextLesson.id}`" class="btn btn-ghost">Pelajaran berikutnya &rarr;</RouterLink>
      </div>
      <p v-if="message" class="success">{{ message }}</p>
      <div class="section">
        <Discussions :lesson-id="String(lesson.id)" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import ProgressBar from '../components/ProgressBar.vue'
import Discussions from '../components/Discussions.vue'
import { useCourseStore } from '../stores/course'
import { useAuthStore } from '../stores/auth'
import { api, type Lesson, type AiSummary, type AiQuizPreview, type Quiz } from '../api/client'

const route = useRoute()
const store = useCourseStore()
const auth = useAuthStore()
const slug = computed(() => String(route.params.slug || ''))
const lesson = ref<Lesson | null>(null)
const loading = ref(false)
const error = ref('')
const completing = ref(false)
const message = ref('')
const progressPercent = ref(0)
const isCompleted = ref(false)

const aiSummary = ref<AiSummary | null>(null)
const aiSummaryLoading = ref(false)
const aiSummaryError = ref('')
const aiQuizPreview = ref<AiQuizPreview | null>(null)
const aiQuizzes = ref<Quiz[]>([])
const aiNumQuestions = ref(5)
const aiQuizLoading = ref(false)
const aiQuizError = ref('')
const aiSaving = ref(false)
const savedQuizId = ref<number | string | null>(null)

async function loadAiSummary(regenerate: boolean) {
  if (!lesson.value) return
  aiSummaryLoading.value = true
  aiSummaryError.value = ''
  try {
    aiSummary.value = regenerate
      ? await api.post<AiSummary>(`/api/lessons/${lesson.value.id}/ai-summary`, {})
      : await api.get<AiSummary>(`/api/lessons/${lesson.value.id}/ai-summary`)
  } catch (e) {
    aiSummaryError.value = e instanceof Error ? e.message : 'Gagal membuat ringkasan'
  } finally {
    aiSummaryLoading.value = false
  }
}

async function loadAiQuizzes() {
  if (!lesson.value) return
  try {
    aiQuizzes.value = await api.get<Quiz[]>(`/api/lessons/${lesson.value.id}/ai-quizzes`)
  } catch {
    aiQuizzes.value = []
  }
}

async function generateAiQuiz() {
  if (!lesson.value) return
  aiQuizLoading.value = true
  aiQuizError.value = ''
  aiQuizPreview.value = null
  savedQuizId.value = null
  try {
    aiQuizPreview.value = await api.post<AiQuizPreview>(`/api/lessons/${lesson.value.id}/ai-quiz`, {
      num_questions: aiNumQuestions.value,
      save: false,
    })
  } catch (e) {
    aiQuizError.value = e instanceof Error ? e.message : 'Gagal membuat kuis'
  } finally {
    aiQuizLoading.value = false
  }
}

async function saveAiQuiz() {
  if (!lesson.value || !aiQuizPreview.value) return
  aiSaving.value = true
  aiQuizError.value = ''
  try {
    const res = await api.post<AiQuizPreview>(`/api/lessons/${lesson.value.id}/ai-quiz`, {
      num_questions: aiNumQuestions.value,
      save: true,
    })
    aiQuizPreview.value = res
    savedQuizId.value = res.quiz?.id ?? null
    await loadAiQuizzes()
  } catch (e) {
    aiQuizError.value = e instanceof Error ? e.message : 'Gagal menyimpan kuis'
  } finally {
    aiSaving.value = false
  }
}

const nextLesson = computed(() => {
  const course = store.currentCourse
  if (!course?.chapters) return null
  const all = course.chapters.flatMap((c) => c.lessons || [])
  const idx = all.findIndex((l) => String(l.id) === String(route.params.lessonId))
  return idx >= 0 && idx + 1 < all.length ? all[idx + 1] : null
})

async function load() {
  loading.value = true
  error.value = ''
  aiSummary.value = null
  aiSummaryError.value = ''
  aiQuizPreview.value = null
  aiQuizError.value = ''
  savedQuizId.value = null
  aiQuizzes.value = []
  try {
    if (!store.currentCourse || store.currentCourse.slug !== slug.value) {
      await store.fetchCourse(slug.value)
    }
    lesson.value = await api.get<Lesson>(`/api/lessons/${route.params.lessonId}`)
    isCompleted.value = !!(lesson.value.is_completed || lesson.value.completed)
    if (store.currentCourse) {
      progressPercent.value = await store.fetchProgress(store.currentCourse.id).catch(() => 0)
      isCompleted.value = isCompleted.value || store.completedLessonIds.some((id) => String(id) === String(lesson.value?.id))
    }
    if (auth.isLoggedIn) {
      await loadAiSummary(false)
      if (auth.isInstructor) await loadAiQuizzes()
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load lesson'
  } finally {
    loading.value = false
  }
}

async function markComplete() {
  if (!lesson.value) return
  completing.value = true
  try {
    await api.post(`/api/lessons/${lesson.value.id}/complete`, {})
    isCompleted.value = true
    message.value = 'Lesson marked complete.'
    if (store.currentCourse) {
      progressPercent.value = await store.fetchProgress(store.currentCourse.id).catch(() => progressPercent.value)
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to mark lesson complete'
  } finally {
    completing.value = false
  }
}

onMounted(load)
watch(() => route.params.lessonId, load)
</script>
