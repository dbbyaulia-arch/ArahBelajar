<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { LogIn, AlertCircle, Loader2, ArrowLeft } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const loading = ref(false)
const errorMsg = ref('')
let authSubscription = null
let redirectTimer = null
let isUnmounted = false
let redirecting = false

const safeRedirect = computed(() => {
  const raw = String(route.query.redirect || '/katalog')
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/masuk')) {
    return '/katalog'
  }
  return raw
})

async function syncAndRedirect(session) {
  if (!session?.user || redirecting || isUnmounted) return
  redirecting = true
  try {
    if (!auth.user) {
      if (typeof auth.init === 'function') {
        await auth.init()
      }
      if (!auth.user) {
        auth.user = session.user
      }
    }
    if (!isUnmounted) {
      await router.replace(safeRedirect.value)
    }
  } catch (err) {
    redirecting = false
    if (!isUnmounted) {
      errorMsg.value = err.message || 'Gagal menyiapkan sesi pengguna.'
    }
  }
}

async function handleGoogleLogin() {
  errorMsg.value = ''
  if (!isSupabaseConfigured) {
    errorMsg.value = 'Konfigurasi Supabase di .env.local belum lengkap.'
    return
  }
  loading.value = true
  try {
    const redirectTarget = `${window.location.origin}/masuk?redirect=${encodeURIComponent(safeRedirect.value)}`
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectTarget,
        queryParams: { prompt: 'select_account' }
      }
    })
    if (error) throw error
  } catch (err) {
    loading.value = false
    errorMsg.value = err.message || 'Gagal membuka login Google.'
  }
}

onMounted(async () => {
  if (!isSupabaseConfigured) return

  const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
      if (redirectTimer) clearTimeout(redirectTimer)
      redirectTimer = setTimeout(() => {
        syncAndRedirect(session)
      }, 0)
    }
  })
  authSubscription = listener.subscription

  const { data } = await supabase.auth.getSession()
  if (data?.session?.user) {
    await syncAndRedirect(data.session)
  }
})

onBeforeUnmount(() => {
  isUnmounted = true
  if (redirectTimer) clearTimeout(redirectTimer)
  authSubscription?.unsubscribe()
})
</script>

<template>
  <div class="max-w-md mx-auto py-8">
    <div class="bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-slate-900 text-white flex items-center justify-center">
          <LogIn class="w-5 h-5" />
        </div>
        <h1 class="text-xl font-bold text-slate-900">Masuk ke ArahBelajar</h1>
        <p class="text-xs text-slate-500">
          Gunakan akun Google agar kelas yang sudah kamu aktivasi tersimpan permanen.
        </p>
      </div>

      <div
        v-if="errorMsg"
        class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
        <span>{{ errorMsg }}</span>
      </div>

      <button
        type="button"
        class="w-full inline-flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
        :disabled="loading"
        @click="handleGoogleLogin"
      >
        <Loader2 v-if="loading" class="w-4 h-4 animate-spin text-slate-600" />
        <svg v-else class="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
          <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
        </svg>
        <span>Lanjutkan dengan Google</span>
      </button>

      <div class="pt-2 border-t border-slate-100 text-center">
        <RouterLink
          to="/katalog"
          class="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>Kembali ke Katalog</span>
        </RouterLink>
      </div>
    </div>
  </div>
</template>
