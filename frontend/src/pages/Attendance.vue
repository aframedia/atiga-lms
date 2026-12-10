<template>
  <div class="container section">
    <h1>Absensi</h1>
    <p class="muted">Catat kehadiran siswa per pertemuan mapel: Hadir, Sakit, Izin, atau Alpa.</p>

    <p v-if="loading" class="muted">Memuat…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else>
      <div class="card">
        <div class="form-row">
          <label>Kelas
            <select v-model="selectedClassId" class="input" @change="onClassChange">
              <option v-for="c in classes" :key="c.id" :value="String(c.id)">
                {{ c.name }} (Kelas {{ c.grade }})
              </option>
            </select>
          </label>
          <label>Tanggal
            <input v-model="date" type="date" class="input" :max="today" @change="loadMatrix" />
          </label>
          <label>Mapel
            <select v-model="selectedSubjectId" class="input" @change="loadMatrix">
              <option value="" disabled>Pilih mapel</option>
              <option v-for="s in subjects" :key="s.subject_id" :value="String(s.subject_id)">
                {{ s.subject_name }} ({{ s.subject_code }})
              </option>
            </select>
          </label>
        </div>
        <div v-if="matrix" class="row-actions">
          <button class="btn btn-ghost btn-sm" type="button" @click="markAllPresent">Tandai semua hadir</button>
          <span class="muted">{{ formatDateID(date) }} · {{ matrix.class?.name || '' }}</span>
        </div>
      </div>

      <p v-if="matrixLoading" class="muted">Memuat daftar siswa…</p>
      <p v-if="matrixError" class="error">{{ matrixError }}</p>
      <div v-if="matrix && matrix.students.length" class="section">
        <div class="gp-table-wrap">
          <table class="gp-table">
            <thead>
              <tr>
                <th>Siswa</th>
                <th>Status</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in rows" :key="r.student_id">
                <td>
                  {{ r.student_name }}
                  <span v-if="r.recorded_by_name" class="muted"> · dicatat {{ r.recorded_by_name }}</span>
                </td>
                <td>
                  <div class="status-btns">
                    <button
                      v-for="st in ATTENDANCE_STATUSES"
                      :key="st.code"
                      type="button"
                      class="status-btn"
                      :class="[`status-${st.code.toLowerCase()}`, { active: r.status === st.code }]"
                      :title="st.label"
                      @click="r.status = r.status === st.code ? null : st.code"
                    >{{ st.code }}</button>
                  </div>
                </td>
                <td>
                  <input v-model="r.note" type="text" class="input note-input" maxlength="255" placeholder="Catatan (opsional)" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="muted">H = Hadir · S = Sakit · I = Izin · A = Alpa. Klik status sekali lagi untuk mengosongkan.</p>
        <button class="btn btn-primary" type="button" :disabled="saving || !hasAnyStatus" @click="save">
          {{ saving ? 'Menyimpan…' : 'Simpan absensi' }}
        </button>
        <p v-if="saveMessage" class="success">{{ saveMessage }}</p>
        <p v-if="saveError" class="error">{{ saveError }}</p>
      </div>
      <p v-else-if="matrix" class="muted">Belum ada siswa di kelas ini.</p>

      <div class="section">
        <h2>Rekap absensi</h2>
        <div class="form-row">
          <label>Semester
            <select v-model="selectedSemesterId" class="input" @change="loadRecap">
              <option v-for="s in semesters" :key="s.id" :value="String(s.id)">
                {{ s.name }}{{ s.is_active ? ' (aktif)' : '' }}
              </option>
            </select>
          </label>
          <label>Mapel
            <select v-model="recapSubjectId" class="input" @change="loadRecap">
              <option value="">Semua mapel</option>
              <option v-for="s in subjects" :key="s.subject_id" :value="String(s.subject_id)">
                {{ s.subject_name }} ({{ s.subject_code }})
              </option>
            </select>
          </label>
        </div>
        <p v-if="recapLoading" class="muted">Memuat rekap…</p>
        <p v-if="recapError" class="error">{{ recapError }}</p>
        <div v-if="recap && recap.students.length" class="gp-table-wrap">
          <table class="gp-table">
            <thead>
              <tr>
                <th>Siswa</th>
                <th>H</th>
                <th>S</th>
                <th>I</th>
                <th>A</th>
                <th>Total</th>
                <th>% Hadir</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in recap.students" :key="s.student_id">
                <td>{{ s.student_name }}</td>
                <td>{{ s.H }}</td>
                <td>{{ s.S }}</td>
                <td>{{ s.I }}</td>
                <td>{{ s.A }}</td>
                <td>{{ s.total }}</td>
                <td>{{ s.total ? `${s.percent_present}%` : '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else-if="recap" class="muted">Belum ada data absensi semester ini.</p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import {
  api,
  ATTENDANCE_STATUSES,
  formatDateID,
  type AttendanceMatrix,
  type AttendanceMatrixStudent,
  type AttendanceRecap,
  type SchoolClass,
  type SchoolSemester,
  type SchoolYear,
} from '../api/client'

const auth = useAuthStore()
const route = useRoute()

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())

const classes = ref<SchoolClass[]>([])
const selectedClassId = ref('')
const date = ref(today)
const subjects = ref<AttendanceMatrix['subjects']>([])
const selectedSubjectId = ref('')
const matrix = ref<AttendanceMatrix | null>(null)
const rows = ref<Array<AttendanceMatrixStudent & { note: string | null }>>([])
const loading = ref(false)
const error = ref('')
const matrixLoading = ref(false)
const matrixError = ref('')
const saving = ref(false)
const saveMessage = ref('')
const saveError = ref('')

const semesters = ref<SchoolSemester[]>([])
const selectedSemesterId = ref('')
const recapSubjectId = ref('')
const recap = ref<AttendanceRecap | null>(null)
const recapLoading = ref(false)
const recapError = ref('')

const hasAnyStatus = computed(() => rows.value.some((r) => r.status))

async function loadMatrix() {
  if (!selectedClassId.value) return
  matrixLoading.value = true
  matrixError.value = ''
  saveMessage.value = ''
  saveError.value = ''
  try {
    const params = new URLSearchParams({ date: date.value })
    if (selectedSubjectId.value) params.set('subject_id', selectedSubjectId.value)
    const data = await api.get<AttendanceMatrix>(`/api/school/classes/${selectedClassId.value}/attendance?${params}`)
    matrix.value = data
    subjects.value = data.subjects || []
    if (!selectedSubjectId.value && subjects.value.length) {
      selectedSubjectId.value = String(subjects.value[0].subject_id)
      await loadMatrix()
      return
    }
    rows.value = (data.students || []).map((s) => ({
      ...s,
      status: s.status ?? null,
      note: s.note ?? null,
    }))
  } catch (e) {
    matrixError.value = e instanceof Error ? e.message : 'Gagal memuat absensi'
  } finally {
    matrixLoading.value = false
  }
}

async function loadRecap() {
  if (!selectedClassId.value || !selectedSemesterId.value) return
  recapLoading.value = true
  recapError.value = ''
  try {
    const params = new URLSearchParams({ semester_id: selectedSemesterId.value })
    if (recapSubjectId.value) params.set('subject_id', recapSubjectId.value)
    recap.value = await api.get<AttendanceRecap>(
      `/api/school/classes/${selectedClassId.value}/attendance/recap?${params}`,
    )
  } catch (e) {
    recapError.value = e instanceof Error ? e.message : 'Gagal memuat rekap'
  } finally {
    recapLoading.value = false
  }
}

async function onClassChange() {
  selectedSubjectId.value = ''
  subjects.value = []
  matrix.value = null
  rows.value = []
  recap.value = null
  await loadMatrix()
  await loadRecap()
}

function markAllPresent() {
  for (const r of rows.value) r.status = 'H'
}

async function save() {
  if (!selectedClassId.value || !selectedSubjectId.value) return
  const records = rows.value
    .filter((r) => r.status)
    .map((r) => ({ student_id: String(r.student_id), status: r.status!, note: r.note || null }))
  if (!records.length) {
    saveError.value = 'Pilih status minimal satu siswa.'
    return
  }
  saving.value = true
  saveError.value = ''
  saveMessage.value = ''
  try {
    await api.post(`/api/school/classes/${selectedClassId.value}/attendance`, {
      date: date.value,
      subject_id: selectedSubjectId.value,
      records,
    })
    saveMessage.value = `Absensi ${formatDateID(date.value)} tersimpan (${records.length} siswa).`
    await loadMatrix()
    await loadRecap()
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : 'Gagal menyimpan absensi'
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    await auth.fetchMe()
    const [myClasses, activeYear] = await Promise.all([
      api.get<SchoolClass[]>('/api/school/my-classes'),
      api.get<SchoolYear | null>('/api/school/years/active'),
    ])
    classes.value = myClasses
    const wanted = typeof route.query.class === 'string' ? route.query.class : ''
    if (wanted && myClasses.some((c) => String(c.id) === wanted)) {
      selectedClassId.value = wanted
    } else if (myClasses.length) {
      selectedClassId.value = String(myClasses[0].id)
    }
    if (activeYear) {
      const list = await api.get<SchoolSemester[]>(`/api/school/years/${activeYear.id}/semesters`)
      semesters.value = list
      const active = list.find((s) => s.is_active) ?? activeYear.active_semester ?? list[0]
      if (active) selectedSemesterId.value = String(active.id)
    }
    await loadMatrix()
    await loadRecap()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat data absensi'
  } finally {
    loading.value = false
  }
})
</script>
