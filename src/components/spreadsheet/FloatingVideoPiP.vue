<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'
import { Move, X, Copy, Check, RotateCcw } from 'lucide-vue-next'
import LogicTogglePanel from './LogicTogglePanel.vue'

const props = defineProps({
  hotspot: { type: Object, required: true },
  initialX: { type: Number, default: 24 },
  initialY: { type: Number, default: 24 }
})

const emit = defineEmits(['close', 'copy', 'replay', 'toggle-logic'])

const posX = ref(props.initialX)
const posY = ref(props.initialY)
const dragging = ref(false)
const copied = ref(false)
const videoEl = ref(null)
let dragOffsetX = 0
let dragOffsetY = 0

function clampPosition(x, y) {
  const maxW = Math.max(20, window.innerWidth - 360)
  const maxH = Math.max(20, window.innerHeight - 160)
  return {
    x: Math.min(Math.max(12, x), maxW),
    y: Math.min(Math.max(72, y), maxH)
  }
}

watch(
  () => [props.initialX, props.initialY, props.hotspot?.cellRef],
  () => {
    const clamped = clampPosition(props.initialX, props.initialY)
    posX.value = clamped.x
    posY.value = clamped.y
    copied.value = false
  },
  { immediate: true }
)

function startDrag(event) {
  if (event.target.closest('button')) return
  dragging.value = true
  dragOffsetX = event.clientX - posX.value
  dragOffsetY = event.clientY - posY.value
  window.addEventListener('pointermove', onDrag)
  window.addEventListener('pointerup', stopDrag)
}

function onDrag(event) {
  if (!dragging.value) return
  const clamped = clampPosition(event.clientX - dragOffsetX, event.clientY - dragOffsetY)
  posX.value = clamped.x
  posY.value = clamped.y
}

function stopDrag() {
  dragging.value = false
  window.removeEventListener('pointermove', onDrag)
  window.removeEventListener('pointerup', stopDrag)
}

async function copyFormula() {
  const text = props.hotspot?.formulaToCopy || props.hotspot?.dynamicFormula || ''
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
  copied.value = true
  emit('copy', { cellRef: props.hotspot.cellRef, formula: text })
  setTimeout(() => {
    copied.value = false
  }, 1800)
}

function replayVideo() {
  if (videoEl.value) {
    videoEl.value.currentTime = 0
    videoEl.value.play().catch(() => {})
  }
  emit('replay', { cellRef: props.hotspot.cellRef })
}

function onVideoEnded() {
  emit('replay', { cellRef: props.hotspot.cellRef, ended: true })
}

onBeforeUnmount(() => {
  stopDrag()
})
</script>

<template>
  <div
    class="fixed z-50 w-[340px] max-w-[92vw] bg-white border border-slate-300 rounded-xl shadow-xl overflow-hidden flex flex-col"
    :style="{ left: `${posX}px`, top: `${posY}px` }"
  >
    <!-- Header Draggable -->
    <div
      class="px-3 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 select-none cursor-grab active:cursor-grabbing"
      @pointerdown="startDrag"
    >
      <div class="flex items-center gap-2 min-w-0">
        <Move class="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span class="text-xs font-semibold truncate">
          Sel {{ hotspot.cellRef }} · {{ hotspot.label || 'Panduan Mikro' }}
        </span>
      </div>
      <button
        type="button"
        class="p-1 rounded hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
        title="Tutup jendela panduan"
        @click="emit('close')"
      >
        <X class="w-3.5 h-3.5" />
      </button>
    </div>

    <!-- Area Video Mikro -->
    <div class="bg-slate-950 relative aspect-video flex items-center justify-center">
      <video
        v-if="hotspot.videoUrl"
        ref="videoEl"
        class="w-full h-full object-contain"
        :src="hotspot.videoUrl"
        :poster="hotspot.posterUrl || undefined"
        controls
        playsinline
        preload="metadata"
        @ended="onVideoEnded"
      />
      <div v-else class="p-4 text-center text-xs text-slate-400">
        Video mikro belum diunggah oleh admin untuk titik sel {{ hotspot.cellRef }}.
      </div>
    </div>

    <!-- Konten & Fitur Bantuan -->
    <div class="p-3 space-y-2.5 max-h-[46vh] overflow-y-auto">
      <p v-if="hotspot.description" class="text-xs text-slate-600 leading-relaxed">
        {{ hotspot.description }}
      </p>

      <!-- Tombol Putar Ulang & Salin Rumus Otomatis -->
      <div class="flex items-center gap-2">
        <button
          v-if="hotspot.formulaToCopy || hotspot.dynamicFormula"
          type="button"
          class="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
          :class="
            copied
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          "
          @click="copyFormula"
        >
          <Check v-if="copied" class="w-3.5 h-3.5" />
          <Copy v-else class="w-3.5 h-3.5" />
          <span>{{ copied ? 'Rumus Disalin' : 'Salin Rumus Otomatis' }}</span>
        </button>

        <button
          v-if="hotspot.videoUrl"
          type="button"
          class="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
          title="Putar ulang video mikro"
          @click="replayVideo"
        >
          <RotateCcw class="w-3.5 h-3.5" />
          <span>Ulang</span>
        </button>
      </div>

      <!-- Panel Pembanding Cara Manual vs Rumus Dinamis -->
      <LogicTogglePanel
        :manual-steps="hotspot.manualSteps"
        :dynamic-formula="hotspot.dynamicFormula || hotspot.formulaToCopy"
        :dynamic-explanation="hotspot.dynamicExplanation"
        @toggle="(mode) => emit('toggle-logic', { cellRef: hotspot.cellRef, mode })"
      />
    </div>
  </div>
</template>
