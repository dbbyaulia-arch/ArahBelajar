import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const session = ref(null)
  const initialized = ref(false)
  const loading = ref(false)

  const isLoggedIn = computed(() => Boolean(user.value))

  let initPromise = null
  let authSubscription = null

  function setSession(nextSession) {
    session.value = nextSession || null
    user.value = nextSession?.user || null
  }

  async function init() {
    if (initialized.value) return session.value
    if (initPromise) return initPromise

    initPromise = (async () => {
      loading.value = true
      try {
        if (!isSupabaseConfigured) {
          setSession(null)
          return null
        }

        const { data, error } = await supabase.auth.getSession()
        if (error) {
          console.error('[auth] Gagal membaca sesi:', error.message)
          setSession(null)
        } else {
          setSession(data?.session || null)
        }

        if (!authSubscription) {
          const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
            setSession(nextSession)
          })
          authSubscription = listener?.subscription || null
        }

        return session.value
      } catch (err) {
        console.error('[auth] Error inisialisasi:', err)
        setSession(null)
        return null
      } finally {
        initialized.value = true
        loading.value = false
        initPromise = null
      }
    })()

    return initPromise
  }

  async function refreshSession() {
    if (!isSupabaseConfigured) {
      setSession(null)
      return null
    }
    loading.value = true
    try {
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      setSession(data?.session || null)
      return session.value
    } catch (err) {
      console.error('[auth] Gagal refresh sesi:', err)
      return session.value
    } finally {
      loading.value = false
    }
  }

  async function logout() {
    loading.value = true
    try {
      if (isSupabaseConfigured) {
        const { error } = await supabase.auth.signOut()
        if (error) throw error
      }
    } catch (err) {
      console.error('[auth] Gagal logout:', err)
    } finally {
      setSession(null)
      loading.value = false
    }
  }

  return {
    user,
    session,
    initialized,
    loading,
    isLoggedIn,
    init,
    refreshSession,
    logout
  }
})
