<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import MiniGrid from '@/components/spreadsheet/MiniGrid.vue'
import HotspotOverlay from '@/components/spreadsheet/HotspotOverlay.vue'
import FloatingVideoPiP from '@/components/spreadsheet/FloatingVideoPiP.vue'
import {
  ArrowLeft,
  Lock,
  Eye,
  CheckCircle2,
  Copy,
  Check,
  Download,
  ChevronRight,
  AlertCircle,
  Loader2,
  Crosshair,
  KeyRound,
  PlayCircle,
  LogIn
} from 'lucide-vue-next'

const route = useRoute()

const gridRef = ref(null)
const gridWrapRef = ref(null)
const overlayRef = ref(null)

const loading = ref(true)
const errorMsg = ref('')

const currentUser = ref(null)
const course = ref(null)
const modules = ref([])
const hotspotsByModule = ref({})
const hasAccess = ref(false)

const activeModuleId = ref('')
const activeHotspot = ref(null)
const pipPosition = ref({ x: 320, y: 180 })
const highlightedRefs = ref([])

const visitedMap = ref({}) // { [moduleId]: ['E2', 'E3'] }
const copiedFormulaKey = ref('')

const storageKey = computed(() =>
  course.value?.id ? `arahbelajar_progress_${course.value.id}` : ''
)

const activeModule = computed(
  () => modules.value.find((m) => m.id === activeModuleId.value) || modules.value[0] || null
)

const activeModuleIndex = computed(() =>
  activeModule.value ? modules.value.findIndex((m) => m.id === activeModule.value.id) : -1
)

const nextModule = computed(() => {
  if (activeModuleIndex.value < 0) return null
  return modules.value[activeModuleIndex.value + 1] || null
})

const isModuleUnlocked = computed(() => {
  if (!activeModule.value) return false
  return hasAccess.value || Boolean(activeModule.value.is_free_preview)
})

// Mapping baris tabel public.hotspots -> kontrak HotspotOverlay & FloatingVideoPiP
const currentHotspots = computed(() => {
  if (!activeModule.value) return []
  const rawList = hotspotsByModule.value[activeModule.value.id] || []
  return rawList.map((h) => {
    const cellRef = String(h.target_cell || '').trim().toUpperCase()
    const manualSteps = h.manual_note
      ? String(h.manual_note)
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      : []
    const formula = String(h.formula_example || '').trim()

    return {
      id: h.id,
      cellRef,
      label: h.label || `Langkah ${h.order_index || ''}`.trim(),
      description: h.auto_note || (manualSteps[0] ?? ''),
      refCells: cellRef ? [cellRef] : [],
      formulaToCopy: formula,
      dynamicFormula: formula,
      dynamicExplanation: h.auto_note || '',
      manualSteps,
      videoUrl: h.video_url || '',
      posX: h.pos_x,
      posY: h.pos_y
    }
  })
})

const editableCells = computed(() =>
  Array.from(new Set(currentHotspots.value.map((h) => h.cellRef).filter(Boolean)))
)

const visitedCellsForActive = computed(() => {
  if (!activeModule.value) return []
  return visitedMap.value[activeModule.value.id] || []
})

const completedHotspotCount = computed(() =>
  currentHotspots.value.filter(
    (h) => h.cellRef && visitedCellsForActive.value.includes(h.cellRef)
  ).length
)

const isActiveModuleCompleted = computed(
  () =>
    currentHotspots.value.length > 0 &&
    completedHotspotCount.value >= currentHotspots.value.length
)

function formatRupiah(value) {
  const num = Number(value || 0)
  if (num <= 0) return 'Gratis'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(num)
}

function loadProgress() {
  if (!storageKey.value) return
  try {
    const saved = localStorage.getItem(storageKey.value)
    visitedMap.value = saved ? JSON.parse(saved) : {}
  } catch {
    visitedMap.value = {}
  }
}

function markVisited(moduleId, cellRef) {
  if (!moduleId || !cellRef) return
  const prev = visitedMap.value[moduleId] || []
  if (prev.includes(cellRef)) return
  visitedMap.value = {
    ...visitedMap.value,
    [moduleId]: [...prev, cellRef]
  }
  if (storageKey.value) {
    try {
      localStorage.setItem(storageKey.value, JSON.stringify(visitedMap.value))
    } catch {
      // Abaikan jika storage penuh / mode privat
    }
  }
}

function moduleProgressText(mod) {
  const list = hotspotsByModule.value[mod.id] || []
  if (!list.length) return '0 titik'
  const visited = visitedMap.value[mod.id] || []
  const done = list.filter((h) =>
    visited.includes(String(h.target_cell || '').trim().toUpperCase())
  ).length
  return `${done}/${list.length} selesai`
}

async function loadCourseData() {
  loading.value = true
  errorMsg.value = ''
  activeHotspot.value = null
  highlightedRefs.value = []

  if (!isSupabaseConfigured) {
    errorMsg.value = 'Konfigurasi Supabase di .env.local belum lengkap.'
    loading.value = false
    return
  }

  try {
    const { data: userData } = await supabase.auth.getUser()
    currentUser.value = userData?.user || null

    const slug = String(route.params.slug || '').trim()
    const { data: courseData, error: cErr } = await supabase
      .from('courses')
      .select('*')
      .eq('slug', slug)
      .maybeSingle()

    if (cErr) throw cErr
    if (!courseData) {
      errorMsg.value = 'Kelas yang Anda cari tidak ditemukan atau belum dipublikasikan.'
      course.value = null
      loading.value = false
      return
    }
    course.value = courseData

    const { data: modData, error: mErr } = await supabase
      .from('modules')
      .select('*')
      .eq('course_id', courseData.id)
      .order('order_index', { ascending: true })

    if (mErr) throw mErr
    modules.value = modData || []

    const grouped = {}
    if (modules.value.length) {
      const ids = modules.value.map((m) => m.id)
      const { data: hotData, error: hErr } = await supabase
        .from('hotspots')
        .select('*')
        .in('module_id', ids)
        .order('order_index', { ascending: true })

      if (hErr) throw hErr
      for (const h of hotData || []) {
        if (!grouped[h.module_id]) grouped[h.module_id] = []
        grouped[h.module_id].push(h)
      }
    }
    hotspotsByModule.value = grouped

    // Cek kepemilikan kelas jika pengguna sudah login
    hasAccess.value = false
    if (currentUser.value?.id) {
      const { data: enrData } = await supabase
        .from('user_enrollments')
        .select('id')
        .eq('user_id', currentUser.value.id)
        .eq('course_id', courseData.id)
        .maybeSingle()
      hasAccess.value = Boolean(enrData?.id)
    }

    loadProgress()

    const queryModId = String(route.query.moduleId || '')
    const matchedMod = modules.value.find((m) => m.id === queryModId)
    const firstUnlocked = modules.value.find((m) => hasAccess.value || m.is_free_preview)
    activeModuleId.value = matchedMod?.id || firstUnlocked?.id || modules.value[0]?.id || ''
  } catch (err) {
    errorMsg.value = err.message || 'Gagal memuat ruang belajar.'
  } finally {
    loading.value = false
  }
}

function selectModule(mod) {
  activeModuleId.value = mod.id
  activeHotspot.value = null
  highlightedRefs.value = []
  nextTick(() => overlayRef.value?.updatePositions())
}

function onHotspotSelect({ hotspot, x, y }) {
  const cellRef = String(hotspot.cellRef || '').toUpperCase().trim()
  activeHotspot.value = { ...hotspot, cellRef }
  highlightedRefs.value = Array.isArray(hotspot.refCells) && hotspot.refCells.length
    ? hotspot.refCells.map((r) => String(r).toUpperCase().trim())
    : cellRef
      ? [cellRef]
      : []

  const wrapRect = gridWrapRef.value?.getBoundingClientRect()
  if (wrapRect) {
    pipPosition.value = {
      x: Math.min(window.innerWidth - 360, Math.max(16, wrapRect.left + x + 28)),
      y: Math.max(76, wrapRect.top + Math.max(0, y - 30))
    }
  }

  if (activeModule.value?.id && cellRef) {
    markVisited(activeModule.value.id, cellRef)
  }
  if (gridRef.value && cellRef) {
    gridRef.value.selectCell(cellRef)
  }
}

function openHotspotFromList(hs) {
  if (!isModuleUnlocked.value) return
  onHotspotSelect({ hotspot: hs, x: 120, y: 100 })
}

function closePiP() {
  activeHotspot.value = null
  highlightedRefs.value = []
}

function onGridReady() {
  nextTick(() => overlayRef.value?.updatePositions())
}

async function copyText(text, key) {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  }
  copiedFormulaKey.value = key
  setTimeout(() => {
    if (copiedFormulaKey.value === key) copiedFormulaKey.value = ''
  }, 1800)
}

function downloadDatasetCsv() {
  const rows = activeModule.value?.dataset_json
  if (!Array.isArray(rows) || !rows.length) return

  const csvLines = rows.map((row) =>
    (Array.isArray(row) ? row : [])
      .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
      .join(',')
  )
  const bom = '\uFEFF'
  const blob = new Blob([bom + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;'
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const safeName = String(activeModule.value?.title || 'dataset')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  a.href = url
  a.download = `${safeName || 'latihan'}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function handleResize() {
  overlayRef.value?.updatePositions()
}

watch(
  () => route.params.slug,
  () => {
    loadCourseData()
  }
)

onMounted(() => {
  loadCourseData()
  window.addEventListener('resize', handleResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
})
</script>

<template>
  <div class="space-y-5">
    <!-- Loading -->
    <div
      v-if="loading"
      class="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2"
    >
      <Loader2 class="w-4 h-4 animate-spin" />
      <span>Menyiapkan ruang belajar...</span>
    </div>

    <!-- Error / Tidak Ditemukan -->
    <div
      v-else-if="!course"
      class="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4"
    >
      <div class="w-12 h-12 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
        <AlertCircle class="w-6 h-6" />
      </div>
      <p class="text-sm font-medium text-slate-800">{{ errorMsg || 'Kelas tidak ditemukan.' }}</p>
      <RouterLink
        to="/katalog"
        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
      >
        <ArrowLeft class="w-3.5 h-3.5" />
        <span>Kembali ke Katalog</span>
      </RouterLink>
    </div>

    <template v-else>
      <!-- Header Kelas -->
      <section class="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1.5 min-w-0 flex-1">
          <RouterLink
            to="/katalog"
            class="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft class="w-3.5 h-3.5" />
            <span>Katalog Kelas</span>
          </RouterLink>
          <h1 class="text-xl sm:text-2xl font-bold text-slate-900">{{ course.title }}</h1>
          <p v-if="course.description" class="text-xs sm:text-sm text-slate-600 max-w-2xl">
            {{ course.description }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <span
            class="px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
            :class="
              hasAccess
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
            "
          >
            <CheckCircle2 v-if="hasAccess" class="w-3.5 h-3.5" />
            <Eye v-else class="w-3.5 h-3.5" />
            <span>{{ hasAccess ? 'Akses Penuh Aktif' : 'Mode Preview Gratis' }}</span>
          </span>

          <RouterLink
            v-if="!hasAccess"
            to="/aktivasi"
            class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            <KeyRound class="w-3.5 h-3.5" />
            <span>Aktivasi Kode</span>
          </RouterLink>
        </div>
      </section>

      <div
        v-if="errorMsg"
        class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
      >
        <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
        <span>{{ errorMsg }}</span>
      </div>

      <!-- Layout 2 Kolom: Daftar Modul + Area Belajar -->
      <div v-if="!modules.length" class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400">
        Belum ada modul pada kelas ini.
      </div>

      <div v-else class="grid lg:grid-cols-12 gap-5 items-start">
        <!-- Sidebar Daftar Modul -->
        <aside class="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-xs font-semibold text-slate-900 uppercase tracking-wide">Daftar Modul</h2>
            <span class="text-[11px] text-slate-400 tabular-nums">{{ modules.length }} modul</span>
          </div>

          <div class="space-y-1.5">
            <button
              v-for="mod in modules"
              :key="mod.id"
              type="button"
              class="w-full text-left p-3 rounded-xl border transition-colors flex items-start gap-2.5"
              :class="
                activeModule?.id === mod.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50/70 text-slate-800 border-slate-200 hover:bg-slate-100'
              "
              @click="selectModule(mod)"
            >
              <span
                class="w-6 h-6 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums"
                :class="
                  activeModule?.id === mod.id
                    ? 'bg-white/15 text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                "
              >
                {{ mod.order_index }}
              </span>
              <div class="min-w-0 flex-1 space-y-1">
                <p class="text-xs font-semibold leading-snug line-clamp-2">{{ mod.title }}</p>
                <div
                  class="flex items-center gap-1.5 text-[10px]"
                  :class="activeModule?.id === mod.id ? 'text-slate-300' : 'text-slate-500'"
                >
                  <template v-if="hasAccess || mod.is_free_preview">
                    <Eye v-if="!hasAccess && mod.is_free_preview" class="w-3 h-3" />
                    <CheckCircle2 v-else class="w-3 h-3" />
                    <span>{{ !hasAccess && mod.is_free_preview ? 'Gratis' : 'Terbuka' }}</span>
                    <span>· {{ moduleProgressText(mod) }}</span>
                  </template>
                  <template v-else>
                    <Lock class="w-3 h-3" />
                    <span>Terkunci</span>
                  </template>
                </div>
              </div>
            </button>
          </div>
        </aside>

        <!-- Konten Utama Modul -->
        <div class="lg:col-span-8 xl:col-span-9 space-y-4 min-w-0">
          <!-- Paywall untuk Modul Terkunci -->
          <section
            v-if="!isModuleUnlocked"
            class="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 text-center space-y-5"
          >
            <div class="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <Lock class="w-7 h-7" />
            </div>
            <div class="space-y-1.5 max-w-md mx-auto">
              <p class="text-xs font-medium text-indigo-700">Modul {{ activeModule?.order_index }}</p>
              <h2 class="text-lg sm:text-xl font-bold text-slate-900">{{ activeModule?.title }}</h2>
              <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Modul ini termasuk dalam akses penuh kelas
                <strong>{{ course.title }}</strong> ({{ formatRupiah(course.price) }}, sekali bayar selamanya).
                Jika sudah membeli, masukkan kode aksesmu untuk membuka seluruh modul.
              </p>
            </div>
            <div class="flex flex-wrap items-center justify-center gap-2.5">
              <RouterLink
                v-if="currentUser"
                to="/aktivasi"
                class="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
              >
                <KeyRound class="w-4 h-4" />
                <span>Masukkan Kode Akses</span>
              </RouterLink>
              <RouterLink
                v-else
                :to="{ name: 'login', query: { redirect: '/aktivasi' } }"
                class="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
              >
                <LogIn class="w-4 h-4" />
                <span>Masuk & Aktivasi Kode</span>
              </RouterLink>
              <RouterLink
                to="/katalog"
                class="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Lihat Kelas Lain</span>
              </RouterLink>
            </div>
          </section>

          <!-- Ruang Belajar Interaktif -->
          <template v-else-if="activeModule">
            <section class="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="space-y-1">
                  <p class="text-[11px] font-semibold text-indigo-700 uppercase tracking-wide">
                    Modul {{ activeModule.order_index }}
                    <span v-if="!hasAccess && activeModule.is_free_preview">· Preview Gratis</span>
                  </p>
                  <h2 class="text-lg font-bold text-slate-900">{{ activeModule.title }}</h2>
                  <p class="text-xs text-slate-500">
                    Klik <strong>titik bernomor</strong> di atas tabel untuk memutar video mikro mengambang, lalu coba langsung rumusnya di sel target.
                  </p>
                </div>

                <div class="flex flex-wrap items-center gap-2 shrink-0">
                  <span
                    class="px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5"
                    :class="
                      isActiveModuleCompleted
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    "
                  >
                    <CheckCircle2 v-if="isActiveModuleCompleted" class="w-3.5 h-3.5" />
                    <Crosshair v-else class="w-3.5 h-3.5" />
                    <span class="tabular-nums">{{ completedHotspotCount }} / {{ currentHotspots.length }} titik</span>
                  </span>

                  <button
                    v-if="Array.isArray(activeModule.dataset_json) && activeModule.dataset_json.length"
                    type="button"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                    @click="downloadDatasetCsv"
                  >
                    <Download class="w-3.5 h-3.5" />
                    <span>Unduh .CSV</span>
                  </button>
                </div>
              </div>

              <!-- Tabel Simulasi + Overlay Hotspot -->
              <div class="overflow-x-auto pb-2">
                <div ref="gridWrapRef" class="relative pt-2 min-w-[540px]">
                  <MiniGrid
                    :key="activeModule.id"
                    ref="gridRef"
                    :dataset="activeModule.dataset_json || [[]]"
                    :editable-cells="editableCells"
                    :highlight-refs="highlightedRefs"
                    @grid-ready="onGridReady"
                  />
                  <HotspotOverlay
                    :key="`ov-${activeModule.id}`"
                    ref="overlayRef"
                    :hotspots="currentHotspots"
                    :container-el="gridWrapRef"
                    :visited-cells="visitedCellsForActive"
                    :active-cell-ref="activeHotspot?.cellRef || ''"
                    @select="onHotspotSelect"
                  />
                </div>
              </div>

              <FloatingVideoPiP
                v-if="activeHotspot"
                :hotspot="activeHotspot"
                :initial-x="pipPosition.x"
                :initial-y="pipPosition.y"
                @close="closePiP"
              />
            </section>

            <!-- Daftar Langkah & Salin Rumus 1-Klik -->
            <section
              v-if="currentHotspots.length"
              class="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <h3 class="text-sm font-semibold text-slate-900">Ringkasan Langkah & Salin Rumus Cepat</h3>
              <div class="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                <div
                  v-for="(hs, idx) in currentHotspots"
                  :key="hs.id || idx"
                  class="p-3.5 bg-white hover:bg-slate-50 flex flex-wrap items-start justify-between gap-3"
                >
                  <div class="flex items-start gap-3 min-w-0 flex-1">
                    <span
                      class="w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
                      :class="
                        visitedCellsForActive.includes(hs.cellRef)
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-white'
                      "
                    >
                      {{ idx + 1 }}
                    </span>
                    <div class="min-w-0 space-y-1">
                      <div class="flex flex-wrap items-center gap-2">
                        <p class="text-xs font-semibold text-slate-900">{{ hs.label }}</p>
                        <span v-if="hs.cellRef" class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[10px] font-semibold">
                          Sel {{ hs.cellRef }}
                        </span>
                      </div>
                      <p v-if="hs.dynamicExplanation" class="text-[11px] text-slate-600 leading-relaxed">
                        {{ hs.dynamicExplanation }}
                      </p>
                      <code
                        v-if="hs.formulaToCopy"
                        class="inline-block px-2 py-1 rounded bg-slate-100 text-slate-800 text-[11px] font-mono break-all"
                      >
                        {{ hs.formulaToCopy }}
                      </code>
                    </div>
                  </div>

                  <div class="flex items-center gap-1.5 shrink-0">
                    <button
                      v-if="hs.formulaToCopy"
                      type="button"
                      class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      @click="copyText(hs.formulaToCopy, hs.id || idx)"
                    >
                      <Check v-if="copiedFormulaKey === (hs.id || idx)" class="w-3 h-3 text-emerald-600" />
                      <Copy v-else class="w-3 h-3" />
                      <span>{{ copiedFormulaKey === (hs.id || idx) ? 'Tersalin' : 'Salin' }}</span>
                    </button>
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-medium hover:bg-slate-800"
                      @click="openHotspotFromList(hs)"
                    >
                      <PlayCircle class="w-3 h-3" />
                      <span>Lihat</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <!-- Banner Selesai Modul & Lanjut Berikutnya -->
            <section
              v-if="isActiveModuleCompleted"
              class="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-4"
            >
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 class="w-5 h-5" />
                </div>
                <div>
                  <p class="text-sm font-bold text-emerald-900">Semua titik panduan di modul ini sudah kamu buka</p>
                  <p class="text-xs text-emerald-800">
                    {{ nextModule ? `Lanjut praktik ke Modul ${nextModule.order_index}: ${nextModule.title}` : 'Kamu sudah mencapai modul terakhir kelas ini.' }}
                  </p>
                </div>
              </div>

              <button
                v-if="nextModule"
                type="button"
                class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
                @click="selectModule(nextModule)"
              >
                <span>Modul Berikutnya</span>
                <ChevronRight class="w-4 h-4" />
              </button>
            </section>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
