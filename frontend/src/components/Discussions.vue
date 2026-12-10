<template>
  <div class="card">
    <h3>Discussion</h3>
    <p v-if="loading" class="muted">Loading discussion…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else>
      <div v-if="comments.length">
        <div v-for="c in comments" :key="c.id" class="review">
          <strong>{{ c.user_name || 'Learner' }}</strong>
          <span class="muted"> · {{ c.user_role || '' }} · {{ formatTime(c.created_at) }}</span>
          <template v-if="editingId === c.id">
            <textarea v-model="editDraft" class="input" rows="3"></textarea>
            <div class="row-actions">
              <button class="btn btn-primary" @click="saveEdit(c)">Save</button>
              <button class="btn btn-ghost" @click="cancelEdit">Cancel</button>
            </div>
          </template>
          <p v-else>{{ c.content }}</p>
          <div v-if="!editingId" class="row-actions">
            <button class="btn btn-ghost" v-if="auth.isLoggedIn" @click="startReply(c)">Reply</button>
            <button class="btn btn-ghost" v-if="canEdit(c)" @click="startEdit(c)">Edit</button>
            <button class="btn btn-ghost" v-if="canDelete(c)" @click="removeComment(c)">Delete</button>
          </div>
          <div v-if="c.replies && c.replies.length" class="replies">
            <div v-for="r in c.replies" :key="r.id" class="review">
              <strong>{{ r.user_name || 'Learner' }}</strong>
              <span class="muted"> · {{ r.user_role || '' }} · {{ formatTime(r.created_at) }}</span>
              <template v-if="editingId === r.id">
                <textarea v-model="editDraft" class="input" rows="3"></textarea>
                <div class="row-actions">
                  <button class="btn btn-primary" @click="saveEdit(r)">Save</button>
                  <button class="btn btn-ghost" @click="cancelEdit">Cancel</button>
                </div>
              </template>
              <p v-else>{{ r.content }}</p>
              <div v-if="!editingId" class="row-actions">
                <button class="btn btn-ghost" v-if="canEdit(r)" @click="startEdit(r)">Edit</button>
                <button class="btn btn-ghost" v-if="canDelete(r)" @click="removeComment(r)">Delete</button>
              </div>
            </div>
          </div>
          <div v-if="replyingTo === c.id" class="form">
            <textarea v-model="replyDraft" class="input" rows="2" placeholder="Write a reply…"></textarea>
            <div class="row-actions">
              <button class="btn btn-primary" @click="postReply(c)">Post reply</button>
              <button class="btn btn-ghost" @click="replyingTo = null">Cancel</button>
            </div>
          </div>
        </div>
      </div>
      <p v-else class="muted">No comments yet — start the discussion.</p>
    </div>
    <form v-if="auth.isLoggedIn" class="form" @submit.prevent="addComment">
      <label>Your comment
        <textarea v-model="draft" class="input" rows="3" required placeholder="Ask a question or share a note about this lesson…"></textarea>
      </label>
      <p v-if="formError" class="error">{{ formError }}</p>
      <button class="btn btn-primary" type="submit" :disabled="posting">{{ posting ? 'Posting…' : 'Post comment' }}</button>
    </form>
    <p v-else class="muted">Log in to join the discussion.</p>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useAuthStore } from '../stores/auth'
import { api, type Discussion } from '../api/client'

const props = defineProps<{ lessonId: number | string }>()
const auth = useAuthStore()
const comments = ref<Discussion[]>([])
const loading = ref(false)
const error = ref('')
const formError = ref('')
const draft = ref('')
const posting = ref(false)
const replyingTo = ref<number | string | null>(null)
const replyDraft = ref('')
const editingId = ref<number | string | null>(null)
const editDraft = ref('')

function formatTime(value?: string): string {
  if (!value) return ''
  return new Date(value).toLocaleString()
}

function canEdit(c: Discussion): boolean {
  return auth.isLoggedIn && (String(c.user_id) === String(auth.user?.id) || auth.user?.role === 'admin')
}

function canDelete(c: Discussion): boolean {
  return auth.isLoggedIn && (String(c.user_id) === String(auth.user?.id) || auth.user?.role === 'admin' || auth.user?.role === 'instructor')
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    comments.value = await api.get<Discussion[]>(`/api/lessons/${props.lessonId}/discussions`)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load discussion'
  } finally {
    loading.value = false
  }
}

async function addComment() {
  const text = draft.value.trim()
  if (!text) return
  posting.value = true
  formError.value = ''
  try {
    const created = await api.post<Discussion>(`/api/lessons/${props.lessonId}/discussions`, { content: text })
    comments.value = [...comments.value, created]
    draft.value = ''
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to post comment'
  } finally {
    posting.value = false
  }
}

function startReply(c: Discussion) {
  replyingTo.value = c.id
  replyDraft.value = ''
}

async function postReply(parent: Discussion) {
  const text = replyDraft.value.trim()
  if (!text) return
  formError.value = ''
  try {
    const created = await api.post<Discussion>(`/api/lessons/${props.lessonId}/discussions`, { content: text, parent_id: parent.id })
    const target = comments.value.find((c) => String(c.id) === String(parent.id))
    if (target) target.replies = [...(target.replies || []), created]
    replyingTo.value = null
    replyDraft.value = ''
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to post reply'
  }
}

function startEdit(c: Discussion) {
  editingId.value = c.id
  editDraft.value = c.content
}

function cancelEdit() {
  editingId.value = null
  editDraft.value = ''
}

async function saveEdit(c: Discussion) {
  const text = editDraft.value.trim()
  if (!text) return
  try {
    const updated = await api.patch<Discussion>(`/api/discussions/${c.id}`, { content: text })
    const apply = (list: Discussion[]) => {
      for (const item of list) {
        if (String(item.id) === String(c.id)) item.content = updated.content
        if (item.replies) apply(item.replies)
      }
    }
    apply(comments.value)
    cancelEdit()
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to edit comment'
  }
}

async function removeComment(c: Discussion) {
  if (!confirm('Delete this comment? Replies to it will be deleted too.')) return
  try {
    await api.del(`/api/discussions/${c.id}`)
    comments.value = comments.value.filter((item) => String(item.id) !== String(c.id))
    for (const item of comments.value) {
      if (item.replies) item.replies = item.replies.filter((r) => String(r.id) !== String(c.id))
    }
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to delete comment'
  }
}

watch(() => props.lessonId, load, { immediate: true })
</script>

<style scoped>
.replies {
  margin-left: 1.5rem;
  border-left: 2px solid var(--hatch-widget-border, #e5e7eb);
  padding-left: 1rem;
}
</style>
