<template>
  <div class="container section">
    <h1>Profil</h1>
    <p v-if="loading" class="muted">Memuat profil…</p>
    <div v-else>
      <div class="card">
        <p><strong>Nama:</strong> {{ auth.user?.name || '—' }}</p>
        <p><strong>Email:</strong> {{ auth.user?.email || '—' }}</p>
        <p><strong>Peran:</strong> {{ auth.user?.role || 'student' }}</p>
      </div>
      <h2>Mapel yang saya ikuti</h2>
      <div v-if="enrollments.length" class="cards-grid">
        <div v-for="e in enrollments" :key="e.id" class="card">
          <h3>{{ enrollmentTitle(e) }}</h3>
          <ProgressBar :percent="progressMap[String(e.course_id)] || 0" />
          <RouterLink v-if="e.course_slug || e.slug" :to="`/courses/${e.course_slug || e.slug}`">Lanjutkan belajar</RouterLink>
        </div>
      </div>
      <p v-else class="muted">Belum ada mapel yang diikuti.</p>
      <h2>Sertifikat saya</h2>
      <div v-if="certificates.length">
        <div v-for="c in certificates" :key="c.id" class="card">
          <p><strong>{{ c.course_title || c.course?.title || 'Mapel' }}</strong></p>
          <p class="muted">{{ c.certificate_id || '' }} · {{ formatDateID(c.issued_at) }}</p>
          <div class="row-actions">
            <a v-if="c.pdf_url" class="btn btn-primary" :href="c.pdf_url" target="_blank" rel="noopener">Download PDF</a>
            <RouterLink v-if="c.verify_url" class="btn btn-ghost" :to="c.verify_url">Verify</RouterLink>
          </div>
        </div>
      </div>
      <p v-else class="muted">Belum ada sertifikat.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import ProgressBar from '../components/ProgressBar.vue'
import { useAuthStore } from '../stores/auth'
import { api, formatDateID, type Certificate, type Enrollment } from '../api/client'

const auth = useAuthStore()
const enrollments = ref<Enrollment[]>([])
const certificates = ref<Certificate[]>([])
const progressMap = ref<Record<string, number>>({})
const loading = ref(false)

function enrollmentTitle(e: Enrollment) {
  return e.course_title || e.course?.title || 'Mapel'
}

onMounted(async () => {
  loading.value = true
  await auth.fetchMe()
  try {
    enrollments.value = await api.get<Enrollment[]>('/api/me/enrollments')
    // enrollments carry no progress; fetch it per course
    for (const e of enrollments.value) {
      if (e.course_id === undefined) continue
      try {
        const p = await api.get<{ percent?: number }>(`/api/courses/${e.course_id}/progress`)
        progressMap.value[String(e.course_id)] = p.percent ?? 0
      } catch {
        progressMap.value[String(e.course_id)] = 0
      }
    }
  } catch {
    enrollments.value = []
  }
  try {
    certificates.value = await api.get<Certificate[]>('/api/me/certificates')
  } catch {
    certificates.value = []
  }
  loading.value = false
})
</script>
