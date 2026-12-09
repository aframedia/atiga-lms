<template>
  <div class="container section">
    <p v-if="loading" class="muted">Loading lesson…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="lesson">
      <RouterLink :to="`/courses/${slug}`" class="muted">&larr; Back to course</RouterLink>
      <h1>{{ lesson.title }}</h1>
      <ProgressBar :percent="progressPercent" />
      <div v-if="lesson.video_url" class="video">
        <a :href="lesson.video_url" target="_blank" rel="noopener">Watch video</a>
      </div>
      <div class="lesson-content">{{ lesson.content || 'No content for this lesson yet.' }}</div>
      <div class="lesson-actions">
        <button class="btn btn-primary" :disabled="completing || isCompleted" @click="markComplete">
          {{ isCompleted ? 'Completed ✓' : completing ? 'Saving…' : 'Mark Complete' }}
        </button>
        <RouterLink v-if="nextLesson" :to="`/courses/${slug}/lessons/${nextLesson.id}`" class="btn btn-ghost">Next lesson &rarr;</RouterLink>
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
import { api, type Lesson } from '../api/client'

const route = useRoute()
const store = useCourseStore()
const slug = computed(() => String(route.params.slug || ''))
const lesson = ref<Lesson | null>(null)
const loading = ref(false)
const error = ref('')
const completing = ref(false)
const message = ref('')
const progressPercent = ref(0)
const isCompleted = ref(false)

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
