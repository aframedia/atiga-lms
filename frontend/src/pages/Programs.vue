<template>
  <div class="container section">
    <h1>Program</h1>
    <p class="muted">Jalur belajar pilihan yang menggabungkan beberapa mapel.</p>
    <p v-if="loading" class="muted">Memuat program…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="programs.length" class="cards-grid">
      <div v-for="p in programs" :key="p.id" class="card">
        <h3>{{ p.title }}</h3>
        <p>{{ p.description || '' }}</p>
        <p class="muted">{{ p.course_count ?? (p.courses || []).length }} mapel · {{ p.status }}</p>
        <div v-if="(p.courses || []).length">
          <ul>
            <li v-for="c in p.courses" :key="c.id">
              <RouterLink :to="`/courses/${c.slug}`">{{ c.title }}</RouterLink>
            </li>
          </ul>
        </div>
        <button v-else class="btn btn-ghost" @click="loadDetail(p)">Lihat mapel</button>
      </div>
    </div>
    <p v-else class="muted">Belum ada program.</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api, type Program } from '../api/client'

const programs = ref<Program[]>([])
const loading = ref(false)
const error = ref('')

async function loadDetail(p: Program) {
  try {
    const detail = await api.get<Program>(`/api/programs/${p.slug}`)
    p.courses = detail.courses ?? []
    p.course_count = (detail.courses ?? []).length
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load program'
  }
}

onMounted(async () => {
  loading.value = true
  try {
    programs.value = await api.get<Program[]>('/api/programs', false)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load programs'
  } finally {
    loading.value = false
  }
})
</script>
