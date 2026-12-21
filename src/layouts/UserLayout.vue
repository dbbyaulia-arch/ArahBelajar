<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { RouterView, RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { Laptop, Menu, X, LogIn, LogOut, ShieldCheck } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const isDesktop = ref(true)
const mobileMenuOpen = ref(false)
const hideDesktopTip = ref(false)

const isLoggedIn = computed(() => Boolean(auth.isLoggedIn || auth.user))

const navLinks = [
  { to: '/', label: 'Beranda', match: (r) => r.name === 'landing' },
  { to: '/katalog', label: 'Katalog Kelas', match: (r) => r.path.startsWith('/katalog') },
  { to: '/aktivasi', label: 'Aktivasi Kode', match: (r) => r.path.startsWith('/aktivasi') }
]

const showLearnTip = computed(
  () => route.name === 'learn' && !isDesktop.value && !hideDesktopTip.value
)

function checkViewport() {
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches
  isDesktop.value = window.innerWidth >= 900 && !(coarsePointer && window.innerWidth < 1024)
}

async function handleLogout() {
  await auth.logout()
  mobileMenuOpen.value = false
  router.push({ name: 'landing' })
}

onMounted(() => {
  checkViewport()
  window.addEventListener('resize', checkViewport)
  if (!auth.initialized && typeof auth.init === 'function') {
    auth.init()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', checkViewport)
})
</script>

<template>
  <div class="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
    <!-- Navbar Komersial -->
    <header class="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <RouterLink to="/" class="flex items-center gap-3 shrink-0" @click="mobileMenuOpen = false">
          <div class="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center text-sm font-bold">
            ab
          </div>
          <div>
            <p class="text-sm font-semibold text-slate-900 leading-tight">ArahBelajar</p>
            <p class="text-[11px] text-slate-500 leading-tight">Kelas Olah Data Interaktif</p>
          </div>
        </RouterLink>

        <!-- Navigasi Desktop -->
        <nav class="hidden md:flex items-center gap-1">
          <RouterLink
            v-for="item in navLinks"
            :key="item.to"
            :to="item.to"
            class="px-3 py-2 rounded-lg text-xs font-medium transition-colors"
            :class="
              item.match(route)
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            "
          >
            {{ item.label }}
          </RouterLink>
        </nav>

        <!-- Akun Desktop -->
        <div class="hidden md:flex items-center gap-3">
          <template v-if="isLoggedIn">
            <span class="max-w-[180px] truncate px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
              {{ auth.user?.email }}
            </span>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
              @click="handleLogout"
            >
              <LogOut class="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </template>
          <RouterLink
            v-else
            to="/masuk"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors"
          >
            <LogIn class="w-3.5 h-3.5" />
            <span>Masuk</span>
          </RouterLink>
        </div>

        <!-- Toggle Menu Mobile -->
        <button
          type="button"
          class="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
          aria-label="Toggle menu navigasi"
          @click="mobileMenuOpen = !mobileMenuOpen"
        >
          <X v-if="mobileMenuOpen" class="w-4 h-4" />
          <Menu v-else class="w-4 h-4" />
        </button>
      </div>

      <!-- Dropdown Navigasi Mobile -->
      <div v-if="mobileMenuOpen" class="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
        <RouterLink
          v-for="item in navLinks"
          :key="item.to"
          :to="item.to"
          class="block px-3 py-2 rounded-lg text-sm font-medium"
          :class="
            item.match(route)
              ? 'bg-slate-900 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          "
          @click="mobileMenuOpen = false"
        >
          {{ item.label }}
        </RouterLink>

        <div class="pt-2 mt-2 border-t border-slate-100">
          <template v-if="isLoggedIn">
            <p class="px-3 pb-2 text-xs text-slate-500 truncate">{{ auth.user?.email }}</p>
            <button
              type="button"
              class="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
              @click="handleLogout"
            >
              <LogOut class="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </template>
          <RouterLink
            v-else
            to="/masuk"
            class="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
            @click="mobileMenuOpen = false"
          >
            <LogIn class="w-3.5 h-3.5" />
            <span>Masuk</span>
          </RouterLink>
        </div>
      </div>
    </header>

    <!-- Anjuran Layar Laptop Khusus Ruang Belajar -->
    <div
      v-if="showLearnTip"
      class="bg-amber-50 border-b border-amber-200 px-4 py-2.5"
    >
      <div class="max-w-6xl mx-auto flex items-center justify-between gap-3 text-xs text-amber-900">
        <div class="flex items-center gap-2">
          <Laptop class="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            Untuk pengalaman simulasi tabel & video mengambang terbaik, gunakan laptop atau perbesar jendela browser (minimal 900 px).
          </span>
        </div>
        <button
          type="button"
          class="shrink-0 text-amber-700 hover:text-amber-900 font-medium"
          @click="hideDesktopTip = true"
        >
          Tutup
        </button>
      </div>
    </div>

    <!-- Konten Utama -->
    <main class="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <RouterView />
    </main>

    <!-- Footer Komersial -->
    <footer class="border-t border-slate-200 bg-white py-5">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div class="flex items-center gap-1.5">
          <ShieldCheck class="w-4 h-4 text-slate-400 shrink-0" />
          <span>ArahBelajar — Panduan olah data <em>microlearning</em> berbasis koordinat visual.</span>
        </div>
        <span>© {{ new Date().getFullYear() }} ArahBelajar · Sekali bayar, akses selamanya</span>
      </div>
    </footer>
  </div>
</template>
