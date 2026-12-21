<script setup>
import { ref } from 'vue'
import { useAdminStore } from '@/stores/admin'
import { Upload, Loader2, Trash2, AlertCircle, CheckCircle2 } from 'lucide-vue-next'

const props = defineProps({
  modelValue: { type: String, default: '' },
  folder: { type: String, default: 'modules/images' }, // 'modules/videos' | 'modules/images' | 'courses/covers'
  accept: { type: String, default: 'video/mp4,video/webm' },
  mediaType: { type: String, default: 'video' }, // 'video' | 'image'
  label: { type: String, default: 'Upload Media' },
  helper: { type: String, default: '' }
})

const emit = defineEmits(['update:modelValue'])
const admin = useAdminStore()

const fileInputRef = ref(null)
const uploading = ref(false)
const errorMsg = ref('')
const warningMsg = ref('')
const uploadedMsg = ref('')

function triggerSelect() {
  errorMsg.value = ''
  uploadedMsg.value = ''
  fileInputRef.value?.click()
}

async function onFileChange(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return

  errorMsg.value = ''
  warningMsg.value = ''
  uploadedMsg.value = ''

  const sizeMb = file.size / (1024 * 1024)
  if (props.mediaType === 'video' && sizeMb > 25) {
    warningMsg.value = `Ukuran video ${sizeMb.toFixed(1)} MB cukup besar. Disarankan kompres ke 720p H.264 MP4 (faststart) agar video mengambang cepat diputar oleh peserta.`
  } else if (props.mediaType === 'image' && sizeMb > 3) {
    warningMsg.value = `Ukuran gambar ${sizeMb.toFixed(1)} MB cukup besar. Disarankan format .webp/.jpg di bawah 1 MB agar halaman katalog ringan.`
  }

  uploading.value = true
  try {
    const { publicUrl } = await admin.uploadMedia(file, props.folder)
    emit('update:modelValue', publicUrl)
    uploadedMsg.value = `Berhasil diunggah ke folder "${props.folder}" (${sizeMb.toFixed(1)} MB).`
  } catch (err) {
    errorMsg.value = err.message || 'Gagal mengunggah file ke Supabase Storage.'
  } finally {
    uploading.value = false
  }
}

function clearMedia() {
  emit('update:modelValue', '')
  uploadedMsg.value = ''
  warningMsg.value = ''
  errorMsg.value = ''
}
</script>

<template>
  <div class="space-y-2">
    <div class="flex items-center justify-between gap-2">
      <label class="text-xs font-medium text-slate-700">{{ label }}</label>
      <span class="text-[10px] font-mono text-slate-400">learning-media/{{ folder }}</span>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <input
        type="url"
        :value="modelValue"
        :placeholder="mediaType === 'video' ? 'URL video publik atau klik Upload...' : 'URL gambar publik atau klik Upload...'"
        class="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
        @input="emit('update:modelValue', $event.target.value)"
      />

      <input
        ref="fileInputRef"
        type="file"
        :accept="accept"
        class="hidden"
        @change="onFileChange"
      />

      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-45 shrink-0"
        :disabled="uploading"
        @click="triggerSelect"
      >
        <Loader2 v-if="uploading" class="w-3.5 h-3.5 animate-spin" />
        <Upload v-else class="w-3.5 h-3.5" />
        <span>{{ uploading ? 'Mengunggah...' : 'Upload ke Supabase' }}</span>
      </button>

      <button
        v-if="modelValue"
        type="button"
        class="p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-colors"
        title="Hapus tautan media"
        @click="clearMedia"
      >
        <Trash2 class="w-3.5 h-3.5" />
      </button>
    </div>

    <p v-if="helper" class="text-[11px] text-slate-500">{{ helper }}</p>

    <div v-if="uploadedMsg" class="flex items-center gap-1.5 text-[11px] text-emerald-700">
      <CheckCircle2 class="w-3.5 h-3.5 shrink-0" />
      <span>{{ uploadedMsg }}</span>
    </div>

    <div
      v-if="warningMsg"
      class="p-2 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-1.5 text-[11px] text-amber-800"
    >
      <AlertCircle class="w-3.5 h-3.5 shrink-0 mt-0.5" />
      <span>{{ warningMsg }}</span>
    </div>

    <div
      v-if="errorMsg"
      class="p-2 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-1.5 text-[11px] text-rose-700"
    >
      <AlertCircle class="w-3.5 h-3.5 shrink-0 mt-0.5" />
      <span>{{ errorMsg }}</span>
    </div>

    <!-- Pratinjau -->
    <div v-if="modelValue" class="pt-1">
      <div
        v-if="mediaType === 'video'"
        class="w-full max-w-sm rounded-lg overflow-hidden border border-slate-200 bg-slate-950 aspect-video"
      >
        <video :src="modelValue" controls preload="metadata" class="w-full h-full object-contain" />
      </div>
      <div v-else class="w-40 rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
        <img :src="modelValue" alt="Pratinjau gambar" class="w-full h-24 object-cover" />
      </div>
    </div>
  </div>
</template>
