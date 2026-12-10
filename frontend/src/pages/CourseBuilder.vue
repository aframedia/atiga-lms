<template>
  <div class="container section">
    <RouterLink to="/instructor/courses" class="btn btn-ghost btn-sm">← Back to My Courses</RouterLink>
    <h1>{{ isNew ? 'Create a course' : `Edit course: ${course?.title || ''}` }}</h1>

    <p v-if="loading" class="muted">Loading…</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else-if="forbidden" class="card">
      <p>You don't have permission to edit this course.</p>
      <RouterLink to="/instructor/courses" class="btn btn-primary">Back to My Courses</RouterLink>
    </div>
    <template v-else>
      <p v-if="hasUnsavedEdits" class="error">You have unsaved chapter or lesson edits — save or cancel them before leaving.</p>
      <p v-if="success" class="success">{{ success }}</p>
      <p v-if="formError" class="error">{{ formError }}</p>

      <div v-if="!isNew && course" class="row-actions builder-header">
        <span :class="['badge', statusBadge(course.status)]">{{ course.status || 'draft' }}</span>
        <button v-if="course.status === 'published'" class="btn btn-ghost" :disabled="saving" @click="setStatus('unpublish')">Unpublish</button>
        <button v-else class="btn btn-primary" :disabled="saving" @click="setStatus('publish')">Publish</button>
        <RouterLink :to="`/courses/${course.slug || course.id}`" class="btn btn-ghost">Preview</RouterLink>
      </div>

      <div class="builder-grid">
        <!-- Details -->
        <section class="builder-section card">
          <h2>Details</h2>
          <form class="form" @submit.prevent="saveDetails">
            <label>Title *
              <input v-model="form.title" class="input" required />
            </label>
            <label>Slug (optional — left blank it is generated from the title)
              <input v-model="form.slug" class="input" placeholder="e.g. introduction-to-web" />
            </label>
            <label>Short introduction
              <input v-model="form.short_introduction" class="input" />
            </label>
            <label>Description
              <textarea v-model="form.description" class="input" rows="4"></textarea>
            </label>
            <label>Category
              <select v-model="form.category_id" class="input">
                <option :value="null">No category</option>
                <option v-for="cat in categories" :key="cat.id" :value="Number(cat.id)">{{ cat.name }}</option>
              </select>
            </label>
            <label>Price
              <input v-model.number="form.price" type="number" min="0" step="0.01" class="input" />
            </label>
            <label class="check-label"><input v-model="form.is_paid" type="checkbox" /> Paid course</label>
            <label>Image URL
              <input v-model="form.image" class="input" placeholder="https://…" />
            </label>
            <label>Video link
              <input v-model="form.video_link" class="input" placeholder="https://…" />
            </label>
            <label v-if="auth.isAdmin" class="check-label"><input v-model="form.featured" type="checkbox" /> Featured (admin only)</label>
            <button class="btn btn-primary" type="submit" :disabled="saving">{{ isNew ? 'Create course' : 'Save details' }}</button>
          </form>
        </section>

        <!-- Chapters & lessons -->
        <section v-if="!isNew" class="builder-section card">
          <h2>Chapters &amp; lessons</h2>
          <p v-if="!chapters.length" class="muted">No chapters yet. Add your first chapter below.</p>
          <div v-for="(ch, ci) in chapters" :key="ch.id" class="outline-chapter">
            <div class="detail-head">
              <h4>{{ ci + 1 }}. {{ ch.title }}</h4>
              <div class="row-actions">
                <button class="btn btn-ghost btn-sm" :disabled="ci === 0" @click="moveChapter(ci, -1)">↑</button>
                <button class="btn btn-ghost btn-sm" :disabled="ci === chapters.length - 1" @click="moveChapter(ci, 1)">↓</button>
                <button class="btn btn-ghost btn-sm" @click="startEditChapter(ch)">Edit</button>
                <button class="btn btn-ghost btn-sm" @click="deleteChapter(ch)">Delete</button>
              </div>
            </div>
            <p v-if="ch.description" class="muted">{{ ch.description }}</p>

            <div v-if="editingChapterId === String(ch.id)" class="inline-form">
              <input v-model="chapterForm.title" class="input" placeholder="Chapter title" />
              <input v-model="chapterForm.description" class="input" placeholder="Description (optional)" />
              <div class="row-actions">
                <button class="btn btn-primary btn-sm" @click="saveChapter">Save chapter</button>
                <button class="btn btn-ghost btn-sm" @click="cancelChapterEdit">Cancel</button>
              </div>
            </div>

            <ul class="outline-lessons">
              <li v-for="(ls, li) in ch.lessons || []" :key="ls.id">
                <div class="detail-head">
                  <span>{{ li + 1 }}. {{ ls.title }} <span class="muted">({{ ls.type || 'text' }}{{ ls.duration_minutes ? ` · ${ls.duration_minutes} min` : '' }}{{ ls.is_preview ? ' · preview' : '' }})</span></span>
                  <span class="row-actions">
                    <button class="btn btn-ghost btn-sm" :disabled="li === 0" @click="moveLesson(ch, li, -1)">↑</button>
                    <button class="btn btn-ghost btn-sm" :disabled="li === (ch.lessons || []).length - 1" @click="moveLesson(ch, li, 1)">↓</button>
                    <button class="btn btn-ghost btn-sm" @click="startEditLesson(ls)">Edit</button>
                    <button class="btn btn-ghost btn-sm" @click="deleteLesson(ls)">Delete</button>
                  </span>
                </div>
                <div v-if="editingLessonId === String(ls.id)" class="inline-form">
                  <input v-model="lessonForm.title" class="input" placeholder="Lesson title" />
                  <select v-model="lessonForm.type" class="input">
                    <option value="text">Text</option>
                    <option value="video">Video</option>
                    <option value="quiz">Quiz</option>
                    <option value="assignment">Assignment</option>
                  </select>
                  <textarea v-model="lessonForm.content" class="input" rows="3" placeholder="Content"></textarea>
                  <input v-model="lessonForm.video_url" class="input" placeholder="Video URL (for video lessons)" />
                  <input v-model.number="lessonForm.duration_minutes" type="number" min="0" class="input" placeholder="Duration (minutes)" />
                  <label class="check-label"><input v-model="lessonForm.is_preview" type="checkbox" /> Free preview</label>
                  <div class="row-actions">
                    <button class="btn btn-primary btn-sm" @click="saveLesson">Save lesson</button>
                    <button class="btn btn-ghost btn-sm" @click="cancelLessonEdit">Cancel</button>
                  </div>
                </div>
              </li>
            </ul>

            <div v-if="newLessonChapterId === String(ch.id)" class="inline-form">
              <input v-model="lessonForm.title" class="input" placeholder="Lesson title" />
              <select v-model="lessonForm.type" class="input">
                <option value="text">Text</option>
                <option value="video">Video</option>
                <option value="quiz">Quiz</option>
                <option value="assignment">Assignment</option>
              </select>
              <textarea v-model="lessonForm.content" class="input" rows="3" placeholder="Content"></textarea>
              <input v-model="lessonForm.video_url" class="input" placeholder="Video URL (for video lessons)" />
              <input v-model.number="lessonForm.duration_minutes" type="number" min="0" class="input" placeholder="Duration (minutes)" />
              <label class="check-label"><input v-model="lessonForm.is_preview" type="checkbox" /> Free preview</label>
              <div class="row-actions">
                <button class="btn btn-primary btn-sm" @click="saveLesson">Add lesson</button>
                <button class="btn btn-ghost btn-sm" @click="cancelLessonEdit">Cancel</button>
              </div>
            </div>
            <button v-else class="btn btn-ghost btn-sm" @click="startNewLesson(ch)">+ Add lesson</button>
          </div>

          <div class="inline-form">
            <input v-model="newChapterTitle" class="input" placeholder="New chapter title" />
            <input v-model="newChapterDescription" class="input" placeholder="Description (optional)" />
            <button class="btn btn-primary btn-sm" :disabled="!newChapterTitle.trim()" @click="addChapter">+ Add chapter</button>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { api, type Category, type Chapter, type Course, type Lesson } from '../api/client'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const courseId = computed(() => String(route.params.id || ''))
const isNew = computed(() => route.path === '/instructor/courses/new')

const course = ref<Course | null>(null)
const chapters = ref<Chapter[]>([])
const categories = ref<Category[]>([])
const loading = ref(false)
const error = ref('')
const formError = ref('')
const success = ref('')
const saving = ref(false)
const forbidden = ref(false)

const form = ref({
  title: '',
  slug: '',
  short_introduction: '',
  description: '',
  category_id: null as number | null,
  price: 0,
  is_paid: false,
  image: '',
  video_link: '',
  featured: false,
})

const newChapterTitle = ref('')
const newChapterDescription = ref('')
const editingChapterId = ref('')
const chapterForm = ref({ title: '', description: '' })
const newLessonChapterId = ref('')
const editingLessonId = ref('')
const lessonForm = ref({
  title: '',
  type: 'text',
  content: '',
  video_url: '',
  duration_minutes: null as number | null,
  is_preview: false,
})

const hasUnsavedEdits = computed(
  () => editingChapterId.value !== '' || editingLessonId.value !== '' || newLessonChapterId.value !== '',
)

onBeforeRouteLeave(() => {
  if (hasUnsavedEdits.value) {
    return window.confirm('You have unsaved chapter or lesson edits. Leave without saving them?')
  }
  return true
})

function statusBadge(status?: string) {
  if (status === 'published') return 'badge-success'
  if (status === 'archived') return 'badge-archived'
  return 'badge-draft'
}

function applyCourse(c: Course) {
  course.value = c
  form.value = {
    title: c.title,
    slug: c.slug || '',
    short_introduction: c.short_introduction || '',
    description: c.description || '',
    category_id: c.category_id != null ? Number(c.category_id) : null,
    price: Number(c.price ?? 0),
    is_paid: Boolean(c.is_paid),
    image: c.image || '',
    video_link: c.video_link || '',
    featured: Boolean(c.featured),
  }
  // PATCH / publish / unpublish return the course row without `chapters`;
  // keep the chapters already loaded instead of wiping them from the view.
  if (c.chapters) chapters.value = c.chapters.map((ch) => ({ ...ch, lessons: [...(ch.lessons || [])] }))
}

async function load() {
  loading.value = true
  error.value = ''
  forbidden.value = false
  try {
    await auth.fetchMe()
    if (!auth.isInstructor) {
      forbidden.value = true
      return
    }
    try {
      categories.value = await api.get<Category[]>('/api/categories', false)
    } catch {
      categories.value = []
    }
    if (isNew.value) return
    const c = await api.get<Course>(`/api/courses/${courseId.value}`)
    if (String(c.instructor_id) !== String(auth.user?.id) && !auth.isAdmin) {
      forbidden.value = true
      return
    }
    applyCourse(c)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Failed to load the course'
  } finally {
    loading.value = false
  }
}

function detailsPayload() {
  return {
    title: form.value.title.trim(),
    slug: form.value.slug.trim() || undefined,
    short_introduction: form.value.short_introduction || null,
    description: form.value.description || null,
    category_id: form.value.category_id,
    price: Number(form.value.price) || 0,
    is_paid: form.value.is_paid,
    image: form.value.image.trim() || null,
    video_link: form.value.video_link.trim() || null,
    featured: form.value.featured,
  }
}

async function saveDetails() {
  if (!form.value.title.trim()) {
    formError.value = 'Title is required.'
    return
  }
  saving.value = true
  formError.value = ''
  success.value = ''
  try {
    if (isNew.value) {
      const created = await api.post<Course>('/api/courses', detailsPayload())
      success.value = 'Course created. Now add chapters and lessons.'
      router.replace(`/instructor/courses/${created.id}/edit`)
      applyCourse(created)
    } else {
      const updated = await api.patch<Course>(`/api/courses/${courseId.value}`, detailsPayload())
      applyCourse(updated)
      success.value = 'Details saved.'
    }
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to save details'
  } finally {
    saving.value = false
  }
}

async function setStatus(action: 'publish' | 'unpublish') {
  if (!course.value) return
  saving.value = true
  formError.value = ''
  try {
    const updated = await api.post<Course>(`/api/courses/${course.value.id}/${action}`, {})
    applyCourse(updated)
    success.value = action === 'publish' ? 'Course published.' : 'Course is now a draft.'
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to change status'
  } finally {
    saving.value = false
  }
}

async function reloadChapters() {
  if (!course.value) return
  const c = await api.get<Course>(`/api/courses/${course.value.id}`)
  applyCourse(c)
}

async function addChapter() {
  if (!course.value || !newChapterTitle.value.trim()) return
  saving.value = true
  formError.value = ''
  try {
    await api.post(`/api/courses/${course.value.id}/chapters`, {
      title: newChapterTitle.value.trim(),
      description: newChapterDescription.value.trim() || null,
      idx: chapters.value.length,
    })
    newChapterTitle.value = ''
    newChapterDescription.value = ''
    await reloadChapters()
    success.value = 'Chapter added.'
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to add chapter'
  } finally {
    saving.value = false
  }
}

function startEditChapter(ch: Chapter) {
  if (hasUnsavedEdits.value && editingChapterId.value !== String(ch.id)) {
    if (!window.confirm('You have unsaved edits. Discard them and edit this chapter instead?')) return
  }
  cancelLessonEdit()
  editingChapterId.value = String(ch.id)
  chapterForm.value = { title: ch.title, description: ch.description || '' }
}

function cancelChapterEdit() {
  editingChapterId.value = ''
  chapterForm.value = { title: '', description: '' }
}

async function saveChapter() {
  if (!editingChapterId.value) return
  saving.value = true
  formError.value = ''
  try {
    await api.patch(`/chapters/${editingChapterId.value}`, {
      title: chapterForm.value.title.trim(),
      description: chapterForm.value.description.trim() || null,
    })
    cancelChapterEdit()
    await reloadChapters()
    success.value = 'Chapter saved.'
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to save chapter'
  } finally {
    saving.value = false
  }
}

async function deleteChapter(ch: Chapter) {
  if (!window.confirm(`Delete chapter "${ch.title}" and its lessons?`)) return
  try {
    await api.del(`/chapters/${ch.id}`)
    await reloadChapters()
    success.value = 'Chapter deleted.'
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to delete chapter'
  }
}

async function moveChapter(index: number, dir: -1 | 1) {
  if (!course.value) return
  const target = index + dir
  if (target < 0 || target >= chapters.value.length) return
  const reordered = [...chapters.value]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(target, 0, moved)
  try {
    await api.post(`/api/courses/${course.value.id}/reorder`, {
      chapters: reordered.map((ch, i) => ({ id: String(ch.id), idx: i })),
    })
    await reloadChapters()
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to reorder chapters'
  }
}

function startNewLesson(ch: Chapter) {
  if (hasUnsavedEdits.value) {
    if (!window.confirm('You have unsaved edits. Discard them and add a new lesson instead?')) return
  }
  cancelChapterEdit()
  cancelLessonEdit()
  newLessonChapterId.value = String(ch.id)
  lessonForm.value = { title: '', type: 'text', content: '', video_url: '', duration_minutes: null, is_preview: false }
}

function startEditLesson(ls: Lesson) {
  if (hasUnsavedEdits.value && editingLessonId.value !== String(ls.id)) {
    if (!window.confirm('You have unsaved edits. Discard them and edit this lesson instead?')) return
  }
  cancelChapterEdit()
  newLessonChapterId.value = ''
  editingLessonId.value = String(ls.id)
  lessonForm.value = {
    title: ls.title,
    type: ls.type || 'text',
    content: ls.content || '',
    video_url: ls.video_url || '',
    duration_minutes: ls.duration_minutes ?? null,
    is_preview: Boolean(ls.is_preview),
  }
}

function cancelLessonEdit() {
  editingLessonId.value = ''
  newLessonChapterId.value = ''
  lessonForm.value = { title: '', type: 'text', content: '', video_url: '', duration_minutes: null, is_preview: false }
}

async function saveLesson() {
  if (!course.value || !lessonForm.value.title.trim()) {
    formError.value = 'Lesson title is required.'
    return
  }
  saving.value = true
  formError.value = ''
  try {
    const payload = {
      title: lessonForm.value.title.trim(),
      type: lessonForm.value.type,
      content: lessonForm.value.content || null,
      video_url: lessonForm.value.video_url.trim() || null,
      duration_minutes: lessonForm.value.duration_minutes,
      is_preview: lessonForm.value.is_preview,
    }
    if (editingLessonId.value) {
      await api.patch(`/lessons/${editingLessonId.value}`, payload)
      cancelLessonEdit()
      await reloadChapters()
      success.value = 'Lesson saved.'
    } else if (newLessonChapterId.value) {
      const ch = chapters.value.find((x) => String(x.id) === newLessonChapterId.value)
      await api.post(`/chapters/${newLessonChapterId.value}/lessons`, {
        ...payload,
        idx: (ch?.lessons || []).length,
      })
      cancelLessonEdit()
      await reloadChapters()
      success.value = 'Lesson added.'
    }
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to save lesson'
  } finally {
    saving.value = false
  }
}

async function deleteLesson(ls: Lesson) {
  if (!window.confirm(`Delete lesson "${ls.title}"?`)) return
  try {
    await api.del(`/lessons/${ls.id}`)
    await reloadChapters()
    success.value = 'Lesson deleted.'
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to delete lesson'
  }
}

async function moveLesson(ch: Chapter, index: number, dir: -1 | 1) {
  if (!course.value) return
  const lessons = ch.lessons || []
  const target = index + dir
  if (target < 0 || target >= lessons.length) return
  const reordered = [...lessons]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(target, 0, moved)
  try {
    await api.post(`/api/courses/${course.value.id}/reorder`, {
      lessons: reordered.map((ls, i) => ({ id: String(ls.id), idx: i })),
    })
    await reloadChapters()
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Failed to reorder lessons'
  }
}

onMounted(load)
</script>
