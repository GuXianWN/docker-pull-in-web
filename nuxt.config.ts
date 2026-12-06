// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  ssr: false,
  devtools: { enabled: false },
  modules: [
    '@unocss/nuxt',
    '@nuxt/ui'
  ],
  css: ['~/assets/css/main.css'],
  unocss: {
    uno: true,
    icons: false,
    attributify: true,
  },
  colorMode: {
    preference: 'light'
  },
  ui: {
    global: true
  }
})
