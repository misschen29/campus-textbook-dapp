import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite 配置：React 插件，默认端口 5173，启动时自动打开浏览器
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
  },
})
