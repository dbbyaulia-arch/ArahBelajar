<script setup>
import { onMounted } from 'vue'
import { RouterView, RouterLink, useRoute, useRouter } from 'vue-router'
import { useAdminStore } from '@/stores/admin'
import {
  LayoutDashboard,
  BookOpen,
  Crosshair,
  KeyRound,
  ExternalLink,
  LogOut
} from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const admin = useAdminStore()

const navItems = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/courses', label: 'Kelas & Modul', icon: BookOpen },
  { to: '/admin/hotspots', label: 'Koordinat Interaktif', icon: Crosshair },
  { to: '/admin/access-codes', label: 'Kode Akses', icon: KeyRound }
]

async function handleLogout() {
  await admin.logout()
  router.push({ name: 'admin-login' })
}

onMounted(async () => {
  try {
    if (!admin.initialized) {
      await admin.fetchAll()
    }
  } catch (err) {
    console.error('[AdminLayout] Gagal memuat data:', err)
  }
})
</script>

<template>
  <div class="min-h-screen bg-slate-50 flex">
    <!-- Sidebar -->
    <aside class="w-64 bg-white border-r border-slate-200 flex flex-col shrink-0">
      <div class="h-16 px-5 border-b border-slate-200 flex items-center gap-3">
        <div class="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center text-sm font-bold">
          ab
        </div>
        <div>
          <p class="text-sm font-semibold text-slate-900 leading-tight">Admin ArahBelajar</p>
          <p class="text-[11px] text-slate-500 leading-tight">Platform Kelas Digital</p>
        </div>
      </div>

      <nav class="flex-1 p-3 space-y-1">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors"
          :class="
            route.path.startsWith(item.to)
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          "
        >
          <component :is="item.icon" class="w-4 h-4 shrink-0" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>

      <div class="p-4 border-t border-slate-200 space-y-3">
        <RouterLink
          to="/katalog"
          target="_blank"
          class="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-100 text-xs font-medium text-slate-700 hover:bg-slate-200 transition-colors"
        >
          <ExternalLink class="w-3.5 h-3.5" />
          <span>Lihat Katalog Pembeli</span>
        </RouterLink>

        <div class="text-xs">
          <p class="text-slate-400">Masuk sebagai</p>
          <p class="font-medium text-slate-800 truncate">
            {{ admin.profile?.full_name || 'Admin' }}
          </p>
          <p class="text-[11px] text-slate-500 truncate">
            {{ admin.profile?.email || admin.user?.email || '-' }}
          </p>
        </div>

        <button
          type="button"
          class="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
          @click="handleLogout"
        >
          <LogOut class="w-3.5 h-3.5" />
          <span>Keluar</span>
        </button>
      </div>
    </aside>

    <!-- Main Area -->
    <div class="flex-1 flex flex-col min-w-0">
      <main class="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
        <RouterView />
      </main>
    </div>
  </div>
</template>
