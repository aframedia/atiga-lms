<template>
  <div class="container section">
    <h1>Dasbor</h1>
    <p class="muted">Selamat datang, {{ auth.user?.name || 'pelajar' }}</p>
    <p v-if="loading" class="muted">Memuat statistik…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else class="cards-grid">
      <div v-for="(value, key) in scalarStats" :key="key" class="card stat-card">
        <span class="stat-label">{{ formatKey(key) }}</span>
        <span class="stat-value">{{ value }}</span>
      </div>
    </div>
    <div v-if="announcements.length" class="section">
      <h2>Pengumuman</h2>
      <div class="cards-grid">
        <div v-for="a in announcements" :key="a.id" class="card">
          <div class="row-actions">
            <span v-if="a.is_pinned" class="badge badge-draft">Disematkan</span>
            <span class="badge">{{ a.scope === 'school' ? 'Sekolah' : a.class_name || 'Rombel' }}</span>
          </div>
          <h3>{{ a.title }}</h3>
          <p class="muted">{{ a.author_name || '—' }} · {{ formatDateTimeID(a.created_at) }}</p>
          <p>{{ a.body }}</p>
        </div>
      </div>
      <p><RouterLink to="/school/announcements">Lihat semua pengumuman</RouterLink></p>
    </div>
    <div v-if="courseList.length" class="section">
      <h2>Mapel Saya</h2>
      <div class="cards-grid">
        <div v-for="c in courseList" :key="c.id" class="card">
          <h3>{{ c.title }}</h3>
          <RouterLink :to="`/courses/${c.slug || c.id}`">Buka mapel</RouterLink>
        </div>
      </div>
    </div>
    <div v-if="auth.isParent && children.length" class="section" id="children">
      <h2>Anak Saya</h2>
      <div class="cards-grid">
        <div v-for="ch in children" :key="ch.student_id" class="card">
          <h3>{{ ch.student_name }}</h3>
          <p class="muted">{{ ch.relationship || 'Orang Tua' }} · {{ ch.class_name ? `Kelas ${ch.class_name}` : 'Belum masuk kelas' }}{{ ch.academic_year_name ? ` · ${ch.academic_year_name}` : '' }}</p>
          <p v-if="childAttendance[String(ch.student_id)]" class="att-summary">
            <span>Kehadiran {{ childAttendance[String(ch.student_id)].semester?.name || '' }}:</span>
            <span>Hadir <b>{{ childAttendance[String(ch.student_id)].summary.H }}</b></span>
            <span>Sakit <b>{{ childAttendance[String(ch.student_id)].summary.S }}</b></span>
            <span>Izin <b>{{ childAttendance[String(ch.student_id)].summary.I }}</b></span>
            <span>Alpa <b>{{ childAttendance[String(ch.student_id)].summary.A }}</b></span>
            <span v-if="childAttendance[String(ch.student_id)].summary.total">· {{ childAttendance[String(ch.student_id)].summary.percent_present }}% hadir</span>
          </p>
          <RouterLink :to="`/school/students/${ch.student_id}/rapor`" class="btn btn-primary btn-sm">Lihat rapor</RouterLink>
        </div>
      </div>
    </div>
    <div v-if="myAttendance" class="section">
      <h2>Kehadiran saya</h2>
      <div class="card">
        <p class="muted">Semester {{ myAttendance.semester?.name || '—' }}</p>
        <p class="att-summary">
          <span>Hadir <b>{{ myAttendance.summary.H }}</b></span>
          <span>Sakit <b>{{ myAttendance.summary.S }}</b></span>
          <span>Izin <b>{{ myAttendance.summary.I }}</b></span>
          <span>Alpa <b>{{ myAttendance.summary.A }}</b></span>
          <span v-if="myAttendance.summary.total">· {{ myAttendance.summary.percent_present }}% hadir dari {{ myAttendance.summary.total }} pertemuan</span>
          <span v-else>· belum ada absensi semester ini</span>
        </p>
      </div>
    </div>
    <div v-if="myClass" class="section">
      <h2>Kelas Saya</h2>
      <div class="cards-grid">
        <div class="card">
          <span class="badge badge-draft">Kelas {{ myClass.grade }}</span>
          <h3>{{ myClass.name }}</h3>
          <p class="muted">{{ myClass.academic_year_name || '' }} · {{ myClass.student_count ?? 0 }} siswa</p>
          <p v-if="myClass.homeroom_teacher_name" class="muted">Wali kelas: {{ myClass.homeroom_teacher_name }}</p>
          <RouterLink :to="`/school/classes/${myClass.id}`" class="btn btn-primary btn-sm">Buka kelas</RouterLink>
        </div>
      </div>
    </div>
    <div v-if="liveClasses.length" class="section">
      <h2>Kelas live mendatang</h2>
      <div class="cards-grid">
        <div v-for="lc in liveClasses" :key="lc.id" class="card">
          <span :class="['badge', lc.status === 'live' ? 'badge-success' : 'badge-draft']">{{ lc.status === 'live' ? 'Sedang live' : 'Terjadwal' }}</span>
          <h3>{{ lc.title }}</h3>
          <p class="muted">{{ lc.course_title || '' }}{{ lc.batch_title ? ` · ${lc.batch_title}` : '' }}</p>
          <p>{{ formatLiveDate(lc.start_time) }} · {{ lc.duration_minutes ?? 60 }} min</p>
          <RouterLink to="/live-classes">Lihat semua kelas live</RouterLink>
        </div>
      </div>
    </div>
    <p v-if="!loading && !Object.keys(stats).length && !error" class="muted">Belum ada statistik.</p>
    <div class="dashboard-links">
      <RouterLink v-if="auth.isInstructor" to="/school" class="btn btn-primary">Sekolah</RouterLink>
      <RouterLink v-if="auth.isInstructor" to="/instructor/courses/new" class="btn btn-primary">Buat mapel</RouterLink>
      <RouterLink v-if="auth.user?.role === 'student'" to="/school/rapor" class="btn btn-primary">Rapor saya</RouterLink>
      <RouterLink to="/school/graduate-profile" class="btn btn-ghost">Profil Lulusan</RouterLink>
      <RouterLink to="/courses" class="btn btn-primary">Jelajahi mapel</RouterLink>
      <RouterLink to="/profile" class="btn btn-ghost">Profil saya</RouterLink>
      <RouterLink to="/batches" class="btn btn-ghost">Rombel</RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, formatDateTimeID, type Announcement, type AttendanceStudent, type Child, type LiveClass, type SchoolClass } from '../api/client'

const auth = useAuthStore()
const stats = ref<Record<string, unknown>>({})
const liveClasses = ref<LiveClass[]>([])
const children = ref<Child[]>([])
const myClass = ref<SchoolClass | null>(null)
const myAttendance = ref<AttendanceStudent | null>(null)
const childAttendance = ref<Record<string, AttendanceStudent>>({})
const announcements = ref<Announcement[]>([])
const loading = ref(false)
const error = ref('')

function formatLiveDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// instructor stats include course_list (array) — keep stat cards scalar-only
const scalarStats = computed(() => {
  const out: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(stats.value)) {
    if (typeof v === 'number' || typeof v === 'string') out[k] = v
  }
  return out
})
const courseList = computed(() => {
  const list = stats.value.course_list
  return Array.isArray(list) ? (list as Array<{ id: number | string; title: string; slug?: string }>) : []
})

function formatKey(key: string) {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

onMounted(async () => {
  loading.value = true
  await auth.fetchMe()
  const role = auth.user?.role || 'student'
  const endpoint = role === 'admin' ? '/api/stats/overview' : role === 'instructor' ? '/api/stats/instructor' : '/api/stats/student'
  try {
    const data = await api.get<Record<string, string | number>>(endpoint)
    stats.value = data && typeof data === 'object' ? data : {}
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat statistik'
  }
  try {
    const mine = await api.get<LiveClass[]>('/api/my-live-classes')
    liveClasses.value = mine.filter((lc) => lc.status !== 'ended').slice(0, 3)
  } catch {
    liveClasses.value = []
  }
  try {
    announcements.value = (await api.get<Announcement[]>('/api/school/announcements')).slice(0, 3)
  } catch {
    announcements.value = []
  }
  if (auth.isParent) {
    try {
      children.value = await api.get<Child[]>('/api/school/my-children')
      for (const ch of children.value) {
        try {
          childAttendance.value[String(ch.student_id)] = await api.get<AttendanceStudent>(
            `/api/school/students/${ch.student_id}/attendance`,
          )
        } catch {
          // biarkan kartu anak tetap tampil tanpa ringkasan kehadiran
        }
      }
    } catch {
      children.value = []
    }
  }
  if (role === 'student') {
    try {
      const classes = await api.get<SchoolClass[]>('/api/school/classes')
      myClass.value = classes[0] ?? null
    } catch {
      myClass.value = null
    }
    try {
      myAttendance.value = await api.get<AttendanceStudent>('/api/school/my-attendance')
    } catch {
      myAttendance.value = null
    }
  }
  loading.value = false
})
</script>
