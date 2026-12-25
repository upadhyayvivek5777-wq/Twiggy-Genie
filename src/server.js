'use strict';
const app=require('./app');
const PORT=process.env.PORT||3000;
app.listen(PORT,()=>{console.log(`✅ Twiggy Genie NEW backend chal raha hai`);console.log(`   Version: 2026-12-25.1 | http://localhost:${PORT} | IST ${new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}`)});
