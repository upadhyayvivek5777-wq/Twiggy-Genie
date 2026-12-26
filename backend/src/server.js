'use strict';
const app=require('./app');
const C=require('./commerce');
const PORT=process.env.PORT||3000;
const HOST=process.env.HOST||(process.env.NODE_ENV==='production'?undefined:'127.0.0.1');
(async()=>{
  const info=await C.initPersistence(); // MONGODB_URI ho to MongoDB, warna file mode
  const server=app.listen(PORT,HOST,()=>{
    console.log(`✅ Twiggy Genie NEW backend is running`);
    console.log(`   Version: 2026-12-26.22 | http://127.0.0.1:${PORT} | IST ${new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}`);
    if(info.mongoConnected)console.log(`   Data: ✅ MongoDB connected — data MongoDB me save hoga`);
    else console.log(`   Data: 📁 File data mode (backend/data) — MongoDB ke liye backend/.env me MONGODB_URI dalo`);
  });
  server.on('error',e=>{
    if(e.code==='EADDRINUSE')console.error(`\nGalti: Port ${PORT} par pehle se kuch chal raha hai. Purani Twiggy wali kaali window band karke START-Twiggy.bat phir chalao.\n`);
    else console.error('Galti: Backend start nahi hua:',e.message);
    process.exit(1);
  });
  for(const sig of['SIGTERM','SIGINT'])process.on(sig,async()=>{
    server.close();await C.closePersistence().catch(()=>{});process.exit(0)});
})();
