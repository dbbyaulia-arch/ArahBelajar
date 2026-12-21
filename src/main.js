import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './assets/main.css'

const app = createApp(App)

// Pinia wajib didaftarkan sebelum router agar guard akses kelas & role admin bisa membaca store
app.use(createPinia())
app.use(router)
app.mount('#app')
