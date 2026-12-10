<template>
  <div class="container section">
    <div class="detail-head">
      <div>
        <h1>Sekolah</h1>
        <p class="muted">Tahun ajaran, rombel, dan mata pelajaran SMP.</p>
      </div>
      <RouterLink to="/school/classes" class="btn btn-primary">Lihat Kelas</RouterLink>
    </div>

    <p v-if="loading" class="muted">Loading…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else>
      <div v-if="activeYear" class="card">
        <span class="badge badge-success">Tahun ajaran aktif</span>
        <h3>{{ activeYear.name }}</h3>
        <p class="muted">
          Semester {{ activeYear.active_semester?.name || '—' }}
          <span v-if="activeYear.start_date"> · {{ formatDateID(activeYear.start_date) }} s.d. {{ formatDateID(activeYear.end_date) || '—' }}</span>
        </p>
      </div>
      <div v-else class="card">
        <p class="muted">Belum ada tahun ajaran aktif. Admin dapat membuatnya di halaman Kelas.</p>
      </div>

      <div v-if="auth.isAdmin" class="cards-grid section">
        <div class="card stat-card">
          <span class="stat-label">Kelas (rombel)</span>
          <span class="stat-value">{{ counts.classes }}</span>
        </div>
        <div class="card stat-card">
          <span class="stat-label">Siswa terdaftar di kelas</span>
          <span class="stat-value">{{ counts.students }}</span>
        </div>
        <div class="card stat-card">
          <span class="stat-label">Mata pelajaran</span>
          <span class="stat-value">{{ counts.subjects }}</span>
        </div>
        <div class="card stat-card">
          <span class="stat-label">Guru</span>
          <span class="stat-value">{{ counts.teachers }}</span>
        </div>
      </div>

      <div v-if="myClasses.length" class="section">
        <h2>Kelas saya</h2>
        <div class="cards-grid">
          <div v-for="c in myClasses" :key="c.id" class="card">
            <span class="badge badge-draft">Kelas {{ c.grade }}</span>
            <h3>{{ c.name }}</h3>
            <p class="muted">{{ c.academic_year_name || '' }} · {{ c.student_count ?? 0 }} siswa</p>
            <p v-if="c.homeroom_teacher_name" class="muted">Wali kelas: {{ c.homeroom_teacher_name }}</p>
            <RouterLink :to="`/school/classes/${c.id}`" class="btn btn-primary btn-sm">Buka kelas</RouterLink>
          </div>
        </div>
      </div>
      <p v-else-if="auth.isInstructor" class="muted">Anda belum menjadi wali kelas atau guru mapel di kelas mana pun.</p>

      <div class="dashboard-links">
        <RouterLink to="/school/attendance" class="btn btn-primary">Absensi</RouterLink>
        <RouterLink to="/school/classes" class="btn btn-ghost">Semua kelas</RouterLink>
        <RouterLink v-if="auth.isAdmin" to="/school/subjects" class="btn btn-ghost">Mata pelajaran</RouterLink>
        <RouterLink to="/school/graduate-profile" class="btn btn-ghost">Profil Lulusan</RouterLink>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, formatDateID, type SchoolClass, type SchoolYear } from '../api/client'

const auth = useAuthStore()
const activeYear = ref<SchoolYear | null>(null)
const myClasses = ref<SchoolClass[]>([])
const counts = ref({ classes: 0, students: 0, subjects: 0, teachers: 0 })
const loading = ref(false)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    await auth.fetchMe()
    activeYear.value = await api.get<SchoolYear | null>('/api/school/years/active')
    if (auth.isInstructor) {
      myClasses.value = await api.get<SchoolClass[]>('/api/school/my-classes')
    }
    if (auth.isAdmin) {
      const [classes, subjects, teachers] = await Promise.all([
        api.get<SchoolClass[]>('/api/school/classes'),
        api.get('/api/school/subjects'),
        api.get<Array<unknown>>('/api/school/users?role=instructor'),
      ])
      counts.value = {
        classes: classes.length,
        students: classes.reduce((n, c) => n + Number(c.student_count ?? 0), 0),
        subjects: Array.isArray(subjects) ? subjects.length : 0,
        teachers: teachers.length,
      }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat data sekolah'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>
