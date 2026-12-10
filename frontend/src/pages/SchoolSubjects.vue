<template>
  <div class="container section">
    <div class="detail-head">
      <div>
        <h1>Mata Pelajaran</h1>
        <p class="muted">Mata pelajaran SMP (Kurikulum Merdeka). Hanya admin yang dapat mengelola.</p>
      </div>
      <RouterLink to="/school" class="btn btn-ghost">Dashboard Sekolah</RouterLink>
    </div>

    <p v-if="loading" class="muted">Loading…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else>
      <div class="filters">
        <select v-model="gradeFilter" class="input" @change="load">
          <option value="">Semua tingkat</option>
          <option value="7">Kelas 7</option>
          <option value="8">Kelas 8</option>
          <option value="9">Kelas 9</option>
        </select>
      </div>

      <form v-if="auth.isAdmin" class="form card" @submit.prevent="saveSubject">
        <h3>{{ editingId ? 'Ubah mata pelajaran' : 'Tambah mata pelajaran' }}</h3>
        <label>Kode
          <input v-model="form.code" class="input" placeholder="contoh: MTK" required :disabled="!!editingId" />
        </label>
        <label>Nama
          <input v-model="form.name" class="input" placeholder="contoh: Matematika" required />
        </label>
        <label>Tingkat (kosong = semua tingkat)
          <select v-model="form.grade" class="input">
            <option :value="null">Semua tingkat (7–9)</option>
            <option :value="7">7</option>
            <option :value="8">8</option>
            <option :value="9">9</option>
          </select>
        </label>
        <label>Materi course LMS (opsional)
          <select v-model="form.course_id" class="input">
            <option value="">— Tidak ditautkan —</option>
            <option v-for="c in courses" :key="c.id" :value="String(c.id)">{{ c.title }}</option>
          </select>
        </label>
        <div class="row-actions">
          <button class="btn btn-primary" type="submit" :disabled="saving">Simpan</button>
          <button v-if="editingId" class="btn btn-ghost" type="button" @click="resetForm">Batal</button>
        </div>
        <p v-if="formError" class="error">{{ formError }}</p>
        <p v-if="success" class="success">{{ success }}</p>
      </form>

      <div v-if="subjects.length" class="cards-grid">
        <div v-for="s in subjects" :key="s.id" class="card">
          <span class="badge badge-draft">{{ s.code }}</span>
          <h3>{{ s.name }}</h3>
          <p class="muted">
            {{ s.grade ? `Kelas ${s.grade}` : 'Semua tingkat (7–9)' }}
            <span v-if="s.course_title"> · Materi: {{ s.course_title }}</span>
          </p>
          <div v-if="auth.isAdmin" class="row-actions">
            <button class="btn btn-primary btn-sm" @click="startEdit(s)">Ubah</button>
            <button
              class="btn btn-ghost btn-sm"
              :disabled="acting === String(s.id)"
              @click="removeSubject(s)"
            >Hapus</button>
          </div>
        </div>
      </div>
      <p v-else class="muted">Belum ada mata pelajaran.</p>
      <p v-if="actionError" class="error">{{ actionError }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, type Course, type SchoolSubject } from '../api/client'

const auth = useAuthStore()
const subjects = ref<SchoolSubject[]>([])
const courses = ref<Course[]>([])
const loading = ref(false)
const error = ref('')
const formError = ref('')
const actionError = ref('')
const success = ref('')
const saving = ref(false)
const acting = ref('')
const gradeFilter = ref('')
const editingId = ref('')
const form = ref({ code: '', name: '', grade: null as number | null, course_id: '' })

async function load() {
  loading.value = true
  error.value = ''
  try {
    await auth.fetchMe()
    const qs = gradeFilter.value ? `?grade=${gradeFilter.value}` : ''
    subjects.value = await api.get<SchoolSubject[]>(`/api/school/subjects${qs}`)
    if (auth.isAdmin) {
      courses.value = await api.get<Course[]>('/api/courses')
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat mata pelajaran'
  } finally {
    loading.value = false
  }
}

function resetForm() {
  editingId.value = ''
  form.value = { code: '', name: '', grade: null, course_id: '' }
}

function startEdit(s: SchoolSubject) {
  editingId.value = String(s.id)
  form.value = {
    code: s.code,
    name: s.name,
    grade: s.grade ?? null,
    course_id: s.course_id ? String(s.course_id) : '',
  }
}

async function saveSubject() {
  saving.value = true
  formError.value = ''
  success.value = ''
  try {
    const payload = {
      code: form.value.code.trim().toUpperCase(),
      name: form.value.name.trim(),
      grade: form.value.grade,
      course_id: form.value.course_id || null,
    }
    if (editingId.value) {
      await api.patch(`/api/school/subjects/${editingId.value}`, payload)
      success.value = 'Mata pelajaran diperbarui.'
    } else {
      await api.post('/api/school/subjects', payload)
      success.value = 'Mata pelajaran ditambahkan.'
    }
    resetForm()
    await load()
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Gagal menyimpan mata pelajaran'
  } finally {
    saving.value = false
  }
}

async function removeSubject(s: SchoolSubject) {
  if (!window.confirm(`Hapus mata pelajaran ${s.name}? Mata pelajaran yang sudah dipakai di kelas tidak bisa dihapus.`)) return
  acting.value = String(s.id)
  actionError.value = ''
  try {
    await api.del(`/api/school/subjects/${s.id}`)
    subjects.value = subjects.value.filter((x) => String(x.id) !== String(s.id))
    success.value = `${s.name} dihapus.`
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Gagal menghapus mata pelajaran'
  } finally {
    acting.value = ''
  }
}

onMounted(load)
</script>
