<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRouter, RouterLink } from 'vue-router'
import { useAdminStore } from '@/stores/admin'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { ShieldCheck, AlertCircle, Loader2, ArrowLeft } from 'lucide-vue-next'

const router = useRouter()
const admin = useAdminStore()

const errorMsg = ref('')
const checking = ref(false)
let authSubscription = null

function readOAuthErrorFromUrl() {
  const query = new URLSearchParams(window.location.search)
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const msg = query.get('error_description') || hash.get('error_description')
  return msg ? decodeURIComponent(msg.replace(/\+/g, ' ')) : ''
}

async function verifyAndEnter(session) {
  if (!session?.user || checking.value) return
  checking.value = true
  errorMsg.value = ''
  try {
    const ok = await admin.completeOAuthLogin(session)
    if (ok) {
      router.replace({ name: 'admin-dashboard' })
    }
  } catch (err) {
    await supabase.auth.signOut()
    errorMsg.value = err.message || 'Akun Google ini belum memiliki akses admin.'
  } finally {
    checking.value = false
  }
}

async function handleGoogleLogin() {
  errorMsg.value = ''
  if (!isSupabaseConfigured) {
    errorMsg.value = 'File .env.local belum dikonfigurasi dengan URL dan Key Supabase.'
    return
  }
  try {
    await admin.loginWithGoogle()
  } catch (err) {
    errorMsg.value = err.message || 'Gagal membuka halaman login Google.'
  }
}

onMounted(async () => {
  if (!isSupabaseConfigured) return

  const urlError = readOAuthErrorFromUrl()
  if (urlError) errorMsg.value = urlError

  const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
      verifyAndEnter(session)
    }
  })
  authSubscription = listener.subscription

  const { data } = await supabase.auth.getSession()
  if (data?.session?.user) {
    await verifyAndEnter(data.session)
  }
})

onBeforeUnmount(() => {
  authSubscription?.unsubscribe()
})
</script>

<template>
  <div class="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
    <div class="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-xs space-y-6">
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-slate-900 text-white flex items-center justify-center">
          <ShieldCheck class="w-5 h-5" />
        </div>
        <h1 class="text-xl font-bold text-slate-900">Portal Admin ArahBelajar</h1>
        <p class="text-xs text-slate-500">
          Masuk menggunakan akun Google admin yang terdaftar pada tabel <code>public.profiles</code> (<code>role = 'admin'</code>).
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
        :disabled="admin.loading || checking"
        @click="handleGoogleLogin"
      >
        <Loader2 v-if="admin.loading || checking" class="w-4 h-4 animate-spin text-slate-600" />
        <svg v-else class="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
          <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
        </svg>
        <span>{{ checking ? 'Memverifikasi akun...' : 'Masuk dengan Google' }}</span>
      </button>

      <div class="pt-2 border-t border-slate-100 text-center">
        <RouterLink
          to="/"
          class="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>Kembali ke Beranda ArahBelajar</span>
        </RouterLink>
      </div>
    </div>
  </div>
</template>
