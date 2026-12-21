<script setup>
defineProps({
  activeCell: { type: String, default: 'A1' },
  modelValue: { type: String, default: '' },
  editable: { type: Boolean, default: false },
  placeholder: { type: String, default: 'Pilih sel target untuk mengetik rumus (awali dengan =)' }
})

const emit = defineEmits(['update:modelValue', 'commit'])

function onInput(event) {
  emit('update:modelValue', event.target.value)
}

function onCommit() {
  emit('commit', true)
}
</script>

<template>
  <div class="flex items-stretch border border-slate-300 rounded-t-lg bg-white overflow-hidden">
    <div
      class="w-16 shrink-0 bg-slate-100 border-r border-slate-300 flex items-center justify-center text-xs font-semibold text-slate-700 select-none"
    >
      {{ activeCell || '-' }}
    </div>
    <div
      class="w-9 shrink-0 border-r border-slate-200 flex items-center justify-center text-xs italic font-serif font-semibold text-slate-500 select-none"
    >
      fx
    </div>
    <input
      type="text"
      class="flex-1 px-3 py-2 text-sm font-mono focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
      :value="modelValue"
      :disabled="!editable"
      :placeholder="editable ? placeholder : 'Sel ini hanya dapat dibaca'"
      autocomplete="off"
      spellcheck="false"
      @input="onInput"
      @keydown.enter.prevent="onCommit"
      @blur="editable && emit('commit', false)"
    />
  </div>
</template>
