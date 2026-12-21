<script setup>
import { NASA_TLX_DIMENSIONS, NASA_TLX_PAIRS } from '@/lib/psychometrics'

const props = defineProps({
  modelValue: { type: Object, required: true },
  pairwise: { type: Object, default: () => ({}) },
  enableWeighted: { type: Boolean, default: false },
  missingKeys: { type: Array, default: () => [] }
})

const emit = defineEmits(['update:modelValue', 'update:pairwise'])

function setRating(key, val) {
  emit('update:modelValue', { ...props.modelValue, [key]: Number(val) })
}

function setPairWinner(pairId, winnerKey) {
  emit('update:pairwise', { ...props.pairwise, [pairId]: winnerKey })
}

function isMissing(key) {
  return props.missingKeys.includes(key)
}
</script>

<template>
  <div class="space-y-6">
    <div class="space-y-4">
      <div
        v-for="dim in NASA_TLX_DIMENSIONS"
        :key="dim.key"
        class="p-4 rounded-xl border transition-colors bg-white"
        :class="isMissing(dim.key) ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200'"
      >
        <div class="flex items-start justify-between gap-4 mb-1">
          <div>
            <h3 class="text-sm font-semibold text-slate-900">{{ dim.label }}</h3>
            <p class="text-xs text-slate-600 mt-0.5">{{ dim.prompt }}</p>
          </div>
          <span
            class="px-2.5 py-1 rounded-md text-xs font-semibold shrink-0 tabular-nums"
            :class="
              modelValue[dim.key] === null || modelValue[dim.key] === undefined
                ? 'bg-slate-100 text-slate-400'
                : 'bg-slate-900 text-white'
            "
          >
            {{
              modelValue[dim.key] === null || modelValue[dim.key] === undefined
                ? 'Belum dipilih'
                : `${modelValue[dim.key]} / 100`
            }}
          </span>
        </div>

        <div class="mt-3">
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            class="w-full accent-slate-900 cursor-pointer"
            :value="modelValue[dim.key] ?? 50"
            @input="setRating(dim.key, $event.target.value)"
            @click="modelValue[dim.key] == null && setRating(dim.key, $event.target.value)"
          />
          <div class="flex justify-between text-[11px] text-slate-500 mt-1">
            <span>0 · {{ dim.lowAnchor }}</span>
            <span>50</span>
            <span>100 · {{ dim.highAnchor }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Opsi Weighted NASA-TLX (15 Pasangan Perbandingan) -->
    <div v-if="enableWeighted" class="pt-4 border-t border-slate-200 space-y-3">
      <div>
        <h3 class="text-sm font-semibold text-slate-900">Perbandingan Berpasangan (15 Item)</h3>
        <p class="text-xs text-slate-600 mt-0.5">
          Pada setiap pasangan berikut, pilih faktor yang lebih besar pengaruhnya terhadap pengalaman pengerjaan Anda.
        </p>
      </div>
      <div class="grid md:grid-cols-2 gap-3">
        <div
          v-for="(pair, idx) in NASA_TLX_PAIRS"
          :key="pair.id"
          class="p-3 rounded-lg border bg-white text-xs"
          :class="!pairwise[pair.id] && missingKeys.includes('weighted') ? 'border-amber-400 bg-amber-50/40' : 'border-slate-200'"
        >
          <p class="text-[11px] text-slate-400 mb-2">Pasangan {{ idx + 1 }}</p>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="px-2 py-2 rounded-md border text-[11px] font-medium transition-colors text-left"
              :class="
                pairwise[pair.id] === pair.a
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              "
              @click="setPairWinner(pair.id, pair.a)"
            >
              {{ pair.labelA }}
            </button>
            <button
              type="button"
              class="px-2 py-2 rounded-md border text-[11px] font-medium transition-colors text-left"
              :class="
                pairwise[pair.id] === pair.b
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              "
              @click="setPairWinner(pair.id, pair.b)"
            >
              {{ pair.labelB }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
