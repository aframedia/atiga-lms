<template>
  <div class="container section">
    <h1>Quizzes</h1>
    <p class="muted">Test yourself — quizzes from published courses.</p>
    <p v-if="loading" class="muted">Loading quizzes…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="quizzes.length" class="cards-grid">
      <div v-for="q in quizzes" :key="q.id" class="card">
        <h3>{{ q.title }}</h3>
        <p>{{ q.description || '' }}</p>
        <p class="muted" v-if="q.course_title">Course: {{ q.course_title }}</p>
        <p class="muted">
          <span v-if="q.question_count !== undefined">{{ q.question_count }} question(s)</span>
          <span v-if="q.passing_score !== undefined"> · Pass: {{ q.passing_score }}%</span>
        </p>
        <RouterLink :to="`/quizzes/${q.id}`" class="btn btn-primary">Take quiz</RouterLink>
      </div>
    </div>
    <p v-else class="muted">No quizzes available yet.</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api, type Quiz } from '../api/client'

const quizzes = ref<Quiz[]>([])
const loading = ref(false)
const error = ref('')

onMounted(async () => {
  loading.value = true
  try {
    quizzes.value = await api.get<Quiz[]>('/api/quizzes')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load quizzes'
  } finally {
    loading.value = false
  }
})
</script>
