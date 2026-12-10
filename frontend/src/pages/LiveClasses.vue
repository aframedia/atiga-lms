<template>
  <div class="container section">
    <div class="detail-head">
      <div>
        <h1>Kelas Live</h1>
        <p class="muted">Jadwal kelas live untuk mapel dan rombel Anda.</p>
      </div>
      <button v-if="auth.isInstructor" class="btn btn-primary" @click="showCreate = !showCreate">
        {{ showCreate ? 'Batal' : 'Buat kelas live' }}
      </button>
    </div>

    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="success" class="success">{{ success }}</p>

    <div v-if="showCreate && auth.isInstructor" class="card">
      <h2>{{ editing ? 'Ubah kelas live' : 'Buat kelas live' }}</h2>
      <form class="form" @submit.prevent="saveClass">
        <label>Mata Pelajaran
          <select v-model="form.course_id" class="input" required @change="onCourseChange">
            <option value="" disabled>Pilih mata pelajaran</option>
            <option v-for="c in myCourses" :key="c.id" :value="c.id">{{ c.title }}</option>
          </select>
        </label>
        <label>Rombel (opsional)
          <select v-model="form.batch_id" class="input">
            <option value="">Tanpa rombel — kelas untuk semua rombel</option>
            <option v-for="b in batchesForCourse" :key="b.id" :value="b.id">{{ b.title }}</option>
          </select>
        </label>
        <label>Judul
          <input v-model="form.title" class="input" required maxlength="255" />
        </label>
        <label>Deskripsi
          <textarea v-model="form.description" class="input" rows="3"></textarea>
        </label>
        <label>Waktu mulai
          <input v-model="form.start_time" type="datetime-local" class="input" required />
        </label>
        <label>Durasi (menit)
          <input v-model.number="form.duration_minutes" type="number" min="1" max="480" class="input" required />
        </label>
        <label>Tautan meeting
          <input v-model="form.meeting_url" type="url" class="input" placeholder="https://meet.example.com/..." />
        </label>
        <div class="row-actions">
          <button class="btn btn-primary" type="submit" :disabled="saving">{{ saving ? 'Menyimpan…' : 'Simpan kelas live' }}</button>
          <button v-if="editing" class="btn btn-ghost" type="button" @click="cancelEdit">Batalkan perubahan</button>
        </div>
        <p v-if="formError" class="error">{{ formError }}</p>
      </form>
    </div>

    <div class="filters">
      <select v-model="courseFilter" class="input" @change="load">
        <option value="">Semua mapel</option>
        <option v-for="c in allCourses" :key="c.id" :value="c.id">{{ c.title }}</option>
      </select>
      <select v-model="batchFilter" class="input" @change="load">
        <option value="">Semua rombel</option>
        <option v-for="b in allBatches" :key="b.id" :value="b.id">{{ b.title }}</option>
      </select>
      <button :class="['btn', tab === 'upcoming' ? 'btn-primary' : 'btn-ghost']" @click="tab = 'upcoming'">Mendatang</button>
      <button :class="['btn', tab === 'past' ? 'btn-primary' : 'btn-ghost']" @click="tab = 'past'">Lalu</button>
    </div>

    <p v-if="loading" class="muted">Memuat kelas live…</p>
    <div v-else-if="visible.length" class="cards-grid">
      <div v-for="lc in visible" :key="lc.id" class="card">
        <span :class="['badge', statusBadge(lc.status)]">{{ statusLabel(lc.status) }}</span>
        <h3>{{ lc.title }}</h3>
        <p class="muted">{{ lc.course_title || '' }}{{ lc.batch_title ? ` · ${lc.batch_title}` : '' }}</p>
        <p class="muted" v-if="lc.instructor_name">Instructor: {{ lc.instructor_name }}</p>
        <p>{{ formatDate(lc.start_time) }} · {{ lc.duration_minutes ?? 60 }} min</p>
        <p v-if="lc.description">{{ lc.description }}</p>
        <div class="row-actions">
          <a
            v-if="canJoin(lc)"
            :href="lc.meeting_url || '#'"
            target="_blank"
            rel="noopener"
            class="btn btn-primary btn-sm"
          >Gabung kelas live</a>
          <span v-else-if="lc.meeting_url && lc.status === 'scheduled'" class="muted">Tautan gabung muncul 15 menit sebelum mulai</span>
          <span v-else-if="!lc.meeting_url && lc.status !== 'ended'" class="muted">Tautan disembunyikan — gabung dulu</span>
          <span v-else-if="lc.status === 'ended'" class="muted">Kelas selesai</span>
          <template v-if="canManage(lc)">
            <button class="btn btn-ghost btn-sm" :disabled="lc.status !== 'scheduled'" @click="startEdit(lc)">Edit</button>
            <button class="btn btn-ghost btn-sm" :disabled="lc.status !== 'scheduled'" @click="removeClass(lc)">Delete</button>
          </template>
        </div>
      </div>
    </div>
    <p v-else class="muted">Tidak ada kelas live {{ tab === 'upcoming' ? 'mendatang' : 'yang lalu' }}.</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, type Batch, type Course, type LiveClass } from '../api/client'

const auth = useAuthStore()
const route = useRoute()

const classes = ref<LiveClass[]>([])
const allCourses = ref<Course[]>([])
const allBatches = ref<Batch[]>([])
const myCourses = ref<Course[]>([])
const loading = ref(false)
const error = ref('')
const success = ref('')
const tab = ref<'upcoming' | 'past'>('upcoming')
const courseFilter = ref('')
const batchFilter = ref('')
const showCreate = ref(false)
const saving = ref(false)
const formError = ref('')
const editing = ref<LiveClass | null>(null)
const now = ref(Date.now())

let timer: ReturnType<typeof setInterval> | undefined

interface LiveClassForm {
  course_id: string
  batch_id: string
  title: string
  description: string
  start_time: string
  duration_minutes: number
  meeting_url: string
}

const emptyForm = (): LiveClassForm => ({
  course_id: '',
  batch_id: '',
  title: '',
  description: '',
  start_time: '',
  duration_minutes: 60,
  meeting_url: '',
})
const form = ref<LiveClassForm>(emptyForm())

const batchesForCourse = computed(() =>
  form.value.course_id
    ? allBatches.value.filter((b) => String(b.course_id) === String(form.value.course_id))
    : allBatches.value,
)

const visible = computed(() =>
  classes.value.filter((lc) =>
    tab.value === 'upcoming' ? lc.status !== 'ended' : lc.status === 'ended',
  ),
)

function statusLabel(status?: string) {
  if (status === 'live') return 'Sedang live'
  if (status === 'ended') return 'Selesai'
  return 'Terjadwal'
}

function statusBadge(status?: string) {
  if (status === 'live') return 'badge-success'
  if (status === 'ended') return 'badge-archived'
  return 'badge-draft'
}

function formatDate(value: string) {
  // Jadwal kelas live adalah waktu WIB: tampilkan selalu dalam Asia/Jakarta,
  // bukan zona waktu perangkat yang melihatnya.
  return new Date(value).toLocaleString('id-ID', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  })
}

function minutesUntil(lc: LiveClass) {
  return (new Date(lc.start_time).getTime() - now.value) / 60_000
}

function canJoin(lc: LiveClass) {
  if (!lc.meeting_url) return false
  if (lc.status === 'live') return true
  return lc.status === 'scheduled' && minutesUntil(lc) <= 15
}

function canManage(lc: LiveClass) {
  if (!auth.isInstructor) return false
  if (auth.isAdmin) return true
  return String(lc.instructor_id) === String(auth.user?.id)
}

function onCourseChange() {
  form.value.batch_id = ''
}

function toLocalInput(value: string) {
  const d = new Date(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const params = new URLSearchParams()
    if (courseFilter.value) params.set('course_id', courseFilter.value)
    if (batchFilter.value) params.set('batch_id', batchFilter.value)
    const qs = params.toString()
    // auth defaults to true: the token is sent when logged in (so enrolled
    // students see meeting URLs) and omitted when logged out.
    classes.value = await api.get<LiveClass[]>(`/api/live-classes${qs ? `?${qs}` : ''}`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat kelas live'
  } finally {
    loading.value = false
  }
}

async function loadMeta() {
  try {
    allCourses.value = await api.get<Course[]>('/api/courses', false)
    allBatches.value = await api.get<Batch[]>('/api/batches', false)
    if (auth.isInstructor) {
      await auth.fetchMe()
      myCourses.value = await api.get<Course[]>('/api/courses/mine')
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat mapel dan rombel'
  }
}

function startEdit(lc: LiveClass) {
  editing.value = lc
  showCreate.value = true
  form.value = {
    course_id: String(lc.course_id || ''),
    batch_id: lc.batch_id ? String(lc.batch_id) : '',
    title: lc.title,
    description: lc.description || '',
    start_time: toLocalInput(lc.start_time),
    duration_minutes: lc.duration_minutes ?? 60,
    meeting_url: lc.meeting_url || '',
  }
  formError.value = ''
  window.scrollTo({ top: 0 })
}

function cancelEdit() {
  editing.value = null
  form.value = emptyForm()
  showCreate.value = false
  formError.value = ''
}

async function saveClass() {
  saving.value = true
  formError.value = ''
  success.value = ''
  try {
    const payload = {
      course_id: form.value.course_id,
      batch_id: form.value.batch_id || null,
      title: form.value.title,
      description: form.value.description || null,
      start_time: form.value.start_time,
      duration_minutes: form.value.duration_minutes,
      meeting_url: form.value.meeting_url || null,
    }
    if (editing.value) {
      await api.patch(`/api/live-classes/${editing.value.id}`, payload)
      success.value = 'Kelas live diperbarui.'
    } else {
      await api.post('/api/live-classes', payload)
      success.value = 'Kelas live dibuat.'
    }
    cancelEdit()
    await load()
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Gagal menyimpan kelas live'
  } finally {
    saving.value = false
  }
}

async function removeClass(lc: LiveClass) {
  if (!window.confirm(`Hapus kelas live "${lc.title}"? Tindakan ini tidak bisa dibatalkan.`)) return
  error.value = ''
  success.value = ''
  try {
    await api.del(`/api/live-classes/${lc.id}`)
    classes.value = classes.value.filter((x) => String(x.id) !== String(lc.id))
    success.value = `"Kelas live ${lc.title}" dihapus.`
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal menghapus kelas live'
  }
}

onMounted(async () => {
  await auth.fetchMe()
  await loadMeta()
  await load()
  // Prefill the create form when linked from a batch page.
  const batchId = route.query.batch as string | undefined
  const courseId = route.query.course as string | undefined
  if (batchId || courseId) {
    showCreate.value = true
    if (courseId) form.value.course_id = courseId
    if (batchId) form.value.batch_id = batchId
  }
  timer = setInterval(() => { now.value = Date.now() }, 30_000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>
