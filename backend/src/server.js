'use strict';
const app=require('./app');
const PORT=process.env.PORT||3000;
app.listen(PORT,()=>{console.log(`✅ Twiggy Genie NEW backend chal raha hai`);console.log(`   Version: 2026-12-25.4 | http://127.0.0.1:${PORT} | IST ${new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}`)});
