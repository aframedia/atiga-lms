<template>
  <article class="course-card">
    <RouterLink :to="`/courses/${course.slug}`" class="course-card-media">
      <img v-if="image" :src="image" :alt="course.title" />
      <div v-else class="course-card-placeholder">{{ course.title.charAt(0) }}</div>
    </RouterLink>
    <div class="course-card-body">
      <span v-if="categoryName" class="badge">{{ categoryName }}</span>
      <h3>
        <RouterLink :to="`/courses/${course.slug}`">{{ course.title }}</RouterLink>
      </h3>
      <p class="course-card-intro">{{ course.short_introduction || course.description || '' }}</p>
      <p class="course-card-meta">{{ instructorName }}</p>
      <div class="course-card-footer">
        <span class="price">{{ priceLabel }}</span>
        <RouterLink :to="`/courses/${course.slug}`" class="btn btn-primary btn-sm">View course</RouterLink>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { Course } from '../api/client'

const props = defineProps<{ course: Course }>()

const image = computed(() => props.course.image_url || props.course.image || null)
const categoryName = computed(() => {
  const c = props.course.category
  return props.course.category_name || (typeof c === 'object' && c ? c.name : typeof c === 'string' ? c : '')
})
const instructorName = computed(() => {
  const i = props.course.instructor
  return props.course.instructor_name || (typeof i === 'object' && i ? i.name : typeof i === 'string' ? i : 'Instructor')
})
const priceLabel = computed(() => {
  const p = props.course.price
  if (p === null || p === undefined || Number(p) === 0) return 'Gratis'
  return `Rp ${Number(p).toLocaleString('id-ID')}`
})
</script>
