<template>
  <div class="container section">
    <p v-if="loading" class="muted">Loading quiz…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="quiz">
      <h1>{{ quiz.title }}</h1>
      <p class="muted">{{ quiz.description || '' }}</p>
      <p class="muted" v-if="quiz.course_title">Course: {{ quiz.course_title }}</p>
      <p class="muted" v-if="quiz.passing_score !== undefined">Passing score: {{ quiz.passing_score }}%</p>
      <div v-if="!result">
        <form @submit.prevent="submit">
          <Quiz
            v-for="(q, qi) in quiz.questions || []"
            :key="q.id"
            :question="q"
            :index="qi"
            :model-value="answers[String(q.id)] || []"
            @update:model-value="(v) => (answers[String(q.id)] = v)"
          />
          <p v-if="submitError" class="error">{{ submitError }}</p>
          <button class="btn btn-primary" type="submit" :disabled="submitting">{{ submitting ? 'Submitting…' : 'Submit quiz' }}</button>
        </form>
      </div>
      <div v-else class="result-card">
        <h2>{{ result.passed ? 'Passed! 🎉' : 'Not passed yet' }}</h2>
        <p>
          Score: <strong>{{ result.score }}</strong>
          <span v-if="result.total !== undefined"> / {{ result.total }}</span>
          <span v-if="result.percentage !== undefined"> ({{ result.percentage }}%)</span>
        </p>
        <button class="btn btn-ghost" @click="retry">Try again</button>
        <RouterLink to="/quizzes" class="btn btn-ghost">All quizzes</RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import Quiz from '../components/Quiz.vue'
import { api, type Quiz as QuizType } from '../api/client'

const route = useRoute()
const quiz = ref<QuizType | null>(null)
const loading = ref(false)
const error = ref('')
// question id -> selected option id(s); backend scores by option id
const answers = ref<Record<string, string[]>>({})
const submitting = ref(false)
const submitError = ref('')
const result = ref<{ score: number; total?: number; total_marks?: number; passed: boolean; percentage?: number } | null>(null)

async function load() {
  loading.value = true
  try {
    quiz.value = await api.get<QuizType>(`/api/quizzes/${route.params.id}`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load quiz'
  } finally {
    loading.value = false
  }
}

async function submit() {
  submitting.value = true
  submitError.value = ''
  try {
    // backend expects { answers: { [questionId]: optionId | optionId[] } }
    const payload: Record<string, string | string[]> = {}
    for (const [qid, selected] of Object.entries(answers.value)) {
      if (!selected.length) continue
      payload[qid] = selected.length === 1 ? selected[0] : selected
    }
    const res = await api.post<{ score: number; total?: number; total_marks?: number; passed: boolean; percentage?: number }>(
      `/api/quizzes/${route.params.id}/submit`,
      { answers: payload },
    )
    result.value = res
  } catch (e) {
    submitError.value = e instanceof Error ? e.message : 'Failed to submit quiz'
  } finally {
    submitting.value = false
  }
}

function retry() {
  result.value = null
  answers.value = {}
}

onMounted(load)
</script>
