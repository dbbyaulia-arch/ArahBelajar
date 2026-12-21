import { defineStore } from 'pinia'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    initialized: false,
    user: null,
    enrolledCourseIds: [],
    loading: false,
    error: null
  }),

  getters: {
    isLoggedIn: (state) => Boolean(state.user),
    hasAccess: (state) => (courseId) => state.enrolledCourseIds.includes(courseId)
  },

  actions: {
    ensureSupabase() {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('Koneksi Supabase belum dikonfigurasi pada file .env.local.')
      }
    },

    async init() {
      if (this.initialized) return
      try {
        if (!isSupabaseConfigured || !supabase) return
        const { data } = await supabase.auth.getSession()
        this.user = data?.session?.user ?? null
        if (this.user) {
          await this.fetchEnrollments()
        }
        supabase.auth.onAuthStateChange(async (_event, session) => {
          this.user = session?.user ?? null
          if (this.user) {
            await this.fetchEnrollments()
          } else {
            this.enrolledCourseIds = []
          }
        })
      } finally {
        this.initialized = true
      }
    },

    async loginWithGoogle(redirectPath = '/katalog') {
      this.ensureSupabase()
      this.loading = true
      this.error = null
      try {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: `${window.location.origin}${redirectPath}`
          }
        })
        if (error) throw error
      } catch (err) {
        this.error = err.message || 'Gagal masuk dengan Google.'
        throw err
      } finally {
        this.loading = false
      }
    },

    async logout() {
      if (supabase) await supabase.auth.signOut()
      this.user = null
      this.enrolledCourseIds = []
    },

    async fetchEnrollments() {
      if (!this.user) return
      this.ensureSupabase()
      const { data, error } = await supabase
        .from('user_enrollments')
        .select('course_id')
        .eq('user_id', this.user.id)

      if (error) throw error
      this.enrolledCourseIds = (data || []).map((row) => row.course_id)
    },

    async redeemAccessCode(rawCode) {
      this.ensureSupabase()
      if (!this.user) throw new Error('Silakan masuk terlebih dahulu.')
      this.loading = true
      this.error = null
      try {
        const code = rawCode.trim().toUpperCase()
        const { data, error } = await supabase.rpc('redeem_access_code', {
          p_code: code
        })
        if (error) throw error
        if (!data?.ok) {
          throw new Error(data?.message || 'Kode akses tidak valid atau sudah digunakan.')
        }
        await this.fetchEnrollments()
        return data
      } catch (err) {
        this.error = err.message || 'Gagal mengaktifkan kode akses.'
        throw err
      } finally {
        this.loading = false
      }
    }
  }
})
