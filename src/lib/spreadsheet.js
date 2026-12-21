import { HyperFormula } from 'hyperformula'

export function colLetterToIndex(letter) {
  const upper = letter.toUpperCase()
  let index = 0
  for (let i = 0; i < upper.length; i++) {
    index = index * 26 + (upper.charCodeAt(i) - 64)
  }
  return index - 1
}

export function indexToColLetter(index) {
  let num = index + 1
  let letter = ''
  while (num > 0) {
    const rem = (num - 1) % 26
    letter = String.fromCharCode(65 + rem) + letter
    num = Math.floor((num - 1) / 26)
  }
  return letter
}

export function cellRefToCoord(cellRef) {
  const match = String(cellRef || '')
    .trim()
    .toUpperCase()
    .match(/^\$?([A-Z]+)\$?(\d+)$/)
  if (!match) return null
  return {
    col: colLetterToIndex(match[1]),
    row: Number(match[2]) - 1
  }
}

export function coordToCellRef(row, col) {
  return `${indexToColLetter(col)}${row + 1}`
}

/**
 * Normalisasi rumus dengan menjaga isi teks di dalam tanda kutip ganda (mis. " ") tetap utuh.
 * Mengubah pemisah argumen ';' (regional Excel Indonesia) menjadi ',' agar terbaca HyperFormula.
 */
export function normalizeFormulaForEngine(input) {
  if (typeof input !== 'string') return input
  const trimmed = input.trim()
  if (!trimmed.startsWith('=')) return input

  let out = ''
  let inQuotes = false
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]
    if (ch === '"') {
      inQuotes = !inQuotes
      out += ch
    } else if (!inQuotes && ch === ';') {
      out += ','
    } else {
      out += ch
    }
  }
  return out
}

export function normalizeFormulaForCompare(input) {
  if (typeof input !== 'string') return ''
  const eng = normalizeFormulaForEngine(input)
  let out = ''
  let inQuotes = false
  for (let i = 0; i < eng.length; i++) {
    const ch = eng[i]
    if (ch === '"') {
      inQuotes = !inQuotes
      out += ch
    } else if (inQuotes) {
      out += ch
    } else if (ch === ' ' || ch === '$') {
      continue
    } else {
      out += ch.toUpperCase()
    }
  }
  return out
}

export function isFormulaError(val) {
  return val !== null && typeof val === 'object' && 'type' in val && 'value' in val
}

export function formatCellDisplay(val) {
  if (val === null || val === undefined) return ''
  if (isFormulaError(val)) return String(val.value || '#ERROR!')
  if (typeof val === 'number') {
    return Number.isInteger(val) ? String(val) : Number(val.toFixed(4)).toString()
  }
  return String(val)
}

export function valuesMatch(actual, expected) {
  if (expected === undefined || expected === null || expected === '') return true
  if (isFormulaError(actual)) return false

  const numActual = Number(actual)
  const numExpected = Number(expected)
  if (!Number.isNaN(numActual) && !Number.isNaN(numExpected) && actual !== '') {
    return Math.abs(numActual - numExpected) < 1e-6
  }
  return String(actual).trim().toLowerCase() === String(expected).trim().toLowerCase()
}

export function createSpreadsheetEngine(dataset2D = [[]]) {
  const safeRows = (Array.isArray(dataset2D) && dataset2D.length ? dataset2D : [['']]).map((row) =>
    (Array.isArray(row) ? row : []).map((cell) => normalizeFormulaForEngine(cell))
  )

  const hf = HyperFormula.buildFromArray(safeRows, {
    licenseKey: 'gpl-v3'
  })

  return {
    instance: hf,
    getSheetValues(rowCount, colCount) {
      const grid = []
      for (let r = 0; r < rowCount; r++) {
        const line = []
        for (let c = 0; c < colCount; c++) {
          line.push(hf.getCellValue({ sheet: 0, row: r, col: c }))
        }
        grid.push(line)
      }
      return grid
    },
    getRawInput(cellRef) {
      const coord = cellRefToCoord(cellRef)
      if (!coord) return ''
      const formula = hf.getCellFormula({ sheet: 0, row: coord.row, col: coord.col })
      if (formula) return formula
      const val = hf.getCellValue({ sheet: 0, row: coord.row, col: coord.col })
      return val === null || val === undefined ? '' : formatCellDisplay(val)
    },
    getEvaluatedValue(cellRef) {
      const coord = cellRefToCoord(cellRef)
      if (!coord) return ''
      return hf.getCellValue({ sheet: 0, row: coord.row, col: coord.col })
    },
    setCellValue(cellRef, rawInput) {
      const coord = cellRefToCoord(cellRef)
      if (!coord) return
      const prepared =
        typeof rawInput === 'string' && rawInput.trim().startsWith('=')
          ? normalizeFormulaForEngine(rawInput)
          : rawInput === ''
            ? null
            : !Number.isNaN(Number(rawInput)) && rawInput.trim() !== ''
              ? Number(rawInput)
              : rawInput
      hf.setCellContents({ sheet: 0, row: coord.row, col: coord.col }, [[prepared]])
    },
    destroy() {
      hf.destroy()
    }
  }
}

/**
 * Auto-grader khusus rumus:
 * answerRules format:
 * {
 *   "D2": {
 *     expectedFormula: "=TRIM(B2)",
 *     acceptedPatterns: ["=TRIM(B2)"],
 *     expectedValue: "Siti Aminah",
 *     points: 50
 *   }
 * }
 */
export function gradeSpreadsheetAnswers(engine, answerRules = {}) {
  const entries = Object.entries(answerRules || {})
  if (!entries.length) {
    return { score: 0, earnedPoints: 0, totalPoints: 0, perCell: {} }
  }

  let totalPoints = 0
  let earnedPoints = 0
  const perCell = {}

  for (const [cellRef, rule] of entries) {
    const pts = Number(rule?.points ?? 1)
    totalPoints += pts

    const rawFormula = engine.getRawInput(cellRef)
    const evalValue = engine.getEvaluatedValue(cellRef)
    const hasFormula = typeof rawFormula === 'string' && rawFormula.trim().startsWith('=')

    const acceptedList = Array.isArray(rule?.acceptedPatterns) && rule.acceptedPatterns.length
      ? rule.acceptedPatterns
      : rule?.expectedFormula
        ? [rule.expectedFormula]
        : []

    const normUser = hasFormula ? normalizeFormulaForCompare(rawFormula) : ''
    const formulaMatches = hasFormula
      ? acceptedList.length === 0 ||
        acceptedList.some((pat) => normalizeFormulaForCompare(pat) === normUser)
      : false

    const valueMatches = valuesMatch(evalValue, rule?.expectedValue)

    // Wajib menggunakan rumus dinamis — input angka/teks manual (hardcode) selalu salah
    const isCorrect = hasFormula && formulaMatches && valueMatches
    if (isCorrect) earnedPoints += pts

    perCell[cellRef] = {
      correct: isCorrect,
      hasFormula,
      isHardcoded: !hasFormula && rawFormula !== '',
      submittedInput: rawFormula,
      evaluatedValue: formatCellDisplay(evalValue),
      pointsEarned: isCorrect ? pts : 0,
      pointsPossible: pts
    }
  }

  const score = totalPoints > 0 ? Number(((earnedPoints / totalPoints) * 100).toFixed(2)) : 0
  return { score, earnedPoints, totalPoints, perCell }
}
