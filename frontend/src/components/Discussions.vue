<template>
  <div class="card">
    <h3>Discussion</h3>
    <div v-if="comments.length">
      <div v-for="c in comments" :key="c.id" class="review">
        <strong>{{ c.author }}</strong>
        <span class="muted"> · {{ new Date(c.created_at).toLocaleString() }}</span>
        <p>{{ c.text }}</p>
      </div>
    </div>
    <p v-else class="muted">No comments yet — start the discussion.</p>
    <form class="form" @submit.prevent="addComment">
      <label>Your comment
        <textarea v-model="draft" class="input" rows="3" required placeholder="Ask a question or share a note about this lesson…"></textarea>
      </label>
      <p v-if="error" class="error">{{ error }}</p>
      <button class="btn btn-primary" type="submit">Post comment</button>
    </form>
    <p class="muted">Comments are stored in this browser (localStorage) per lesson until a server-side discussion API lands.</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '../stores/auth'

interface Comment {
  id: string
  author: string
  text: string
  created_at: string
}

const props = defineProps<{ lessonId: number | string }>()
const auth = useAuthStore()
const draft = ref('')
const error = ref('')
const comments = ref<Comment[]>([])

const storageKey = computed(() => `lms_discussion_${props.lessonId}`)

function load() {
  try {
    const raw = localStorage.getItem(storageKey.value)
    comments.value = raw ? (JSON.parse(raw) as Comment[]) : []
  } catch {
    comments.value = []
  }
}

function save() {
  localStorage.setItem(storageKey.value, JSON.stringify(comments.value))
}

function addComment() {
  if (!auth.isLoggedIn) {
    error.value = 'Please log in to comment.'
    return
  }
  const text = draft.value.trim()
  if (!text) return
  comments.value = [
    ...comments.value,
    { id: crypto.randomUUID(), author: auth.user?.name || auth.user?.email || 'Learner', text, created_at: new Date().toISOString() },
  ]
  save()
  draft.value = ''
  error.value = ''
}

watch(() => props.lessonId, load, { immediate: true })
</script>
