<template>
  <div class="container section">
    <h1>Rombel</h1>
    <p v-if="loading" class="muted">Memuat rombel…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="batches.length" class="cards-grid">
      <div v-for="b in batches" :key="b.id" class="card">
        <h3>{{ b.name || b.title || 'Rombel' }}</h3>
        <p>{{ b.description || '' }}</p>
        <p class="muted" v-if="b.course_title">Mapel: {{ b.course_title }}</p>
        <p class="muted" v-if="b.start_date">Mulai: {{ formatDateID(b.start_date) }}</p>
        <div class="row-actions">
          <RouterLink :to="`/batches/${b.id}`" class="btn btn-ghost btn-sm">Lihat jadwal</RouterLink>
          <button class="btn btn-primary btn-sm" :disabled="b.enrolled || enrollingId === b.id" @click="enroll(b)">
            {{ b.enrolled ? 'Sudah Gabung' : enrollingId === b.id ? 'Menggabungkan…' : 'Gabung Rombel' }}
          </button>
        </div>
        <p v-if="messages[String(b.id)]" class="success">{{ messages[String(b.id)] }}</p>
        <p v-if="errors[String(b.id)]" class="error">{{ errors[String(b.id)] }}</p>
      </div>
    </div>
    <p v-else class="muted">Belum ada rombel.</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, formatDateID, type Batch } from '../api/client'

const auth = useAuthStore()
const router = useRouter()
const batches = ref<Batch[]>([])
const loading = ref(false)
const error = ref('')
const enrollingId = ref<number | string | null>(null)
const messages = ref<Record<string, string>>({})
const errors = ref<Record<string, string>>({})

async function enroll(b: Batch) {
  if (!auth.isLoggedIn) {
    router.push('/login')
    return
  }
  enrollingId.value = b.id
  errors.value[String(b.id)] = ''
  try {
    await api.post(`/api/batches/${b.id}/enroll`, {})
    b.enrolled = true
    messages.value[String(b.id)] = 'Berhasil gabung rombel.'
  } catch (e) {
    errors.value[String(b.id)] = e instanceof Error ? e.message : 'Gagal gabung'
  } finally {
    enrollingId.value = null
  }
}

onMounted(async () => {
  loading.value = true
  try {
    batches.value = await api.get<Batch[]>('/api/batches', false)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load batches'
  } finally {
    loading.value = false
  }
})
</script>
