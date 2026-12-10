<template>
  <div class="container section">
    <RouterLink to="/school/classes" class="btn btn-ghost">← Semua kelas</RouterLink>
    <p v-if="loading" class="muted">Loading…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else-if="cls">
      <div class="detail-head">
        <div>
          <h1>Kelas {{ cls.name }}</h1>
          <p class="muted">
            Kelas {{ cls.grade }} · {{ cls.academic_year_name || '' }} ·
            {{ cls.student_count ?? 0 }} siswa · Kapasitas {{ cls.capacity ?? 32 }}
          </p>
          <p v-if="cls.homeroom_teacher_name" class="muted">Wali kelas: {{ cls.homeroom_teacher_name }}</p>
          <p v-else class="muted">Wali kelas belum ditentukan</p>
        </div>
        <RouterLink
          v-if="auth.isInstructor"
          :to="`/school/attendance?class=${cls.id}`"
          class="btn btn-primary"
        >Absensi</RouterLink>
        <RouterLink
          v-if="auth.isInstructor"
          :to="`/school/grades?class=${cls.id}`"
          class="btn btn-primary"
        >Rapor</RouterLink>
      </div>
      <p v-if="success" class="success">{{ success }}</p>
      <p v-if="actionError" class="error">{{ actionError }}</p>

      <div class="section">
        <h2>Siswa</h2>
        <div v-if="cls.students?.length" class="cards-grid">
          <div v-for="s in cls.students" :key="s.student_id" class="card">
            <h3>{{ s.student_name }}</h3>
            <p class="muted">{{ s.student_email || '' }}</p>
            <button
              v-if="auth.isAdmin"
              class="btn btn-ghost btn-sm"
              :disabled="acting === String(s.student_id)"
              @click="removeStudent(s)"
            >Keluarkan dari kelas</button>
          </div>
        </div>
        <p v-else class="muted">Belum ada siswa di kelas ini.</p>
        <form v-if="auth.isAdmin" class="form card" @submit.prevent="addStudent">
          <h3>Tambah siswa</h3>
          <label>Siswa
            <select v-model="studentId" class="input" required>
              <option value="" disabled>Pilih siswa</option>
              <option v-for="s in students" :key="s.id" :value="String(s.id)">{{ s.name }} ({{ s.email }})</option>
            </select>
          </label>
          <button class="btn btn-primary" type="submit" :disabled="addingStudent">Tambah ke kelas</button>
        </form>
      </div>

      <div class="section">
        <h2>Mata pelajaran</h2>
        <div v-if="cls.subjects?.length" class="cards-grid">
          <div v-for="s in cls.subjects" :key="s.subject_id" class="card">
            <span class="badge badge-draft">{{ s.subject_code || '' }}</span>
            <h3>{{ s.subject_name }}</h3>
            <p class="muted">Guru: {{ s.teacher_name || 'Belum ditentukan' }}</p>
            <button
              v-if="auth.isAdmin"
              class="btn btn-ghost btn-sm"
              :disabled="acting === String(s.subject_id)"
              @click="removeSubject(s)"
            >Hapus dari kelas</button>
          </div>
        </div>
        <p v-else class="muted">Belum ada mata pelajaran di kelas ini.</p>
        <form v-if="auth.isAdmin" class="form card" @submit.prevent="assignSubject">
          <h3>Tambah / ubah guru mata pelajaran</h3>
          <label>Mata pelajaran
            <select v-model="subjectId" class="input" required>
              <option value="" disabled>Pilih mata pelajaran</option>
              <option v-for="s in subjects" :key="s.id" :value="String(s.id)">{{ s.code }} — {{ s.name }}</option>
            </select>
          </label>
          <label>Guru pengajar
            <select v-model="teacherId" class="input">
              <option value="">— Belum ditentukan —</option>
              <option v-for="t in teachers" :key="t.id" :value="String(t.id)">{{ t.name }} ({{ t.email }})</option>
            </select>
          </label>
          <button class="btn btn-primary" type="submit" :disabled="assigning">Simpan</button>
        </form>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, type SchoolClass, type SchoolClassStudent, type SchoolClassSubject, type SchoolSubject, type User } from '../api/client'

const auth = useAuthStore()
const route = useRoute()
const cls = ref<SchoolClass | null>(null)
const students = ref<User[]>([])
const teachers = ref<User[]>([])
const subjects = ref<SchoolSubject[]>([])
const loading = ref(false)
const error = ref('')
const success = ref('')
const actionError = ref('')
const acting = ref('')
const studentId = ref('')
const subjectId = ref('')
const teacherId = ref('')
const addingStudent = ref(false)
const assigning = ref(false)

const classId = String(route.params.id)

async function load() {
  loading.value = true
  error.value = ''
  try {
    await auth.fetchMe()
    cls.value = await api.get<SchoolClass>(`/api/school/classes/${classId}`)
    if (auth.isAdmin) {
      const [st, te, sub] = await Promise.all([
        api.get<User[]>('/api/school/users?role=student'),
        api.get<User[]>('/api/school/users?role=instructor'),
        api.get<SchoolSubject[]>('/api/school/subjects'),
      ])
      students.value = st
      teachers.value = te
      subjects.value = sub
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat kelas'
  } finally {
    loading.value = false
  }
}

async function addStudent() {
  addingStudent.value = true
  success.value = ''
  actionError.value = ''
  try {
    await api.post(`/api/school/classes/${classId}/students`, { student_id: studentId.value })
    success.value = 'Siswa ditambahkan ke kelas.'
    studentId.value = ''
    await load()
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Gagal menambah siswa'
  } finally {
    addingStudent.value = false
  }
}

async function removeStudent(s: SchoolClassStudent) {
  if (!window.confirm(`Keluarkan ${s.student_name} dari kelas ini?`)) return
  acting.value = String(s.student_id)
  actionError.value = ''
  success.value = ''
  try {
    await api.del(`/api/school/classes/${classId}/students/${s.student_id}`)
    success.value = `${s.student_name} dikeluarkan dari kelas.`
    await load()
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Gagal mengeluarkan siswa'
  } finally {
    acting.value = ''
  }
}

async function assignSubject() {
  assigning.value = true
  success.value = ''
  actionError.value = ''
  try {
    await api.post(`/api/school/classes/${classId}/subjects`, {
      subject_id: subjectId.value,
      teacher_id: teacherId.value || null,
    })
    success.value = 'Mata pelajaran disimpan.'
    subjectId.value = ''
    teacherId.value = ''
    await load()
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Gagal menyimpan mata pelajaran'
  } finally {
    assigning.value = false
  }
}

async function removeSubject(s: SchoolClassSubject) {
  if (!window.confirm(`Hapus ${s.subject_name} dari kelas ini?`)) return
  acting.value = String(s.subject_id)
  actionError.value = ''
  success.value = ''
  try {
    await api.del(`/api/school/classes/${classId}/subjects/${s.subject_id}`)
    success.value = `${s.subject_name} dihapus dari kelas.`
    await load()
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Gagal menghapus mata pelajaran'
  } finally {
    acting.value = ''
  }
}

onMounted(load)
</script>
