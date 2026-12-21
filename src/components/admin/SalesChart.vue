<script setup>
import { computed } from 'vue'
import { Bar } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js'

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend)

const props = defineProps({
  courses: { type: Array, default: () => [] },
  modules: { type: Array, default: () => [] },
  accessCodes: { type: Array, default: () => [] },
  enrollments: { type: Array, default: () => [] }
})

function shortTitle(text) {
  const s = String(text || 'Kelas')
  return s.length > 18 ? `${s.slice(0, 18)}…` : s
}

const labels = computed(() => props.courses.map((c) => shortTitle(c.title)))

const codeChartData = computed(() => ({
  labels: labels.value,
  datasets: [
    {
      label: 'Kode Terpakai',
      data: props.courses.map(
        (c) => props.accessCodes.filter((k) => k.course_id === c.id && k.is_used).length
      ),
      backgroundColor: '#059669',
      borderRadius: 6,
      maxBarThickness: 48
    },
    {
      label: 'Stok Kode Tersedia',
      data: props.courses.map(
        (c) => props.accessCodes.filter((k) => k.course_id === c.id && !k.is_used).length
      ),
      backgroundColor: '#cbd5e1',
      borderRadius: 6,
      maxBarThickness: 48
    }
  ]
}))

const enrollmentChartData = computed(() => ({
  labels: labels.value,
  datasets: [
    {
      label: 'Pembeli Aktif',
      data: props.courses.map(
        (c) => props.enrollments.filter((e) => e.course_id === c.id).length
      ),
      backgroundColor: '#0f172a',
      borderRadius: 6,
      maxBarThickness: 40
    },
    {
      label: 'Jumlah Modul',
      data: props.courses.map(
        (c) => props.modules.filter((m) => m.course_id === c.id).length
      ),
      backgroundColor: '#4f46e5',
      borderRadius: 6,
      maxBarThickness: 40
    }
  ]
}))

const barOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
  },
  scales: {
    y: { beginAtZero: true, ticks: { precision: 0, font: { size: 11 } } },
    x: { ticks: { font: { size: 11 } } }
  }
}
</script>

<template>
  <div v-if="!courses.length" class="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-400">
    Grafik penjualan dan kode akses akan tampil otomatis setelah minimal 1 kelas ditambahkan.
  </div>

  <div v-else class="grid lg:grid-cols-2 gap-5">
    <div class="bg-white border border-slate-200 rounded-2xl p-5">
      <h2 class="text-sm font-semibold text-slate-900 mb-1">Status Kode Akses per Kelas</h2>
      <p class="text-xs text-slate-500 mb-4">Pantauan kode yang sudah ditukar pembeli dibanding sisa stok siap jual.</p>
      <div class="h-64">
        <Bar :data="codeChartData" :options="barOptions" />
      </div>
    </div>

    <div class="bg-white border border-slate-200 rounded-2xl p-5">
      <h2 class="text-sm font-semibold text-slate-900 mb-1">Pembeli Aktif & Modul per Kelas</h2>
      <p class="text-xs text-slate-500 mb-4">Perbandingan jumlah peserta aktif dengan ketersediaan modul di tiap kelas.</p>
      <div class="h-64">
        <Bar :data="enrollmentChartData" :options="barOptions" />
      </div>
    </div>
  </div>
</template>
