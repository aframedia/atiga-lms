<template>
  <div class="container section">
    <h1>Rapor</h1>
    <p class="muted">Rapor semester: nilai akhir per mapel, kehadiran, dan Profil Lulusan.</p>

    <!-- Pemilih siswa: hanya saat rute tanpa :id dan peran guru/admin -->
    <div v-if="needPicker" class="card">
      <div class="form-row">
        <label>Kelas
          <select v-model="pickerClassId" class="input" @change="loadPickerStudents">
            <option value="" disabled>Pilih kelas</option>
            <option v-for="c in classes" :key="c.id" :value="String(c.id)">
              {{ c.name }} (Kelas {{ c.grade }})
            </option>
          </select>
        </label>
        <label>Siswa
          <select v-model="pickerStudentId" class="input" @change="openPickerStudent">
            <option value="" disabled>Pilih siswa</option>
            <option v-for="s in pickerStudents" :key="s.student_id" :value="String(s.student_id)">
              {{ s.student_name }}
            </option>
          </select>
        </label>
      </div>
      <p v-if="pickerError" class="error">{{ pickerError }}</p>
    </div>

    <!-- Pemilih anak: orang tua dengan lebih dari satu anak -->
    <div v-if="children.length > 1" class="card">
      <div class="form-row">
        <label>Anak
          <select v-model="selectedChildId" class="input" @change="openChild">
            <option v-for="ch in children" :key="ch.student_id" :value="String(ch.student_id)">
              {{ ch.student_name }}{{ ch.class_name ? ` — Kelas ${ch.class_name}` : '' }}
            </option>
          </select>
        </label>
      </div>
    </div>

    <p v-if="loading" class="muted">Memuat rapor…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else-if="rapor">
      <div class="card">
        <div class="form-row">
          <label>Semester
            <select v-model="selectedSemesterId" class="input" @change="loadRapor(currentStudentId)">
              <option v-for="s in semesters" :key="s.id" :value="String(s.id)">
                {{ s.name }}{{ s.is_active ? ' (aktif)' : '' }}
              </option>
            </select>
          </label>
          <button class="btn btn-primary" type="button" :disabled="downloading" @click="downloadPdf">
            {{ downloading ? 'Mengunduh…' : 'Unduh PDF' }}
          </button>
        </div>
        <p v-if="downloadError" class="error">{{ downloadError }}</p>
      </div>

      <div class="section">
        <h2>{{ rapor.student.name }}</h2>
        <p class="muted">
          Kelas {{ rapor.class.name }} · Semester {{ rapor.semester.name }} ·
          Tahun Ajaran {{ rapor.semester.academic_year_name || rapor.class.academic_year_name || '' }}
          <span v-if="rapor.class.homeroom_teacher_name"> · Wali kelas: {{ rapor.class.homeroom_teacher_name }}</span>
        </p>
      </div>

      <div class="section">
        <h2>Nilai akhir</h2>
        <div class="gp-table-wrap">
          <table class="gp-table">
            <thead>
              <tr>
                <th>Mapel</th>
                <th>KKM</th>
                <th>Nilai</th>
                <th>Predikat</th>
                <th>Deskripsi</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in rapor.subjects" :key="s.subject_id">
                <td>{{ s.subject_name }} ({{ s.subject_code }})</td>
                <td>{{ s.kkm }}</td>
                <td><b>{{ s.final === null ? '—' : s.final }}</b></td>
                <td>{{ s.predicate ?? '—' }}</td>
                <td class="desc-cell">{{ s.description }}</td>
                <td>
                  <span v-if="s.tuntas === null" class="muted">—</span>
                  <span v-else :class="['badge', s.tuntas ? 'badge-success' : 'badge-draft']">
                    {{ s.tuntas ? 'Tuntas' : 'Belum tuntas' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="section">
        <h2>Kehadiran</h2>
        <div class="card">
          <p class="att-summary">
            <span>Hadir <b>{{ rapor.attendance.H }}</b></span>
            <span>Sakit <b>{{ rapor.attendance.S }}</b></span>
            <span>Izin <b>{{ rapor.attendance.I }}</b></span>
            <span>Alpa <b>{{ rapor.attendance.A }}</b></span>
            <span v-if="rapor.attendance.total">· {{ rapor.attendance.percent_present }}% hadir dari {{ rapor.attendance.total }} pertemuan</span>
            <span v-else>· belum ada absensi semester ini</span>
          </p>
        </div>
      </div>

      <div class="section">
        <h2>Profil Lulusan</h2>
        <div class="cards-grid">
          <div v-for="d in rapor.graduate_profile" :key="d.id" class="card">
            <span class="badge badge-draft">{{ d.code }}</span>
            <h3>{{ d.name }}</h3>
            <p class="muted">{{ d.description }}</p>
            <p>
              <b>{{ d.level ? `${d.level} — ${d.level_label || ''}` : 'Belum dinilai' }}</b>
            </p>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import {
  api,
  downloadUpload,
  type Child,
  type GradeMatrix,
  type Rapor,
  type SchoolClass,
  type SchoolSemester,
  type SchoolYear,
} from '../api/client'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const rapor = ref<Rapor | null>(null)
const currentStudentId = ref('')
const loading = ref(false)
const error = ref('')
const semesters = ref<SchoolSemester[]>([])
const selectedSemesterId = ref('')
const downloading = ref(false)
const downloadError = ref('')

const children = ref<Child[]>([])
const selectedChildId = ref('')
const needPicker = ref(false)
const classes = ref<SchoolClass[]>([])
const pickerClassId = ref('')
const pickerStudents = ref<GradeMatrix['students']>([])
const pickerStudentId = ref('')
const pickerError = ref('')

function studentIdFromRoute(): string {
  return typeof route.params.id === 'string' ? route.params.id : ''
}

async function loadSemesters() {
  const activeYear = await api.get<SchoolYear | null>('/api/school/years/active')
  if (!activeYear) return
  const list = await api.get<SchoolSemester[]>(`/api/school/years/${activeYear.id}/semesters`)
  semesters.value = list
  const active = list.find((s) => s.is_active) ?? activeYear.active_semester ?? list[0]
  if (active) selectedSemesterId.value = String(active.id)
}

async function loadRapor(id?: string) {
  const studentId = id ?? studentIdFromRoute()
  if (!studentId) return
  currentStudentId.value = studentId
  loading.value = true
  error.value = ''
  try {
    const params = selectedSemesterId.value
      ? `?semester_id=${selectedSemesterId.value}`
      : ''
    rapor.value = await api.get<Rapor>(`/api/school/students/${studentId}/rapor${params}`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat rapor'
    rapor.value = null
  } finally {
    loading.value = false
  }
}

// /school/rapor dan /school/students/:id/rapor memakai komponen yang sama:
// pergantian :id tidak menjalankan ulang onMounted, jadi pantau paramnya.
watch(
  () => route.params.id,
  (id) => {
    if (typeof id === 'string' && id) void loadRapor(id)
  },
)

async function downloadPdf() {
  const id = currentStudentId.value || studentIdFromRoute()
  if (!id || !rapor.value) return
  downloading.value = true
  downloadError.value = ''
  try {
    const params = selectedSemesterId.value
      ? `?semester_id=${selectedSemesterId.value}`
      : ''
    const name = rapor.value.student.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'siswa'
    await downloadUpload(
      `/api/school/students/${id}/rapor.pdf${params}`,
      `rapor-${name}-${(rapor.value.semester.name || 'semester').toLowerCase()}.pdf`,
    )
  } catch (e) {
    downloadError.value = e instanceof Error ? e.message : 'Gagal mengunduh PDF'
  } finally {
    downloading.value = false
  }
}

async function loadPickerStudents() {
  pickerStudents.value = []
  pickerStudentId.value = ''
  pickerError.value = ''
  if (!pickerClassId.value || !selectedSemesterId.value) return
  try {
    const data = await api.get<GradeMatrix>(
      `/api/school/classes/${pickerClassId.value}/grades?semester_id=${selectedSemesterId.value}`,
    )
    pickerStudents.value = data.students || []
    if (!pickerStudents.value.length) pickerError.value = 'Belum ada siswa di kelas ini.'
  } catch (e) {
    pickerError.value = e instanceof Error ? e.message : 'Gagal memuat siswa'
  }
}

function openPickerStudent() {
  if (pickerStudentId.value) {
    needPicker.value = false
    void router.replace(`/school/students/${pickerStudentId.value}/rapor`)
  }
}

function openChild() {
  if (selectedChildId.value) {
    void router.replace(`/school/students/${selectedChildId.value}/rapor`)
  }
}

onMounted(async () => {
  loading.value = true
  try {
    await auth.fetchMe()
    await loadSemesters()
    const id = studentIdFromRoute()
    if (id) {
      await loadRapor(id)
      return
    }
    const role = auth.user?.role
    if (role === 'student') {
      await router.replace(`/school/students/${auth.user!.id}/rapor`)
      return
    }
    if (role === 'parent') {
      children.value = await api.get<Child[]>('/api/school/my-children')
      if (!children.value.length) {
        error.value = 'Belum ada anak yang terhubung ke akun ini.'
        return
      }
      selectedChildId.value = String(children.value[0].student_id)
      await loadRapor(selectedChildId.value)
      return
    }
    // Guru/admin tanpa :id: pilih kelas lalu siswa.
    needPicker.value = true
    classes.value = await api.get<SchoolClass[]>('/api/school/my-classes')
    if (classes.value.length === 1) {
      pickerClassId.value = String(classes.value[0].id)
      await loadPickerStudents()
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat rapor'
  } finally {
    loading.value = false
  }
})
</script>
