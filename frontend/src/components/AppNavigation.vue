<template>
  <!-- Sidebar: desktop (>=1024px) dan tablet (768-1023px) -->
  <aside class="sidebar" :class="{ collapsed }">
    <div class="sidebar-head">
      <RouterLink to="/" class="sidebar-brand" :title="collapsed ? 'ATIGA LMS' : undefined">
        <span class="brand-full">ATIGA LMS</span><span class="brand-short">A</span>
      </RouterLink>
      <button
        class="sidebar-collapse"
        type="button"
        @click="toggleCollapsed"
        :aria-label="collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'"
        :aria-expanded="!collapsed"
        :title="collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'"
      >
        <NavIcon name="menu" />
      </button>
    </div>
    <nav class="sidebar-nav">
      <template v-if="auth.isLoggedIn">
        <RouterLink to="/" title="Beranda" aria-label="Beranda"><NavIcon name="home" /><span class="nav-label">Beranda</span></RouterLink>
        <RouterLink to="/courses" title="Mata Pelajaran" aria-label="Mata Pelajaran"><NavIcon name="book" /><span class="nav-label">Mata Pelajaran</span></RouterLink>
        <RouterLink to="/batches" title="Rombel" aria-label="Rombel"><NavIcon name="users" /><span class="nav-label">Rombel</span></RouterLink>
        <RouterLink to="/live-classes" title="Kelas Live" aria-label="Kelas Live"><NavIcon name="video" /><span class="nav-label">Kelas Live</span></RouterLink>
        <RouterLink to="/assignments" title="Tugas" aria-label="Tugas"><NavIcon name="clipboard" /><span class="nav-label">Tugas</span></RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/school/attendance" title="Absensi" aria-label="Absensi"><NavIcon name="check" /><span class="nav-label">Absensi</span></RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/school/grades" title="Nilai" aria-label="Nilai"><NavIcon name="filetext" /><span class="nav-label">Nilai</span></RouterLink>
        <RouterLink to="/school/announcements" title="Pengumuman" aria-label="Pengumuman"><NavIcon name="bell" /><span class="nav-label">Pengumuman</span></RouterLink>
        <RouterLink to="/quizzes" title="Kuis" aria-label="Kuis"><NavIcon name="help" /><span class="nav-label">Kuis</span></RouterLink>
        <RouterLink to="/programs" title="Program" aria-label="Program"><NavIcon name="grid" /><span class="nav-label">Program</span></RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/school" title="Sekolah" aria-label="Sekolah"><NavIcon name="school" /><span class="nav-label">Sekolah</span></RouterLink>
        <RouterLink to="/school/graduate-profile" title="Profil Lulusan" aria-label="Profil Lulusan"><NavIcon name="award" /><span class="nav-label">Profil Lulusan</span></RouterLink>
        <RouterLink v-if="auth.isParent" to="/dashboard" title="Anak Saya" aria-label="Anak Saya"><NavIcon name="heart" /><span class="nav-label">Anak Saya</span></RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/instructor/courses" title="Mapel Saya" aria-label="Mapel Saya"><NavIcon name="edit" /><span class="nav-label">Mapel Saya</span></RouterLink>
        <RouterLink to="/statistics" title="Statistik" aria-label="Statistik"><NavIcon name="chart" /><span class="nav-label">Statistik</span></RouterLink>
        <RouterLink to="/dashboard" title="Dasbor" aria-label="Dasbor"><NavIcon name="layout" /><span class="nav-label">Dasbor</span></RouterLink>
      </template>
      <template v-else>
        <RouterLink to="/" title="Beranda" aria-label="Beranda"><NavIcon name="home" /><span class="nav-label">Beranda</span></RouterLink>
        <RouterLink to="/courses" title="Mata Pelajaran" aria-label="Mata Pelajaran"><NavIcon name="book" /><span class="nav-label">Mata Pelajaran</span></RouterLink>
        <RouterLink to="/batches" title="Rombel" aria-label="Rombel"><NavIcon name="users" /><span class="nav-label">Rombel</span></RouterLink>
        <RouterLink to="/live-classes" title="Kelas Live" aria-label="Kelas Live"><NavIcon name="video" /><span class="nav-label">Kelas Live</span></RouterLink>
        <RouterLink to="/programs" title="Program" aria-label="Program"><NavIcon name="grid" /><span class="nav-label">Program</span></RouterLink>
      </template>
    </nav>
    <div class="sidebar-user">
      <template v-if="auth.isLoggedIn">
        <RouterLink to="/profile" class="sidebar-user-name">{{ auth.user?.name || auth.user?.email || 'Profil' }}</RouterLink>
        <button class="btn btn-ghost" @click="onLogout">Keluar</button>
        <div class="sidebar-user-collapsed">
          <RouterLink
            to="/profile"
            class="sidebar-avatar"
            :title="auth.user?.name || auth.user?.email || 'Profil'"
            aria-label="Profil saya"
          >{{ userInitial }}</RouterLink>
          <button class="icon-btn" type="button" @click="onLogout" title="Keluar" aria-label="Keluar">
            <NavIcon name="logout" />
          </button>
        </div>
      </template>
      <template v-else>
        <RouterLink to="/login" class="btn btn-ghost">Masuk</RouterLink>
        <RouterLink to="/register" class="btn btn-primary">Daftar</RouterLink>
        <div class="sidebar-user-collapsed">
          <RouterLink to="/login" class="icon-btn" title="Masuk" aria-label="Masuk"><NavIcon name="login" /></RouterLink>
          <RouterLink to="/register" class="icon-btn" title="Daftar" aria-label="Daftar"><NavIcon name="userplus" /></RouterLink>
        </div>
      </template>
    </div>
  </aside>

  <!-- Bottom bar: mobile (<768px), maksimal 5 item -->
  <nav class="bottom-nav">
    <template v-if="auth.isLoggedIn">
      <RouterLink to="/">Beranda</RouterLink>
      <RouterLink to="/courses">Mata Pelajaran</RouterLink>
      <RouterLink to="/assignments">Tugas</RouterLink>
      <RouterLink to="/dashboard">Dasbor</RouterLink>
      <button type="button" :class="{ 'sheet-active': sheetActive }" @click="toggleSheet" aria-label="Menu lainnya" aria-haspopup="dialog" :aria-expanded="sheetOpen">
        <NavIcon name="menu" /><span>Lainnya</span>
      </button>
    </template>
    <template v-else>
      <RouterLink to="/">Beranda</RouterLink>
      <RouterLink to="/courses">Mata Pelajaran</RouterLink>
      <RouterLink to="/batches">Rombel</RouterLink>
      <RouterLink to="/login">Masuk</RouterLink>
      <button type="button" :class="{ 'sheet-active': sheetActive }" @click="toggleSheet" aria-label="Menu lainnya" aria-haspopup="dialog" :aria-expanded="sheetOpen">
        <NavIcon name="menu" /><span>Lainnya</span>
      </button>
    </template>
  </nav>

  <!-- Bottom sheet "Lainnya": mobile saja -->
  <div v-if="sheetOpen" class="sheet-backdrop" @click="closeSheet">
    <div class="more-sheet" role="dialog" aria-label="Menu lainnya" @click.stop>
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="sheet-head">
        <span class="sheet-user-name">{{ auth.isLoggedIn ? (auth.user?.name || auth.user?.email || 'Profil') : 'Menu lainnya' }}</span>
        <button class="sheet-close" type="button" @click="closeSheet" aria-label="Tutup menu">✕</button>
      </div>
      <nav class="sheet-nav">
        <template v-if="auth.isLoggedIn">
          <RouterLink to="/school/graduate-profile"><NavIcon name="award" /><span>Profil Lulusan</span></RouterLink>
          <RouterLink to="/batches"><NavIcon name="users" /><span>Rombel</span></RouterLink>
          <RouterLink to="/live-classes"><NavIcon name="video" /><span>Kelas Live</span></RouterLink>
          <RouterLink v-if="auth.isInstructor" to="/school/attendance"><NavIcon name="check" /><span>Absensi</span></RouterLink>
          <RouterLink v-if="auth.isInstructor" to="/school/grades"><NavIcon name="filetext" /><span>Nilai</span></RouterLink>
          <RouterLink to="/school/announcements"><NavIcon name="bell" /><span>Pengumuman</span></RouterLink>
          <RouterLink to="/school/rapor"><NavIcon name="star" /><span>Rapor</span></RouterLink>
          <RouterLink to="/quizzes"><NavIcon name="help" /><span>Kuis</span></RouterLink>
          <RouterLink to="/programs"><NavIcon name="grid" /><span>Program</span></RouterLink>
          <RouterLink v-if="auth.isInstructor" to="/school"><NavIcon name="school" /><span>Sekolah</span></RouterLink>
          <RouterLink v-if="auth.isInstructor" to="/instructor/courses"><NavIcon name="edit" /><span>Mapel Saya</span></RouterLink>
          <RouterLink v-if="auth.isParent" to="/dashboard"><NavIcon name="heart" /><span>Anak Saya</span></RouterLink>
          <RouterLink to="/statistics"><NavIcon name="chart" /><span>Statistik</span></RouterLink>
          <RouterLink to="/profile"><NavIcon name="user" /><span>Profil Saya</span></RouterLink>
        </template>
        <template v-else>
          <RouterLink to="/live-classes"><NavIcon name="video" /><span>Kelas Live</span></RouterLink>
          <RouterLink to="/programs"><NavIcon name="grid" /><span>Program</span></RouterLink>
          <RouterLink to="/register"><NavIcon name="userplus" /><span>Daftar</span></RouterLink>
        </template>
      </nav>
      <button v-if="auth.isLoggedIn" class="btn btn-ghost sheet-logout" type="button" @click="onLogout">Keluar</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

// --- Ikon SVG garis (stroke), konsisten di sidebar, sheet, dan bottom bar ---
const iconPaths: Record<string, string> = {
  menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  video: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>',
  clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  check: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  school: '<path d="M3 21h18"/><path d="M5 21V8l7-5 7 5v13"/><path d="M9 21v-4h6v4"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  edit: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  chart: '<line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/>',
  layout: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
  login: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/>',
  filetext: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
}

const NavIcon = defineComponent({
  props: { name: { type: String, required: true } },
  setup(props) {
    return () =>
      h('svg', {
        class: 'nav-icon',
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
        innerHTML: iconPaths[props.name] ?? '',
      })
  },
})

// --- Sidebar ciut (hamburger), tersimpan di localStorage ---
const COLLAPSED_KEY = 'lms_sidebar_collapsed'
const collapsed = ref(false)

function syncBodyClass() {
  document.body.classList.toggle('sidebar-collapsed', collapsed.value)
}

function toggleCollapsed() {
  collapsed.value = !collapsed.value
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed.value ? '1' : '0')
  } catch {
    // abaikan: penyimpanan tidak tersedia
  }
  syncBodyClass()
}

const userInitial = computed(() => {
  const name = auth.user?.name || auth.user?.email || 'P'
  return name.trim().charAt(0).toUpperCase()
})

// --- Bottom sheet "Lainnya" (mobile) ---
const sheetOpen = ref(false)

// Rute yang tinggal di dalam sheet: saat salah satunya aktif, tombol
// "Lainnya" ikut menyala. /dashboard tidak termasuk: sudah ada di bar
// sebagai "Dasbor" (dan "Anak Saya" di sheet mengarah ke sana juga).
const sheetPaths = [
  '/school/graduate-profile',
  '/batches',
  '/live-classes',
  '/school/attendance',
  '/school/grades',
  '/school/announcements',
  '/school/rapor',
  '/quizzes',
  '/programs',
  '/school',
  '/instructor/courses',
  '/statistics',
  '/profile',
]
const sheetActive = computed(
  () => sheetPaths.includes(route.path) || route.path.startsWith('/school/students/'),
)

function toggleSheet() {
  sheetOpen.value = !sheetOpen.value
}
function closeSheet() {
  sheetOpen.value = false
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') sheetOpen.value = false
}

watch(
  () => route.path,
  () => {
    sheetOpen.value = false
  },
)

onMounted(() => {
  try {
    collapsed.value = localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    collapsed.value = false
  }
  syncBodyClass()
  window.addEventListener('keydown', onKeydown)
  if (auth.isLoggedIn && !auth.user) void auth.fetchMe()
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})

function onLogout() {
  sheetOpen.value = false
  auth.logout()
  router.push('/')
}
</script>
