<script setup>
import { ref, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import {
  ArrowRight,
  MousePointerClick,
  PlayCircle,
  Copy,
  KeyRound,
  BookOpen,
  Sparkles
} from 'lucide-vue-next'

const featuredCourses = ref([])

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
  if (!isSupabaseConfigured) return
  try {
    const { data, error } = await supabase
      .from('courses')
      .select('id, title, slug, description, price')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(3)
    if (!error) featuredCourses.value = data || []
  } catch {
    featuredCourses.value = []
  }
})
</script>

<template>
  <div class="space-y-10">
    <!-- Hero -->
    <section class="bg-white border border-slate-200 rounded-3xl p-8 sm:p-12 text-center space-y-6">
      <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium">
        <Sparkles class="w-3.5 h-3.5" />
        <span>Microlearning Berbasis Koordinat Sel · Sekali Bayar</span>
      </div>

      <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight max-w-2xl mx-auto leading-tight">
        Belajar Rumus Excel Tanpa Bolak-Balik Pause Video Panjang
      </h1>

      <p class="text-sm sm:text-base text-slate-600 max-w-xl mx-auto leading-relaxed">
        Klik langsung titik bernomor di atas tabel latihan, putar panduan singkat mengambang tepat di sebelah sel yang dikerjakan, lalu salin rumus dalam satu klik.
      </p>

      <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
        <RouterLink
          to="/katalog"
          class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
        >
          <BookOpen class="w-4 h-4" />
          <span>Lihat Katalog & Coba Gratis</span>
          <ArrowRight class="w-4 h-4" />
        </RouterLink>
        <RouterLink
          to="/aktivasi"
          class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors"
        >
          <KeyRound class="w-4 h-4" />
          <span>Aktivasi Kode Akses</span>
        </RouterLink>
      </div>
    </section>

    <!-- Cara Kerja -->
    <section class="grid md:grid-cols-3 gap-4">
      <div class="bg-white border border-slate-200 rounded-2xl p-6 space-y-2.5">
        <div class="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
          <MousePointerClick class="w-5 h-5" />
        </div>
        <h2 class="text-sm font-bold text-slate-900">1. Klik Titik Koordinat</h2>
        <p class="text-xs text-slate-600 leading-relaxed">
          Setiap sel kunci di lembar kerja diberi penanda berurutan agar kamu tahu persis dari mana harus mulai.
        </p>
      </div>

      <div class="bg-white border border-slate-200 rounded-2xl p-6 space-y-2.5">
        <div class="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center">
          <PlayCircle class="w-5 h-5" />
        </div>
        <h2 class="text-sm font-bold text-slate-900">2. Putar Video Mikro PiP</h2>
        <p class="text-xs text-slate-600 leading-relaxed">
          Video singkat 15–45 detik melayang di samping sel sehingga pandanganmu tidak perlu berpindah jendela.
        </p>
      </div>

      <div class="bg-white border border-slate-200 rounded-2xl p-6 space-y-2.5">
        <div class="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
          <Copy class="w-5 h-5" />
        </div>
        <h2 class="text-sm font-bold text-slate-900">3. Salin & Unduh Dataset</h2>
        <p class="text-xs text-slate-600 leading-relaxed">
          Salin rumus satu klik, pahami perbedaan cara manual vs dinamis, dan unduh file <code>.csv</code> untuk latihan di Excel.
        </p>
      </div>
    </section>

    <!-- Kelas Pilihan -->
    <section v-if="featuredCourses.length" class="space-y-4">
      <div class="flex items-center justify-between gap-4">
        <h2 class="text-lg font-bold text-slate-900">Kelas Tersedia</h2>
        <RouterLink to="/katalog" class="text-xs font-medium text-indigo-700 hover:underline">
          Lihat Semua
        </RouterLink>
      </div>

      <div class="grid md:grid-cols-3 gap-4">
        <RouterLink
          v-for="item in featuredCourses"
          :key="item.id"
          :to="{ name: 'learn', params: { courseSlug: item.slug } }"
          class="bg-white border border-slate-200 rounded-2xl p-5 hover:border-slate-400 transition-colors flex flex-col justify-between gap-4"
        >
          <div class="space-y-2">
            <span class="inline-block px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-semibold">
              {{ formatRupiah(item.price) }}
            </span>
            <h3 class="text-sm font-bold text-slate-900">{{ item.title }}</h3>
            <p v-if="item.description" class="text-xs text-slate-600 line-clamp-2">{{ item.description }}</p>
          </div>
          <span class="inline-flex items-center gap-1 text-xs font-medium text-indigo-700">
            <span>Coba Modul Gratis</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </span>
        </RouterLink>
      </div>
    </section>
  </div>
</template>
