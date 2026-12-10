<template>
  <div class="container section">
    <h1>Profil Lulusan</h1>
    <p class="muted">
      Delapan dimensi Profil Lulusan (Permendikdasmen No. 10/2025 Pasal 4) —
      menggantikan P5. Penilaian: MB (Mulai Berkembang), SB (Sedang Berkembang),
      BSH (Berkembang Sesuai Harapan), SAB (Sangat Berkembang).
    </p>

    <p v-if="loading" class="muted">Loading…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else>
      <div class="cards-grid">
        <div v-for="d in dimensions" :key="d.id" class="card">
          <span class="badge">{{ d.code }}</span>
          <h3>{{ d.name }}</h3>
          <p class="muted">{{ d.description }}</p>
          <p v-if="ownProfile && ownLevel(d.id)" class="success">
            <strong>{{ ownLevel(d.id)?.level }}</strong> — {{ levelLabel(ownLevel(d.id)?.level) }}
            <span v-if="ownLevel(d.id)?.note"> · {{ ownLevel(d.id)?.note }}</span>
          </p>
          <p v-else-if="ownProfile" class="muted">Belum dinilai semester ini.</p>
        </div>
      </div>

      <div v-if="levels.length" class="section">
        <h2>Level penilaian</h2>
        <p>
          <span v-for="lv in levels" :key="lv.code" class="badge" style="margin-right: 0.5rem">
            {{ lv.code }} — {{ lv.label }}
          </span>
        </p>
      </div>

      <!-- Wali kelas / admin: assessment matrix -->
      <div v-if="canAssess && myClasses.length" class="section">
        <h2>Penilaian siswa</h2>
        <label>Kelas
          <select v-model="selectedClassId" class="input" @change="loadMatrix">
            <option v-for="c in myClasses" :key="c.id" :value="String(c.id)">
              {{ c.name }} (Kelas {{ c.grade }})
            </option>
          </select>
        </label>
        <p v-if="matrix" class="muted">
          Semester {{ matrix.semester?.name || '—' }} · {{ matrix.class?.name || '' }}
          — pilih level di tiap sel; penilaian tersimpan otomatis.
        </p>
        <p v-if="matrixLoading" class="muted">Loading matrix…</p>
        <p v-if="matrixError" class="error">{{ matrixError }}</p>
        <div v-if="matrix && matrix.students.length" class="gp-table-wrap">
          <table class="gp-table">
            <thead>
              <tr>
                <th>Siswa</th>
                <th v-for="d in matrix.dimensions" :key="d.id" :title="d.name">{{ d.code }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in matrix.students" :key="s.student_id">
                <td>{{ s.student_name }}</td>
                <td v-for="d in matrix.dimensions" :key="d.id">
                  <select
                    class="input gp-select"
                    :value="s.assessments[String(d.id)]?.level || ''"
                    :disabled="savingCell === `${s.student_id}:${d.id}`"
                    @change="saveCell(s, d, ($event.target as HTMLSelectElement).value)"
                  >
                    <option value="">—</option>
                    <option v-for="lv in levels" :key="lv.code" :value="lv.code">{{ lv.code }}</option>
                  </select>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else-if="matrix" class="muted">Belum ada siswa di kelas ini.</p>
        <p v-if="saveMessage" class="success">{{ saveMessage }}</p>
        <p v-if="saveError" class="error">{{ saveError }}</p>
      </div>

      <!-- Parent: pick a child to view -->
      <div v-if="auth.isParent && children.length" class="section">
        <h2>Profil anak</h2>
        <label>Anak
          <select v-model="selectedChildId" class="input" @change="loadOwnProfile">
            <option v-for="ch in children" :key="ch.student_id" :value="String(ch.student_id)">
              {{ ch.student_name }} (Kelas {{ ch.class_name || '—' }})
            </option>
          </select>
        </label>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import {
  api,
  type Child,
  type GraduateProfileDimension,
  type GraduateProfileLevel,
  type GraduateProfileMatrix,
  type GraduateProfileStudent,
  type SchoolClass,
} from '../api/client'

const auth = useAuthStore()
const dimensions = ref<GraduateProfileDimension[]>([])
const levels = ref<GraduateProfileLevel[]>([])
const loading = ref(false)
const error = ref('')
const myClasses = ref<SchoolClass[]>([])
const selectedClassId = ref('')
const matrix = ref<GraduateProfileMatrix | null>(null)
const matrixLoading = ref(false)
const matrixError = ref('')
const savingCell = ref('')
const saveMessage = ref('')
const saveError = ref('')
const ownProfile = ref<GraduateProfileStudent | null>(null)
const children = ref<Child[]>([])
const selectedChildId = ref('')

const canAssess = computed(() => auth.isInstructor || auth.isAdmin)

function levelLabel(code?: string | null) {
  return levels.value.find((lv) => lv.code === code)?.label || ''
}

function ownLevel(dimensionId: number | string) {
  const dim = ownProfile.value?.dimensions.find((d) => String(d.id) === String(dimensionId))
  return dim && dim.level ? { level: dim.level, note: dim.note } : null
}

async function loadOwnProfile() {
  const studentId = auth.isParent
    ? selectedChildId.value
    : auth.user?.id
  if (!studentId) return
  try {
    ownProfile.value = await api.get<GraduateProfileStudent>(`/api/school/students/${studentId}/graduate-profile`)
  } catch {
    ownProfile.value = null
  }
}

async function loadMatrix() {
  if (!selectedClassId.value) return
  matrixLoading.value = true
  matrixError.value = ''
  try {
    matrix.value = await api.get<GraduateProfileMatrix>(`/api/school/classes/${selectedClassId.value}/graduate-profile`)
  } catch (e) {
    matrixError.value = e instanceof Error ? e.message : 'Failed to load matrix'
    matrix.value = null
  } finally {
    matrixLoading.value = false
  }
}

async function saveCell(student: GraduateProfileMatrix['students'][number], dimension: GraduateProfileDimension, level: string) {
  if (!level || !matrix.value) return
  savingCell.value = `${student.student_id}:${dimension.id}`
  saveError.value = ''
  saveMessage.value = ''
  try {
    const saved = await api.post<{ level: string; note?: string | null; assessed_at?: string; assessed_by_name?: string }>(
      '/api/school/graduate-profile/assessments',
      {
        student_id: student.student_id,
        dimension_id: dimension.id,
        semester_id: matrix.value.semester.id,
        level,
      },
    )
    student.assessments[String(dimension.id)] = {
      level: saved.level,
      note: saved.note ?? null,
      assessed_at: saved.assessed_at ?? null,
      assessed_by_name: saved.assessed_by_name ?? null,
    }
    saveMessage.value = `Penilaian ${student.student_name} — ${dimension.code}: ${level} tersimpan.`
  } catch (e) {
    saveError.value = e instanceof Error ? e.message : 'Failed to save assessment'
    await loadMatrix()
  } finally {
    savingCell.value = ''
  }
}

onMounted(async () => {
  loading.value = true
  await auth.fetchMe()
  try {
    const data = await api.get<{ dimensions: GraduateProfileDimension[]; levels: GraduateProfileLevel[] }>(
      '/api/school/graduate-profile',
    )
    dimensions.value = data.dimensions
    levels.value = data.levels
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load Profil Lulusan'
    loading.value = false
    return
  }
  if (auth.isParent) {
    try {
      children.value = await api.get<Child[]>('/api/school/my-children')
      if (children.value.length) {
        selectedChildId.value = String(children.value[0].student_id)
        await loadOwnProfile()
      }
    } catch {
      children.value = []
    }
  } else if (auth.user?.role === 'student') {
    await loadOwnProfile()
  }
  if (canAssess.value) {
    try {
      myClasses.value = await api.get<SchoolClass[]>('/api/school/my-classes')
      // Only homeroom classes (or all classes for admin) can be assessed.
      const homeroom = myClasses.value.filter((c) => Number(c.is_homeroom) === 1)
      const list = auth.isAdmin ? myClasses.value : homeroom
      if (list.length) {
        selectedClassId.value = String(list[0].id)
        await loadMatrix()
      }
    } catch {
      myClasses.value = []
    }
  }
  loading.value = false
})
</script>
