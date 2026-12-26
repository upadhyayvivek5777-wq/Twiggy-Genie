import { createLogger, defineConfig } from 'vite';

// Frontend akela chal jaye to Vite har /api request par bada proxy
// stack-trace chhapta tha. User ko sirf ek saaf Hindi step chahiye,
// isliye backend-band wali proxy galti logger se roki jati hai;
// baki asli Vite error bilkul nahi chhupte.
const logger = createLogger();
const originalError = logger.error.bind(logger);
logger.error = (msg, options) => {
  const text = String(msg || '');
  if (text.includes('http proxy error') ||
      text.includes('ECONNREFUSED 127.0.0.1:3000') ||
      text.includes('TCPConnectWrap.afterConnect')) return;
  originalError(msg, options);
};

let proxyWarned = false;
function quietProxyError(proxy) {
  proxy.on('proxyRes', () => {
    if (proxyWarned) {
      proxyWarned = false;
      console.log('\n✅ Backend jud gaya hai. Website phir chal rahi hai.\n');
    }
  });
  proxy.on('error', (err, req, res) => {
    if (!proxyWarned) {
      proxyWarned = true;
      console.log('\n❌ Backend band hai — sirf frontend chal raha hai, isliye website nahi chalegi.');
      console.log('   1) Ye frontend wali kaali window band karo.');
      console.log('   2) Twiggy-Genie folder me START-Twiggy.bat double-click karo.');
      console.log('   3) Backend aur Frontend, dono kaali window khuli rakho.');
      console.log('   Manual frontend (npm run dev) mat chalao. Backend chalu hote hi app khud jud jayega.\n');
    }
    if (res && res.writeHead && !res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: {
        code: 'BACKEND_OFFLINE',
        message: 'Backend band hai. Ye frontend wali kaali window band karo, Twiggy-Genie folder me START-Twiggy.bat double-click karo, dono kaali window khuli rakho.',
      } }));
    }
  });
}

export default defineConfig({
  customLogger: logger,
  server: {
    port: 5173,
    host: true, // 127.0.0.1 aur localhost dono chalein
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:3000', configure: quietProxyError },
      '/mcp': { target: 'http://127.0.0.1:3000', configure: quietProxyError },
    },
  },
  preview: {
    port: 5173,
    host: true,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:3000', configure: quietProxyError },
      '/mcp': { target: 'http://127.0.0.1:3000', configure: quietProxyError },
    },
  },
});
