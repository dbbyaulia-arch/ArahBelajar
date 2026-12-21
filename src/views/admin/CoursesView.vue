<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAdminStore } from '@/stores/admin'
import {
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Layers,
  FileSpreadsheet
} from 'lucide-vue-next'

const admin = useAdminStore()

const loading = ref(true)
const savingCourse = ref(false)
const savingModule = ref(false)
const errorMsg = ref('')
const successMsg = ref('')

const courses = ref([])
const modules = ref([])
const selectedCourseId = ref('')

const editingCourseId = ref('')
const slugTouched = ref(false)
const courseForm = ref({
  title: '',
  slug: '',
  description: '',
  price: 0,
  is_published: false
})

const editingModuleId = ref('')
const pasteRawText = ref('')
const moduleForm = ref({
  title: '',
  order_index: 1,
  is_free_preview: false,
  dataset_text: ''
})

const selectedCourse = computed(
  () => courses.value.find((c) => c.id === selectedCourseId.value) || null
)

const filteredModules = computed(() =>
  modules.value
    .filter((m) => m.course_id === selectedCourseId.value)
    .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
)

const moduleCountMap = computed(() => {
  const map = {}
  for (const m of modules.value) {
    map[m.course_id] = (map[m.course_id] || 0) + 1
  }
  return map
})

const previewDataset = computed(() => {
  const raw = String(moduleForm.value.dataset_text || '').trim()
  if (!raw) return { rows: [], error: '' }
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || !parsed.every((r) => Array.isArray(r))) {
      return {
        rows: [],
        error: 'Format harus berupa array 2 dimensi (contoh: [["Kolom A","Kolom B"],["1","2"]]).'
      }
    }
    return { rows: parsed, error: '' }
  } catch {
    return { rows: [], error: 'JSON dataset tidak valid. Periksa tanda kutip dan koma.' }
  }
})

function notify(type, message) {
  if (type === 'error') {
    errorMsg.value = message
    successMsg.value = ''
  } else {
    successMsg.value = message
    errorMsg.value = ''
  }
}

function toSlug(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function formatRupiah(value) {
  const num = Number(value || 0)
  if (num <= 0) return 'Gratis'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(num)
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
    const [courseRes, moduleRes] = await Promise.all([
      supabase.from('courses').select('*').order('created_at', { ascending: false }),
      supabase.from('modules').select('*').order('order_index', { ascending: true })
    ])

    if (courseRes.error) throw courseRes.error
    if (moduleRes.error) throw moduleRes.error

    courses.value = courseRes.data || []
    modules.value = moduleRes.data || []

    if (
      !selectedCourseId.value ||
      !courses.value.some((c) => c.id === selectedCourseId.value)
    ) {
      selectedCourseId.value = courses.value[0]?.id || ''
    }

    if (!editingModuleId.value) {
      moduleForm.value.order_index = filteredModules.value.length + 1
    }
  } catch (err) {
    notify('error', err.message || 'Gagal memuat data kelas dan modul.')
  } finally {
    loading.value = false
  }
}

function resetCourseForm() {
  editingCourseId.value = ''
  slugTouched.value = false
  courseForm.value = {
    title: '',
    slug: '',
    description: '',
    price: 0,
    is_published: false
  }
}

function editCourse(course) {
  editingCourseId.value = course.id
  slugTouched.value = true
  selectedCourseId.value = course.id
  courseForm.value = {
    title: course.title || '',
    slug: course.slug || '',
    description: course.description || '',
    price: Number(course.price || 0),
    is_published: Boolean(course.is_published)
  }
}

async function saveCourse() {
  const title = courseForm.value.title.trim()
  const slug = toSlug(courseForm.value.slug || title)
  const price = Math.max(0, Math.round(Number(courseForm.value.price || 0)))

  if (!title) return notify('error', 'Judul kelas wajib diisi.')
  if (!slug) return notify('error', 'Slug URL kelas wajib diisi.')

  savingCourse.value = true
  try {
    const payload = {
      title,
      slug,
      description: courseForm.value.description.trim(),
      price,
      is_published: Boolean(courseForm.value.is_published),
      updated_at: new Date().toISOString()
    }

    if (editingCourseId.value) {
      const { error } = await supabase
        .from('courses')
        .update(payload)
        .eq('id', editingCourseId.value)
      if (error) throw error
      notify('success', `Kelas "${title}" berhasil diperbarui.`)
    } else {
      const { data, error } = await supabase
        .from('courses')
        .insert(payload)
        .select('id')
        .single()
      if (error) throw error
      selectedCourseId.value = data.id
      notify('success', `Kelas "${title}" berhasil dibuat.`)
    }

    resetCourseForm()
    await fetchData()
    syncAdminStore()
  } catch (err) {
    notify('error', err.message || 'Gagal menyimpan kelas.')
  } finally {
    savingCourse.value = false
  }
}

async function togglePublish(course) {
  try {
    const nextVal = !course.is_published
    const { error } = await supabase
      .from('courses')
      .update({ is_published: nextVal, updated_at: new Date().toISOString() })
      .eq('id', course.id)
    if (error) throw error
    course.is_published = nextVal
    notify(
      'success',
      `Kelas "${course.title}" sekarang ${nextVal ? 'Dipublikasikan' : 'Disembunyikan (Draft)'}.`
    )
    syncAdminStore()
  } catch (err) {
    notify('error', err.message || 'Gagal mengubah status publikasi.')
  }
}

async function deleteCourse(course) {
  const ok = window.confirm(
    `Hapus kelas "${course.title}" beserta seluruh modul, hotspot, dan kode akses terkait?`
  )
  if (!ok) return

  try {
    const { error } = await supabase.from('courses').delete().eq('id', course.id)
    if (error) throw error
    if (editingCourseId.value === course.id) resetCourseForm()
    if (selectedCourseId.value === course.id) selectedCourseId.value = ''
    await fetchData()
    syncAdminStore()
    notify('success', `Kelas "${course.title}" berhasil dihapus.`)
  } catch (err) {
    notify('error', err.message || 'Gagal menghapus kelas.')
  }
}

function resetModuleForm() {
  editingModuleId.value = ''
  pasteRawText.value = ''
  moduleForm.value = {
    title: '',
    order_index: filteredModules.value.length + 1,
    is_free_preview: false,
    dataset_text: ''
  }
}

function editModule(mod) {
  editingModuleId.value = mod.id
  pasteRawText.value = ''
  moduleForm.value = {
    title: mod.title || '',
    order_index: Number(mod.order_index || 1),
    is_free_preview: Boolean(mod.is_free_preview),
    dataset_text: Array.isArray(mod.dataset_json)
      ? JSON.stringify(mod.dataset_json, null, 2)
      : '[]'
  }
}

function applySampleDataset() {
  const sample = [
    ['No', 'Produk', 'Kota', 'Qty', 'Harga', 'Subtotal'],
    [1, 'Kopi Arabika', 'Surabaya', 2, 45000, ''],
    [2, 'Teh Hijau', 'Jakarta', 3, 25000, ''],
    [3, 'Matcha Latte', 'Bandung', 1, 38000, ''],
    [4, 'Cokelat Panas', 'Surabaya', 4, 22000, '']
  ]
  moduleForm.value.dataset_text = JSON.stringify(sample, null, 2)
}

function splitDelimitedLine(line, delimiter) {
  const cells = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  cells.push(current.trim())
  return cells
}

function convertDelimitedToJson() {
  const raw = pasteRawText.value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
  if (!raw) return notify('error', 'Tempel dulu data tabel dari Excel atau CSV.')

  const lines = raw.split('\n').filter((l) => l.length > 0)
  const firstLine = lines[0] || ''
  const delimiter = firstLine.includes('\t')
    ? '\t'
    : firstLine.includes(';')
      ? ';'
      : ','

  const parsed = lines.map((line) => splitDelimitedLine(line, delimiter))
  moduleForm.value.dataset_text = JSON.stringify(parsed, null, 2)
  notify('success', `Berhasil mengonversi ${parsed.length} baris ke dataset_json.`)
}

async function saveModule() {
  if (!selectedCourseId.value) return notify('error', 'Pilih kelas terlebih dahulu.')
  const title = moduleForm.value.title.trim()
  if (!title) return notify('error', 'Judul modul wajib diisi.')

  let parsedDataset = []
  const rawText = String(moduleForm.value.dataset_text || '').trim()
  if (rawText) {
    try {
      const json = JSON.parse(rawText)
      if (!Array.isArray(json) || !json.every((r) => Array.isArray(r))) {
        throw new Error('Dataset harus array 2 dimensi.')
      }
      parsedDataset = json
    } catch {
      return notify('error', 'JSON dataset belum valid. Perbaiki atau klik Parse CSV/Excel.')
    }
  }

  savingModule.value = true
  try {
    const payload = {
      course_id: selectedCourseId.value,
      title,
      order_index: Math.max(1, Math.round(Number(moduleForm.value.order_index || 1))),
      is_free_preview: Boolean(moduleForm.value.is_free_preview),
      dataset_json: parsedDataset,
      updated_at: new Date().toISOString()
    }

    if (editingModuleId.value) {
      const { error } = await supabase
        .from('modules')
        .update(payload)
        .eq('id', editingModuleId.value)
      if (error) throw error
      notify('success', `Modul "${title}" berhasil diperbarui.`)
    } else {
      const { error } = await supabase.from('modules').insert(payload)
      if (error) throw error
      notify('success', `Modul "${title}" berhasil ditambahkan.`)
    }

    await fetchData()
    resetModuleForm()
    syncAdminStore()
  } catch (err) {
    notify('error', err.message || 'Gagal menyimpan modul.')
  } finally {
    savingModule.value = false
  }
}

async function togglePreview(mod) {
  try {
    const nextVal = !mod.is_free_preview
    const { error } = await supabase
      .from('modules')
      .update({ is_free_preview: nextVal, updated_at: new Date().toISOString() })
      .eq('id', mod.id)
    if (error) throw error
    mod.is_free_preview = nextVal
    notify(
      'success',
      `Modul "${mod.title}" sekarang ${nextVal ? 'Preview Gratis' : 'Terkunci (Berbayar)'}.`
    )
    syncAdminStore()
  } catch (err) {
    notify('error', err.message || 'Gagal mengubah akses modul.')
  }
}

async function deleteModule(mod) {
  const ok = window.confirm(
    `Hapus modul "${mod.title}" beserta seluruh titik koordinat (hotspot) di dalamnya?`
  )
  if (!ok) return

  try {
    const { error } = await supabase.from('modules').delete().eq('id', mod.id)
    if (error) throw error
    if (editingModuleId.value === mod.id) resetModuleForm()
    await fetchData()
    syncAdminStore()
    notify('success', `Modul "${mod.title}" berhasil dihapus.`)
  } catch (err) {
    notify('error', err.message || 'Gagal menghapus modul.')
  }
}

watch(
  () => courseForm.value.title,
  (val) => {
    if (!editingCourseId.value && !slugTouched.value) {
      courseForm.value.slug = toSlug(val)
    }
  }
)

watch(selectedCourseId, () => {
  if (!editingModuleId.value) {
    moduleForm.value.order_index = filteredModules.value.length + 1
  }
})

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-slate-900">Kelas & Modul</h1>
      <p class="text-xs text-slate-500 mt-0.5">
        Buat kelas digital, atur harga serta status publikasi, lalu susun modul dan tabel latihan.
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
      <span>Memuat kelas & modul...</span>
    </div>

    <div v-else class="grid lg:grid-cols-12 gap-5 items-start">
      <!-- Kolom Kiri: Form & Daftar Kelas -->
      <div class="lg:col-span-5 space-y-4">
        <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BookOpen class="w-4 h-4 text-slate-700" />
              <span>{{ editingCourseId ? 'Edit Kelas' : 'Tambah Kelas Baru' }}</span>
            </h2>
            <button
              v-if="editingCourseId"
              type="button"
              class="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
              @click="resetCourseForm"
            >
              <X class="w-3.5 h-3.5" />
              <span>Batal</span>
            </button>
          </div>

          <form class="space-y-3" @submit.prevent="saveCourse">
            <div class="space-y-1">
              <label for="course-title" class="text-xs font-medium text-slate-700">Judul Kelas</label>
              <input
                id="course-title"
                v-model="courseForm.title"
                type="text"
                placeholder="Excel Dasar untuk Admin Toko"
                class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="space-y-1">
                <label for="course-slug" class="text-xs font-medium text-slate-700">Slug URL</label>
                <input
                  id="course-slug"
                  v-model="courseForm.slug"
                  type="text"
                  placeholder="excel-dasar-admin"
                  class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:border-slate-900"
                  @input="slugTouched = true"
                />
              </div>

              <div class="space-y-1">
                <label for="course-price" class="text-xs font-medium text-slate-700">Harga (Rp)</label>
                <input
                  id="course-price"
                  v-model.number="courseForm.price"
                  type="number"
                  min="0"
                  step="1000"
                  class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div class="space-y-1">
              <label for="course-desc" class="text-xs font-medium text-slate-700">Deskripsi Singkat</label>
              <textarea
                id="course-desc"
                v-model="courseForm.description"
                rows="2"
                placeholder="Ringkasan materi yang didapat pembeli..."
                class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
              />
            </div>

            <label class="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input v-model="courseForm.is_published" type="checkbox" class="rounded border-slate-300" />
              <span>Publikasikan langsung di katalog pembeli</span>
            </label>

            <button
              type="submit"
              class="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
              :disabled="savingCourse"
            >
              <Loader2 v-if="savingCourse" class="w-3.5 h-3.5 animate-spin" />
              <Save v-else-if="editingCourseId" class="w-3.5 h-3.5" />
              <Plus v-else class="w-3.5 h-3.5" />
              <span>{{ editingCourseId ? 'Simpan Perubahan Kelas' : 'Tambah Kelas' }}</span>
            </button>
          </form>
        </section>

        <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-slate-900">Daftar Kelas</h2>
            <span class="text-[11px] text-slate-400 tabular-nums">{{ courses.length }} kelas</span>
          </div>

          <p v-if="!courses.length" class="text-xs text-slate-400 text-center py-6">
            Belum ada kelas. Tambahkan kelas pertama di form atas.
          </p>

          <div v-else class="space-y-2">
            <div
              v-for="course in courses"
              :key="course.id"
              class="p-3.5 rounded-xl border transition-colors cursor-pointer space-y-2"
              :class="
                selectedCourseId === course.id
                  ? 'border-slate-900 bg-slate-50'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              "
              @click="selectedCourseId = course.id"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-xs font-bold text-slate-900 truncate">{{ course.title }}</p>
                  <p class="text-[11px] font-mono text-slate-500 truncate">/belajar/{{ course.slug }}</p>
                </div>
                <span class="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-semibold shrink-0 tabular-nums">
                  {{ formatRupiah(course.price) }}
                </span>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <div class="flex items-center gap-2 text-[11px]">
                  <span
                    class="px-2 py-0.5 rounded-full font-medium"
                    :class="
                      course.is_published
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    "
                  >
                    {{ course.is_published ? 'Published' : 'Draft' }}
                  </span>
                  <span class="text-slate-500 tabular-nums">
                    {{ moduleCountMap[course.id] || 0 }} modul
                  </span>
                </div>

                <div class="flex items-center gap-1" @click.stop>
                  <button
                    type="button"
                    class="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    :title="course.is_published ? 'Jadikan Draft' : 'Publikasikan'"
                    @click="togglePublish(course)"
                  >
                    <Eye v-if="course.is_published" class="w-3.5 h-3.5 text-emerald-600" />
                    <EyeOff v-else class="w-3.5 h-3.5 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    class="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    title="Edit kelas"
                    @click="editCourse(course)"
                  >
                    <Pencil class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    class="p-1.5 rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                    title="Hapus kelas"
                    @click="deleteCourse(course)"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- Kolom Kanan: Modul untuk Kelas Terpilih -->
      <div class="lg:col-span-7 space-y-4">
        <div
          v-if="!selectedCourse"
          class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400"
        >
          Pilih atau buat kelas di sebelah kiri untuk mengelola modul dan dataset latihannya.
        </div>

        <template v-else>
          <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Layers class="w-4 h-4 text-indigo-600" />
                  <span>{{ editingModuleId ? 'Edit Modul' : 'Tambah Modul Baru' }}</span>
                </h2>
                <p class="text-[11px] text-slate-500 mt-0.5">
                  Kelas: <strong>{{ selectedCourse.title }}</strong>
                </p>
              </div>
              <button
                v-if="editingModuleId"
                type="button"
                class="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                @click="resetModuleForm"
              >
                <X class="w-3.5 h-3.5" />
                <span>Batal</span>
              </button>
            </div>

            <form class="space-y-3" @submit.prevent="saveModule">
              <div class="grid sm:grid-cols-4 gap-3">
                <div class="sm:col-span-3 space-y-1">
                  <label for="mod-title" class="text-xs font-medium text-slate-700">Judul Modul</label>
                  <input
                    id="mod-title"
                    v-model="moduleForm.title"
                    type="text"
                    placeholder="Contoh: Hitung Subtotal dengan Rumus Perkalian"
                    class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
                  />
                </div>

                <div class="space-y-1">
                  <label for="mod-order" class="text-xs font-medium text-slate-700">Urutan</label>
                  <input
                    id="mod-order"
                    v-model.number="moduleForm.order_index"
                    type="number"
                    min="1"
                    class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <label class="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input v-model="moduleForm.is_free_preview" type="checkbox" class="rounded border-slate-300" />
                <span>Jadikan <strong>Preview Gratis</strong> (bisa dicoba sebelum membeli)</span>
              </label>

              <!-- Bantu Tempel dari Excel / CSV -->
              <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
                    <FileSpreadsheet class="w-3.5 h-3.5 text-emerald-600" />
                    <span>Tempel Cepat dari Excel / CSV (Opsional)</span>
                  </p>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      class="text-[11px] font-medium text-indigo-700 hover:underline"
                      @click="applySampleDataset"
                    >
                      Isi Contoh Dataset
                    </button>
                    <button
                      type="button"
                      class="px-2.5 py-1 rounded-md bg-white border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      @click="convertDelimitedToJson"
                    >
                      Parse ke JSON
                    </button>
                  </div>
                </div>
                <textarea
                  v-model="pasteRawText"
                  rows="2"
                  placeholder="Salin blok sel dari Excel/Google Sheets lalu tempel di sini..."
                  class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono focus:outline-none focus:border-slate-400"
                />
              </div>

              <div class="space-y-1">
                <label for="mod-dataset" class="text-xs font-medium text-slate-700">
                  Data Tabel (<code>dataset_json</code>)
                </label>
                <textarea
                  id="mod-dataset"
                  v-model="moduleForm.dataset_text"
                  rows="5"
                  placeholder='[["Nama","Kota","Total"],["Budi","Surabaya",50000]]'
                  class="w-full px-3 py-2 rounded-lg border border-slate-300 text-[11px] font-mono focus:outline-none focus:border-slate-900"
                />
                <p v-if="previewDataset.error" class="text-[11px] text-rose-600">
                  {{ previewDataset.error }}
                </p>
              </div>

              <!-- Preview Tabel -->
              <div v-if="previewDataset.rows.length" class="space-y-1">
                <p class="text-[11px] font-medium text-slate-500">
                  Pratinjau Tabel ({{ previewDataset.rows.length }} baris)
                </p>
                <div class="overflow-x-auto border border-slate-200 rounded-lg max-h-48">
                  <table class="min-w-full text-[11px] border-collapse">
                    <tbody>
                      <tr
                        v-for="(row, rIdx) in previewDataset.rows.slice(0, 8)"
                        :key="rIdx"
                        :class="rIdx === 0 ? 'bg-slate-100 font-semibold' : 'bg-white'"
                      >
                        <td
                          v-for="(cell, cIdx) in row"
                          :key="cIdx"
                          class="px-2.5 py-1.5 border border-slate-200 whitespace-nowrap"
                        >
                          {{ cell }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <button
                type="submit"
                class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
                :disabled="savingModule"
              >
                <Loader2 v-if="savingModule" class="w-3.5 h-3.5 animate-spin" />
                <Save v-else-if="editingModuleId" class="w-3.5 h-3.5" />
                <Plus v-else class="w-3.5 h-3.5" />
                <span>{{ editingModuleId ? 'Simpan Perubahan Modul' : 'Tambah Modul' }}</span>
              </button>
            </form>
          </section>

          <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-slate-900">Daftar Modul</h2>
              <span class="text-[11px] text-slate-400 tabular-nums">{{ filteredModules.length }} modul</span>
            </div>

            <p v-if="!filteredModules.length" class="text-xs text-slate-400 text-center py-6">
              Belum ada modul di kelas ini.
            </p>

            <div v-else class="space-y-2">
              <div
                v-for="mod in filteredModules"
                :key="mod.id"
                class="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3"
              >
                <div class="flex items-start gap-3 min-w-0 flex-1">
                  <span class="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                    {{ mod.order_index }}
                  </span>
                  <div class="min-w-0">
                    <p class="text-xs font-bold text-slate-900 truncate">{{ mod.title }}</p>
                    <div class="flex flex-wrap items-center gap-2 mt-0.5 text-[11px]">
                      <span
                        class="px-2 py-0.5 rounded-full font-medium"
                        :class="
                          mod.is_free_preview
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-slate-100 text-slate-600'
                        "
                      >
                        {{ mod.is_free_preview ? 'Preview Gratis' : 'Berbayar' }}
                      </span>
                      <span class="text-slate-400 tabular-nums">
                        {{ Array.isArray(mod.dataset_json) ? mod.dataset_json.length : 0 }} baris dataset
                      </span>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    @click="togglePreview(mod)"
                  >
                    {{ mod.is_free_preview ? 'Kunci' : 'Gratis' }}
                  </button>
                  <button
                    type="button"
                    class="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    title="Edit modul"
                    @click="editModule(mod)"
                  >
                    <Pencil class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    class="p-1.5 rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                    title="Hapus modul"
                    @click="deleteModule(mod)"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        </template>
      </div>
    </div>
  </div>
</template>
