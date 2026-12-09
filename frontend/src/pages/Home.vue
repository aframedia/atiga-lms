<template>
  <section class="hero">
    <div class="container">
      <h1>Learn anything, at your own pace.</h1>
      <p>Browse courses, join batches, complete lessons and earn certificates.</p>
      <div class="hero-actions">
        <RouterLink to="/courses" class="btn btn-primary">Browse courses</RouterLink>
        <RouterLink to="/batches" class="btn btn-ghost">View batches</RouterLink>
      </div>
    </div>
  </section>

  <section class="container section">
    <h2>Featured courses</h2>
    <p v-if="loading" class="muted">Loading courses…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else class="cards-grid">
      <CourseCard v-for="c in featured" :key="c.id" :course="c" />
    </div>
    <p v-if="!loading && !featured.length && !error" class="muted">No courses yet.</p>
  </section>

  <section class="container section">
    <h2>Categories</h2>
    <div class="chip-row">
      <RouterLink v-for="cat in categories" :key="cat.id" :to="`/courses?category=${cat.id}`" class="chip">{{ cat.name }}</RouterLink>
      <span v-if="!categories.length" class="muted">Categories will appear here.</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import CourseCard from '../components/CourseCard.vue'
import { useCourseStore } from '../stores/course'
import { api, type Category } from '../api/client'

const store = useCourseStore()
const loading = ref(false)
const error = ref('')
const categories = ref<Category[]>([])
const featured = computed(() => store.courses.slice(0, 6))

onMounted(async () => {
  loading.value = true
  try {
    await store.fetchCourses()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load courses'
  } finally {
    loading.value = false
  }
  try {
    categories.value = await api.get<Category[]>('/api/categories', false)
  } catch {
    categories.value = []
  }
})
</script>
