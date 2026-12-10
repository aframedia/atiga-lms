<template>
  <div class="container section">
    <h1>Verify Certificate</h1>
    <p v-if="loading" class="muted">Checking certificate…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="cert" class="card cert-card">
      <p class="cert-valid">✓ Valid certificate</p>
      <p><strong>{{ cert.user_name || 'Student' }}</strong> has successfully completed</p>
      <h2>{{ cert.course_title || 'Mapel' }}</h2>
      <p class="muted">Certificate ID: {{ cert.certificate_id }}</p>
      <p class="muted">Diterbitkan: {{ formatDateID(cert.issued_at) || '—' }}</p>
      <div class="row-actions">
        <a class="btn btn-primary" :href="`/api/certificates/${cert.certificate_id}/pdf`" target="_blank" rel="noopener">Download PDF</a>
      </div>
    </div>
    <p v-else class="error">Certificate not found or invalid.</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api, formatDateID } from '../api/client'

interface VerifiedCertificate {
  valid?: boolean
  certificate_id?: string
  user_name?: string
  course_title?: string
  issued_at?: string
}

const route = useRoute()
const cert = ref<VerifiedCertificate | null>(null)
const loading = ref(false)
const error = ref('')

onMounted(async () => {
  loading.value = true
  try {
    const data = await api.get<VerifiedCertificate>(`/api/certificates/${String(route.params.certificateId)}`, false)
    cert.value = data.valid ? data : null
  } catch {
    cert.value = null
  } finally {
    loading.value = false
  }
})
</script>
