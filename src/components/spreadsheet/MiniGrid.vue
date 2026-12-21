<script setup>
import { ref, computed, watch, onBeforeUnmount, nextTick } from 'vue'
import {
  createSpreadsheetEngine,
  coordToCellRef,
  indexToColLetter,
  formatCellDisplay,
  gradeSpreadsheetAnswers,
  isFormulaError
} from '@/lib/spreadsheet'
import FormulaBar from './FormulaBar.vue'

const props = defineProps({
  dataset: { type: Array, default: () => [['']] },
  editableCells: { type: Array, default: () => [] },
  allowAllEdit: { type: Boolean, default: false },
  highlightRefs: { type: Array, default: () => [] },
  showHeaderRow: { type: Boolean, default: true },
  cellStatusMap: { type: Object, default: () => ({}) },
  readonly: { type: Boolean, default: false },
  hintText: { type: String, default: '' }
})

const emit = defineEmits(['cell-select', 'cell-change', 'grid-ready'])

const scrollContainerRef = ref(null)
const gridValues = ref([])
const activeCell = ref('')
const formulaInput = ref('')
let engine = null

const normalizedEditableSet = computed(
  () => new Set((props.editableCells || []).map((c) => String(c).toUpperCase().trim()))
)

const normalizedHighlightSet = computed(
  () => new Set((props.highlightRefs || []).map((c) => String(c).toUpperCase().trim()))
)

const rowCount = computed(() => Math.max(props.dataset?.length || 0, 1))
const colCount = computed(() => {
  if (!props.dataset?.length) return 1
  return Math.max(...props.dataset.map((row) => (Array.isArray(row) ? row.length : 0)), 1)
})

const colHeaders = computed(() =>
  Array.from({ length: colCount.value }, (_, idx) => indexToColLetter(idx))
)

const isActiveEditable = computed(() => {
  if (props.readonly || !activeCell.value) return false
  if (props.allowAllEdit) {
    const isHeaderRow = props.showHeaderRow && activeCell.value.endsWith('1') && activeCell.value.replace(/\D/g, '') === '1'
    return !isHeaderRow
  }
  return normalizedEditableSet.value.has(activeCell.value)
})

function isCellEditable(cellRef, rowIdx) {
  if (props.readonly) return false
  if (props.allowAllEdit) return !(props.showHeaderRow && rowIdx === 0)
  return normalizedEditableSet.value.has(cellRef)
}

function refreshValues() {
  if (!engine) return
  gridValues.value = engine.getSheetValues(rowCount.value, colCount.value)
}

function rebuildEngine() {
  if (engine) {
    engine.destroy()
    engine = null
  }
  const padded = (props.dataset?.length ? props.dataset : [['']]).map((row) => {
    const line = Array.isArray(row) ? [...row] : []
    while (line.length < colCount.value) line.push('')
    return line
  })
  engine = createSpreadsheetEngine(padded)
  refreshValues()

  const firstEditable = props.editableCells?.[0]?.toUpperCase()
  const fallbackRef = rowCount.value > 1 ? 'A2' : 'A1'
  selectCell(firstEditable || fallbackRef)

  nextTick(() => emit('grid-ready'))
}

function selectCell(cellRef) {
  const clean = String(cellRef || '').toUpperCase().trim()
  if (!clean) return
  activeCell.value = clean
  formulaInput.value = engine ? engine.getRawInput(clean) : ''
  emit('cell-select', clean)
}

function commitFormula() {
  if (!engine || !activeCell.value || !isActiveEditable.value) return
  engine.setCellValue(activeCell.value, formulaInput.value)
  refreshValues()
  emit('cell-change', {
    cellRef: activeCell.value,
    raw: engine.getRawInput(activeCell.value),
    evaluated: engine.getEvaluatedValue(activeCell.value)
  })
}

function setCellFormula(cellRef, rawInput) {
  if (!engine) return
  const clean = String(cellRef || '').toUpperCase().trim()
  engine.setCellValue(clean, rawInput)
  refreshValues()
  if (activeCell.value === clean) {
    formulaInput.value = engine.getRawInput(clean)
  }
  emit('cell-change', {
    cellRef: clean,
    raw: engine.getRawInput(clean),
    evaluated: engine.getEvaluatedValue(clean)
  })
}

function cellClass(rowIdx, colIdx) {
  const cellRef = coordToCellRef(rowIdx, colIdx)
  const isSelected = activeCell.value === cellRef
  const editable = isCellEditable(cellRef, rowIdx)
  const highlighted = normalizedHighlightSet.value.has(cellRef)
  const status = props.cellStatusMap?.[cellRef]
  const rawVal = gridValues.value?.[rowIdx]?.[colIdx]

  if (props.showHeaderRow && rowIdx === 0) {
    return 'bg-slate-100 font-semibold text-slate-700 text-xs'
  }
  const classes = ['text-xs font-sans transition-colors cursor-pointer']
  if (highlighted) classes.push('bg-amber-50 ring-1 ring-inset ring-amber-400')
  else if (status === 'correct') classes.push('bg-emerald-50 text-emerald-800')
  else if (status === 'wrong') classes.push('bg-rose-50 text-rose-800')
  else if (editable) classes.push('bg-sky-50/60 hover:bg-sky-50')
  else classes.push('bg-white hover:bg-slate-50')

  if (isSelected) classes.push('ring-2 ring-inset ring-slate-900 z-10 relative')
  if (isFormulaError(rawVal)) classes.push('text-rose-600 font-mono font-medium')
  return classes.join(' ')
}

function displayValue(rowIdx, colIdx) {
  const val = gridValues.value?.[rowIdx]?.[colIdx]
  return formatCellDisplay(val)
}

function grade(answerRules) {
  if (!engine) return { score: 0, earnedPoints: 0, totalPoints: 0, perCell: {} }
  // Pastikan input aktif sudah ter-commit sebelum penilaian
  if (activeCell.value && isActiveEditable.value) {
    engine.setCellValue(activeCell.value, formulaInput.value)
    refreshValues()
  }
  return gradeSpreadsheetAnswers(engine, answerRules)
}

function getAllEditableInputs() {
  const out = {}
  if (!engine) return out
  for (const refCell of normalizedEditableSet.value) {
    out[refCell] = {
      raw: engine.getRawInput(refCell),
      evaluated: formatCellDisplay(engine.getEvaluatedValue(refCell))
    }
  }
  return out
}

watch(
  () => props.dataset,
  () => rebuildEngine(),
  { immediate: true, deep: true }
)

onBeforeUnmount(() => {
  if (engine) {
    engine.destroy()
    engine = null
  }
})

defineExpose({
  grade,
  selectCell,
  setCellFormula,
  getAllEditableInputs,
  scrollContainerRef
})
</script>

<template>
  <div class="w-full">
    <FormulaBar
      v-model="formulaInput"
      :active-cell="activeCell"
      :editable="isActiveEditable"
      :placeholder="hintText || 'Ketik rumus diawali = lalu tekan Enter'"
      @commit="commitFormula"
    />

    <div
      ref="scrollContainerRef"
      class="overflow-x-auto border-x border-b border-slate-300 rounded-b-lg bg-white"
    >
      <table class="w-full border-collapse table-fixed min-w-[600px]">
        <thead>
          <tr>
            <th class="w-10 bg-slate-100 border-b border-r border-slate-300 text-[11px] font-medium text-slate-400 py-1.5 select-none">
              #
            </th>
            <th
              v-for="col in colHeaders"
              :key="col"
              class="bg-slate-100 border-b border-r border-slate-300 last:border-r-0 text-[11px] font-semibold text-slate-600 py-1.5 select-none"
            >
              {{ col }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="rIdx in rowCount" :key="rIdx">
            <td
              class="bg-slate-100 border-b border-r border-slate-300 text-center text-[11px] font-medium text-slate-500 py-2 select-none"
            >
              {{ rIdx }}
            </td>
            <td
              v-for="(_, cIdx) in colHeaders"
              :key="`${rIdx}-${cIdx}`"
              :data-cell="coordToCellRef(rIdx - 1, cIdx)"
              class="border-b border-r border-slate-200 last:border-r-0 px-2.5 py-2 whitespace-pre truncate"
              :class="cellClass(rIdx - 1, cIdx)"
              :title="displayValue(rIdx - 1, cIdx)"
              @click="selectCell(coordToCellRef(rIdx - 1, cIdx))"
            >
              <span v-if="displayValue(rIdx - 1, cIdx) !== ''">{{ displayValue(rIdx - 1, cIdx) }}</span>
              <span
                v-else-if="isCellEditable(coordToCellRef(rIdx - 1, cIdx), rIdx - 1)"
                class="text-[11px] text-sky-600/70 italic"
              >
                Isi rumus...
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-if="editableCells.length && !readonly"
      class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500"
    >
      <span class="inline-flex items-center gap-1.5">
        <span class="w-2.5 h-2.5 rounded-xs bg-sky-100 border border-sky-300 inline-block" />
        Sel target yang dapat diisi: <strong class="text-slate-700">{{ editableCells.join(', ') }}</strong>
      </span>
      <span class="text-slate-400">Gunakan awalan <code>=</code> (pemisah argumen <code>,</code> atau <code>;</code> keduanya didukung).</span>
    </div>
  </div>
</template>
