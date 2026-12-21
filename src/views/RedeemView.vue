<script setup>
import { ref, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import {
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  LogIn
} from 'lucide-vue-next'

const currentUser = ref(null)
const checkingAuth = ref(true)

const codeInput = ref('')
const submitting = ref(false)
const errorMsg = ref('')
const redeemedResult = ref(null) // { course_slug, course_title }

async function handleRedeem() {
  errorMsg.value = ''
  redeemedResult.value = null
  const normalized = codeInput.value.trim().toUpperCase()
  if (!normalized) {
    errorMsg.value = 'Masukkan kode akses terlebih dahulu.'
    return
  }

  submitting.value = true
  try {
    const { data, error } = await supabase.rpc('redeem_access_code', {
      p_code: normalized
    })
    if (error) throw error

    const row = Array.isArray(data) ? data[0] : data
    if (!row?.course_slug) {
      throw new Error('Kode tidak ditemukan atau sudah pernah dipakai.')
    }

    redeemedResult.value = row
    codeInput.value = ''
  } catch (err) {
    errorMsg.value = err.message || 'Gagal mengaktifkan kode akses.'
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  if (!isSupabaseConfigured) {
    checkingAuth.value = false
    return
  }
  const { data } = await supabase.auth.getUser()
  currentUser.value = data?.user || null
  checkingAuth.value = false
})
</script>

<template>
  <div class="max-w-lg mx-auto py-8">
    <div class="bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
      <div class="text-center space-y-2">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
          <KeyRound class="w-6 h-6" />
        </div>
        <h1 class="text-xl font-bold text-slate-900">Aktivasi Kode Akses</h1>
        <p class="text-xs text-slate-600 leading-relaxed">
          Masukkan kode unik dari bukti pembelian (mis. <code>AB-XXXX-XXXX</code>) untuk membuka akses penuh kelas selamanya.
        </p>
      </div>

      <div v-if="checkingAuth" class="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
        <Loader2 class="w-4 h-4 animate-spin" />
        <span>Memeriksa sesi akun...</span>
      </div>

      <!-- Belum Login -->
      <div v-else-if="!currentUser" class="p-5 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-3">
        <p class="text-xs text-slate-600">
          Silakan masuk dengan akun Google terlebih dahulu agar akses kelas terikat ke akunmu.
        </p>
        <RouterLink
          :to="{ name: 'login', query: { redirect: '/aktivasi' } }"
          class="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
        >
          <LogIn class="w-3.5 h-3.5" />
          <span>Masuk dengan Google</span>
        </RouterLink>
      </div>

      <!-- Sudah Login -->
      <template v-else>
        <div
          v-if="redeemedResult"
          class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3 text-center"
        >
          <div class="inline-flex items-center gap-1.5 text-emerald-800 text-sm font-bold">
            <CheckCircle2 class="w-4 h-4" />
            <span>Akses Berhasil Dibuka</span>
          </div>
          <p class="text-xs text-emerald-800">
            Kelas <strong>{{ redeemedResult.course_title }}</strong> sekarang aktif di akunmu.
          </p>
          <RouterLink
            :to="{ name: 'learn', params: { slug: redeemedResult.course_slug } }"
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
          >
            <span>Mulai Belajar Sekarang</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </RouterLink>
        </div>

        <form class="space-y-4" @submit.prevent="handleRedeem">
          <div class="space-y-1.5">
            <label for="redeem-code" class="text-xs font-medium text-slate-700">Kode Akses</label>
            <input
              id="redeem-code"
              v-model="codeInput"
              type="text"
              placeholder="AB-XXXX-XXXX"
              class="w-full px-4 py-3 rounded-xl border border-slate-300 text-center font-mono text-base font-bold uppercase tracking-widest focus:outline-none focus:border-slate-900"
            />
            <p class="text-[11px] text-slate-400 text-center">
              Terhubung ke akun: {{ currentUser.email }}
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
            type="submit"
            class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-45"
            :disabled="submitting"
          >
            <Loader2 v-if="submitting" class="w-4 h-4 animate-spin" />
            <span>Aktifkan Sekarang</span>
          </button>
        </form>
      </template>
    </div>
  </div>
</template>
