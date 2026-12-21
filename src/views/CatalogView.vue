<script setup>
import { ref, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import {
  Layers,
  Eye,
  CheckCircle2,
  KeyRound,
  ArrowRight,
  Loader2,
  AlertCircle
} from 'lucide-vue-next'

const loading = ref(true)
const errorMsg = ref('')
const courses = ref([])
const statsByCourse = ref({}) // { [courseId]: { totalModules, freeModules } }
const enrolledSet = ref(new Set())

function formatRupiah(value) {
  const num = Number(value || 0)
  if (num <= 0) return 'Gratis'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(num)
}

onMounted(async () => {
  if (!isSupabaseConfigured) {
    errorMsg.value = 'Konfigurasi Supabase di .env.local belum lengkap.'
    loading.value = false
    return
  }

  try {
    const { data: userData } = await supabase.auth.getUser()
    const userId = userData?.user?.id

    const { data: courseData, error: cErr } = await supabase
      .from('courses')
      .select('*')
      .eq('is_published', true)
      .order('created_at', { ascending: false })

    if (cErr) throw cErr
    courses.value = courseData || []

    if (courses.value.length) {
      const ids = courses.value.map((c) => c.id)
      const { data: modData } = await supabase
        .from('modules')
        .select('course_id, is_free_preview')
        .in('course_id', ids)

      const map = {}
      for (const m of modData || []) {
        if (!map[m.course_id]) map[m.course_id] = { totalModules: 0, freeModules: 0 }
        map[m.course_id].totalModules += 1
        if (m.is_free_preview) map[m.course_id].freeModules += 1
      }
      statsByCourse.value = map
    }

    if (userId) {
      const { data: enrData } = await supabase
        .from('user_enrollments')
        .select('course_id')
        .eq('user_id', userId)
      enrolledSet.value = new Set((enrData || []).map((e) => e.course_id))
    }
  } catch (err) {
    errorMsg.value = err.message || 'Gagal memuat katalog kelas.'
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Katalog Kelas</h1>
        <p class="text-xs sm:text-sm text-slate-500 mt-0.5">
          Semua kelas menyediakan modul <em>preview</em> gratis sebelum kamu membeli akses penuh.
        </p>
      </div>

      <RouterLink
        to="/aktivasi"
        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50"
      >
        <KeyRound class="w-3.5 h-3.5" />
        <span>Punya Kode Akses? Aktivasi</span>
      </RouterLink>
    </div>

    <div
      v-if="errorMsg"
      class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
    >
      <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
      <span>{{ errorMsg }}</span>
    </div>

    <div v-if="loading" class="py-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
      <Loader2 class="w-4 h-4 animate-spin" />
      <span>Memuat katalog...</span>
    </div>

    <div
      v-else-if="!courses.length"
      class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400"
    >
      Belum ada kelas yang dipublikasikan.
    </div>

    <div v-else class="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
      <article
        v-for="course in courses"
        :key="course.id"
        class="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-5"
      >
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="px-2.5 py-1 rounded-md bg-slate-900 text-white text-xs font-semibold">
              {{ formatRupiah(course.price) }}
            </span>
            <span
              v-if="enrolledSet.has(course.id)"
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium"
            >
              <CheckCircle2 class="w-3 h-3" />
              <span>Sudah Dimiliki</span>
            </span>
          </div>

          <h2 class="text-base font-bold text-slate-900 leading-snug">{{ course.title }}</h2>
          <p v-if="course.description" class="text-xs text-slate-600 leading-relaxed line-clamp-3">
            {{ course.description }}
          </p>

          <div class="flex flex-wrap gap-3 pt-1 text-[11px] text-slate-500">
            <span class="inline-flex items-center gap-1">
              <Layers class="w-3.5 h-3.5" />
              {{ statsByCourse[course.id]?.totalModules || 0 }} modul
            </span>
            <span
              v-if="statsByCourse[course.id]?.freeModules"
              class="inline-flex items-center gap-1 text-indigo-700 font-medium"
            >
              <Eye class="w-3.5 h-3.5" />
              {{ statsByCourse[course.id].freeModules }} preview gratis
            </span>
          </div>
        </div>

        <RouterLink
          :to="{ name: 'learn', params: { courseSlug: course.slug } }"
          class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium transition-colors"
          :class="
            enrolledSet.has(course.id)
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          "
        >
          <span>{{ enrolledSet.has(course.id) ? 'Lanjut Belajar' : 'Coba Modul Gratis' }}</span>
          <ArrowRight class="w-3.5 h-3.5" />
        </RouterLink>
      </article>
    </div>
  </div>
</template>
