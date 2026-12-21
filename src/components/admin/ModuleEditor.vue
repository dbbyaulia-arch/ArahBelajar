<script setup>
import { ref, computed, watch } from 'vue'
import {
  ArrowLeft,
  Save,
  Sparkles,
  AlertCircle,
  Loader2,
  Table2
} from 'lucide-vue-next'

const props = defineProps({
  initialModule: { type: Object, default: null },
  courses: { type: Array, default: () => [] },
  defaultCourseId: { type: String, default: '' },
  saving: { type: Boolean, default: false }
})

const emit = defineEmits(['save', 'cancel'])

const isEditing = computed(() => Boolean(props.initialModule?.id))

const courseId = ref('')
const title = ref('')
const orderIndex = ref(1)
const isFreePreview = ref(false)
const datasetJsonText = ref('[["No","Produk","Jumlah","Harga","Total"],[1,"Kopi Susu",12,18000,""]]')
const tsvPasteText = ref('')
const showTsvHelper = ref(false)
const errorMsg = ref('')

const parsedDataset = computed(() => {
  try {
    const val = JSON.parse(datasetJsonText.value)
    if (!Array.isArray(val) || !val.length || !Array.isArray(val[0])) return null
    return val
  } catch {
    return null
  }
})

const colCount = computed(() => {
  if (!parsedDataset.value) return 0
  return Math.max(...parsedDataset.value.map((row) => (Array.isArray(row) ? row.length : 0)))
})

function colLetter(index) {
  let n = index
  let label = ''
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label
    n = Math.floor(n / 26) - 1
  }
  return label
}

function hydrate(source) {
  errorMsg.value = ''
  if (!source) {
    courseId.value = props.defaultCourseId || props.courses[0]?.id || ''
    title.value = ''
    orderIndex.value = 1
    isFreePreview.value = false
    datasetJsonText.value = JSON.stringify(
      [
        ['No', 'Produk', 'Jumlah', 'Harga Satuan', 'Total'],
        [1, 'Kopi Susu', 12, 18000, '']
      ],
      null,
      2
    )
    return
  }

  courseId.value = source.course_id || props.defaultCourseId || ''
  title.value = source.title || ''
  orderIndex.value = Number(source.order_index || 1)
  isFreePreview.value = Boolean(source.is_free_preview)
  datasetJsonText.value = JSON.stringify(source.dataset_json || [[]], null, 2)
}

watch(
  () => [props.initialModule, props.defaultCourseId],
  ([mod]) => hydrate(mod),
  { immediate: true }
)

function loadSampleDataset() {
  const sample = [
    ['No', 'Produk', 'Jumlah', 'Harga Satuan', 'Total'],
    [1, 'Buku Catatan A5', 15, 18000, ''],
    [2, 'Pulpen Gel Hitam', 40, 5000, ''],
    [3, 'Map Dokumen', 22, 8500, ''],
    [4, 'Stabilo Set', 9, 24000, '']
  ]
  datasetJsonText.value = JSON.stringify(sample, null, 2)
  if (!title.value) {
    title.value = 'Menghitung Total Penjualan dengan SUM & Perkalian Sel'
  }
  errorMsg.value = ''
}

function convertTsvToJson() {
  const raw = tsvPasteText.value.trim()
  if (!raw) return
  const rows = raw.split(/\r?\n/).map((line) =>
    line.split('\t').map((cell) => {
      const trimmed = cell.trim()
      if (trimmed === '') return ''
      // Pertahankan string berkode dengan nol di depan (mis. "0147")
      if (/^0\d+$/.test(trimmed)) return trimmed
      if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed)
      return trimmed
    })
  )
  datasetJsonText.value = JSON.stringify(rows, null, 2)
  tsvPasteText.value = ''
  showTsvHelper.value = false
  errorMsg.value = ''
}

function handleSubmit() {
  errorMsg.value = ''
  if (!courseId.value) {
    errorMsg.value = 'Pilih kelas tujuan terlebih dahulu.'
    return
  }
  if (!title.value.trim()) {
    errorMsg.value = 'Judul modul wajib diisi.'
    return
  }
  if (!parsedDataset.value) {
    errorMsg.value = 'Format dataset_json harus berupa array 2 dimensi yang valid (contoh: [["No","Nama"],[1,"Budi"]]).'
    return
  }

  emit('save', {
    ...(isEditing.value ? { id: props.initialModule.id } : {}),
    course_id: courseId.value,
    title: title.value.trim(),
    order_index: Math.max(1, Number(orderIndex.value || 1)),
    is_free_preview: Boolean(isFreePreview.value),
    dataset_json: parsedDataset.value
  })
}
</script>

<template>
  <form class="space-y-6" @submit.prevent="handleSubmit">
    <!-- Top Bar -->
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          title="Kembali ke daftar kelas"
          @click="emit('cancel')"
        >
          <ArrowLeft class="w-4 h-4" />
        </button>
        <div>
          <h1 class="text-xl font-bold text-slate-900">
            {{ isEditing ? 'Edit Modul Microlearning' : 'Tambah Modul Baru' }}
          </h1>
          <p class="text-xs text-slate-500">
            Siapkan informasi modul dan tabel latihan. Titik koordinat hotspot diatur lewat menu <strong>Koordinat Interaktif</strong>.
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          @click="loadSampleDataset"
        >
          <Sparkles class="w-3.5 h-3.5" />
          <span>Muat Contoh Format</span>
        </button>
        <button
          type="submit"
          class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-45"
          :disabled="saving"
        >
          <Loader2 v-if="saving" class="w-3.5 h-3.5 animate-spin" />
          <Save v-else class="w-3.5 h-3.5" />
          <span>{{ saving ? 'Menyimpan...' : 'Simpan Modul' }}</span>
        </button>
      </div>
    </div>

    <div
      v-if="errorMsg"
      class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
    >
      <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
      <span>{{ errorMsg }}</span>
    </div>

    <!-- Info Modul -->
    <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <h2 class="text-sm font-semibold text-slate-900">Informasi Modul</h2>

      <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="sm:col-span-2 space-y-1">
          <label class="text-xs font-medium text-slate-700">Pilih Kelas</label>
          <select
            v-model="courseId"
            required
            class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white focus:outline-none focus:border-slate-900"
          >
            <option value="" disabled>-- Pilih Kelas --</option>
            <option v-for="c in courses" :key="c.id" :value="c.id">
              {{ c.title }}
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="text-xs font-medium text-slate-700">Urutan Modul</label>
          <input
            v-model.number="orderIndex"
            type="number"
            min="1"
            class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
          />
        </div>

        <div class="flex items-end pb-1.5">
          <label class="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input v-model="isFreePreview" type="checkbox" class="rounded border-slate-300" />
            <span>Preview Gratis (<em>Freemium</em>)</span>
          </label>
        </div>
      </div>

      <div class="space-y-1">
        <label class="text-xs font-medium text-slate-700">Judul Modul</label>
        <input
          v-model="title"
          type="text"
          required
          placeholder="Contoh: Bersihkan Spasi Tersembunyi dengan TRIM Sebelum COUNTIF"
          class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
        />
      </div>
    </section>

    <!-- Dataset Tabel Latihan -->
    <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-semibold text-slate-900">Dataset Tabel Latihan</h2>
          <p class="text-xs text-slate-500">
            Data array 2 dimensi yang ditampilkan di ruang belajar. Lihat koordinat sel pada pratinjau di bawah (misalnya <code>E2</code>).
          </p>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          @click="showTsvHelper = !showTsvHelper"
        >
          <Table2 class="w-3.5 h-3.5" />
          <span>{{ showTsvHelper ? 'Tutup Impor Excel' : 'Tempel dari Excel / Sheets' }}</span>
        </button>
      </div>

      <!-- Helper Tempel TSV dari Excel -->
      <div v-if="showTsvHelper" class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <p class="text-xs text-slate-600">
          Salin blok sel langsung dari Excel atau Google Sheets, lalu tempel di bawah ini:
        </p>
        <textarea
          v-model="tsvPasteText"
          rows="4"
          placeholder="No	Produk	Jumlah	Harga"
          class="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono focus:outline-none focus:border-slate-900"
        />
        <div class="flex justify-end">
          <button
            type="button"
            class="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
            @click="convertTsvToJson"
          >
            Konversi ke JSON
          </button>
        </div>
      </div>

      <textarea
        v-model="datasetJsonText"
        rows="8"
        class="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-xs font-mono focus:outline-none focus:border-slate-900"
      />

      <!-- Pratinjau Koordinat Tabel -->
      <div v-if="parsedDataset" class="space-y-2">
        <p class="text-[11px] font-medium text-slate-500">
          Pratinjau Koordinat Sel ({{ parsedDataset.length }} baris × {{ colCount }} kolom):
        </p>
        <div class="overflow-x-auto border border-slate-200 rounded-xl">
          <table class="w-full text-xs border-collapse min-w-[460px]">
            <thead>
              <tr class="bg-slate-100 text-slate-500">
                <th class="w-10 py-1.5 px-2 border-r border-b border-slate-200 text-center font-mono text-[10px]">#</th>
                <th
                  v-for="cIdx in colCount"
                  :key="cIdx"
                  class="py-1.5 px-3 border-r last:border-r-0 border-b border-slate-200 text-center font-mono font-semibold text-[11px]"
                >
                  {{ colLetter(cIdx - 1) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, rIdx) in parsedDataset" :key="rIdx" class="bg-white">
                <td class="py-1.5 px-2 bg-slate-50 border-r border-b border-slate-200 text-center font-mono text-[10px] text-slate-500">
                  {{ rIdx + 1 }}
                </td>
                <td
                  v-for="cIdx in colCount"
                  :key="cIdx"
                  class="py-1.5 px-3 border-r last:border-r-0 border-b border-slate-200"
                  :class="rIdx === 0 ? 'font-semibold bg-slate-50/60 text-slate-900' : 'text-slate-700'"
                  :title="`Sel ${colLetter(cIdx - 1)}${rIdx + 1}`"
                >
                  {{ row[cIdx - 1] ?? '' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <p v-else class="text-xs text-rose-600">
        JSON tidak valid. Pastikan berupa array 2 dimensi seperti <code>[["Kolom A","Kolom B"],["Isi 1","Isi 2"]]</code>.
      </p>
    </section>
  </form>
</template>
