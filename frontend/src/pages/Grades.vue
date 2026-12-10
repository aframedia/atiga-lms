<template>
  <div class="container section">
    <h1>Nilai</h1>
    <p class="muted">Catat nilai siswa per mapel: Tugas, Kuis, UTS, dan UAS. Nilai akhir dihitung otomatis.</p>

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
          <label>Semester
            <select v-model="selectedSemesterId" class="input" @change="reloadAll">
              <option v-for="s in semesters" :key="s.id" :value="String(s.id)">
                {{ s.name }}{{ s.is_active ? ' (aktif)' : '' }}
              </option>
            </select>
          </label>
          <label>Mapel
            <select v-model="selectedSubjectId" class="input" @change="reloadAll">
              <option value="" disabled>Pilih mapel</option>
              <option v-for="s in subjects" :key="s.subject_id" :value="String(s.subject_id)">
                {{ s.subject_name }} ({{ s.subject_code }}) · KKM {{ s.kkm ?? 75 }}
              </option>
            </select>
          </label>
          <label>Kategori
            <select v-model="category" class="input" @change="onCategoryChange">
              <option v-for="c in GRADE_CATEGORIES" :key="c.code" :value="c.code">{{ c.label }}</option>
            </select>
          </label>
          <label>Judul
            <input v-model="title" type="text" class="input" maxlength="100" placeholder="mis. Tugas 1" @change="prefillEntries" />
          </label>
        </div>
        <p class="muted">Bobot nilai akhir: Tugas 30% · Kuis 20% · UTS 20% · UAS 30%. Predikat: A ≥ 90, B ≥ 80, C ≥ KKM, D &lt; KKM.</p>
      </div>

      <p v-if="matrixLoading" class="muted">Memuat daftar siswa…</p>
      <p v-if="matrixError" class="error">{{ matrixError }}</p>
      <div v-if="matrix && matrix.students.length" class="section">
        <h2>Input nilai — {{ categoryLabel }} “{{ title || '—' }}”</h2>
        <div class="gp-table-wrap">
          <table class="gp-table">
            <thead>
              <tr>
                <th>Siswa</th>
                <th>Nilai (0–100)</th>
                <th>Tersimpan</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in matrix.students" :key="s.student_id">
                <td>{{ s.student_name }}</td>
                <td>
                  <input
                    v-model="entries[String(s.student_id)]"
                    type="number"
                    class="input score-input"
                    min="0"
                    max="100"
                    step="0.5"
                    placeholder="—"
                  />
                </td>
                <td class="muted">{{ savedLabel(s) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="row-actions">
          <button class="btn btn-primary" type="button" :disabled="saving || !hasAnyScore" @click="save">
            {{ saving ? 'Menyimpan…' : 'Simpan nilai' }}
          </button>
          <button class="btn btn-ghost btn-sm" type="button" @click="clearEntries">Kosongkan</button>
        </div>
        <p v-if="saveMessage" class="success">{{ saveMessage }}</p>
        <p v-if="saveError" class="error">{{ saveError }}</p>
      </div>
      <p v-else-if="matrix" class="muted">Belum ada siswa di kelas ini.</p>

      <div v-if="savedRows.length" class="section">
        <h2>Nilai tersimpan — {{ selectedSubjectName }}</h2>
        <div class="gp-table-wrap">
          <table class="gp-table">
            <thead>
              <tr>
                <th>Judul</th>
                <th>Kategori</th>
                <th>Siswa</th>
                <th>Nilai</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="g in savedRows" :key="`${g.id}`">
                <td>{{ g.title }}</td>
                <td>{{ categoryLabelOf(g.category) }}</td>
                <td>{{ studentNameOf(g.student_id) }}</td>
                <td>{{ g.score }}</td>
                <td>
                  <button class="btn btn-ghost btn-sm" type="button" :disabled="deletingId === String(g.id)" @click="removeGrade(g)">
                    {{ deletingId === String(g.id) ? 'Menghapus…' : 'Hapus' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="deleteError" class="error">{{ deleteError }}</p>
      </div>

      <div class="section">
        <h2>Nilai akhir</h2>
        <p v-if="finalLoading" class="muted">Memuat nilai akhir…</p>
        <p v-if="finalError" class="error">{{ finalError }}</p>
        <div v-if="finals && finals.students.length" class="gp-table-wrap">
          <table class="gp-table">
            <thead>
              <tr>
                <th>Siswa</th>
                <th v-for="sub in finals.subjects" :key="sub.subject_id">
                  {{ sub.subject_name }}<br /><span class="muted">KKM {{ sub.kkm }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in finals.students" :key="s.student_id">
                <td>{{ s.student_name }}</td>
                <td v-for="sub in s.subjects" :key="sub.subject_id">
                  <template v-if="sub.final === null">—</template>
                  <template v-else>
                    <b>{{ sub.final }}</b> · {{ sub.predicate }}
                    <span :class="['badge', sub.tuntas ? 'badge-success' : 'badge-draft']">
                      {{ sub.tuntas ? 'Tuntas' : 'Belum' }}
                    </span>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else-if="finals" class="muted">Belum ada nilai akhir semester ini.</p>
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
  GRADE_CATEGORIES,
  type FinalScores,
  type GradeCategory,
  type GradeMatrix,
  type GradeRow,
  type SchoolClass,
  type SchoolSemester,
  type SchoolYear,
} from '../api/client'

const auth = useAuthStore()
const route = useRoute()

const DEFAULT_TITLES: Record<GradeCategory, string> = {
  tugas: 'Tugas 1',
  kuis: 'Kuis 1',
  uts: 'UTS',
  uas: 'UAS',
}

const classes = ref<SchoolClass[]>([])
const selectedClassId = ref('')
const semesters = ref<SchoolSemester[]>([])
const selectedSemesterId = ref('')
const subjects = ref<GradeMatrix['subjects']>([])
const selectedSubjectId = ref('')
const category = ref<GradeCategory>('tugas')
const title = ref(DEFAULT_TITLES.tugas)
const matrix = ref<GradeMatrix | null>(null)
const entries = ref<Record<string, string>>({})
const loading = ref(false)
const error = ref('')
const matrixLoading = ref(false)
const matrixError = ref('')
const saving = ref(false)
const saveMessage = ref('')
const saveError = ref('')
const deletingId = ref('')
const deleteError = ref('')

const finals = ref<FinalScores | null>(null)
const finalLoading = ref(false)
const finalError = ref('')

const categoryLabel = computed(
  () => GRADE_CATEGORIES.find((c) => c.code === category.value)?.label ?? category.value,
)
const selectedSubjectName = computed(
  () => subjects.value.find((s) => String(s.subject_id) === selectedSubjectId.value)?.subject_name ?? '',
)
const hasAnyScore = computed(() =>
  Object.values(entries.value).some((v) => v !== '' && v !== null && v !== undefined && !Number.isNaN(Number(v))),
)
const savedRows = computed<Array<GradeRow & { student_id: number | string }>>(() => {
  if (!matrix.value) return []
  const rows: Array<GradeRow & { student_id: number | string }> = []
  for (const s of matrix.value.students) {
    for (const g of s.grades || []) rows.push({ ...g, student_id: s.student_id })
  }
  return rows.sort((a, b) => `${a.category}|${a.title}`.localeCompare(`${b.category}|${b.title}`))
})

function categoryLabelOf(code: string): string {
  return GRADE_CATEGORIES.find((c) => c.code === code)?.label ?? code
}

function studentNameOf(studentId: number | string): string {
  return matrix.value?.students.find((s) => String(s.student_id) === String(studentId))?.student_name ?? ''
}

function savedLabel(s: GradeMatrix['students'][number]): string {
  const g = (s.grades || []).find((x) => x.category === category.value && x.title === title.value.trim())
  if (!g) return '—'
  return `${g.score}${g.recorded_by_name ? ` · dicatat ${g.recorded_by_name}` : ''}`
}

function prefillEntries() {
  if (!matrix.value) return
  const next: Record<string, string> = {}
  for (const s of matrix.value.students) {
    const g = (s.grades || []).find((x) => x.category === category.value && x.title === title.value.trim())
    next[String(s.student_id)] = g ? String(g.score) : ''
  }
  entries.value = next
}

function onCategoryChange() {
  if (!title.value.trim() || Object.values(DEFAULT_TITLES).includes(title.value.trim())) {
    title.value = DEFAULT_TITLES[category.value]
  }
  prefillEntries()
}

function clearEntries() {
  entries.value = Object.fromEntries(Object.keys(entries.value).map((k) => [k, '']))
}

async function loadMatrix() {
  if (!selectedClassId.value || !selectedSemesterId.value) return
  matrixLoading.value = true
  matrixError.value = ''
  saveMessage.value = ''
  saveError.value = ''
  try {
    const params = new URLSearchParams({ semester_id: selectedSemesterId.value })
    if (selectedSubjectId.value) params.set('subject_id', selectedSubjectId.value)
    const data = await api.get<GradeMatrix>(`/api/school/classes/${selectedClassId.value}/grades?${params}`)
    matrix.value = data
    subjects.value = data.subjects || []
    if (!selectedSubjectId.value && subjects.value.length) {
      selectedSubjectId.value = String(subjects.value[0].subject_id)
      await loadMatrix()
      return
    }
    prefillEntries()
  } catch (e) {
    matrixError.value = e instanceof Error ? e.message : 'Gagal memuat nilai'
  } finally {
    matrixLoading.value = false
  }
}

async function loadFinals() {
  if (!selectedClassId.value || !selectedSemesterId.value) return
  finalLoading.value = true
  finalError.value = ''
  try {
    finals.value = await api.get<FinalScores>(
      `/api/school/classes/${selectedClassId.value}/final-scores?semester_id=${selectedSemesterId.value}`,
    )
  } catch (e) {
    finalError.value = e instanceof Error ? e.message : 'Gagal memuat nilai akhir'
  } finally {
    finalLoading.value = false
  }
}

async function reloadAll() {
  await loadMatrix()
  await loadFinals()
}

async function onClassChange() {
  selectedSubjectId.value = ''
  subjects.value = []
  matrix.value = null
  finals.value = null
  entries.value = {}
  await reloadAll()
}

async function save() {
  if (!selectedClassId.value || !selectedSubjectId.value || !selectedSemesterId.value) return
  const t = title.value.trim()
  if (!t) {
    saveError.value = 'Judul tidak boleh kosong.'
    return
  }
  const grades = Object.entries(entries.value)
    .map(([student_id, v]) => ({ student_id, score: Number(v) }))
    .filter((g) => g.score !== null && !Number.isNaN(g.score) && entries.value[g.student_id] !== '')
  if (!grades.length) {
    saveError.value = 'Isi nilai minimal satu siswa.'
    return
  }
  const invalid = grades.find((g) => g.score < 0 || g.score > 100)
  if (invalid) {
    saveError.value = 'Nilai harus antara 0 dan 100.'
    return
  }
  saving.value = true
  saveError.value = ''
  saveMessage.value = ''
  try {
    await api.post(`/api/school/classes/${selectedClassId.value}/grades`, {
      semester_id: selectedSemesterId.value,
      subject_id: selectedSubjectId.value,
      category: category.value,
      title: t,
      grades,
    })
    saveMessage.value = `Nilai ${categoryLabel.value} “${t}” tersimpan (${grades.length} siswa).`
    await reloadAll()
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : 'Gagal menyimpan nilai'
  } finally {
    saving.value = false
  }
}

async function removeGrade(g: GradeRow) {
  deletingId.value = String(g.id)
  deleteError.value = ''
  try {
    await api.del(`/api/school/grades/${g.id}`)
    await reloadAll()
  } catch (e) {
    deleteError.value = e instanceof Error ? e.message : 'Gagal menghapus nilai'
  } finally {
    deletingId.value = ''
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
    await reloadAll()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat data nilai'
  } finally {
    loading.value = false
  }
})
</script>
