import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function toNullableNumber(val) {
  if (val === '' || val === null || val === undefined) return null
  const num = Number(val)
  return Number.isNaN(num) ? null : num
}

function buildRandomCode(prefix = 'AB') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // tanpa 0/O/1/I agar mudah dibaca pembeli
  const cleanPrefix =
    String(prefix || 'AB')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6) || 'AB'

  const seg = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')

  return `${cleanPrefix}-${seg()}-${seg()}`
}

function buildStoragePath(file, folder = 'images') {
  const cleanFolder = String(folder || 'images').replace(/^\/+|\/+$/g, '')
  const ext = file.name?.includes('.') ? file.name.split('.').pop().toLowerCase() : 'bin'
  const base =
    (file.name || 'media')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'file'
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  return `${cleanFolder}/${uid}-${base}.${ext}`
}

export const useAdminStore = defineStore('admin', () => {
  const user = ref(null)
  const profile = ref(null)

  const courses = ref([])
  const modules = ref([])
  const hotspots = ref([])
  const accessCodes = ref([])
  const enrollments = ref([])

  const loading = ref(false)
  const error = ref('')
  const initialized = ref(false)

  let activeCheckPromise = null

  const isAuthenticated = computed(() =>
    Boolean(user.value && profile.value?.role === 'admin')
  )

  const publishedCoursesCount = computed(
    () => courses.value.filter((c) => c.is_published).length
  )

  const usedCodesCount = computed(
    () => accessCodes.value.filter((c) => c.is_used).length
  )

  const availableCodesCount = computed(
    () => accessCodes.value.filter((c) => !c.is_used).length
  )

  const totalRevenueEstimate = computed(() => {
    const priceMap = new Map(courses.value.map((c) => [c.id, Number(c.price || 0)]))
    return enrollments.value.reduce((sum, e) => sum + (priceMap.get(e.course_id) || 0), 0)
  })

  function modulesByCourse(courseId) {
    return modules.value
      .filter((m) => m.course_id === courseId)
      .sort((a, b) => Number(a.order_index || 0) - Number(b.order_index || 0))
  }

  function hotspotsByModule(moduleId) {
    return hotspots.value
      .filter((h) => h.module_id === moduleId)
      .sort((a, b) => Number(a.order_index || 0) - Number(b.order_index || 0))
  }

  async function verifyAdmin(session) {
    if (!session?.user) {
      throw new Error('Sesi Google tidak ditemukan.')
    }

    const { data, error: pErr } = await supabase
      .from('profiles')
      .select('id, full_name, email, role')
      .eq('id', session.user.id)
      .maybeSingle()

    if (pErr) throw pErr

    if (!data || data.role !== 'admin') {
      await supabase.auth.signOut()
      user.value = null
      profile.value = null
      throw new Error('Akun Google ini belum terdaftar sebagai admin di public.profiles.')
    }

    user.value = session.user
    profile.value = data
    return data
  }

  async function fetchAll() {
    if (!isSupabaseConfigured) {
      error.value = 'Konfigurasi Supabase di .env.local belum lengkap.'
      return
    }

    loading.value = true
    error.value = ''
    try {
      const [courseRes, modRes, hotRes, codeRes, enrRes] = await Promise.all([
        supabase.from('courses').select('*').order('created_at', { ascending: false }),
        supabase.from('modules').select('*').order('order_index', { ascending: true }),
        supabase.from('hotspots').select('*').order('order_index', { ascending: true }),
        supabase
          .from('access_codes')
          .select('*')
          .order('is_used', { ascending: true })
          .order('code', { ascending: true }),
        supabase.from('user_enrollments').select('*').order('activated_at', { ascending: false })
      ])

      const firstErr =
        courseRes.error || modRes.error || hotRes.error || codeRes.error || enrRes.error
      if (firstErr) throw firstErr

      courses.value = courseRes.data || []
      modules.value = modRes.data || []
      hotspots.value = hotRes.data || []
      accessCodes.value = codeRes.data || []
      enrollments.value = enrRes.data || []

      initialized.value = true
    } catch (err) {
      error.value = err.message || 'Gagal memuat data dashboard admin.'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function loginWithGoogle() {
    if (!isSupabaseConfigured) {
      throw new Error('File .env.local belum dikonfigurasi dengan URL dan Key Supabase.')
    }

    loading.value = true
    error.value = ''
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/admin/login`,
          queryParams: {
            prompt: 'select_account'
          }
        }
      })
      if (oauthErr) throw oauthErr
    } catch (err) {
      loading.value = false
      error.value = err.message || 'Gagal membuka login Google.'
      throw err
    }
  }

  async function completeOAuthLogin(session) {
    if (!session?.user) return false
    loading.value = true
    error.value = ''
    try {
      await verifyAdmin(session)
      await fetchAll()
      return true
    } catch (err) {
      error.value = err.message || 'Gagal memverifikasi akun admin.'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function checkSession() {
    if (!isSupabaseConfigured) return false
    if (activeCheckPromise) return activeCheckPromise

    activeCheckPromise = (async () => {
      try {
        const { data, error: sErr } = await supabase.auth.getSession()
        if (sErr || !data?.session?.user) {
          user.value = null
          profile.value = null
          return false
        }

        await verifyAdmin(data.session)
        if (!initialized.value) {
          await fetchAll()
        }
        return true
      } catch (err) {
        error.value = err.message || 'Gagal memverifikasi sesi admin.'
        user.value = null
        profile.value = null
        return false
      } finally {
        activeCheckPromise = null
      }
    })()

    return activeCheckPromise
  }

  async function logout() {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut()
    }
    user.value = null
    profile.value = null
    courses.value = []
    modules.value = []
    hotspots.value = []
    accessCodes.value = []
    enrollments.value = []
    error.value = ''
    initialized.value = false
  }

  // --- CRUD Kelas ---
  async function saveCourse(payload) {
    const { id, ...raw } = payload
    const fields = {
      title: String(raw.title || '').trim(),
      slug: slugify(raw.slug || raw.title),
      description: String(raw.description || '').trim(),
      price: Math.max(0, Number(raw.price || 0)),
      is_published: Boolean(raw.is_published)
    }

    if (!fields.title) throw new Error('Judul kelas wajib diisi.')
    if (!fields.slug) throw new Error('Slug kelas wajib diisi.')

    if (id) {
      const { data, error: dbErr } = await supabase
        .from('courses')
        .update(fields)
        .eq('id', id)
        .select()
        .single()
      if (dbErr) throw dbErr

      const idx = courses.value.findIndex((c) => c.id === id)
      if (idx !== -1) courses.value[idx] = data
      else courses.value.unshift(data)
      return data
    }

    const { data, error: dbErr } = await supabase
      .from('courses')
      .insert(fields)
      .select()
      .single()
    if (dbErr) throw dbErr

    courses.value.unshift(data)
    return data
  }

  async function deleteCourse(id) {
    const { error: dbErr } = await supabase.from('courses').delete().eq('id', id)
    if (dbErr) throw dbErr

    const removedModuleIds = new Set(
      modules.value.filter((m) => m.course_id === id).map((m) => m.id)
    )
    courses.value = courses.value.filter((c) => c.id !== id)
    modules.value = modules.value.filter((m) => m.course_id !== id)
    hotspots.value = hotspots.value.filter((h) => !removedModuleIds.has(h.module_id))
    accessCodes.value = accessCodes.value.filter((c) => c.course_id !== id)
    enrollments.value = enrollments.value.filter((e) => e.course_id !== id)
  }

  // --- CRUD Modul Microlearning ---
  async function saveModule(payload) {
    const { id, ...raw } = payload
    let parsedDataset = raw.dataset_json ?? null
    if (typeof parsedDataset === 'string') {
      const trimmed = parsedDataset.trim()
      parsedDataset = trimmed ? JSON.parse(trimmed) : null
    }

    const fields = {
      course_id: raw.course_id,
      title: String(raw.title || '').trim(),
      order_index: Math.max(1, Number(raw.order_index || 1)),
      is_free_preview: Boolean(raw.is_free_preview),
      dataset_json: parsedDataset
    }

    if (!fields.course_id) throw new Error('Pilih kelas terlebih dahulu.')
    if (!fields.title) throw new Error('Judul modul wajib diisi.')

    if (id) {
      const { data, error: dbErr } = await supabase
        .from('modules')
        .update(fields)
        .eq('id', id)
        .select()
        .single()
      if (dbErr) throw dbErr

      const idx = modules.value.findIndex((m) => m.id === id)
      if (idx !== -1) modules.value[idx] = data
      else modules.value.push(data)
      return data
    }

    const { data, error: dbErr } = await supabase
      .from('modules')
      .insert(fields)
      .select()
      .single()
    if (dbErr) throw dbErr

    modules.value.push(data)
    return data
  }

  async function deleteModule(id) {
    const { error: dbErr } = await supabase.from('modules').delete().eq('id', id)
    if (dbErr) throw dbErr

    modules.value = modules.value.filter((m) => m.id !== id)
    hotspots.value = hotspots.value.filter((h) => h.module_id !== id)
  }

  // --- CRUD Titik Koordinat (Hotspot) ---
  async function saveHotspot(payload) {
    const { id, ...raw } = payload
    const fields = {
      module_id: raw.module_id,
      label: String(raw.label || '').trim(),
      target_cell: raw.target_cell ? String(raw.target_cell).trim().toUpperCase() : null,
      pos_x: toNullableNumber(raw.pos_x),
      pos_y: toNullableNumber(raw.pos_y),
      video_url: raw.video_url ? String(raw.video_url).trim() : null,
      formula_example: raw.formula_example ? String(raw.formula_example).trim() : null,
      manual_note: raw.manual_note ? String(raw.manual_note).trim() : null,
      auto_note: raw.auto_note ? String(raw.auto_note).trim() : null,
      order_index: Math.max(1, Number(raw.order_index || 1))
    }

    if (!fields.module_id) throw new Error('Pilih modul terlebih dahulu.')
    if (!fields.label) throw new Error('Label hotspot wajib diisi.')

    if (id) {
      const { data, error: dbErr } = await supabase
        .from('hotspots')
        .update(fields)
        .eq('id', id)
        .select()
        .single()
      if (dbErr) throw dbErr

      const idx = hotspots.value.findIndex((h) => h.id === id)
      if (idx !== -1) hotspots.value[idx] = data
      else hotspots.value.push(data)
      return data
    }

    const { data, error: dbErr } = await supabase
      .from('hotspots')
      .insert(fields)
      .select()
      .single()
    if (dbErr) throw dbErr

    hotspots.value.push(data)
    return data
  }

  async function deleteHotspot(id) {
    const { error: dbErr } = await supabase.from('hotspots').delete().eq('id', id)
    if (dbErr) throw dbErr

    hotspots.value = hotspots.value.filter((h) => h.id !== id)
  }

  // --- Kode Akses Pembeli ---
  async function generateAccessCodes({ courseId, quantity = 1, prefix = 'AB' }) {
    if (!courseId) throw new Error('Pilih kelas untuk kode akses.')
    const count = Math.max(1, Math.min(100, Number(quantity || 1)))

    const existing = new Set(accessCodes.value.map((c) => c.code))
    const rows = []
    while (rows.length < count) {
      const code = buildRandomCode(prefix)
      if (!existing.has(code)) {
        existing.add(code)
        rows.push({
          code,
          course_id: courseId,
          is_used: false
        })
      }
    }

    const { data, error: dbErr } = await supabase
      .from('access_codes')
      .insert(rows)
      .select()
    if (dbErr) throw dbErr

    accessCodes.value = [...(data || []), ...accessCodes.value]
    return data || []
  }

  async function deleteAccessCode(id) {
    const target = accessCodes.value.find((c) => c.id === id)
    if (target?.is_used) {
      throw new Error('Kode akses yang sudah dipakai pembeli tidak bisa dihapus.')
    }

    const { error: dbErr } = await supabase.from('access_codes').delete().eq('id', id)
    if (dbErr) throw dbErr

    accessCodes.value = accessCodes.value.filter((c) => c.id !== id)
  }

  async function revokeEnrollment(id) {
    const { error: dbErr } = await supabase.from('user_enrollments').delete().eq('id', id)
    if (dbErr) throw dbErr

    enrollments.value = enrollments.value.filter((e) => e.id !== id)
  }

  // --- Upload Media (Gambar Layar / Video Pendek PiP) ---
  async function uploadMedia(file, folder = 'images') {
    const path = buildStoragePath(file, folder)
    const { error: uploadErr } = await supabase.storage
      .from('learning-media')
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || undefined
      })

    if (uploadErr) throw uploadErr

    const { data } = supabase.storage
      .from('learning-media')
      .getPublicUrl(path)

    return { path, publicUrl: data.publicUrl }
  }

  return {
    user,
    profile,
    courses,
    modules,
    hotspots,
    accessCodes,
    enrollments,
    loading,
    error,
    initialized,
    isAuthenticated,
    publishedCoursesCount,
    usedCodesCount,
    availableCodesCount,
    totalRevenueEstimate,
    modulesByCourse,
    hotspotsByModule,
    fetchAll,
    loginWithGoogle,
    completeOAuthLogin,
    checkSession,
    logout,
    saveCourse,
    deleteCourse,
    saveModule,
    deleteModule,
    saveHotspot,
    deleteHotspot,
    generateAccessCodes,
    deleteAccessCode,
    revokeEnrollment,
    uploadMedia
  }
})
