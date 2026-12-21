<script setup>
import { DEFAULT_ANXIETY_ITEMS, LIKERT_OPTIONS } from '@/lib/psychometrics'

const props = defineProps({
  modelValue: { type: Object, required: true },
  items: { type: Array, default: () => DEFAULT_ANXIETY_ITEMS },
  missingIds: { type: Array, default: () => [] }
})

const emit = defineEmits(['update:modelValue'])

function selectOption(itemId, value) {
  emit('update:modelValue', { ...props.modelValue, [itemId]: Number(value) })
}
</script>

<template>
  <div class="space-y-3">
    <div
      v-for="(item, idx) in items"
      :key="item.id"
      class="p-4 rounded-xl border bg-white transition-colors"
      :class="missingIds.includes(item.id) ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200'"
    >
      <p class="text-sm text-slate-800 font-medium mb-3">
        <span class="text-slate-400 mr-1.5">{{ idx + 1 }}.</span>
        {{ item.text }}
      </p>

      <div class="grid grid-cols-5 gap-2">
        <button
          v-for="opt in LIKERT_OPTIONS"
          :key="opt.value"
          type="button"
          class="px-2 py-2 rounded-lg border text-center transition-colors"
          :class="
            Number(modelValue[item.id]) === opt.value
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
          "
          @click="selectOption(item.id, opt.value)"
        >
          <span class="block text-sm font-semibold">{{ opt.value }}</span>
          <span class="block text-[10px] leading-tight mt-0.5 opacity-85">{{ opt.label }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
