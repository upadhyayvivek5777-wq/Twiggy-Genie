'use strict';
const express=require('express');
const path=require('path');
const fs=require('fs');
const zlib=require('zlib');
const C=require('./commerce');
const {handleMcp}=require('./mcp');
const {handleMessage}=require('./chat');
const {ApiError,istNow}=require('./util');
const {googleClientId}=require('./googleConfig');
const {verifyGoogleIdToken}=require('./googleAuth');
const VERSION='2026-12-26.34';

const app=express();
app.disable('x-powered-by');
app.set('trust proxy',1); // Render jaise proxy ke peeche asli IP/protocol mile
const crypto=require('crypto');
// Industry-level security headers. CSP me Google login script allowed hai,
// baki sab same-site. Inline style/script app ke andar hai isliye unsafe-inline chahiye.
app.use((req,res,next)=>{
  req.id=crypto.randomUUID().slice(0,8);
  const h={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
    'Permissions-Policy':'camera=(), geolocation=(), microphone=(self)',
    'Cross-Origin-Opener-Policy':'same-origin-allow-popups','X-Request-Id':req.id,
    'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com; style-src 'self' 'unsafe-inline' https://accounts.google.com; img-src 'self' data: https://accounts.google.com https://*.googleusercontent.com; font-src 'self' data:; connect-src 'self' https://accounts.google.com https://*.googleapis.com; frame-src https://accounts.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"};
  if(process.env.NODE_ENV==='production'&&(req.secure||req.headers['x-forwarded-proto']==='https'))
    h['Strict-Transport-Security']='max-age=31536000; includeSubDomains';
  res.set(h);next()});
// Halka rate-limit (koi naya package nahi): login/OTP par sakht, baki API par naram.
// Asli user/eval ko rokna maksad nahi, sirf spam/brute-force rokna hai.
function rateLimit(max,windowMs){
  const hits=new Map();
  return (req,res,next)=>{
    const now=Date.now(),key=(req.ip||'unknown')+'|'+req.baseUrl+req.path;
    let arr=(hits.get(key)||[]).filter(t=>now-t<windowMs);
    arr.push(now);hits.set(key,arr);
    if(hits.size>5000)for(const[k,v]of hits)if(!v.length||now-v[v.length-1]>windowMs)hits.delete(k);
    res.set({'RateLimit-Limit':String(max),'RateLimit-Remaining':String(Math.max(0,max-arr.length))});
    if(arr.length>max)return res.status(429).json({error:{code:'RATE_LIMITED',
      message:'Bahut zyada try ho gaya. Ek minute ruk kar phir try karo.',details:{}}});
    next()};
}
app.use('/api/auth',rateLimit(60,15*60*1000));
const apiLimit=rateLimit(1200,15*60*1000);
app.use('/api',(req,res,next)=>['/health','/config'].includes(req.path)?next():apiLimit(req,res,next)); // health check kabhi rate-limit se na ruke
app.use('/mcp',rateLimit(1200,15*60*1000));
// Safe request log: sirf method/path/status/time, body/password/secret kabhi nahi
app.use((req,res,next)=>{const t0=Date.now();res.on('finish',()=>{
  if(process.env.NODE_ENV==='production')
    console.log(`${req.id} ${req.method} ${req.path} ${res.statusCode} ${Date.now()-t0}ms`)});next()});
app.use(express.json({limit:'256kb'}));
app.use('/api',(req,res,next)=>{if(['POST','PUT','PATCH'].includes(req.method)&&req.body!=null&&(typeof req.body!=='object'||Array.isArray(req.body)))
  return res.status(400).json({error:{code:'VALIDATION',message:'Please fill the form and try again.',details:{}}});next()});
// Live fast first load (v2026-12-26.34): bada single-page HTML gzip me bhejo.
// Render edge par bhi gzip hai, lekin direct/local par 191KB -> ~48KB ho jata hai.
const INDEX_FILE=path.join(__dirname,'..','..','frontend','index.html');
let indexCache=null;
function sendIndex(req,res){
  const stat=fs.statSync(INDEX_FILE);
  if(!indexCache||indexCache.mtimeMs!==stat.mtimeMs){
    const raw=fs.readFileSync(INDEX_FILE);
    indexCache={mtimeMs:stat.mtimeMs,raw,gz:zlib.gzipSync(raw,{level:9}),
      etag:'"'+crypto.createHash('sha256').update(raw).digest('hex').slice(0,20)+'"'};
  }
  res.set({'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache',
    ETag:indexCache.etag,Vary:'Accept-Encoding'});
  if(req.headers['if-none-match']===indexCache.etag)return res.status(304).end();
  if(/\bgzip\b/.test(req.headers['accept-encoding']||'')){
    res.set({'Content-Encoding':'gzip','Content-Length':String(indexCache.gz.length)});
    return res.end(req.method==='HEAD'?undefined:indexCache.gz);
  }
  res.set('Content-Length',String(indexCache.raw.length));
  return res.end(req.method==='HEAD'?undefined:indexCache.raw);
}
app.get(['/', '/index.html'],sendIndex);
app.use(express.static(path.join(__dirname,'..','..','frontend'),{
  setHeaders(res,filePath){
    if(/\.(svg|png|jpg|jpeg|webp|ico)$/i.test(filePath))
      res.set('Cache-Control','public, max-age=604800, stale-while-revalidate=86400');
    else if(/\.html$/i.test(filePath)||filePath.endsWith('manifest.webmanifest'))res.set('Cache-Control','no-cache');
    else if(filePath.endsWith('robots.txt'))res.set('Cache-Control','public, max-age=86400');
  }}));

function auth(req,res,next){
  try{const h=req.headers.authorization||'';
    req.user=C.verify(h.startsWith('Bearer ')?h.slice(7):null);next();
  }catch(e){next(e)}
}
const wrap=fn=>(req,res,next)=>{try{res.json(fn(req))}catch(e){next(e)}};

app.get('/api/health',(req,res)=>res.json({ok:true,service:'twiggy-genie',version:VERSION,googleOAuth:googleClientId()?'configured':'not configured',time:istNow(),uptimeSeconds:Math.floor(process.uptime()),environment:process.env.NODE_ENV||'development',...C.stats()}));
app.get('/api/stats',(req,res)=>res.json(C.publicStats()));
app.get('/api/config',(req,res)=>res.json({googleClientId:googleClientId()||null,googleConfigured:!!googleClientId(),version:VERSION}));
app.post('/api/auth/register',wrap(req=>C.register(req.body||{})));
app.post('/api/auth/login',wrap(req=>C.login(req.body||{})));
app.post('/api/auth/otp/request',wrap(req=>C.requestOtp(req.body||{})));
app.post('/api/auth/otp/verify',wrap(req=>C.verifyOtp(req.body||{})));
app.post('/api/auth/google',async(req,res,next)=>{
  try{
    const idToken=(req.body||{}).idToken||(req.body||{}).credential;
    const profile=await verifyGoogleIdToken(idToken,googleClientId());
    res.json(C.googleLogin(profile));
  }catch(e){
    if(e&&e.code&&e.status)return next(e);
    next(new ApiError(401,'GOOGLE_LOGIN_FAILED','Google login verify nahi hua. Phir try karo, ya Demo login dabao.'));
  }
});
app.post('/api/auth/forgot-password',wrap(req=>C.forgotPassword(req.body||{})));
app.post('/api/auth/reset-password',wrap(req=>C.resetPassword(req.body||{})));
app.post('/api/eval/token',wrap(req=>C.evalToken(req.body||{})));
app.get('/api/profile',auth,wrap(req=>C.publicProfile(req.user)));
app.put('/api/profile',auth,wrap(req=>C.updateProfile(req.user,req.body||{})));
app.delete('/api/account',auth,wrap(req=>C.deleteAccount(req.user,req.body||{})));

app.get('/api/restaurants',wrap(req=>({restaurants:C.searchRestaurants({
  query:req.query.query||'',cuisine:req.query.cuisine||'',area:req.query.area||'',city:req.query.city||'',
  vegOnly:req.query.vegOnly==='true',maxDeliveryMins:req.query.maxDeliveryMins,minRating:req.query.minRating,maxPriceForTwoPaise:req.query.maxPriceForTwoPaise,
  limit:req.query.limit})})));
app.get('/api/restaurants/:id/menu',wrap(req=>C.getMenu(req.params.id,
  {vegOnly:req.query.vegOnly==='true',query:req.query.query||'',includeUnavailable:req.query.includeUnavailable==='true'})));

app.get('/api/cart',auth,wrap(req=>C.cartView(req.user)));
app.get('/api/cart/ai-check',auth,wrap(req=>C.aiCartCheck(req.user))); // Genie AI check for Cart + Payment pages
app.post('/api/cart/items',auth,wrap(req=>C.addToCart(req.user,req.body||{})));
app.put('/api/cart/items/:dishId',auth,wrap(req=>C.setQty(req.user,
  {dishId:req.params.dishId,quantity:(req.body||{}).quantity})));
app.delete('/api/cart',auth,wrap(req=>C.clearCart(req.user)));

app.get('/api/recommendations',auth,wrap(req=>C.recommend(req.user,
  {mood:req.query.mood||'none',healthGoal:req.query.healthGoal||null,limit:req.query.limit})));
app.post('/api/meal-plan',auth,wrap(req=>C.mealPlan(req.user,req.body||{})));
app.post('/api/meal-plan/add',auth,wrap(req=>C.mealPlanAdd(req.user,req.body||{})));
app.post('/api/wish-jar',auth,wrap(req=>C.wishJar(req.user,req.body||{}))); // signature: one wish -> three safe choices
app.post('/api/mood-thali',auth,wrap(req=>C.moodThali(req.user,req.body||{}))); // major signature: mood -> 4-compartment thali
app.get('/api/offers',wrap(()=>({offers:C.listOffers()})));
app.post('/api/cart/coupon',auth,wrap(req=>C.applyCoupon(req.user,(req.body||{}).code)));
app.get('/api/addresses',auth,wrap(req=>C.listAddresses(req.user)));
app.post('/api/addresses',auth,wrap(req=>C.addAddress(req.user,req.body||{})));
app.delete('/api/addresses/:id',auth,wrap(req=>C.deleteAddress(req.user,req.params.id)));
app.post('/api/addresses/:id/default',auth,wrap(req=>C.setDefaultAddress(req.user,req.params.id)));
app.post('/api/groups',auth,wrap(req=>C.createGroup(req.user,req.body||{})));
app.get('/api/groups/:code',auth,wrap(req=>C.groupView(C.getGroup(req.params.code))));
app.post('/api/groups/:code/join',auth,wrap(req=>C.joinGroup(req.user,req.params.code)));
app.post('/api/groups/:code/items',auth,wrap(req=>C.groupAdd(req.user,req.params.code,req.body||{})));
app.post('/api/groups/:code/checkout',auth,wrap(req=>C.groupCheckout(req.user,req.params.code)));
app.get('/api/metrics',auth,wrap(()=>C.metricsView()));
app.post('/api/orders/preview',auth,wrap(req=>C.previewOrder(req.user,req.body||{})));
app.post('/api/orders',auth,wrap(req=>C.placeOrder(req.user,req.body||{})));
app.post('/api/payment/demo',auth,wrap(req=>C.payDemo(req.user,req.body||{}))); // DEMO only, no real money
app.get('/api/transactions',auth,wrap(req=>C.listTransactions(req.user))); // saved DEMO transaction history
app.get('/api/admin/overview',auth,wrap(req=>C.adminOverview(req.user)));
app.get('/api/orders',auth,wrap(req=>({orders:C.listOrders(req.user)})));
app.get('/api/preferences',auth,wrap(req=>C.preferences(req.user)));
app.post('/api/reorder',auth,wrap(req=>C.reorder(req.user,(req.body||{}).orderId)));
app.get('/api/orders/:id/track',auth,wrap(req=>C.trackOrder(req.user,req.params.id)));
app.get('/api/orders/:id/status',auth,wrap(req=>C.getOrderStatus(req.user,req.params.id)));
app.post('/api/orders/:id/advance',auth,wrap(req=>C.advanceOrder(req.user,req.params.id)));
app.post('/api/orders/:id/cancel',auth,wrap(req=>C.cancelOrder(req.user,req.params.id)));
app.get('/api/orders/:id',auth,wrap(req=>C.getOrderDetail(req.user,req.params.id)));
app.delete('/api/orders/:id',auth,wrap(req=>C.deleteOrder(req.user,req.params.id)));

// MCP Streamable HTTP endpoint (JSON responses; notifications -> 202)
app.use('/mcp',(req,res,next)=>{res.set({'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Methods':'POST,OPTIONS',
  'Access-Control-Allow-Headers':'Content-Type,Authorization,Mcp-Session-Id,MCP-Protocol-Version',
  'Access-Control-Expose-Headers':'Mcp-Session-Id'});next()});
app.post('/mcp',auth,(req,res)=>{
  if(Array.isArray(req.body)){const outs=req.body.map(b=>handleMcp(req.user,b)).filter(Boolean);
    if(!outs.length)return res.status(202).end();return res.json(outs);}
  const out=handleMcp(req.user,req.body||{});
  if(out===null)return res.status(202).end();
  res.json(out);
});
app.options('/mcp',(req,res)=>res.set({'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization,Mcp-Session-Id,MCP-Protocol-Version'}).status(204).end());
app.get('/mcp',(req,res)=>res.status(405).json({error:{code:'METHOD_NOT_ALLOWED',
  message:'Use POST /mcp with JSON-RPC (initialize, tools/list, tools/call) and a bearer token from POST /api/eval/token'}}));

// Genie chat with SSE streaming: tool trace, cart panel updates, token-by-token text
app.post('/api/chat',auth,(req,res)=>{
  const message=(req.body||{}).message||'';
  let events;
  try{events=handleMessage(req.user,message)}catch(e){
    return res.status(e.status||500).json({error:{code:e.code||'ERROR',message:e.message}})}
  if((req.body||{}).stream===false)return res.json({events});
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive'});
  const send=(event,data)=>res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  let i=0;
  const step=()=>{
    if(i>=events.length){send('done',{});return res.end()}
    const ev=events[i++];
    if(ev.type==='text'){
      const words=ev.text.split(' ');let w=0;
      const tick=()=>{if(w<words.length){send('token',{text:(w?' ':'')+words[w++]});setTimeout(tick,8)}
        else{send('message',{text:ev.text});step()}};
      tick();
    }else{send(ev.type,ev);setTimeout(step,30)}
  };
  step();
});

// Production me seedha /login jaisa page khule to app hi dikhe, JSON 404 nahi
app.get('*',(req,res,next)=>{
  if(req.path.startsWith('/api')||req.path.startsWith('/mcp'))return next();
  return sendIndex(req,res);
});
app.use((req,res)=>res.status(404).json({error:{code:'NOT_FOUND',message:'This page or action was not found. Please go back and try again.'}}));
app.use((e,req,res,next)=>{ // structured errors everywhere, plain English for the user
  const isApi=e instanceof ApiError;
  const status=isApi?e.status:(e.status||500);
  const code=isApi?e.code:(status===400?'BAD_JSON':status===413?'PAYLOAD_TOO_LARGE':'INTERNAL');
  // A real validation error (wrong email, short password, bad OTP...) must
  // show its own clear reason — never a technical "malformed" message.
  const message=isApi?e.message
    :status>=500?'Something went wrong on our side. Please try again.'
    :status===413?'That was too large to send. Please try with less text.'
    :'Please check what you typed and try again.';
  res.status(status).json({error:{code,message,details:e.details||{}}});
});
module.exports=app;
