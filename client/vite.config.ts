import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 開發時 client 跑在 :5173，把 /api 與 /socket.io（WebSocket）轉給 server :3000
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:3000', ws: true, changeOrigin: true },
    },
  },
});
