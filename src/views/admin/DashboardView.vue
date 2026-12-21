<script setup>
import { onMounted, computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useAdminStore } from '@/stores/admin'
import SalesChart from '@/components/admin/SalesChart.vue'
import { RefreshCw, BookOpen, Crosshair, KeyRound, AlertCircle } from 'lucide-vue-next'

const admin = useAdminStore()

const publishedCoursesCount = computed(
  () => (admin.courses || []).filter((c) => c.is_published).length
)
const usedCodesCount = computed(
  () => (admin.accessCodes || []).filter((c) => c.is_used).length
)
const totalCodesCount = computed(() => (admin.accessCodes || []).length)

onMounted(() => {
  admin.fetchAll()
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Dashboard ArahBelajar</h1>
        <p class="text-xs text-slate-500 mt-0.5">
          Ringkasan penjualan kelas digital, modul <em>microlearning</em>, dan kode akses pembeli.
        </p>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100"
        :disabled="admin.loading"
        @click="admin.fetchAll()"
      >
        <RefreshCw class="w-3.5 h-3.5" :class="admin.loading ? 'animate-spin' : ''" />
        <span>Muat Ulang</span>
      </button>
    </div>

    <div
      v-if="admin.error"
      class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
    >
      <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
      <span>{{ admin.error }}</span>
    </div>

    <!-- KPI Cards -->
    <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
        <p class="text-xs font-medium text-slate-500">Kelas Aktif</p>
        <p class="text-2xl font-bold text-slate-900 tabular-nums">
          {{ publishedCoursesCount }}
          <span class="text-sm font-normal text-slate-400">/ {{ admin.courses?.length || 0 }}</span>
        </p>
        <p class="text-[11px] text-slate-400">Siap tampil di katalog pembeli</p>
      </div>

      <div class="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
        <p class="text-xs font-medium text-slate-500">Titik Koordinat (Hotspot)</p>
        <p class="text-2xl font-bold text-indigo-700 tabular-nums">
          {{ admin.hotspots?.length || 0 }}
        </p>
        <p class="text-[11px] text-slate-400">Panduan interaktif & video PiP</p>
      </div>

      <div class="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
        <p class="text-xs font-medium text-slate-500">Akses Pembeli Aktif</p>
        <p class="text-2xl font-bold text-emerald-700 tabular-nums">
          {{ admin.enrollments?.length || 0 }}
        </p>
        <p class="text-[11px] text-slate-400">Pengguna terdaftar di kelas</p>
      </div>

      <div class="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
        <p class="text-xs font-medium text-slate-500">Kode Akses Terpakai</p>
        <p class="text-2xl font-bold text-slate-900 tabular-nums">
          {{ usedCodesCount }}
          <span class="text-sm font-normal text-slate-400">/ {{ totalCodesCount }}</span>
        </p>
        <p class="text-[11px] text-slate-400">Sisa {{ totalCodesCount - usedCodesCount }} kode siap jual</p>
      </div>
    </div>

    <!-- Grafik Penjualan & Modul -->
    <SalesChart
      :courses="admin.courses"
      :modules="admin.modules"
      :access-codes="admin.accessCodes"
      :enrollments="admin.enrollments"
    />

    <!-- Pintasan Cepat -->
    <div class="grid md:grid-cols-3 gap-4">
      <RouterLink
        to="/admin/courses"
        class="bg-white border border-slate-200 rounded-2xl p-5 hover:border-slate-400 transition-colors flex items-start gap-3"
      >
        <BookOpen class="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
        <div>
          <h2 class="text-sm font-semibold text-slate-900">Kelola Kelas & Modul</h2>
          <p class="text-xs text-slate-500 mt-0.5">Tambah kelas baru, atur harga, dan tentukan modul gratis.</p>
        </div>
      </RouterLink>

      <RouterLink
        to="/admin/hotspots"
        class="bg-white border border-slate-200 rounded-2xl p-5 hover:border-slate-400 transition-colors flex items-start gap-3"
      >
        <Crosshair class="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
        <div>
          <h2 class="text-sm font-semibold text-slate-900">Editor Koordinat Interaktif</h2>
          <p class="text-xs text-slate-500 mt-0.5">Atur sel target, posisi hotspot, video PiP, dan contoh rumus.</p>
        </div>
      </RouterLink>

      <RouterLink
        to="/admin/access-codes"
        class="bg-white border border-slate-200 rounded-2xl p-5 hover:border-slate-400 transition-colors flex items-start gap-3"
      >
        <KeyRound class="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div>
          <h2 class="text-sm font-semibold text-slate-900">Kode Akses Pembeli</h2>
          <p class="text-xs text-slate-500 mt-0.5">Buat & salin kode unik untuk pembeli dari QRIS, Shopee, atau bazar.</p>
        </div>
      </RouterLink>
    </div>
  </div>
</template>
