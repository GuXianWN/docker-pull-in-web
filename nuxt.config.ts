// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  ssr: false,
  devtools: { enabled: false },
  // 拉取/组装镜像会在这两个目录写入大文件，不忽略的话开发服务会被文件监听反复重启
  ignore: ['tmp/**', 'downloads/**'],
  vite: {
    server: { watch: { ignored: ['**/tmp/**', '**/downloads/**'] } }
  },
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
