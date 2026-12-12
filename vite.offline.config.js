import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 離線版樣板：程式與樣式內嵌成單一 HTML（dist/offline/offline.html），
// 老師按「下載 HTML 檔」時再把練習資料放進去。
export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'dist/offline', emptyOutDir: false, rollupOptions: { input: 'offline.html' } },
});
