<template>
  <section class="hero">
    <div class="container">
      <h1>Belajar apa saja, sesuai kecepatanmu.</h1>
      <p>Jelajahi mata pelajaran, gabung rombel, selesaikan pelajaran, dan raih sertifikat.</p>
      <div class="hero-actions">
        <RouterLink to="/courses" class="btn btn-primary">Jelajahi mapel</RouterLink>
        <RouterLink to="/batches" class="btn btn-ghost">Lihat rombel</RouterLink>
      </div>
    </div>
  </section>

  <section class="container section">
    <h2>Mapel unggulan</h2>
    <p v-if="loading" class="muted">Memuat mapel…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else class="cards-grid">
      <CourseCard v-for="c in featured" :key="c.id" :course="c" />
    </div>
    <p v-if="!loading && !featured.length && !error" class="muted">Belum ada mapel.</p>
  </section>

  <section class="container section">
    <h2>Kategori</h2>
    <div class="chip-row">
      <RouterLink v-for="cat in categories" :key="cat.id" :to="`/courses?category=${cat.id}`" class="chip">{{ cat.name }}</RouterLink>
      <span v-if="!categories.length" class="muted">Kategori akan muncul di sini.</span>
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
    error.value = e instanceof Error ? e.message : 'Gagal memuat mapel'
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
