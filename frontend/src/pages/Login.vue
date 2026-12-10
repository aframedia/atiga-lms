<template>
  <div class="container section narrow">
    <h1>Masuk</h1>
    <form class="form" @submit.prevent="onLogin">
      <label>Email <input v-model="email" type="email" class="input" required /></label>
      <label>Kata sandi <input v-model="password" type="password" class="input" required /></label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? 'Masuk…' : 'Masuk' }}</button>
    </form>
    <p>Belum punya akun? <RouterLink to="/register">Daftar</RouterLink></p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const email = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

async function onLogin() {
  busy.value = true
  error.value = ''
  try {
    await auth.login(email.value, password.value)
    router.push(String(route.query.redirect || '/dashboard'))
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal masuk'
  } finally {
    busy.value = false
  }
}
</script>
