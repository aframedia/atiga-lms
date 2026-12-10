<template>
  <!-- Sidebar: desktop (>=1024px) dan tablet (768-1023px) -->
  <aside class="sidebar">
    <RouterLink to="/" class="sidebar-brand">ATIGA LMS</RouterLink>
    <nav class="sidebar-nav">
      <template v-if="auth.isLoggedIn">
        <RouterLink to="/">Beranda</RouterLink>
        <RouterLink to="/courses">Mata Pelajaran</RouterLink>
        <RouterLink to="/batches">Rombel</RouterLink>
        <RouterLink to="/live-classes">Kelas Live</RouterLink>
        <RouterLink to="/assignments">Tugas</RouterLink>
        <RouterLink to="/quizzes">Kuis</RouterLink>
        <RouterLink to="/programs">Program</RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/school">Sekolah</RouterLink>
        <RouterLink to="/school/graduate-profile">Profil Lulusan</RouterLink>
        <RouterLink v-if="auth.isParent" to="/dashboard">Anak Saya</RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/instructor/courses">Mapel Saya</RouterLink>
        <RouterLink to="/statistics">Statistik</RouterLink>
        <RouterLink to="/dashboard">Dasbor</RouterLink>
      </template>
      <template v-else>
        <RouterLink to="/">Beranda</RouterLink>
        <RouterLink to="/courses">Mata Pelajaran</RouterLink>
        <RouterLink to="/batches">Rombel</RouterLink>
        <RouterLink to="/live-classes">Kelas Live</RouterLink>
        <RouterLink to="/programs">Program</RouterLink>
      </template>
    </nav>
    <div class="sidebar-user">
      <template v-if="auth.isLoggedIn">
        <RouterLink to="/profile" class="sidebar-user-name">{{ auth.user?.name || auth.user?.email || 'Profil' }}</RouterLink>
        <button class="btn btn-ghost" @click="onLogout">Keluar</button>
      </template>
      <template v-else>
        <RouterLink to="/login" class="btn btn-ghost">Masuk</RouterLink>
        <RouterLink to="/register" class="btn btn-primary">Daftar</RouterLink>
      </template>
    </div>
  </aside>

  <!-- Bottom bar: mobile (<768px), maksimal 5 item -->
  <nav class="bottom-nav">
    <template v-if="auth.isLoggedIn">
      <RouterLink to="/">Beranda</RouterLink>
      <RouterLink to="/courses">Mata Pelajaran</RouterLink>
      <RouterLink to="/assignments">Tugas</RouterLink>
      <RouterLink to="/school/graduate-profile">Profil Lulusan</RouterLink>
      <RouterLink to="/dashboard">Dasbor</RouterLink>
    </template>
    <template v-else>
      <RouterLink to="/">Beranda</RouterLink>
      <RouterLink to="/courses">Mata Pelajaran</RouterLink>
      <RouterLink to="/batches">Rombel</RouterLink>
      <RouterLink to="/login">Masuk</RouterLink>
    </template>
  </nav>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()

onMounted(() => {
  if (auth.isLoggedIn && !auth.user) void auth.fetchMe()
})

function onLogout() {
  auth.logout()
  router.push('/')
}
</script>
