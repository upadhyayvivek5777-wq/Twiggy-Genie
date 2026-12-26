import { defineConfig } from 'vite';

// AgroSetu-style alag frontend: `npm run dev` -> http://127.0.0.1:5173
// /api aur /mcp backend (127.0.0.1:3000) par proxy hote hain,
// isliye frontend ke relative fetch('/api/...') bina badle chalte hain.
let proxyWarned=false;
function quietProxyError(proxy){
  proxy.on('error',(err,req,res)=>{
    if(!proxyWarned){proxyWarned=true;
      console.log('\n❌ Backend band hai — START-Twiggy.bat double-click karo ya backend folder me npm run dev chalao.\n');}
    if(res&&res.writeHead&&!res.headersSent){res.writeHead(502,{'Content-Type':'application/json'});
      res.end(JSON.stringify({error:{code:'BACKEND_OFFLINE',message:'Backend band hai. START-Twiggy.bat double-click karo.'}}));}
  });
}
export default defineConfig({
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
    host: true, // 127.0.0.1 aur localhost dono chalein
    strictPort: true,
  },
});
