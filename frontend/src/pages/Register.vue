<template>
  <div class="container section narrow">
    <h1>Daftar</h1>
    <form class="form" @submit.prevent="onRegister">
      <label>Nama <input v-model="name" type="text" class="input" required /></label>
      <label>Email <input v-model="email" type="email" class="input" required /></label>
      <label>Kata sandi <input v-model="password" type="password" class="input" required minlength="6" /></label>
      <label>Peran
        <select v-model="role" class="input">
          <option value="student">Siswa</option>
          <option value="instructor">Guru</option>
        </select>
      </label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? 'Membuat akun…' : 'Daftar' }}</button>
    </form>
    <p>Sudah punya akun? <RouterLink to="/login">Masuk</RouterLink></p>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()
const name = ref('')
const email = ref('')
const password = ref('')
const role = ref('student')
const error = ref('')
const busy = ref(false)

async function onRegister() {
  busy.value = true
  error.value = ''
  try {
    await auth.register(name.value, email.value, password.value, role.value)
    if (auth.isLoggedIn) router.push('/dashboard')
    else router.push('/login')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal mendaftar'
  } finally {
    busy.value = false
  }
}
</script>
