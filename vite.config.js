import{defineConfig}from'vite';import react from'@vitejs/plugin-react';import tailwindcss from'@tailwindcss/vite';export default defineConfig({plugins:[tailwindcss(),react()],
  // /api lokal: Vite TIDAK menjalankan fungsi serverless Vercel (api/*.js),
  // jadi tanpa proxy ini /api/get-avatar menyajikan file .js mentah
  // (terukur: sunting skin bot gagal di localhost). Proxy ke Express
  // server/index.js yang memang melayani handler api/ (port 3000).
  server:{proxy:{'/api':{target:'http://localhost:3000',changeOrigin:true}}},build:{target:'es2020',cssMinify:true,minify:'terser',terserOptions:{compress:{drop_console:true,drop_debugger:true}}}})