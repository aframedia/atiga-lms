<template>
  <div class="container section">
    <h1>My Payments</h1>
    <p class="muted">Your course purchases and their status.</p>
    <p v-if="loading" class="muted">Loading payments…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else-if="success" class="success">{{ success }}</p>
    <div v-else-if="payments.length" class="cards-grid">
      <div v-for="p in payments" :key="p.id" class="card">
        <span :class="['badge', `status-${p.status}`]">{{ p.status }}</span>
        <h3>{{ p.course_title || 'Course' }}</h3>
        <p class="muted">{{ p.reference_code }} · {{ p.payment_method || '' }}</p>
        <p>
          Price: {{ formatIDR(p.amount) }}
          <span v-if="Number(p.discount_amount) > 0">
            · Discount: −{{ formatIDR(p.discount_amount) }}
            <span v-if="p.coupon_code">({{ p.coupon_code }})</span>
          </span>
        </p>
        <p><strong>Total: {{ formatIDR(p.final_amount) }}</strong></p>
        <p class="muted" v-if="p.created_at">{{ formatDate(p.created_at) }}</p>
        <div class="row-actions">
          <RouterLink v-if="p.course_slug" :to="`/courses/${p.course_slug}`" class="btn btn-ghost">View course</RouterLink>
          <button v-if="p.status === 'pending'" class="btn btn-ghost" :disabled="cancellingId === p.id" @click="cancelPayment(p)">
            {{ cancellingId === p.id ? 'Cancelling…' : 'Cancel payment' }}
          </button>
        </div>
        <p v-if="errors[String(p.id)]" class="error">{{ errors[String(p.id)] }}</p>
      </div>
    </div>
    <p v-else class="muted">No payments yet. Paid courses you buy will show up here.</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api, formatIDR, type Payment } from '../api/client'

const payments = ref<Payment[]>([])
const loading = ref(false)
const error = ref('')
const success = ref('')
const cancellingId = ref<number | string | null>(null)
const errors = ref<Record<string, string>>({})

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    payments.value = await api.get<Payment[]>('/api/payments/mine')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load payments'
  } finally {
    loading.value = false
  }
}

async function cancelPayment(p: Payment) {
  cancellingId.value = p.id
  errors.value[String(p.id)] = ''
  success.value = ''
  try {
    const updated = await api.post<Payment>(`/api/payments/${p.id}/cancel`, {})
    p.status = updated.status
    success.value = `Payment ${p.reference_code} cancelled.`
  } catch (e) {
    errors.value[String(p.id)] = e instanceof Error ? e.message : 'Cancel failed'
  } finally {
    cancellingId.value = null
  }
}

onMounted(load)
</script>
