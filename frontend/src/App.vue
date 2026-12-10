<template>
  <div class="app-shell">
    <AppNavigation />
    <div class="app-content">
      <main class="main">
        <router-view />
      </main>
      <footer class="footer">
        <div class="container">
          <p>&copy; {{ new Date().getFullYear() }} LMS — Learning Management System. Learn at your own pace.</p>
        </div>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppNavigation from './components/AppNavigation.vue'
</script>
