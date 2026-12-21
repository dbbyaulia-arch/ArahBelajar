export const NASA_TLX_DIMENSIONS = [
  {
    key: 'mental',
    label: 'Beban Mental (Mental Demand)',
    prompt: 'Seberapa besar usaha berpikir dan analisis mental yang dibutuhkan selama pengerjaan?',
    lowAnchor: 'Sangat Rendah',
    highAnchor: 'Sangat Tinggi',
    highlight: true
  },
  {
    key: 'physical',
    label: 'Beban Fisik (Physical Demand)',
    prompt: 'Seberapa besar aktivitas fisik (ketegangan mata, bahu, tangan) yang Anda rasakan?',
    lowAnchor: 'Sangat Rendah',
    highAnchor: 'Sangat Tinggi',
    highlight: false
  },
  {
    key: 'temporal',
    label: 'Tekanan Waktu (Temporal Demand)',
    prompt: 'Seberapa terburu-buru Anda merasa dengan ritme pengerjaan tugas ini?',
    lowAnchor: 'Sangat Santai',
    highAnchor: 'Sangat Terburu-buru',
    highlight: false
  },
  {
    key: 'performance',
    label: 'Performa Diri (Performance)',
    prompt: 'Seberapa berhasil Anda menilai ketepatan hasil kerja Anda? (0 = Sangat Berhasil, 100 = Gagal)',
    lowAnchor: 'Sangat Berhasil',
    highAnchor: 'Gagal',
    highlight: false
  },
  {
    key: 'effort',
    label: 'Usaha (Effort)',
    prompt: 'Seberapa keras usaha yang harus Anda keluarkan untuk mencapai hasil tersebut?',
    lowAnchor: 'Sangat Ringan',
    highAnchor: 'Sangat Keras',
    highlight: true
  },
  {
    key: 'frustration',
    label: 'Tingkat Frustrasi (Frustration)',
    prompt: 'Seberapa cemas, bingung, atau tertekan Anda selama mengerjakan tugas ini?',
    lowAnchor: 'Sangat Tenang',
    highAnchor: 'Sangat Frustrasi',
    highlight: true
  }
]

// 15 pasangan perbandingan untuk opsi Weighted NASA-TLX
export const NASA_TLX_PAIRS = NASA_TLX_DIMENSIONS.flatMap((dimA, idx) =>
  NASA_TLX_DIMENSIONS.slice(idx + 1).map((dimB) => ({
    id: `${dimA.key}_${dimB.key}`,
    a: dimA.key,
    b: dimB.key,
    labelA: dimA.label,
    labelB: dimB.label
  }))
)

export function computeNasaTlxScores(ratings = {}, pairwiseChoices = null) {
  const keys = NASA_TLX_DIMENSIONS.map((d) => d.key)
  const missingKeys = keys.filter((k) => ratings[k] === null || ratings[k] === undefined || ratings[k] === '')
  if (missingKeys.length) {
    return { isComplete: false, missingKeys, rawMean: null, weighted: null, weights: null }
  }

  const values = keys.map((k) => Number(ratings[k]))
  const rawMean = Number((values.reduce((acc, v) => acc + v, 0) / values.length).toFixed(2))

  let weighted = null
  let weights = null
  if (pairwiseChoices && Object.keys(pairwiseChoices).length === NASA_TLX_PAIRS.length) {
    weights = Object.fromEntries(keys.map((k) => [k, 0]))
    for (const pair of NASA_TLX_PAIRS) {
      const winner = pairwiseChoices[pair.id]
      if (winner in weights) weights[winner] += 1
    }
    const sumWeighted = keys.reduce((acc, k) => acc + Number(ratings[k]) * weights[k], 0)
    weighted = Number((sumWeighted / 15).toFixed(2))
  }

  return { isComplete: true, missingKeys: [], rawMean, weighted, weights }
}

/**
 * Butir bawaan Skala Kecemasan Pengolahan Data (Likert 1–5).
 * Sesuaikan teks butir ini bila instrumen validasi di proposal PKM-RSH memiliki revisi.
 * reverse: true berarti pernyataan favorable (skor otomatis dibalik: 6 - jawaban).
 */
export const DEFAULT_ANXIETY_ITEMS = [
  { id: 'anx_1', text: 'Saya merasa tegang ketika diminta mengolah tabel data menggunakan rumus di lembar kerja.', reverse: false },
  { id: 'anx_2', text: 'Saya percaya diri dapat memahami alur logika rumus pengolahan data yang baru.', reverse: true },
  { id: 'anx_3', text: 'Saya khawatir melakukan kesalahan saat memasukkan rumus sehingga hasil rekap menjadi keliru.', reverse: false },
  { id: 'anx_4', text: 'Saya merasa tenang ketika menghadapi tugas analisis data untuk kuliah maupun seleksi kerja.', reverse: true },
  { id: 'anx_5', text: 'Saya merasa kewalahan dan ingin menunda tugas ketika melihat instruksi rumus yang panjang.', reverse: false },
  { id: 'anx_6', text: 'Saya merasa mampu memperbaiki sendiri pesan error yang muncul pada rumus di lembar kerja.', reverse: true }
]

export const LIKERT_OPTIONS = [
  { value: 1, label: 'Sangat Tidak Setuju' },
  { value: 2, label: 'Tidak Setuju' },
  { value: 3, label: 'Netral' },
  { value: 4, label: 'Setuju' },
  { value: 5, label: 'Sangat Setuju' }
]

export function computeAnxietyScore(answers = {}, items = DEFAULT_ANXIETY_ITEMS) {
  const missingIds = []
  let total = 0

  for (const item of items) {
    const raw = answers[item.id]
    if (raw === null || raw === undefined || raw === '') {
      missingIds.push(item.id)
      continue
    }
    const num = Number(raw)
    total += item.reverse ? 6 - num : num
  }

  return {
    isComplete: missingIds.length === 0,
    missingIds,
    total: missingIds.length === 0 ? total : null
  }
}
