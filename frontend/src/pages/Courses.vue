<template>
  <div class="container section">
    <h1>Mata Pelajaran</h1>
    <div class="filters">
      <input v-model="search" type="search" placeholder="Cari mata pelajaran…" class="input" @input="onSearch" />
      <select v-model="category" class="input" @change="load">
        <option value="">Semua kategori</option>
        <option v-for="cat in categories" :key="cat.id" :value="String(cat.id)">{{ cat.name }}</option>
      </select>
    </div>
    <p v-if="loading" class="muted">Memuat mata pelajaran…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="filtered.length" class="cards-grid">
      <CourseCard v-for="c in filtered" :key="c.id" :course="c" />
    </div>
    <p v-else class="muted">Tidak ada mata pelajaran.</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import CourseCard from '../components/CourseCard.vue'
import { useCourseStore } from '../stores/course'
import { api, type Category } from '../api/client'

const route = useRoute()
const store = useCourseStore()
const search = ref('')
const category = ref(String(route.query.category || ''))
const categories = ref<Category[]>([])
const loading = ref(false)
const error = ref('')

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return store.courses.filter((c) => {
    if (q && !c.title.toLowerCase().includes(q) && !(c.short_introduction || '').toLowerCase().includes(q)) return false
    if (category.value) {
      // backend course rows carry category_id (from c.*) and category_name
      const catId = String(c.category_id ?? '')
      const catName = c.category_name || ''
      if (catId !== category.value && catName !== category.value) return false
    }
    return true
  })
})

function onSearch() {
  // Filtering is client-side via `filtered`; no reload needed.
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    await store.fetchCourses()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat mata pelajaran'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await load()
  try {
    categories.value = await api.get<Category[]>('/api/categories', false)
  } catch {
    categories.value = []
  }
})
</script>
