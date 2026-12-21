import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAdminStore } from '@/stores/admin'

import UserLayout from '@/layouts/UserLayout.vue'
import AdminLayout from '@/layouts/AdminLayout.vue'

// Sisi Pengguna (Komersial)
import LandingView from '@/views/LandingView.vue'
import CatalogView from '@/views/CatalogView.vue'
import LearnView from '@/views/LearnView.vue'
import RedeemView from '@/views/RedeemView.vue'
import LoginView from '@/views/LoginView.vue'

// Sisi Admin (Manajemen Produk & Konten)
import AdminLogin from '@/views/admin/AdminLogin.vue'
import DashboardView from '@/views/admin/DashboardView.vue'
import CoursesView from '@/views/admin/CoursesView.vue'
import HotspotsView from '@/views/admin/HotspotsView.vue'
import AccessCodesView from '@/views/admin/AccessCodesView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: UserLayout,
      children: [
        { path: '', name: 'landing', component: LandingView },
        { path: 'katalog', name: 'catalog', component: CatalogView },
        { path: 'masuk', name: 'login', component: LoginView },
        {
          path: 'aktivasi',
          name: 'redeem',
          component: RedeemView,
          meta: { requiresAuth: true }
        },
        {
          path: 'belajar/:courseSlug/:moduleId?',
          name: 'learn',
          component: LearnView
          // Tidak dikunci requiresAuth agar modul `is_free_preview` bisa langsung dicoba calon pembeli
        }
      ]
    },
    {
      path: '/admin/login',
      name: 'admin-login',
      component: AdminLogin
    },
    {
      path: '/admin',
      component: AdminLayout,
      meta: { requiresAdmin: true },
      children: [
        { path: '', redirect: '/admin/dashboard' },
        { path: 'dashboard', name: 'admin-dashboard', component: DashboardView },
        { path: 'courses', name: 'admin-courses', component: CoursesView },
        { path: 'hotspots', name: 'admin-hotspots', component: HotspotsView },
        { path: 'access-codes', name: 'admin-access-codes', component: AccessCodesView }
      ]
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/'
    }
  ]
})

router.beforeEach(async (to) => {
  // Proteksi area Admin
  if (to.matched.some((rec) => rec.meta.requiresAdmin)) {
    const admin = useAdminStore()
    if (!admin.isAuthenticated) {
      const ok = await admin.checkSession()
      if (!ok) return { name: 'admin-login' }
    }
    return true
  }

  // Proteksi halaman yang wajib login (misal: aktivasi kode akses)
  if (to.matched.some((rec) => rec.meta.requiresAuth)) {
    const auth = useAuthStore()
    if (!auth.initialized) {
      await auth.init()
    }
    if (!auth.user) {
      return { name: 'login', query: { redirect: to.fullPath } }
    }
  }

  return true
})

export default router
