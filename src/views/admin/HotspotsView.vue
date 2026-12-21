<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAdminStore } from '@/stores/admin'
import {
  Crosshair,
  Plus,
  Save,
  Pencil,
  Trash2,
  X,
  Upload,
  Video,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ExternalLink
} from 'lucide-vue-next'

const admin = useAdminStore()

const loading = ref(true)
const saving = ref(false)
const uploading = ref(false)
const errorMsg = ref('')
const successMsg = ref('')

const courses = ref([])
const modules = ref([])
const hotspots = ref([])

const selectedCourseId = ref('')
const selectedModuleId = ref('')

const gridWrapRef = ref(null)
const fileInputRef = ref(null)

const editingId = ref('')
const form = ref({
  order_index: 1,
  target_cell: '',
  label: '',
  auto_note: '',
  manual_note: '',
  formula_example: '',
  video_url: '',
  pos_x: '',
  pos_y: ''
})

const filteredModules = computed(() =>
  modules.value
    .filter((m) => m.course_id === selectedCourseId.value)
    .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
)

const selectedModule = computed(
  () => filteredModules.value.find((m) => m.id === selectedModuleId.value) || null
)

const moduleHotspots = computed(() =>
  hotspots.value
    .filter((h) => h.module_id === selectedModuleId.value)
    .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
)

const tableRows = computed(() => {
  const ds = selectedModule.value?.dataset_json
  if (!Array.isArray(ds)) return []
  return ds.map((r) => (Array.isArray(r) ? r : [String(r)]))
})

const maxCols = computed(() => {
  let max = 0
  for (const row of tableRows.value) {
    if (row.length > max) max = row.length
  }
  return max
})

const hotspotsByCell = computed(() => {
  const map = {}
  for (const h of moduleHotspots.value) {
    const key = String(h.target_cell || '').trim().toUpperCase()
    if (!key) continue
    if (!map[key]) map[key] = []
    map[key].push(h)
  }
  return map
})

function colIndexToLetter(idx) {
  let n = idx + 1
  let result = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    result = String.fromCharCode(65 + rem) + result
    n = Math.floor((n - 1) / 26)
  }
  return result
}

function cellAddress(rIdx, cIdx) {
  return `${colIndexToLetter(cIdx)}${rIdx + 1}`
}

function notify(type, message) {
  if (type === 'error') {
    errorMsg.value = message
    successMsg.value = ''
  } else {
    successMsg.value = message
    errorMsg.value = ''
  }
}

function syncAdminStore() {
  if (typeof admin.fetchAll === 'function') {
    admin.fetchAll()
  }
}

async function fetchData() {
  loading.value = true
  errorMsg.value = ''

  if (!isSupabaseConfigured) {
    notify('error', 'Konfigurasi Supabase di .env.local belum lengkap.')
    loading.value = false
    return
  }

  try {
    const [courseRes, modRes, hotRes] = await Promise.all([
      supabase.from('courses').select('id, title, slug').order('created_at', { ascending: false }),
      supabase.from('modules').select('*').order('order_index', { ascending: true }),
      supabase.from('hotspots').select('*').order('order_index', { ascending: true })
    ])

    if (courseRes.error) throw courseRes.error
    if (modRes.error) throw modRes.error
    if (hotRes.error) throw hotRes.error

    courses.value = courseRes.data || []
    modules.value = modRes.data || []
    hotspots.value = hotRes.data || []

    if (
      !selectedCourseId.value ||
      !courses.value.some((c) => c.id === selectedCourseId.value)
    ) {
      selectedCourseId.value = courses.value[0]?.id || ''
    }

    const firstMod = filteredModules.value[0]?.id || ''
    if (
      !selectedModuleId.value ||
      !filteredModules.value.some((m) => m.id === selectedModuleId.value)
    ) {
      selectedModuleId.value = firstMod
    }

    if (!editingId.value) {
      form.value.order_index = moduleHotspots.value.length + 1
    }
  } catch (err) {
    notify('error', err.message || 'Gagal memuat data hotspot.')
  } finally {
    loading.value = false
  }
}

function resetForm() {
  editingId.value = ''
  form.value = {
    order_index: moduleHotspots.value.length + 1,
    target_cell: '',
    label: '',
    auto_note: '',
    manual_note: '',
    formula_example: '',
    video_url: '',
    pos_x: '',
    pos_y: ''
  }
}

function editHotspot(hs) {
  editingId.value = hs.id
  form.value = {
    order_index: Number(hs.order_index || 1),
    target_cell: hs.target_cell || '',
    label: hs.label || '',
    auto_note: hs.auto_note || '',
    manual_note: hs.manual_note || '',
    formula_example: hs.formula_example || '',
    video_url: hs.video_url || '',
    pos_x: hs.pos_x ?? '',
    pos_y: hs.pos_y ?? ''
  }
}

function handleCellClick(rIdx, cIdx, event) {
  const refCell = cellAddress(rIdx, cIdx)
  form.value.target_cell = refCell

  const wrapRect = gridWrapRef.value?.getBoundingClientRect()
  const cellRect = event.currentTarget?.getBoundingClientRect()
  if (wrapRect && cellRect) {
    form.value.pos_x = Math.round(cellRect.left - wrapRect.left + cellRect.width / 2)
    form.value.pos_y = Math.round(cellRect.top - wrapRect.top + cellRect.height / 2)
  }

  if (!form.value.label.trim()) {
    form.value.label = `Langkah sel ${refCell}`
  }
}

async function handleVideoUpload(event) {
  const file = event.target.files?.[0]
  if (!file) return

  if (!selectedModuleId.value) {
    notify('error', 'Pilih modul terlebih dahulu sebelum mengunggah video.')
    return
  }

  if (file.size > 50 * 1024 * 1024) {
    notify('error', 'Ukuran video melebihi 50 MB. Kompres terlebih dahulu atau pakai tautan eksternal.')
    if (fileInputRef.value) fileInputRef.value.value = ''
    return
  }

  uploading.value = true
  try {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4'
    const baseName = file.name
      .replace(/\.[^/.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
    const path = `hotspots/${selectedModuleId.value}/${Date.now()}-${baseName || 'video'}.${ext}`

    const { error: uploadErr } = await supabase.storage
      .from('learning-media')
      .upload(path, file, { cacheControl: '3600', upsert: false })

    if (uploadErr) throw uploadErr

    const { data: pubData } = supabase.storage.from('learning-media').getPublicUrl(path)
    form.value.video_url = pubData.publicUrl
    notify('success', 'Video berhasil diunggah ke bucket learning-media.')
  } catch (err) {
    notify('error', err.message || 'Gagal mengunggah video.')
  } finally {
    uploading.value = false
    if (fileInputRef.value) fileInputRef.value.value = ''
  }
}

async function saveHotspot() {
  if (!selectedModuleId.value) return notify('error', 'Pilih modul terlebih dahulu.')
  const label = form.value.label.trim()
  if (!label) return notify('error', 'Label langkah wajib diisi.')

  const targetCell = form.value.target_cell.trim().toUpperCase()
  const posX = form.value.pos_x === '' || form.value.pos_x === null ? null : Number(form.value.pos_x)
  const posY = form.value.pos_y === '' || form.value.pos_y === null ? null : Number(form.value.pos_y)

  saving.value = true
  try {
    const payload = {
      module_id: selectedModuleId.value,
      order_index: Math.max(1, Math.round(Number(form.value.order_index || 1))),
      target_cell: targetCell,
      label,
      auto_note: form.value.auto_note.trim(),
      manual_note: form.value.manual_note.trim(),
      formula_example: form.value.formula_example.trim(),
      video_url: form.value.video_url.trim() || null,
      pos_x: Number.isFinite(posX) ? posX : null,
      pos_y: Number.isFinite(posY) ? posY : null,
      updated_at: new Date().toISOString()
    }

    if (editingId.value) {
      const { error } = await supabase
        .from('hotspots')
        .update(payload)
        .eq('id', editingId.value)
      if (error) throw error
      notify('success', `Hotspot "${label}" berhasil diperbarui.`)
    } else {
      const { error } = await supabase.from('hotspots').insert(payload)
      if (error) throw error
      notify('success', `Hotspot "${label}" berhasil ditambahkan.`)
    }

    await fetchData()
    resetForm()
    syncAdminStore()
  } catch (err) {
    notify('error', err.message || 'Gagal menyimpan titik koordinat.')
  } finally {
    saving.value = false
  }
}

async function deleteHotspot(hs) {
  const ok = window.confirm(`Hapus hotspot "${hs.label}" (Sel ${hs.target_cell || '-'})?`)
  if (!ok) return

  try {
    const { error } = await supabase.from('hotspots').delete().eq('id', hs.id)
    if (error) throw error
    if (editingId.value === hs.id) resetForm()
    await fetchData()
    syncAdminStore()
    notify('success', `Hotspot "${hs.label}" berhasil dihapus.`)
  } catch (err) {
    notify('error', err.message || 'Gagal menghapus hotspot.')
  }
}

watch(selectedCourseId, () => {
  const firstMod = filteredModules.value[0]?.id || ''
  selectedModuleId.value = firstMod
  resetForm()
})

watch(selectedModuleId, () => {
  resetForm()
})

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Koordinat Interaktif (Hotspot)</h1>
      <p class="text-xs text-slate-500 mt-0.5">
        Pilih kelas dan modul, klik sel pada pratinjau tabel untuk mengisi koordinat otomatis, lalu lengkapi rumus dan video mikro PiP.
      </p>
    </div>

    <div
      v-if="errorMsg"
      class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
    >
      <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
      <span>{{ errorMsg }}</span>
    </div>

    <div
      v-if="successMsg"
      class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2"
    >
      <CheckCircle2 class="w-4 h-4 shrink-0 mt-0.5" />
      <span>{{ successMsg }}</span>
    </div>

    <div v-if="loading" class="py-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
      <Loader2 class="w-4 h-4 animate-spin" />
      <span>Memuat editor koordinat...</span>
    </div>

    <template v-else>
      <!-- Pemilih Kelas & Modul -->
      <section class="bg-white border border-slate-200 rounded-2xl p-5 grid sm:grid-cols-2 gap-4">
        <div class="space-y-1">
          <label for="hs-course" class="text-xs font-medium text-slate-700">Pilih Kelas</label>
          <select
            id="hs-course"
            v-model="selectedCourseId"
            class="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-slate-900"
          >
            <option value="" disabled>-- Belum ada kelas --</option>
            <option v-for="c in courses" :key="c.id" :value="c.id">
              {{ c.title }}
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="hs-module" class="text-xs font-medium text-slate-700">Pilih Modul</label>
          <select
            id="hs-module"
            v-model="selectedModuleId"
            class="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-slate-900"
          >
            <option value="" disabled>-- Belum ada modul di kelas ini --</option>
            <option v-for="m in filteredModules" :key="m.id" :value="m.id">
              Modul {{ m.order_index }}: {{ m.title }}
            </option>
          </select>
        </div>
      </section>

      <div
        v-if="!selectedModule"
        class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400"
      >
        Tambahkan minimal satu kelas dan modul di menu <strong>Kelas & Modul</strong> terlebih dahulu untuk mengatur titik koordinat.
      </div>

      <div v-else class="grid lg:grid-cols-12 gap-5 items-start">
        <!-- Kiri: Pratinjau Tabel Interaktif + Daftar Titik -->
        <div class="lg:col-span-7 space-y-4 min-w-0">
          <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Crosshair class="w-4 h-4 text-indigo-600" />
                <span>Klik Sel Target pada Tabel</span>
              </h2>
              <span v-if="form.target_cell" class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-mono font-semibold">
                Terpilih: {{ form.target_cell.toUpperCase() }}
              </span>
            </div>

            <div
              v-if="!tableRows.length"
              class="p-6 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500"
            >
              Modul ini belum memiliki <code>dataset_json</code>. Tambahkan data tabel di menu <strong>Kelas & Modul</strong> atau isi alamat sel target secara manual.
            </div>

            <div v-else class="overflow-x-auto pb-1">
              <div ref="gridWrapRef" class="inline-block min-w-full">
                <table class="min-w-full border-collapse text-xs">
                  <thead>
                    <tr class="bg-slate-100 text-slate-500">
                      <th class="w-10 px-2 py-1.5 border border-slate-200 text-center font-mono text-[10px]" />
                      <th
                        v-for="cIdx in maxCols"
                        :key="`col-${cIdx}`"
                        class="px-3 py-1.5 border border-slate-200 text-center font-mono text-[11px] font-semibold"
                      >
                        {{ colIndexToLetter(cIdx - 1) }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, rIdx) in tableRows" :key="`row-${rIdx}`">
                      <th class="px-2 py-2 border border-slate-200 bg-slate-100 text-slate-500 font-mono text-[11px] text-center">
                        {{ rIdx + 1 }}
                      </th>
                      <td
                        v-for="cIdx in maxCols"
                        :key="`cell-${rIdx}-${cIdx}`"
                        class="relative px-3 py-2 border border-slate-200 cursor-pointer transition-colors whitespace-nowrap select-none"
                        :class="
                          form.target_cell.toUpperCase() === cellAddress(rIdx, cIdx - 1)
                            ? 'bg-indigo-100 ring-2 ring-inset ring-indigo-600'
                            : rIdx === 0
                              ? 'bg-slate-50 font-semibold hover:bg-indigo-50'
                              : 'bg-white hover:bg-indigo-50'
                        "
                        @click="handleCellClick(rIdx, cIdx - 1, $event)"
                      >
                        <span>{{ row[cIdx - 1] ?? '' }}</span>
                        <div
                          v-if="hotspotsByCell[cellAddress(rIdx, cIdx - 1)]?.length"
                          class="absolute -top-1.5 -right-1.5 flex items-center gap-0.5 z-10"
                        >
                          <span
                            v-for="pin in hotspotsByCell[cellAddress(rIdx, cIdx - 1)]"
                            :key="pin.id"
                            class="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm ring-2 ring-white tabular-nums"
                            :title="pin.label"
                            @click.stop="editHotspot(pin)"
                          >
                            {{ pin.order_index }}
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <!-- Daftar Hotspot pada Modul -->
          <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-slate-900">Daftar Titik Koordinat</h2>
              <span class="text-[11px] text-slate-400 tabular-nums">{{ moduleHotspots.length }} titik</span>
            </div>

            <p v-if="!moduleHotspots.length" class="text-xs text-slate-400 text-center py-6">
              Belum ada hotspot di modul ini. Klik salah satu sel di atas lalu simpan lewat form sebelah kanan.
            </p>

            <div v-else class="space-y-2">
              <div
                v-for="hs in moduleHotspots"
                :key="hs.id"
                class="p-3.5 rounded-xl border border-slate-200 flex items-start justify-between gap-3"
                :class="editingId === hs.id ? 'bg-indigo-50/40 border-indigo-300' : 'bg-white'"
              >
                <div class="flex items-start gap-3 min-w-0 flex-1">
                  <span class="w-6 h-6 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {{ hs.order_index }}
                  </span>
                  <div class="min-w-0 space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <p class="text-xs font-bold text-slate-900">{{ hs.label }}</p>
                      <span v-if="hs.target_cell" class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[10px] font-semibold">
                        Sel {{ hs.target_cell }}
                      </span>
                      <a
                        v-if="hs.video_url"
                        :href="hs.video_url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-medium hover:underline"
                      >
                        <Video class="w-3 h-3" />
                        <span>Video</span>
                        <ExternalLink class="w-2.5 h-2.5" />
                      </a>
                    </div>
                    <p v-if="hs.auto_note" class="text-[11px] text-slate-600 line-clamp-2">{{ hs.auto_note }}</p>
                    <code
                      v-if="hs.formula_example"
                      class="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-mono break-all"
                    >
                      {{ hs.formula_example }}
                    </code>
                  </div>
                </div>

                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    class="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    title="Edit hotspot"
                    @click="editHotspot(hs)"
                  >
                    <Pencil class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    class="p-1.5 rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                    title="Hapus hotspot"
                    @click="deleteHotspot(hs)"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        <!-- Kanan: Form Tambah / Edit Hotspot -->
        <section class="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-slate-900">
              {{ editingId ? 'Edit Hotspot' : 'Tambah Hotspot Baru' }}
            </h2>
            <button
              v-if="editingId"
              type="button"
              class="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
              @click="resetForm"
            >
              <X class="w-3.5 h-3.5" />
              <span>Batal</span>
            </button>
          </div>

          <form class="space-y-3" @submit.prevent="saveHotspot">
            <div class="grid grid-cols-3 gap-3">
              <div class="space-y-1">
                <label for="hs-order" class="text-xs font-medium text-slate-700">Urutan</label>
                <input
                  id="hs-order"
                  v-model.number="form.order_index"
                  type="number"
                  min="1"
                  class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums focus:outline-none focus:border-slate-900"
                />
              </div>

              <div class="col-span-2 space-y-1">
                <label for="hs-cell" class="text-xs font-medium text-slate-700">Sel Target</label>
                <input
                  id="hs-cell"
                  v-model="form.target_cell"
                  type="text"
                  placeholder="Contoh: F2"
                  class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono uppercase focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div class="space-y-1">
              <label for="hs-label" class="text-xs font-medium text-slate-700">Label Langkah</label>
              <input
                id="hs-label"
                v-model="form.label"
                type="text"
                placeholder="Hitung Subtotal Baris Pertama"
                class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            <div class="space-y-1">
              <label for="hs-formula" class="text-xs font-medium text-slate-700">Contoh Rumus (1-Klik Salin)</label>
              <input
                id="hs-formula"
                v-model="form.formula_example"
                type="text"
                placeholder="=D2*E2"
                class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:border-slate-900"
              />
            </div>

            <div class="space-y-1">
              <label for="hs-auto-note" class="text-xs font-medium text-slate-700">Penjelasan Otomatis / Dinamis</label>
              <textarea
                id="hs-auto-note"
                v-model="form.auto_note"
                rows="2"
                placeholder="Kalikan sel Qty (D2) dengan Harga (E2) agar subtotal berubah otomatis saat angka diperbarui."
                class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            <div class="space-y-1">
              <label for="hs-manual-note" class="text-xs font-medium text-slate-700">
                Langkah Manual (1 baris = 1 poin)
              </label>
              <textarea
                id="hs-manual-note"
                v-model="form.manual_note"
                rows="2"
                placeholder="Klik sel F2&#10;Ketik =D2*E2 lalu tekan Enter"
                class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            <div class="space-y-2">
              <label for="hs-video-url" class="text-xs font-medium text-slate-700">URL Video Mikro (PiP)</label>
              <input
                id="hs-video-url"
                v-model="form.video_url"
                type="url"
                placeholder="https://.../video.mp4"
                class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
              />

              <div class="flex items-center gap-2">
                <input
                  ref="fileInputRef"
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  class="hidden"
                  @change="handleVideoUpload"
                />
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  :disabled="uploading"
                  @click="fileInputRef?.click()"
                >
                  <Loader2 v-if="uploading" class="w-3.5 h-3.5 animate-spin" />
                  <Upload v-else class="w-3.5 h-3.5" />
                  <span>{{ uploading ? 'Mengunggah...' : 'Upload Video ke Supabase' }}</span>
                </button>
                <span class="text-[10px] text-slate-400">MP4/WebM maks. 50 MB</span>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="space-y-1">
                <label for="hs-posx" class="text-xs font-medium text-slate-700">Posisi X (Opsional)</label>
                <input
                  id="hs-posx"
                  v-model="form.pos_x"
                  type="number"
                  placeholder="Auto"
                  class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums focus:outline-none focus:border-slate-900"
                />
              </div>
              <div class="space-y-1">
                <label for="hs-posy" class="text-xs font-medium text-slate-700">Posisi Y (Opsional)</label>
                <input
                  id="hs-posy"
                  v-model="form.pos_y"
                  type="number"
                  placeholder="Auto"
                  class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <button
              type="submit"
              class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
              :disabled="saving"
            >
              <Loader2 v-if="saving" class="w-3.5 h-3.5 animate-spin" />
              <Save v-else-if="editingId" class="w-3.5 h-3.5" />
              <Plus v-else class="w-3.5 h-3.5" />
              <span>{{ editingId ? 'Simpan Perubahan Hotspot' : 'Tambah Hotspot' }}</span>
            </button>
          </form>
        </section>
      </div>
    </template>
  </div>
</template>
