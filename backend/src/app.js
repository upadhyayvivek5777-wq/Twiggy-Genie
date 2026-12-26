'use strict';
const express=require('express');
const path=require('path');
const C=require('./commerce');
const {handleMcp}=require('./mcp');
const {handleMessage}=require('./chat');
const {ApiError,istNow}=require('./util');
const {googleClientId}=require('./googleConfig');
const {verifyGoogleIdToken}=require('./googleAuth');
const VERSION='2026-12-26.20';

const app=express();
app.disable('x-powered-by');
app.use((req,res,next)=>{res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});next()});
app.use(express.json({limit:'256kb'}));
app.use('/api',(req,res,next)=>{if(['POST','PUT','PATCH'].includes(req.method)&&req.body!=null&&(typeof req.body!=='object'||Array.isArray(req.body)))
  return res.status(400).json({error:{code:'VALIDATION',message:'Please fill the form and try again.',details:{}}});next()});
app.use(express.static(path.join(__dirname,'..','..','frontend')));

function auth(req,res,next){
  try{const h=req.headers.authorization||'';
    req.user=C.verify(h.startsWith('Bearer ')?h.slice(7):null);next();
  }catch(e){next(e)}
}
const wrap=fn=>(req,res,next)=>{try{res.json(fn(req))}catch(e){next(e)}};

app.get('/api/health',(req,res)=>res.json({ok:true,service:'twiggy-genie',version:VERSION,googleOAuth:googleClientId()?'configured':'not configured',time:istNow(),...C.stats()}));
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
