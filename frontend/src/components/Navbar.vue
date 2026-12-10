<template>
  <header class="navbar">
    <div class="container navbar-inner">
      <RouterLink to="/" class="brand">ATIGA LMS</RouterLink>
      <nav class="nav-links">
        <RouterLink to="/">Beranda</RouterLink>
        <RouterLink to="/courses">Mata Pelajaran</RouterLink>
        <RouterLink to="/batches">Rombel</RouterLink>
        <RouterLink to="/live-classes">Kelas Live</RouterLink>
        <RouterLink to="/assignments">Tugas</RouterLink>
        <RouterLink to="/quizzes">Kuis</RouterLink>
        <RouterLink to="/programs">Program</RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/school">Sekolah</RouterLink>
        <RouterLink v-if="auth.isLoggedIn" to="/school/graduate-profile">Profil Lulusan</RouterLink>
        <RouterLink v-if="auth.isParent" to="/dashboard">Anak Saya</RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/instructor/courses">Mapel Saya</RouterLink>
        <RouterLink to="/statistics">Statistik</RouterLink>
        <RouterLink to="/dashboard">Dasbor</RouterLink>
      </nav>
      <div class="nav-auth">
        <template v-if="auth.isLoggedIn">
          <RouterLink to="/profile" class="nav-user">{{ auth.user?.name || auth.user?.email || 'Profile' }}</RouterLink>
          <button class="btn btn-ghost" @click="onLogout">Keluar</button>
        </template>
        <template v-else>
          <RouterLink to="/login" class="btn btn-ghost">Masuk</RouterLink>
          <RouterLink to="/register" class="btn btn-primary">Daftar</RouterLink>
        </template>
      </div>
    </div>
  </header>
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
