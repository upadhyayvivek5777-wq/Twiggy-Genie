'use strict';
const app=require('./app');
const C=require('./commerce');
const PORT=process.env.PORT||3000;
(async()=>{
  const info=await C.initPersistence(); // MONGODB_URI ho to MongoDB, warna file mode
  const server=app.listen(PORT,()=>{
    console.log(`✅ Twiggy Genie NEW backend is running`);
    console.log(`   Version: 2026-12-26.12 | http://127.0.0.1:${PORT} | IST ${new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}`);
    if(info.mongoConnected)console.log(`   Data: ✅ MongoDB connected — data MongoDB me save hoga`);
    else console.log(`   Data: 📁 File data mode (backend/data) — MongoDB ke liye backend/.env me MONGODB_URI dalo`);
  });
  for(const sig of['SIGTERM','SIGINT'])process.on(sig,async()=>{
    server.close();await C.closePersistence().catch(()=>{});process.exit(0)});
})();
