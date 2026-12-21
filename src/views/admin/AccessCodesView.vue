<script setup>
import { ref, computed, onMounted } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAdminStore } from '@/stores/admin'
import {
  KeyRound,
  Plus,
  Copy,
  Check,
  Trash2,
  Search,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Users
} from 'lucide-vue-next'

const admin = useAdminStore()

const loading = ref(true)
const generating = ref(false)
const errorMsg = ref('')
const successMsg = ref('')

const courses = ref([])
const accessCodes = ref([])
const enrollments = ref([])
const profilesMap = ref({})

const activeTab = ref('codes') // 'codes' | 'enrollments'
const filterCourseId = ref('')
const filterStatus = ref('all') // 'all' | 'available' | 'used'
const searchQuery = ref('')

const copiedId = ref('')
const copiedBulk = ref(false)

const genForm = ref({
  course_id: '',
  quantity: 5,
  prefix: 'AB'
})

const courseMap = computed(() => {
  const map = {}
  for (const c of courses.value) map[c.id] = c
  return map
})

const filteredCodes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return accessCodes.value.filter((row) => {
    if (filterCourseId.value && row.course_id !== filterCourseId.value) return false
    if (filterStatus.value === 'available' && row.is_used) return false
    if (filterStatus.value === 'used' && !row.is_used) return false
    if (q) {
      const courseName = (courseMap.value[row.course_id]?.title || '').toLowerCase()
      const userEmail = (profilesMap.value[row.used_by]?.email || '').toLowerCase()
      if (
        !String(row.code || '').toLowerCase().includes(q) &&
        !courseName.includes(q) &&
        !userEmail.includes(q)
      ) {
        return false
      }
    }
    return true
  })
})

const availableFilteredCount = computed(
  () => filteredCodes.value.filter((r) => !r.is_used).length
)

const totalAvailable = computed(() => accessCodes.value.filter((r) => !r.is_used).length)
const totalUsed = computed(() => accessCodes.value.filter((r) => r.is_used).length)

function notify(type, message) {
  if (type === 'error') {
    errorMsg.value = message
    successMsg.value = ''
  } else {
    successMsg.value = message
    errorMsg.value = ''
  }
}

function syncAdminStore() {
  if (typeof admin.fetchAll === 'function') {
    admin.fetchAll()
  }
}

function formatDate(iso) {
  if (!iso) return '-'
  try {
    return new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function userLabel(userId) {
  if (!userId) return '-'
  const profile = profilesMap.value[userId]
  if (profile?.email) return profile.email
  return `UID: ${String(userId).slice(0, 8)}…`
}

function randomChunk(len = 4) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const buf = new Uint8Array(len)
  window.crypto.getRandomValues(buf)
  let out = ''
  for (let i = 0; i < len; i += 1) {
    out += alphabet[buf[i] % alphabet.length]
  }
  return out
}

function makeCode(prefix) {
  const clean = String(prefix || 'AB')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'AB'
  return `${clean}-${randomChunk(4)}-${randomChunk(4)}`
}

async function fetchData() {
  loading.value = true
  errorMsg.value = ''

  if (!isSupabaseConfigured) {
    notify('error', 'Konfigurasi Supabase di .env.local belum lengkap.')
    loading.value = false
    return
  }

  try {
    const [courseRes, codeRes, enrRes, profRes] = await Promise.all([
      supabase.from('courses').select('id, title, slug, price').order('created_at', { ascending: false }),
      supabase.from('access_codes').select('*').order('created_at', { ascending: false }),
      supabase.from('user_enrollments').select('*').order('activated_at', { ascending: false }),
      supabase.from('profiles').select('id, email, full_name')
    ])

    if (courseRes.error) throw courseRes.error
    if (codeRes.error) throw codeRes.error
    if (enrRes.error) throw enrRes.error

    courses.value = courseRes.data || []
    accessCodes.value = codeRes.data || []
    enrollments.value = enrRes.data || []

    const pMap = {}
    if (!profRes.error && Array.isArray(profRes.data)) {
      for (const p of profRes.data) pMap[p.id] = p
    }
    profilesMap.value = pMap

    if (!genForm.value.course_id && courses.value.length) {
      genForm.value.course_id = courses.value[0].id
    }
  } catch (err) {
    notify('error', err.message || 'Gagal memuat data kode akses.')
  } finally {
    loading.value = false
  }
}

async function handleGenerate() {
  if (!genForm.value.course_id) return notify('error', 'Pilih kelas tujuan terlebih dahulu.')
  const qty = Math.min(100, Math.max(1, Math.round(Number(genForm.value.quantity || 1))))

  generating.value = true
  try {
    const existingSet = new Set(accessCodes.value.map((r) => String(r.code).toUpperCase()))
    const rows = []
    let guard = 0
    while (rows.length < qty && guard < qty * 20) {
      guard += 1
      const code = makeCode(genForm.value.prefix)
      if (!existingSet.has(code)) {
        existingSet.add(code)
        rows.push({
          code,
          course_id: genForm.value.course_id,
          is_used: false
        })
      }
    }

    const { error } = await supabase.from('access_codes').insert(rows)
    if (error) throw error

    notify('success', `${rows.length} kode akses baru berhasil dibuat.`)
    await fetchData()
    syncAdminStore()
  } catch (err) {
    notify('error', err.message || 'Gagal membuat kode akses.')
  } finally {
    generating.value = false
  }
}

async function writeClipboard(text) {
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
}

async function copySingle(row) {
  await writeClipboard(row.code)
  copiedId.value = row.id
  setTimeout(() => {
    if (copiedId.value === row.id) copiedId.value = ''
  }, 1600)
}

async function copyAvailableBulk() {
  const list = filteredCodes.value.filter((r) => !r.is_used).map((r) => r.code)
  if (!list.length) return notify('error', 'Tidak ada kode tersedia pada filter saat ini.')
  await writeClipboard(list.join('\n'))
  copiedBulk.value = true
  notify('success', `${list.length} kode siap jual berhasil disalin ke clipboard.`)
  setTimeout(() => {
    copiedBulk.value = false
  }, 1800)
}

async function deleteCode(row) {
  const msg = row.is_used
    ? `Kode "${row.code}" sudah pernah dipakai. Yakin tetap menghapus catatan kode ini?`
    : `Hapus kode akses "${row.code}"?`
  if (!window.confirm(msg)) return

  try {
    const { error } = await supabase.from('access_codes').delete().eq('id', row.id)
    if (error) throw error
    accessCodes.value = accessCodes.value.filter((r) => r.id !== row.id)
    notify('success', `Kode "${row.code}" berhasil dihapus.`)
    syncAdminStore()
  } catch (err) {
    notify('error', err.message || 'Gagal menghapus kode.')
  }
}

onMounted(() => {
  fetchData()
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Kode Akses Pembeli</h1>
        <p class="text-xs text-slate-500 mt-0.5">
          Buat kode unik sekali pakai untuk pembeli dari QRIS, Shopee, atau Lynk, lalu pantau aktivasi kelas.
        </p>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100"
        :disabled="loading"
        @click="fetchData"
      >
        <RefreshCw class="w-3.5 h-3.5" :class="loading ? 'animate-spin' : ''" />
        <span>Muat Ulang</span>
      </button>
    </div>

    <div
      v-if="errorMsg"
      class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
    >
      <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
      <span>{{ errorMsg }}</span>
    </div>

    <div
      v-if="successMsg"
      class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2"
    >
      <CheckCircle2 class="w-4 h-4 shrink-0 mt-0.5" />
      <span>{{ successMsg }}</span>
    </div>

    <!-- Ringkasan Angka -->
    <div class="grid sm:grid-cols-3 gap-4">
      <div class="bg-white border border-slate-200 rounded-2xl p-4">
        <p class="text-xs text-slate-500">Siap Jual</p>
        <p class="text-2xl font-bold text-emerald-700 tabular-nums mt-1">{{ totalAvailable }}</p>
      </div>
      <div class="bg-white border border-slate-200 rounded-2xl p-4">
        <p class="text-xs text-slate-500">Sudah Terpakai</p>
        <p class="text-2xl font-bold text-slate-900 tabular-nums mt-1">{{ totalUsed }}</p>
      </div>
      <div class="bg-white border border-slate-200 rounded-2xl p-4">
        <p class="text-xs text-slate-500">Total Aktivasi Pembeli</p>
        <p class="text-2xl font-bold text-indigo-700 tabular-nums mt-1">{{ enrollments.length }}</p>
      </div>
    </div>

    <!-- Form Generate Kode -->
    <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2">
        <KeyRound class="w-4 h-4 text-emerald-600" />
        <span>Generate Kode Akses Baru</span>
      </h2>

      <form class="grid sm:grid-cols-12 gap-3 items-end" @submit.prevent="handleGenerate">
        <div class="sm:col-span-5 space-y-1">
          <label for="gen-course" class="text-xs font-medium text-slate-700">Untuk Kelas</label>
          <select
            id="gen-course"
            v-model="genForm.course_id"
            class="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-slate-900"
          >
            <option value="" disabled>-- Belum ada kelas --</option>
            <option v-for="c in courses" :key="c.id" :value="c.id">
              {{ c.title }}
            </option>
          </select>
        </div>

        <div class="sm:col-span-2 space-y-1">
          <label for="gen-prefix" class="text-xs font-medium text-slate-700">Prefix</label>
          <input
            id="gen-prefix"
            v-model="genForm.prefix"
            type="text"
            maxlength="6"
            placeholder="AB"
            class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono uppercase focus:outline-none focus:border-slate-900"
          />
        </div>

        <div class="sm:col-span-2 space-y-1">
          <label for="gen-qty" class="text-xs font-medium text-slate-700">Jumlah</label>
          <input
            id="gen-qty"
            v-model.number="genForm.quantity"
            type="number"
            min="1"
            max="100"
            class="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs tabular-nums focus:outline-none focus:border-slate-900"
          />
        </div>

        <div class="sm:col-span-3">
          <button
            type="submit"
            class="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
            :disabled="generating || !courses.length"
          >
            <Loader2 v-if="generating" class="w-3.5 h-3.5 animate-spin" />
            <Plus v-else class="w-3.5 h-3.5" />
            <span>Buat Kode</span>
          </button>
        </div>
      </form>
    </section>

    <!-- Tab Daftar Kode vs Daftar Pembeli -->
    <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
            :class="activeTab === 'codes' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'"
            @click="activeTab = 'codes'"
          >
            <KeyRound class="w-3.5 h-3.5" />
            <span>Daftar Kode ({{ accessCodes.length }})</span>
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
            :class="activeTab === 'enrollments' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'"
            @click="activeTab = 'enrollments'"
          >
            <Users class="w-3.5 h-3.5" />
            <span>Pembeli Aktif ({{ enrollments.length }})</span>
          </button>
        </div>

        <button
          v-if="activeTab === 'codes' && availableFilteredCount > 0"
          type="button"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          @click="copyAvailableBulk"
        >
          <Check v-if="copiedBulk" class="w-3.5 h-3.5 text-emerald-600" />
          <Copy v-else class="w-3.5 h-3.5" />
          <span>Salin {{ availableFilteredCount }} Kode Siap Jual</span>
        </button>
      </div>

      <div v-if="loading" class="py-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
        <Loader2 class="w-4 h-4 animate-spin" />
        <span>Memuat data...</span>
      </div>

      <!-- Tabel Kode Akses -->
      <template v-else-if="activeTab === 'codes'">
        <div class="grid sm:grid-cols-3 gap-3">
          <div class="relative">
            <Search class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Cari kode, kelas, atau email..."
              class="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-slate-900"
            />
          </div>

          <select
            v-model="filterCourseId"
            class="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-slate-900"
          >
            <option value="">Semua Kelas</option>
            <option v-for="c in courses" :key="c.id" :value="c.id">{{ c.title }}</option>
          </select>

          <select
            v-model="filterStatus"
            class="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-slate-900"
          >
            <option value="all">Semua Status</option>
            <option value="available">Siap Jual</option>
            <option value="used">Sudah Terpakai</option>
          </select>
        </div>

        <p v-if="!filteredCodes.length" class="text-xs text-slate-400 text-center py-8">
          Tidak ada kode akses yang cocok.
        </p>

        <div v-else class="overflow-x-auto border border-slate-200 rounded-xl">
          <table class="min-w-full text-xs text-left">
            <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th class="px-4 py-2.5 font-semibold">Kode</th>
                <th class="px-4 py-2.5 font-semibold">Kelas</th>
                <th class="px-4 py-2.5 font-semibold">Status</th>
                <th class="px-4 py-2.5 font-semibold">Digunakan Oleh</th>
                <th class="px-4 py-2.5 font-semibold">Waktu Aktivasi</th>
                <th class="px-4 py-2.5 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="row in filteredCodes" :key="row.id" class="hover:bg-slate-50">
                <td class="px-4 py-2.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                  {{ row.code }}
                </td>
                <td class="px-4 py-2.5 text-slate-700">
                  {{ courseMap[row.course_id]?.title || '-' }}
                </td>
                <td class="px-4 py-2.5 whitespace-nowrap">
                  <span
                    class="px-2 py-0.5 rounded-full text-[11px] font-medium"
                    :class="
                      row.is_used
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-emerald-50 text-emerald-700'
                    "
                  >
                    {{ row.is_used ? 'Terpakai' : 'Siap Jual' }}
                  </span>
                </td>
                <td class="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                  {{ row.is_used ? userLabel(row.used_by) : '-' }}
                </td>
                <td class="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                  {{ formatDate(row.used_at) }}
                </td>
                <td class="px-4 py-2.5 whitespace-nowrap text-right">
                  <div class="inline-flex items-center gap-1">
                    <button
                      type="button"
                      class="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      title="Salin kode"
                      @click="copySingle(row)"
                    >
                      <Check v-if="copiedId === row.id" class="w-3.5 h-3.5 text-emerald-600" />
                      <Copy v-else class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      class="p-1.5 rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                      title="Hapus kode"
                      @click="deleteCode(row)"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>

      <!-- Tabel Pembeli Aktif -->
      <template v-else>
        <p v-if="!enrollments.length" class="text-xs text-slate-400 text-center py-8">
          Belum ada pembeli yang mengaktifkan kode akses.
        </p>

        <div v-else class="overflow-x-auto border border-slate-200 rounded-xl">
          <table class="min-w-full text-xs text-left">
            <thead class="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th class="px-4 py-2.5 font-semibold">Pembeli</th>
                <th class="px-4 py-2.5 font-semibold">Kelas</th>
                <th class="px-4 py-2.5 font-semibold">Diaktifkan Pada</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="enr in enrollments" :key="enr.id" class="hover:bg-slate-50">
                <td class="px-4 py-2.5 text-slate-900 font-medium whitespace-nowrap">
                  {{ userLabel(enr.user_id) }}
                </td>
                <td class="px-4 py-2.5 text-slate-700">
                  {{ courseMap[enr.course_id]?.title || '-' }}
                </td>
                <td class="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                  {{ formatDate(enr.activated_at) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </section>
  </div>
</template>
