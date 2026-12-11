import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { registerServiceWorker } from './platform/serviceWorker'
import { startUpdateChecks } from './platform/updateCheck'
import { initAnalytics } from './platform/analytics'
import './assets/css/fonts.css'
import './assets/css/main.css'

createApp(App).use(createPinia()).mount('#app')

registerServiceWorker()
startUpdateChecks()
initAnalytics()
