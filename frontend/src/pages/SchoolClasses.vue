<template>
  <div class="container section">
    <div class="detail-head">
      <div>
        <h1>Kelas (Rombel)</h1>
        <p class="muted">Daftar rombel per tahun ajaran. Admin dapat menambah kelas baru.</p>
      </div>
      <RouterLink to="/school" class="btn btn-ghost">Dashboard Sekolah</RouterLink>
    </div>

    <p v-if="loading" class="muted">Loading…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else>
      <div v-if="activeYear" class="card">
        <span class="badge badge-success">Tahun ajaran aktif</span>
        <h3>{{ activeYear.name }}</h3>
        <p class="muted">Semester {{ activeYear.active_semester?.name || '—' }}</p>
      </div>

      <div class="filters">
        <select v-model="yearFilter" class="input" @change="loadClasses">
          <option value="">Semua tahun ajaran</option>
          <option v-for="y in years" :key="y.id" :value="String(y.id)">{{ y.name }}</option>
        </select>
        <select v-model="gradeFilter" class="input" @change="loadClasses">
          <option value="">Semua tingkat</option>
          <option value="7">Kelas 7</option>
          <option value="8">Kelas 8</option>
          <option value="9">Kelas 9</option>
        </select>
      </div>

      <form v-if="auth.isAdmin" class="form card" @submit.prevent="createClass">
        <h3>Tambah kelas baru</h3>
        <label>Tahun ajaran
          <select v-model="form.academic_year_id" class="input" required>
            <option value="" disabled>Pilih tahun ajaran</option>
            <option v-for="y in years" :key="y.id" :value="String(y.id)">{{ y.name }}</option>
          </select>
        </label>
        <label>Tingkat
          <select v-model.number="form.grade" class="input" required>
            <option :value="7">7</option>
            <option :value="8">8</option>
            <option :value="9">9</option>
          </select>
        </label>
        <label>Nama kelas
          <input v-model="form.name" class="input" placeholder="contoh: 7B" required />
        </label>
        <label>Wali kelas
          <select v-model="form.homeroom_teacher_id" class="input">
            <option value="">— Belum ditentukan —</option>
            <option v-for="t in teachers" :key="t.id" :value="String(t.id)">{{ t.name }} ({{ t.email }})</option>
          </select>
        </label>
        <label>Kapasitas
          <input v-model.number="form.capacity" type="number" min="1" class="input" />
        </label>
        <button class="btn btn-primary" type="submit" :disabled="creating">Buat kelas</button>
        <p v-if="formError" class="error">{{ formError }}</p>
        <p v-if="success" class="success">{{ success }}</p>
      </form>

      <div v-if="classes.length" class="cards-grid">
        <div v-for="c in classes" :key="c.id" class="card">
          <span class="badge badge-draft">Kelas {{ c.grade }}</span>
          <h3>{{ c.name }}</h3>
          <p class="muted">{{ c.academic_year_name || '' }} · {{ c.student_count ?? 0 }} siswa</p>
          <p v-if="c.homeroom_teacher_name" class="muted">Wali kelas: {{ c.homeroom_teacher_name }}</p>
          <p v-else class="muted">Wali kelas belum ditentukan</p>
          <div class="row-actions">
            <RouterLink :to="`/school/classes/${c.id}`" class="btn btn-primary btn-sm">Buka kelas</RouterLink>
            <button
              v-if="auth.isAdmin"
              class="btn btn-ghost btn-sm"
              :disabled="acting === String(c.id)"
              @click="removeClass(c)"
            >Hapus</button>
          </div>
        </div>
      </div>
      <p v-else class="muted">Belum ada kelas untuk filter ini.</p>
      <p v-if="actionError" class="error">{{ actionError }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, type SchoolClass, type SchoolYear, type User } from '../api/client'

const auth = useAuthStore()
const years = ref<SchoolYear[]>([])
const activeYear = ref<SchoolYear | null>(null)
const classes = ref<SchoolClass[]>([])
const teachers = ref<User[]>([])
const loading = ref(false)
const error = ref('')
const formError = ref('')
const actionError = ref('')
const success = ref('')
const creating = ref(false)
const acting = ref('')
const yearFilter = ref('')
const gradeFilter = ref('')
const form = ref({ academic_year_id: '', grade: 7, name: '', homeroom_teacher_id: '', capacity: 32 })

async function loadClasses() {
  const params = new URLSearchParams()
  if (yearFilter.value) params.set('academic_year_id', yearFilter.value)
  if (gradeFilter.value) params.set('grade', gradeFilter.value)
  const qs = params.toString()
  classes.value = await api.get<SchoolClass[]>(`/api/school/classes${qs ? `?${qs}` : ''}`)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    await auth.fetchMe()
    years.value = await api.get<SchoolYear[]>('/api/school/years')
    activeYear.value = await api.get<SchoolYear | null>('/api/school/years/active')
    if (activeYear.value) form.value.academic_year_id = String(activeYear.value.id)
    if (auth.isAdmin) {
      teachers.value = await api.get<User[]>('/api/school/users?role=instructor')
    }
    await loadClasses()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat kelas'
  } finally {
    loading.value = false
  }
}

async function createClass() {
  creating.value = true
  formError.value = ''
  success.value = ''
  try {
    const created = await api.post<SchoolClass>('/api/school/classes', {
      academic_year_id: form.value.academic_year_id,
      grade: form.value.grade,
      name: form.value.name.trim(),
      homeroom_teacher_id: form.value.homeroom_teacher_id || null,
      capacity: form.value.capacity,
    })
    success.value = `Kelas ${created.name} berhasil dibuat.`
    form.value.name = ''
    form.value.homeroom_teacher_id = ''
    await loadClasses()
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Gagal membuat kelas'
  } finally {
    creating.value = false
  }
}

async function removeClass(c: SchoolClass) {
  if (!window.confirm(`Hapus kelas ${c.name}? Kelas yang masih punya siswa tidak bisa dihapus.`)) return
  acting.value = String(c.id)
  actionError.value = ''
  try {
    await api.del(`/api/school/classes/${c.id}`)
    classes.value = classes.value.filter((x) => String(x.id) !== String(c.id))
    success.value = `Kelas ${c.name} dihapus.`
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Gagal menghapus kelas'
  } finally {
    acting.value = ''
  }
}

onMounted(load)
</script>
