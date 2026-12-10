<template>
  <div class="container section">
    <p v-if="loading" class="muted">Memuat rombel…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else-if="batch">
      <div class="detail-head">
        <div>
          <h1>{{ batch.title }}</h1>
          <p class="muted">
            <RouterLink v-if="batch.course_slug" :to="`/courses/${batch.course_slug}`">{{ batch.course_title || 'Mapel' }}</RouterLink>
            <span v-else>{{ batch.course_title || '' }}</span>
            <span v-if="batch.start_date"> · {{ batch.start_date }}</span>
            <span v-if="batch.end_date"> – {{ batch.end_date }}</span>
          </p>
          <p>
            <span :class="['badge', batch.status === 'completed' ? 'badge-success' : batch.status === 'cancelled' ? 'badge-archived' : 'badge-draft']">{{ batch.status || 'upcoming' }}</span>
            <span class="muted"> · {{ batch.enrolled_count ?? 0 }}{{ batch.seats ? ` / ${batch.seats}` : '' }} gabung</span>
          </p>
        </div>
        <div class="row-actions">
          <button v-if="canEnroll" class="btn btn-primary" :disabled="enrolling" @click="enroll">
            {{ enrolling ? 'Menggabungkan…' : 'Gabung Rombel' }}
          </button>
          <span v-else-if="enrolled" class="badge badge-success">Sudah Gabung</span>
          <RouterLink
            v-if="canManage"
            :to="`/live-classes?batch=${batch.id}&course=${batch.course_id}`"
            class="btn btn-primary"
          >Buat kelas live</RouterLink>
        </div>
      </div>

      <p v-if="success" class="success">{{ success }}</p>
      <p v-if="actionError" class="error">{{ actionError }}</p>

      <div v-if="canManage" class="card">
        <h2>Ubah rombel</h2>
        <form class="form" @submit.prevent="saveBatch">
          <label>Judul
            <input v-model="editForm.title" class="input" required maxlength="255" />
          </label>
          <label>Tanggal mulai
            <input v-model="editForm.start_date" type="date" class="input" />
          </label>
          <label>Tanggal selesai
            <input v-model="editForm.end_date" type="date" class="input" />
          </label>
          <label>Kursi
            <input v-model.number="editForm.seats" type="number" min="0" class="input" />
          </label>
          <label>Status
            <select v-model="editForm.status" class="input">
              <option value="upcoming">Mendatang</option>
              <option value="ongoing">Berlangsung</option>
              <option value="completed">Selesai</option>
              <option value="cancelled">Dibatalkan</option>
            </select>
          </label>
          <div class="row-actions">
            <button class="btn btn-primary" type="submit" :disabled="savingBatch">{{ savingBatch ? 'Menyimpan…' : 'Simpan rombel' }}</button>
            <button class="btn btn-ghost" type="button" :disabled="deleting" @click="removeBatch">Hapus rombel</button>
          </div>
        </form>
      </div>

      <h2>Jadwal</h2>
      <div v-if="schedule.length" class="cards-grid">
        <div v-for="lc in schedule" :key="lc.id" class="card">
          <span :class="['badge', lc.status === 'live' ? 'badge-success' : lc.status === 'ended' ? 'badge-archived' : 'badge-draft']">
            {{ lc.status === 'live' ? 'Sedang live' : lc.status === 'ended' ? 'Selesai' : 'Terjadwal' }}
          </span>
          <h3>{{ lc.title }}</h3>
          <p class="muted" v-if="lc.instructor_name">Guru: {{ lc.instructor_name }}</p>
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
          </div>
        </div>
      </div>
      <p v-else class="muted">Belum ada kelas live yang dijadwalkan untuk rombel ini.</p>

      <div v-if="canManage" class="section">
        <h2>Siswa ({{ students.length }})</h2>
        <div v-if="students.length" class="cards-grid">
          <div v-for="s in students" :key="s.id" class="card">
            <h3>{{ s.name }}</h3>
            <p class="muted">{{ s.email }}</p>
            <span class="badge">{{ s.status || 'enrolled' }}</span>
          </div>
        </div>
        <p v-else class="muted">Belum ada siswa yang gabung.</p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, type Batch, type LiveClass } from '../api/client'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const batch = ref<Batch | null>(null)
const schedule = ref<LiveClass[]>([])
const students = ref<Array<{ id: number | string; name: string; email: string; status?: string }>>([])
const loading = ref(false)
const error = ref('')
const success = ref('')
const actionError = ref('')
const enrolling = ref(false)
const savingBatch = ref(false)
const deleting = ref(false)
const enrolled = ref(false)

const editForm = ref({ title: '', start_date: '', end_date: '', seats: 0, status: 'upcoming' })

const canManage = computed(() => auth.isInstructor)
const canEnroll = computed(() => auth.isLoggedIn && !enrolled.value && !auth.isInstructor)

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

function canJoin(lc: LiveClass) {
  if (!lc.meeting_url) return false
  if (lc.status === 'live') return true
  return lc.status === 'scheduled' && (new Date(lc.start_time).getTime() - Date.now()) / 60_000 <= 15
}

async function load() {
  const id = String(route.params.id)
  loading.value = true
  error.value = ''
  try {
    await auth.fetchMe()
    batch.value = await api.get<Batch>(`/api/batches/${id}`)
    // auth defaults to true so enrolled students see meeting URLs.
    const sched = await api.get<{ batch: Batch; live_classes: LiveClass[] }>(`/api/batches/${id}/schedule`)
    schedule.value = sched.live_classes || []
    if (batch.value) {
      batch.value.enrolled_count = sched.batch?.enrolled_count ?? batch.value.enrolled_count
      editForm.value = {
        title: batch.value.title || '',
        start_date: batch.value.start_date || '',
        end_date: batch.value.end_date || '',
        seats: batch.value.seats ?? 0,
        status: batch.value.status || 'upcoming',
      }
    }
    if (canManage.value) {
      try {
        students.value = await api.get<Array<{ id: number | string; name: string; email: string; status?: string }>>(`/api/batches/${id}/students`)
      } catch {
        students.value = []
      }
    }
    if (auth.isLoggedIn && !auth.isInstructor) {
      try {
        const my = await api.get<Array<{ batch_id?: number | string | null; status?: string }>>('/api/me/enrollments')
        enrolled.value = my.some((e) => String(e.batch_id) === String(id) && e.status !== 'dropped')
      } catch {
        enrolled.value = false
      }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load batch'
  } finally {
    loading.value = false
  }
}

async function enroll() {
  if (!batch.value) return
  if (!auth.isLoggedIn) {
    router.push('/login')
    return
  }
  enrolling.value = true
  actionError.value = ''
  try {
    await api.post(`/api/batches/${batch.value.id}/enroll`, {})
    enrolled.value = true
    success.value = 'Berhasil gabung rombel.'
    await load()
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Gagal gabung'
    if (msg.includes('Already enrolled')) enrolled.value = true
    else actionError.value = msg
  } finally {
    enrolling.value = false
  }
}

async function saveBatch() {
  if (!batch.value) return
  savingBatch.value = true
  actionError.value = ''
  success.value = ''
  try {
    const updated = await api.patch<Batch>(`/api/batches/${batch.value.id}`, {
      title: editForm.value.title,
      start_date: editForm.value.start_date || null,
      end_date: editForm.value.end_date || null,
      seats: editForm.value.seats,
      status: editForm.value.status,
    })
    batch.value = { ...batch.value, ...updated }
    success.value = 'Rombel diperbarui.'
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Failed to update batch'
  } finally {
    savingBatch.value = false
  }
}

async function removeBatch() {
  if (!batch.value) return
  if (!window.confirm(`Hapus rombel "${batch.value.title}"? This cannot be undone.`)) return
  deleting.value = true
  actionError.value = ''
  try {
    await api.del(`/api/batches/${batch.value.id}`)
    router.push('/batches')
  } catch (e) {
    actionError.value = e instanceof Error ? e.message : 'Failed to delete batch'
  } finally {
    deleting.value = false
  }
}

onMounted(load)
</script>
