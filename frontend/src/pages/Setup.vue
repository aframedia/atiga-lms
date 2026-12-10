<template>
  <div class="container section">
    <h1>Pengaturan Awal</h1>
    <p class="muted">Periksa bahwa sistem ATIGA LMS berjalan, dan cara menjalankannya.</p>

    <div class="card">
      <h3>Status backend</h3>
      <p v-if="checking" class="muted">Memeriksa…</p>
      <p v-else-if="health">
        API: <strong>{{ health.status }}</strong> ·
        Database: <strong>{{ health.db }}</strong>
      </p>
      <p v-else-if="healthError" class="error">{{ healthError }}</p>
      <button class="btn btn-ghost" @click="checkHealth">Periksa lagi</button>
      <p v-if="health && health.db === 'unavailable'" class="error">
        MariaDB is not reachable. Start it natively (see below) and run the migration + seed.
      </p>
    </div>

    <div class="card">
      <h3>Jalankan secara lokal (instalasi native)</h3>
      <ol>
        <li>Install MariaDB natively: <code>sudo apt install mariadb-server mariadb-client</code> (Ubuntu/Debian) or <code>brew install mariadb</code> (macOS), then <code>CREATE DATABASE lms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;</code></li>
        <li><code>cp .env.example .env</code> and set your DB password + JWT_SECRET.</li>
        <li>Backend: <code>cd backend && bun install && bun run db:migrate && bun run db:seed</code></li>
        <li>Frontend: <code>cd frontend && bun install</code></li>
        <li>Dev servers: backend on <code>http://localhost:3000</code>, frontend on <code>http://localhost:5173</code>.</li>
      </ol>
    </div>

    <div class="card">
      <h3>Akun contoh (kata sandi semuanya: password123)</h3>
      <ul>
        <li>Admin — admin@lms.local</li>
        <li>Instructor — instructor@lms.local</li>
        <li>Student — student1@lms.local</li>
        <li>Student — student2@lms.local</li>
      </ul>
      <RouterLink to="/login" class="btn btn-primary">Ke halaman masuk</RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const health = ref<{ status: string; db: string } | null>(null)
const healthError = ref('')
const checking = ref(false)

async function checkHealth() {
  checking.value = true
  health.value = null
  healthError.value = ''
  try {
    const res = await fetch(`${API_BASE}/health`)
    if (!res.ok) throw new Error(`Backend returned ${res.status}`)
    health.value = (await res.json()) as { status: string; db: string }
  } catch (e) {
    healthError.value = e instanceof Error ? e.message : 'Backend is not reachable'
  } finally {
    checking.value = false
  }
}

onMounted(checkHealth)
</script>
