<template>
  <div class="container section">
    <h1>Pengumuman</h1>
    <p class="muted">Pengumuman sekolah dan rombel untuk orang tua, siswa, dan guru.</p>
    <p v-if="loading" class="muted">Memuat pengumuman…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else>
      <div v-if="canCreate" class="section">
        <button v-if="!showForm" class="btn btn-primary" type="button" @click="openCreate">Buat pengumuman</button>
        <form v-else class="card" @submit.prevent="save">
          <h3>{{ editingId ? 'Ubah pengumuman' : 'Pengumuman baru' }}</h3>
          <label>Judul <input v-model="form.title" type="text" class="input" maxlength="200" required /></label>
          <label>Isi <textarea v-model="form.body" class="input" rows="5" required></textarea></label>
          <div class="form-row">
            <label>Tujuan
              <select v-model="form.scope" class="input" @change="onScopeChange">
                <option v-if="auth.isAdmin" value="school">Seluruh sekolah</option>
                <option value="class">Satu rombel</option>
              </select>
            </label>
            <label v-if="form.scope === 'class'">Rombel
              <select v-model="form.class_id" class="input" required>
                <option value="" disabled>Pilih rombel</option>
                <option v-for="c in writableClasses" :key="c.id" :value="String(c.id)">{{ c.name }} (Kelas {{ c.grade }})</option>
              </select>
            </label>
            <label class="check-row"><input v-model="form.is_pinned" type="checkbox" /> Disematkan di atas</label>
          </div>
          <p v-if="formError" class="error">{{ formError }}</p>
          <div class="row-actions">
            <button class="btn btn-primary" type="submit" :disabled="saving">{{ saving ? 'Menyimpan…' : 'Simpan' }}</button>
            <button class="btn btn-ghost" type="button" @click="closeForm">Batal</button>
          </div>
        </form>
      </div>

      <div v-if="selected" class="card announcement-detail">
        <div class="row-actions">
          <span v-if="selected.is_pinned" class="badge badge-draft">Disematkan</span>
          <span class="badge">{{ selected.scope === 'school' ? 'Sekolah' : selected.class_name || 'Rombel' }}</span>
        </div>
        <h2>{{ selected.title }}</h2>
        <p class="muted">{{ selected.author_name || '—' }} · {{ formatDateTimeID(selected.created_at) }}</p>
        <p class="announcement-body">{{ selected.body }}</p>
        <div class="row-actions">
          <button v-if="canEdit(selected)" class="btn btn-ghost btn-sm" type="button" @click="openEdit(selected)">Ubah</button>
          <button v-if="canEdit(selected)" class="btn btn-ghost btn-sm" type="button" @click="remove(selected)">Hapus</button>
          <button class="btn btn-ghost btn-sm" type="button" @click="selected = null">Tutup</button>
        </div>
      </div>

      <div v-if="items.length" class="cards-grid">
        <article
          v-for="a in items"
          :key="a.id"
          class="card announcement-card"
          :class="{ pinned: a.is_pinned, active: selected?.id === a.id }"
          @click="selected = a"
        >
          <div class="row-actions">
            <span v-if="a.is_pinned" class="badge badge-draft">Disematkan</span>
            <span class="badge">{{ a.scope === 'school' ? 'Sekolah' : a.class_name || 'Rombel' }}</span>
          </div>
          <h3>{{ a.title }}</h3>
          <p class="muted">{{ a.author_name || '—' }} · {{ formatDateTimeID(a.created_at) }}</p>
          <p class="announcement-preview">{{ a.body }}</p>
        </article>
      </div>
      <p v-else class="muted">Belum ada pengumuman.</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, formatDateTimeID, type Announcement, type SchoolClass } from '../api/client'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const items = ref<Announcement[]>([])
const loading = ref(false)
const error = ref('')
const selected = ref<Announcement | null>(null)

const showForm = ref(false)
const editingId = ref<string | null>(null)
const saving = ref(false)
const formError = ref('')
const form = ref({ title: '', body: '', scope: 'school' as 'school' | 'class', class_id: '', is_pinned: false })
const myClasses = ref<SchoolClass[]>([])

/** Kelas yang boleh ditulisi pengumumannya: semua kelas untuk admin,
 *  hanya rombel yang diwalikelasi untuk guru. */
const writableClasses = computed(() => {
  if (auth.isAdmin) return myClasses.value
  const uid = String(auth.user?.id ?? '')
  return myClasses.value.filter((c) => String(c.homeroom_teacher_id ?? '') === uid || c.is_homeroom)
})
const canCreate = computed(() => auth.isAdmin || writableClasses.value.length > 0)

function canEdit(a: Announcement): boolean {
  if (auth.isAdmin) return true
  return String(a.author_id ?? '') === String(auth.user?.id ?? '')
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    items.value = await api.get<Announcement[]>('/api/school/announcements')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal memuat pengumuman'
  } finally {
    loading.value = false
  }
}

async function loadMyClasses() {
  if (!auth.isInstructor) return
  try {
    myClasses.value = await api.get<SchoolClass[]>('/api/school/my-classes')
  } catch {
    myClasses.value = []
  }
}

function openCreate() {
  editingId.value = null
  // Wali kelas hanya boleh membuat pengumuman per rombel, jadi default-nya
  // langsung 'class' (admin tetap default 'school').
  const scope = auth.isAdmin ? 'school' : 'class'
  form.value = {
    title: '',
    body: '',
    scope,
    class_id: scope === 'class' ? String(writableClasses.value[0]?.id ?? '') : '',
    is_pinned: false,
  }
  formError.value = ''
  showForm.value = true
}

function openEdit(a: Announcement) {
  editingId.value = String(a.id)
  form.value = {
    title: a.title,
    body: a.body,
    scope: a.scope,
    class_id: a.class_id ? String(a.class_id) : '',
    is_pinned: Boolean(a.is_pinned),
  }
  formError.value = ''
  showForm.value = true
}

function closeForm() {
  showForm.value = false
  editingId.value = null
  formError.value = ''
}

function onScopeChange() {
  if (form.value.scope === 'school') form.value.class_id = ''
}

async function save() {
  saving.value = true
  formError.value = ''
  const payload = {
    title: form.value.title.trim(),
    body: form.value.body.trim(),
    scope: form.value.scope,
    class_id: form.value.scope === 'class' ? form.value.class_id : null,
    is_pinned: form.value.is_pinned,
  }
  try {
    if (editingId.value) {
      await api.patch<Announcement>(`/api/school/announcements/${editingId.value}`, payload)
    } else {
      await api.post<Announcement>('/api/school/announcements', payload)
    }
    closeForm()
    selected.value = null
    await load()
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Gagal menyimpan pengumuman'
  } finally {
    saving.value = false
  }
}

async function remove(a: Announcement) {
  if (!window.confirm(`Hapus pengumuman "${a.title}"?`)) return
  try {
    await api.del(`/api/school/announcements/${a.id}`)
    if (selected.value?.id === a.id) selected.value = null
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Gagal menghapus pengumuman'
  }
}

onMounted(async () => {
  await auth.fetchMe()
  await Promise.all([load(), loadMyClasses()])
})
</script>
