import { defineConfig } from 'vite';

// AgroSetu-style alag frontend: `npm run dev` -> http://127.0.0.1:5173
// /api aur /mcp backend (127.0.0.1:3000) par proxy hote hain,
// isliye frontend ke relative fetch('/api/...') bina badle chalte hain.
export default defineConfig({
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: {
      '/api': 'http://127.0.0.1:3000',
      '/mcp': 'http://127.0.0.1:3000',
    },
  },
  preview: {
    port: 5173,
    host: '127.0.0.1',
  },
});
