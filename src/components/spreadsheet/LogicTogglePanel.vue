<script setup>
import { ref } from 'vue'

const props = defineProps({
  manualSteps: {
    type: [String, Array],
    default: ''
  },
  dynamicFormula: {
    type: String,
    default: ''
  },
  dynamicExplanation: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['toggle'])
const activeTab = ref('manual')

function switchTab(tab) {
  if (activeTab.value === tab) return
  activeTab.value = tab
  emit('toggle', tab)
}

function normalizedManualSteps() {
  if (Array.isArray(props.manualSteps)) return props.manualSteps
  if (!props.manualSteps) return ['Memeriksa sel satu per satu secara manual dan menyalin ulang hasil.']
  return String(props.manualSteps).split('\n').filter(Boolean)
}
</script>

<template>
  <div class="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
    <div class="grid grid-cols-2 border-b border-slate-200 bg-slate-100 p-0.5 gap-0.5">
      <button
        type="button"
        class="py-1.5 px-2 text-[11px] font-medium rounded-md transition-colors"
        :class="activeTab === 'manual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'"
        @click="switchTab('manual')"
      >
        Cara Manual
      </button>
      <button
        type="button"
        class="py-1.5 px-2 text-[11px] font-medium rounded-md transition-colors"
        :class="activeTab === 'dynamic' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'"
        @click="switchTab('dynamic')"
      >
        Rumus Dinamis
      </button>
    </div>

    <div class="p-2.5 text-xs leading-relaxed">
      <div v-if="activeTab === 'manual'" class="space-y-1 text-slate-600">
        <p v-for="(line, idx) in normalizedManualSteps()" :key="idx" class="flex gap-1.5">
          <span class="text-slate-400 shrink-0">•</span>
          <span>{{ line }}</span>
        </p>
      </div>
      <div v-else class="space-y-1.5">
        <div
          v-if="dynamicFormula"
          class="px-2 py-1 rounded bg-white border border-slate-200 font-mono text-[11px] text-slate-800 break-all"
        >
          {{ dynamicFormula }}
        </div>
        <p class="text-slate-600">
          {{ dynamicExplanation || 'Rumus dinamis menghitung otomatis saat data sumber diperbarui.' }}
        </p>
      </div>
    </div>
  </div>
</template>
