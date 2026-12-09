<template>
  <div class="outline">
    <div v-for="chapter in chapters" :key="chapter.id" class="outline-chapter">
      <h4>{{ chapter.title }}</h4>
      <ul class="outline-lessons">
        <li v-for="lesson in chapter.lessons || []" :key="lesson.id">
          <RouterLink :to="lessonLink(lesson)">{{ isCompleted(lesson) ? '✓ ' : '' }}{{ lesson.title }}</RouterLink>
        </li>
        <li v-if="!(chapter.lessons || []).length" class="muted">No lessons yet.</li>
      </ul>
    </div>
    <p v-if="!chapters.length" class="muted">No chapters yet.</p>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { Chapter, Lesson } from '../api/client'

const props = defineProps<{
  chapters: Chapter[]
  courseSlug: string
  completedIds?: Array<number | string>
}>()

function isCompleted(lesson: Lesson) {
  if (lesson.is_completed || lesson.completed) return true
  return (props.completedIds || []).some((id) => String(id) === String(lesson.id))
}
function lessonLink(lesson: Lesson) {
  return `/courses/${props.courseSlug}/lessons/${lesson.id}`
}
</script>
