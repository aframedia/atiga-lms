<template>
  <header class="navbar">
    <div class="container navbar-inner">
      <RouterLink to="/" class="brand">LMS</RouterLink>
      <nav class="nav-links">
        <RouterLink to="/">Home</RouterLink>
        <RouterLink to="/courses">Courses</RouterLink>
        <RouterLink to="/programs">Programs</RouterLink>
        <RouterLink to="/batches">Batches</RouterLink>
        <RouterLink to="/live-classes">Live Classes</RouterLink>
        <RouterLink to="/quizzes">Quizzes</RouterLink>
        <RouterLink to="/assignments">Assignments</RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/school">Sekolah</RouterLink>
        <RouterLink v-if="auth.isParent" to="/dashboard">Anak Saya</RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/instructor/courses">My Courses</RouterLink>
        <RouterLink v-if="auth.isInstructor" to="/instructor/coupons">Coupons</RouterLink>
        <RouterLink v-if="auth.isLoggedIn" to="/payments">My Payments</RouterLink>
        <RouterLink to="/statistics">Statistics</RouterLink>
        <RouterLink to="/setup">Setup</RouterLink>
        <RouterLink to="/dashboard">Dashboard</RouterLink>
      </nav>
      <div class="nav-auth">
        <template v-if="auth.isLoggedIn">
          <RouterLink to="/profile" class="nav-user">{{ auth.user?.name || auth.user?.email || 'Profile' }}</RouterLink>
          <button class="btn btn-ghost" @click="onLogout">Logout</button>
        </template>
        <template v-else>
          <RouterLink to="/login" class="btn btn-ghost">Login</RouterLink>
          <RouterLink to="/register" class="btn btn-primary">Register</RouterLink>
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
