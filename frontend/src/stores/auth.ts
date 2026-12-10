import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, type User } from '../api/client'

interface AuthResponse {
  token?: string
  user?: User
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(localStorage.getItem('lms_token'))
  const user = ref<User | null>(null)

  const isLoggedIn = computed(() => !!token.value)
  const isInstructor = computed(() => user.value?.role === 'instructor' || user.value?.role === 'admin')
  const isAdmin = computed(() => user.value?.role === 'admin')
  const isParent = computed(() => user.value?.role === 'parent')

  function setSession(t: string, u: User | null) {
    token.value = t
    localStorage.setItem('lms_token', t)
    if (u) user.value = u
  }

  async function login(email: string, password: string) {
    const res = await api.post<AuthResponse>('/api/auth/login', { email, password }, false)
    const t = res.token ?? ''
    if (!t) throw new Error('Login did not return a token')
    setSession(t, res.user ?? null)
    if (!user.value) await fetchMe()
    return res
  }

  async function register(name: string, email: string, password: string, role?: string) {
    const res = await api.post<AuthResponse>(
      '/api/auth/register',
      role ? { name, email, password, role } : { name, email, password },
      false,
    )
    if (res.token) setSession(res.token, res.user ?? null)
    return res
  }

  async function fetchMe() {
    if (!token.value) return null
    try {
      // backend returns { user: {...} }
      const res = await api.get<{ user?: User } | User>('/api/auth/me')
      const me = (res as { user?: User }).user ?? (res as User)
      user.value = me
      return me
    } catch {
      return null
    }
  }

  function logout() {
    token.value = null
    user.value = null
    localStorage.removeItem('lms_token')
  }

  return { token, user, isLoggedIn, isInstructor, isAdmin, isParent, login, register, logout, fetchMe }
})
