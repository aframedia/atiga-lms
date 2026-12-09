<template>
  <div class="progress" role="progressbar" :aria-valuenow="clamped" aria-valuemin="0" aria-valuemax="100">
    <div class="progress-fill" :style="{ width: clamped + '%' }"></div>
    <span class="progress-label">{{ clamped }}%</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ percent: number }>()
const clamped = computed(() => Math.max(0, Math.min(100, Math.round(props.percent || 0))))
</script>
