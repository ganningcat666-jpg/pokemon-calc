import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Capacitor 以 file:// 載入 WebView，必須用相對路徑
  base: './',
  build: { outDir: 'dist', sourcemap: false },
});
