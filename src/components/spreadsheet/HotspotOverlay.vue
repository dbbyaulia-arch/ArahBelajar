<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { Check } from 'lucide-vue-next'

const props = defineProps({
  hotspots: { type: Array, default: () => [] },
  containerEl: { type: Object, default: null },
  visitedCells: { type: Array, default: () => [] },
  activeCellRef: { type: String, default: '' }
})

const emit = defineEmits(['select'])
const markers = ref([])
let resizeObserver = null

function updatePositions() {
  const root = props.containerEl
  if (!root || !props.hotspots?.length) {
    markers.value = []
    return
  }

  const rootRect = root.getBoundingClientRect()
  const computed = []

  props.hotspots.forEach((hs, idx) => {
    const cellRef = String(hs.cellRef || '').toUpperCase().trim()
    if (!cellRef) return
    const target = root.querySelector(`[data-cell="${cellRef}"]`)
    if (!target) return

    const tRect = target.getBoundingClientRect()
    computed.push({
      hs,
      index: idx + 1,
      cellRef,
      left: tRect.right - rootRect.left - 8,
      top: tRect.top - rootRect.top - 8
    })
  })

  markers.value = computed
}

function attachObservers() {
  detachObservers()
  if (!props.containerEl) return
  resizeObserver = new ResizeObserver(() => updatePositions())
  resizeObserver.observe(props.containerEl)
  props.containerEl.addEventListener('scroll', updatePositions, true)
  window.addEventListener('resize', updatePositions)
}

function detachObservers() {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (props.containerEl) {
    props.containerEl.removeEventListener('scroll', updatePositions, true)
  }
  window.removeEventListener('resize', updatePositions)
}

function isVisited(cellRef) {
  return props.visitedCells.includes(cellRef)
}

watch(
  () => [props.containerEl, props.hotspots],
  async () => {
    await nextTick()
    attachObservers()
    setTimeout(updatePositions, 60)
  },
  { deep: true }
)

onMounted(async () => {
  await nextTick()
  attachObservers()
  setTimeout(updatePositions, 100)
})

onBeforeUnmount(() => {
  detachObservers()
})

defineExpose({ updatePositions })
</script>

<template>
  <div class="pointer-events-none absolute inset-0 z-20 overflow-visible">
    <button
      v-for="m in markers"
      :key="m.cellRef"
      type="button"
      class="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 group flex items-center justify-center focus:outline-none"
      :style="{ left: `${m.left}px`, top: `${m.top}px` }"
      :title="`Buka panduan sel ${m.cellRef}: ${m.hs.label || ''}`"
      @click="emit('select', { hotspot: m.hs, x: m.left, y: m.top })"
    >
      <!-- Ring berdenyut untuk hotspot belum dibuka -->
      <span
        v-if="!isVisited(m.cellRef)"
        class="absolute w-7 h-7 rounded-full bg-indigo-500/40 animate-hotspot-pulse"
      />
      <span
        class="relative w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shadow-md ring-2 ring-white transition-transform group-hover:scale-110"
        :class="
          activeCellRef === m.cellRef
            ? 'bg-slate-900 text-white scale-110'
            : isVisited(m.cellRef)
              ? 'bg-emerald-600 text-white'
              : 'bg-indigo-600 text-white'
        "
      >
        <Check v-if="isVisited(m.cellRef)" class="w-3.5 h-3.5" />
        <span v-else>{{ m.index }}</span>
      </span>
    </button>
  </div>
</template>
