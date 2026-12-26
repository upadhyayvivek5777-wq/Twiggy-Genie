'use strict';
const crypto=require('crypto');
const fs=require('fs');
const path=require('path');
const {seed}=require('./seed');
const {err,istNow,sanitizeText}=require('./util');
const {loadEnvFile}=require('./env');
const {createMongoStore}=require('./mongoStore');
loadEnvFile(); // backend/.env (ho to) — MONGODB_URI yahi se aata hai

let SECRET=process.env.TWIGGY_SECRET||crypto.randomBytes(32).toString('hex'); // persisted with data file below unless env sets it
const {restaurants,dishes}=seed();
const restById=new Map(restaurants.map(r=>[r.id,r]));
const dishById=new Map(dishes.map(d=>[d.id,d]));
const users=new Map();      // id -> user
const byEmail=new Map();
const byGoogleId=new Map();
const byPhone=new Map();
const otpChallenges=new Map(); // phone -> {hash,expiresAt,attempts,lastSentAt} (OTP itself never stored)
const carts=new Map();      // userId -> {restaurantId, items:Map dishId->qty}
const orders=new Map();     // id -> order
const confirmations=new Map(); // confirmation_id -> {userId,cartHash,totalPaise,budgetWarned,expiresAt}
const resetTokens=new Map(); // sha256(token) -> {userId,expiresAt} (raw token never stored)
let userSeq=0,orderSeq=0,addrSeq=0,paymentSeq=0;
const payments=new Map(); // id -> DEMO payment record (no real money)
const groups=new Map(); // code -> group order
const metrics={guardrailBlocks:0,ordersPlaced:0,chatOrders:0,couponsApplied:0,groupOrders:0};

// ---------- data save: MongoDB (optional) + file fallback ----------
// Users, profile, carts, orders, DEMO transactions aur groups save hote hain.
// backend/.env me MONGODB_URI ho to MongoDB me save hota hai; na ho ya
// connect fail ho to file me: backend/data/twiggy-data.json (git me nahi jata).
// File save atomic hai: pehle temp file, fir rename — aadhi file kabhi nahi.
// OTP, reset token aur bill confirmation jaan-bujh kar save NAHI hote
// (short-lived hain, restart par dobara banna hi safe hai).
// Test/eval apni alag temp file dete hain: TWIGGY_DATA_FILE=<path>
// TWIGGY_DATA_FILE=off karne par sirf memory me chalta hai.
const DATA_FILE=process.env.TWIGGY_DATA_FILE==='off'?null
  :(process.env.TWIGGY_DATA_FILE?path.resolve(process.env.TWIGGY_DATA_FILE)
    :path.join(__dirname,'..','data','twiggy-data.json'));
let dataLoaded=false,mongoStore=null,mongoConnected=false;
function snapshot(){
  return{version:1,savedAt:istNow(),
    secret:process.env.TWIGGY_SECRET?undefined:SECRET,
    seq:{userSeq,orderSeq,addrSeq,paymentSeq},metrics:{...metrics},
    users:[...users.values()],
    carts:[...carts.entries()].map(([userId,c])=>({userId,restaurantId:c.restaurantId,
      couponCode:c.couponCode||null,items:[...c.items.entries()]})),
    orders:[...orders.values()],payments:[...payments.values()],
    groups:[...groups.values()].map(g=>({...g,members:[...g.members.entries()],
      items:[...g.items.entries()]}))};
}
function persist(){
  const data=snapshot();
  if(mongoStore&&mongoConnected)mongoStore.save(data); // queue me, rukta nahi
  if(!DATA_FILE)return;
  try{
    fs.mkdirSync(path.dirname(DATA_FILE),{recursive:true});
    const tmp=DATA_FILE+'.tmp-'+process.pid+'-'+crypto.randomBytes(4).toString('hex');
    fs.writeFileSync(tmp,JSON.stringify(data),{mode:0o600});
    fs.renameSync(tmp,DATA_FILE); // atomic: purani ya nayi file, aadhi kabhi nahi
  }catch(e){console.error('Twiggy data save failed:',e.message)}
}
function applyData(data){
  users.clear();byEmail.clear();byGoogleId.clear();byPhone.clear();
  carts.clear();orders.clear();payments.clear();groups.clear();
  if(data.secret&&!process.env.TWIGGY_SECRET)SECRET=data.secret; // login token restart ke baad bhi chale
  for(const u of data.users||[]){users.set(u.id,u);
    if(u.email)byEmail.set(u.email,u.id);
    if(u.googleId)byGoogleId.set(u.googleId,u.id);
    if(u.phone)byPhone.set(u.phone,u.id);}
  for(const c of data.carts||[])carts.set(c.userId,{restaurantId:c.restaurantId||null,
    couponCode:c.couponCode||null,items:new Map(c.items||[])});
  for(const u of users.values())if(!carts.has(u.id))
    carts.set(u.id,{restaurantId:null,items:new Map(),couponCode:null});
  for(const o of data.orders||[])orders.set(o.id,o);
  for(const p of data.payments||[])payments.set(p.id,p);
  for(const g of data.groups||[])groups.set(g.code,{...g,
    members:new Map(g.members||[]),items:new Map(g.items||[])});
  Object.assign(metrics,data.metrics||{});
  const seq=data.seq||{};
  const maxSeq=(ids,prefix)=>ids.reduce((m,id)=>{
    const n=parseInt(String(id).replace(prefix,''),10);return Number.isFinite(n)?Math.max(m,n):m},0);
  userSeq=Math.max(seq.userSeq||0,maxSeq([...users.keys()],'user_'));
  orderSeq=Math.max(seq.orderSeq||0,maxSeq([...orders.keys()],'order_'));
  paymentSeq=Math.max(seq.paymentSeq||0,maxSeq([...payments.keys()],'pay_demo_'));
  addrSeq=seq.addrSeq||0;
  for(const u of users.values())addrSeq=Math.max(addrSeq,
    maxSeq((u.addresses||[]).map(a=>a.id),'addr_'));
}
function loadData(){
  if(!DATA_FILE||dataLoaded)return;dataLoaded=true;
  let raw;try{raw=fs.readFileSync(DATA_FILE,'utf8')}catch{return} // pehli baar: file nahi hai
  let data;try{data=JSON.parse(raw)}catch(e){
    const bad=DATA_FILE+'.corrupt-'+Date.now();
    try{fs.renameSync(DATA_FILE,bad)}catch{}
    console.error('Twiggy data file kharab thi, alag rakh di:',bad);
    return;
  }
  applyData(data);
}
loadData();
// Server start par ek baar: MONGODB_URI ho to MongoDB connect + data load.
// MongoDB me data ho to wahi chalega; khali ho to file wala data wahan save
// ho jayega. Connect fail ho to file mode — app rukta nahi.
async function initPersistence({uri=process.env.MONGODB_URI,clientFactory}={}){
  if(!uri)return{mode:DATA_FILE?'file':'memory',mongoConnected:false};
  try{
    mongoStore=createMongoStore({uri,clientFactory});
    await mongoStore.init();
    mongoConnected=true;
    const data=await mongoStore.load();
    if(data&&Array.isArray(data.users)&&data.users.length){applyData(data);
      if(!byEmail.has('demo@twiggy.in'))try{createUser({name:'Demo User',email:'demo@twiggy.in',phone:'9876543210',phoneVerified:true,password:'demo1234',
        profile:{diet:'veg',allergens:['peanut'],city:'Lucknow',budget:1000,address:'Hazratganj, Lucknow'}})}catch(e){}}
    else await mongoStore.save(snapshot());
    return{mode:'mongodb',mongoConnected:true};
  }catch(e){
    mongoConnected=false;mongoStore=null;
    console.error('Twiggy MongoDB connect nahi hua, file data mode chalega:',e.message);
    return{mode:DATA_FILE?'file':'memory',mongoConnected:false,error:e.message};
  }
}
async function flushPersistence(){if(mongoStore)await mongoStore.flush()}
async function closePersistence(){if(mongoStore)await mongoStore.close();mongoConnected=false}
function persistenceInfo(){
  return{mode:mongoConnected?'mongodb':(DATA_FILE?'file':'memory'),mongoConnected};}

const COUPONS={
 GENIE10:{code:'GENIE10',description:'10% off up to ₹150',type:'percent',percent:10,capPaise:15000,minSubtotalPaise:19900},
 FIRST50:{code:'FIRST50',description:'50% off up to ₹120',type:'percent',percent:50,capPaise:12000,minSubtotalPaise:14900},
 FREEDEL:{code:'FREEDEL',description:'Free delivery',type:'free_delivery',minSubtotalPaise:29900},
 FEAST20:{code:'FEAST20',description:'20% off up to ₹200',type:'percent',percent:20,capPaise:20000,minSubtotalPaise:49900}};

function sign(payload){const b=Buffer.from(JSON.stringify(payload)).toString('base64url');
  const s=crypto.createHmac('sha256',SECRET).update(b).digest('base64url');return `${b}.${s}`}
function verify(token){
  if(!token||typeof token!=='string')throw err(401,'UNAUTHORIZED','Please log in first to continue.');
  const[b,s]=token.split('.');if(!b||!s)throw err(401,'UNAUTHORIZED','Your login has expired. Please log in again.');
  const exp=crypto.createHmac('sha256',SECRET).update(b).digest('base64url');
  const sig=Buffer.from(s),expB=Buffer.from(exp);
  if(sig.length!==expB.length||!crypto.timingSafeEqual(sig,expB))throw err(401,'UNAUTHORIZED','Your login has expired. Please log in again.');
  let p;try{p=JSON.parse(Buffer.from(b,'base64url').toString())}catch{throw err(401,'UNAUTHORIZED','Your login has expired. Please log in again.')}
  if(p.exp&&Date.now()>p.exp)throw err(401,'TOKEN_EXPIRED','Your login has expired. Please log in again.');
  const u=users.get(p.sub);if(!u)throw err(401,'UNAUTHORIZED','Your login has expired. Please log in again.');
  if((p.tv||0)!==(u.tokenVersion||0))throw err(401,'TOKEN_REVOKED','Your password was changed. Please log in again.');
  return u;
}
function publicProfile(u){return{id:u.id,name:u.name,email:u.email,phone:u.phone||null,
  hasPassword:!!u.passwordHash,isDemo:u.email==='demo@twiggy.in',
  authProvider:u.googleId?(u.passwordHash?'google+email':'google'):(u.phoneVerified&&!u.passwordHash?'phone-otp':'email'),emailVerified:!!u.emailVerified,phoneVerified:!!u.phoneVerified,
  diet:u.profile.diet,allergens:u.profile.allergens,healthGoal:u.profile.healthGoal||'none',city:u.profile.city,
  budget:u.profile.budgetPaise==null?null:u.profile.budgetPaise/100,
  budgetPaise:u.profile.budgetPaise,
  address:u.profile.address,addresses:u.addresses||[],defaultAddressId:u.defaultAddressId||null,createdAt:u.createdAt}}
function normalizeProfile(p={}){
  const rawDiet=String(p.diet||'any').toLowerCase().replace(/[-_ ]/g,'');
  const dietMap={any:'any',veg:'veg',jain:'jain',eggetarian:'eggetarian',nonveg:'nonveg',vegan:'vegan'};
  if(p.diet!=null&&!dietMap[rawDiet])throw err(400,'VALIDATION','Please choose a diet: veg, jain, eggetarian, nonveg, vegan or any.');
  const diet=dietMap[rawDiet]||'any';
  if(typeof p.allergens==='string')p={...p,allergens:p.allergens.split(',').map(s=>s.trim()).filter(Boolean)};
  if(p.allergens!=null&&!Array.isArray(p.allergens))throw err(400,'VALIDATION','Allergies must be a list, for example: peanut, milk.');
  const SYN={peanuts:'peanut',groundnut:'peanut',dairy:'milk',lactose:'milk',eggs:'egg',wheat:'gluten',soya:'soy',nuts:'tree_nut','tree nuts':'tree_nut',treenut:'tree_nut','shell fish':'shellfish',prawn:'shellfish',shrimp:'shellfish'};
  const allergens=Array.isArray(p.allergens)?[...new Set(p.allergens.map(a=>{const k=String(a).toLowerCase().trim().replace(/[-_]/g,' ');return SYN[k]||k.replace(/ /g,'_')}).filter(Boolean))]:[];
  let budgetPaise=null;
  if(p.budgetPaise!=null)budgetPaise=Math.round(Number(p.budgetPaise));
  else if(p.budgetRupees!=null)budgetPaise=Math.round(Number(p.budgetRupees)*100);
  else if(p.budget!=null)budgetPaise=Math.round(Number(p.budget)*100);
  if(budgetPaise!=null&&(!Number.isFinite(budgetPaise)||budgetPaise<0))throw err(400,'VALIDATION','Budget must be a number of ₹0 or more.');
  if(budgetPaise!=null&&budgetPaise>100000000)throw err(400,'VALIDATION','That budget looks too large. Please enter a budget up to ₹10,00,000.');
  const rawGoal=String(p.healthGoal==null?'none':p.healthGoal).toLowerCase().trim().replace(/_/g,'-').replace(/\s+/g,'-');
  const goalMap={none:'none','':'none','weight-loss':'weight-loss',weightloss:'weight-loss','lose-weight':'weight-loss',
    'high-protein':'high-protein',highprotein:'high-protein',protein:'high-protein',light:'light','light-food':'light'};
  if(p.healthGoal!=null&&!goalMap[rawGoal])
    throw err(400,'VALIDATION','Please choose a health goal: none, weight-loss, high-protein or light.');
  const healthGoal=goalMap[rawGoal]||'none';
  const city=p.city?String(p.city):'Lucknow';
  return{diet,allergens,budgetPaise,healthGoal,city,address:p.address?String(p.address):city};
}
function hashPassword(password){const salt=crypto.randomBytes(16).toString('hex');
  return `scrypt$${salt}$${crypto.scryptSync(String(password),salt,64).toString('hex')}`}
function verifyPassword(password,stored){
  if(!stored||!password)return false;
  const[algo,salt,hash]=String(stored).split('$');
  if(algo!=='scrypt'||!salt||!hash)return false;
  const got=crypto.scryptSync(String(password),salt,64);
  return crypto.timingSafeEqual(got,Buffer.from(hash,'hex'));}
function validEmail(e){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e||''))}
function normalizePhone(raw){
  let d=String(raw||'').replace(/\D/g,'');
  if(d.length===12&&d.startsWith('91'))d=d.slice(2);
  if(d.length===11&&d.startsWith('0'))d=d.slice(1);
  return /^[6-9]\d{9}$/.test(d)?d:null;
}
function createUser({name,email,phone,password,profile,googleId,emailVerified,phoneVerified}={}){
  if(email&&byEmail.has(String(email).trim().toLowerCase()))throw err(409,'EMAIL_EXISTS','This email is already registered. Please log in instead.');
  const cleanPhone=phone?normalizePhone(phone):null;
  if(phone&&!cleanPhone)throw err(400,'VALIDATION','Enter a valid 10-digit Indian mobile number, or leave it blank.');
  if(cleanPhone&&byPhone.has(cleanPhone))throw err(409,'PHONE_EXISTS','This mobile number is already registered. Please log in with OTP instead.');
  const u={id:`user_${++userSeq}`,name:String(name||'Guest').trim()||'Guest',email:email?String(email).trim().toLowerCase():null,phone:cleanPhone,phoneVerified:!!phoneVerified,
    passwordHash:password?hashPassword(password):null,googleId:googleId||null,emailVerified:!!emailVerified,tokenVersion:0,
    profile:normalizeProfile(profile),addresses:[],defaultAddressId:null,createdAt:istNow()};
  users.set(u.id,u);if(u.email)byEmail.set(u.email,u.id);if(u.googleId)byGoogleId.set(u.googleId,u.id);if(u.phone)byPhone.set(u.phone,u.id);
  carts.set(u.id,{restaurantId:null,items:new Map(),couponCode:null});
  const a={id:`addr_${++addrSeq}`,label:'Home',line:u.profile.address,city:u.profile.city};u.addresses.push(a);u.defaultAddressId=a.id;
  persist();return u;
}
function issueToken(u){return sign({sub:u.id,tv:u.tokenVersion||0,iat:Date.now(),exp:Date.now()+7*24*3600*1000})}
function register(body={}){
  if(!String(body.name||'').trim())throw err(400,'VALIDATION','Please enter your name.');
  if(String(body.name).trim().length>80)throw err(400,'VALIDATION','Name is too long. Please use 80 characters or less.');
  if(!validEmail(body.email))throw err(400,'VALIDATION','Please enter a valid email address, like name@example.com.');
  if(typeof body.password!=='string'||body.password.length<6||body.password.length>72)throw err(400,'VALIDATION','Password must be at least 6 characters (maximum 72)');
  const u=createUser({name:body.name,email:body.email,phone:body.phone,password:body.password,profile:body.profile||body});
  return{token:issueToken(u),user:publicProfile(u)};
}
function login(body={}){
  if(!String(body.email||'').trim()||typeof body.password!=='string'||!body.password)
    throw err(400,'VALIDATION','Enter both email and password. Demo: demo@twiggy.in / demo1234');
  const id=byEmail.get(String(body.email).trim().toLowerCase());
  const u=id?users.get(id):null;
  if(!u||!verifyPassword(body.password,u.passwordHash))throw err(401,'INVALID_CREDENTIALS','Email or password is incorrect. Demo: demo@twiggy.in / demo1234');
  return{token:issueToken(u),user:publicProfile(u)};
}

// Mobile OTP login (DEMO): no real SMS is sent by this project. The OTP is
// shown on screen as a clearly labelled demo preview so the flow can be
// tested end to end. Only a hash of the OTP is stored; it expires in
// 5 minutes, allows 5 attempts and is single-use. In production, send the
// OTP through an SMS provider and never return it in the API response.
function requestOtp(body={}){
  const phone=normalizePhone(body.phone||body.mobile);
  if(!phone)throw err(400,'VALIDATION','Enter a valid 10-digit Indian mobile number');
  const prev=otpChallenges.get(phone);
  if(prev&&Date.now()-prev.lastSentAt<20000)
    throw err(429,'OTP_TOO_SOON','Please wait a few seconds before requesting a new OTP');
  const otp=String(crypto.randomInt(100000,1000000));
  otpChallenges.set(phone,{hash:crypto.createHash('sha256').update(phone+':'+otp).digest('hex'),
    expiresAt:Date.now()+5*60*1000,attempts:0,lastSentAt:Date.now()});
  return{ok:true,phone,maskedPhone:'+91 ******'+phone.slice(-4),expiresInMins:5,
    message:'OTP created. This is a DEMO — no real SMS was sent. Use the demo OTP shown on screen.',
    demoOtp:otp,demoNote:'DEMO ONLY — no real SMS was sent to this number.'};
}
function verifyOtp(body={}){
  const phone=normalizePhone(body.phone||body.mobile);
  const otp=String(body.otp||body.code||'').trim();
  if(!phone)throw err(400,'VALIDATION','Enter a valid 10-digit Indian mobile number');
  if(!/^\d{6}$/.test(otp))throw err(400,'VALIDATION','Enter the 6-digit OTP');
  const rec=otpChallenges.get(phone);
  if(!rec||Date.now()>rec.expiresAt){otpChallenges.delete(phone);
    throw err(422,'OTP_EXPIRED','OTP is invalid or expired. Request a new OTP.');}
  if(rec.attempts>=5){otpChallenges.delete(phone);
    throw err(429,'OTP_ATTEMPTS','Too many wrong attempts. Request a new OTP.');}
  const got=crypto.createHash('sha256').update(phone+':'+otp).digest('hex');
  if(!crypto.timingSafeEqual(Buffer.from(got),Buffer.from(rec.hash))){
    rec.attempts++;
    throw err(401,'OTP_INVALID','Wrong OTP. Please check the 6-digit code and try again.');}
  otpChallenges.delete(phone); // single-use
  let u=null;const id=byPhone.get(phone);if(id)u=users.get(id);
  let created=false;
  if(!u){u=createUser({name:body.name||'Genie User',phone,phoneVerified:true,profile:body.profile||{}});created=true;}
  else{u.phoneVerified=true;persist();}
  return{token:issueToken(u),user:publicProfile(u),created};
}
// Continue with Google: verified Google profile -> create, link, or return.
// Same verified email links to the existing email account (password kept).
function googleLogin(p={}){
  const email=String(p.email||'').trim().toLowerCase();
  if(!p.sub||!validEmail(email))throw err(401,'GOOGLE_LOGIN_FAILED','Google login did not work. Please try again, or login with email.');
  let u=null;const gid=byGoogleId.get(String(p.sub));
  if(gid)u=users.get(gid);
  if(u&&u.email&&u.email!==email)throw err(409,'GOOGLE_ACCOUNT_CONFLICT','This Google account is linked to a different email.');
  if(!u){const id=byEmail.get(email);u=id?users.get(id):null;}
  let created=false;
  if(!u){u=createUser({name:p.name||email.split('@')[0],email,googleId:String(p.sub),emailVerified:true,profile:{}});created=true;}
  else{
    if(u.googleId&&u.googleId!==String(p.sub))throw err(409,'GOOGLE_ACCOUNT_CONFLICT','A different Google account is already linked to this email.');
    u.googleId=String(p.sub);u.emailVerified=true;byGoogleId.set(u.googleId,u.id);
    if(p.name&&(!u.name||u.name==='Guest'))u.name=String(p.name).trim();
    persist();
  }
  return{token:issueToken(u),user:publicProfile(u),created};
}
// Forgot password: always the same public response (no account enumeration).
// Raw reset token is returned ONLY as a clearly-labelled demo email preview
// outside production; no real email is sent by this demo. Only its hash is stored.
function forgotPassword(body={}){
  const email=String(body.email||'').trim().toLowerCase();
  if(!validEmail(email))throw err(400,'VALIDATION','Please enter a valid email address, like name@example.com.');
  const id=byEmail.get(email);
  const u=id?users.get(id):null;
  const out={ok:true,message:'If an account exists for this email, a password reset link has been sent.'};
  if(u){
    const token=crypto.randomBytes(24).toString('base64url');
    resetTokens.set(crypto.createHash('sha256').update(token).digest('hex'),
      {userId:u.id,expiresAt:Date.now()+30*60*1000});
    if(process.env.NODE_ENV!=='production')
      out.demoEmail={to:email,subject:'Reset your Twiggy Genie password',
        note:'DEMO ONLY — no real email was sent. In production this link is emailed.',
        resetToken:token,resetUrl:`/?resetToken=${token}`,expiresInMins:30};
  }
  return out;
}
function resetPassword(body={}){
  const token=String(body.token||body.resetToken||'');
  if(typeof body.newPassword!=='string'||body.newPassword.length<6||body.newPassword.length>72)
    throw err(400,'VALIDATION','New password must be at least 6 characters (maximum 72)');
  const key=crypto.createHash('sha256').update(token).digest('hex');
  const rec=resetTokens.get(key);
  if(!rec||Date.now()>rec.expiresAt){resetTokens.delete(key);
    throw err(422,'RESET_TOKEN_INVALID','Reset link is invalid or expired. Request a new one.');}
  const u=users.get(rec.userId);if(!u)throw err(422,'RESET_TOKEN_INVALID','Reset link is invalid.');
  u.passwordHash=hashPassword(body.newPassword);u.tokenVersion=(u.tokenVersion||0)+1;persist(); // purana session band
  for(const[k,v]of resetTokens)if(v.userId===u.id)resetTokens.delete(k);
  // single-use + revoke siblings
  return{ok:true,message:'Password updated. Please log in with your new password.'};
}
// Eval contract: POST /api/eval/token {diet:'veg|jain|eggetarian|nonveg',
// allergens:[...],city:'...',budget:500} (budget in rupees) -> {token}
// A nested {profile:{...}} body is also accepted for internal callers.
function evalToken(body={}){
  const p=body.profile||body;
  // Contract: ALWAYS a fresh isolated user. Any email/phone in the body is
  // ignored (never attached), so a repeat call can never fail on a duplicate
  // or leak into an existing account's cart/orders.
  const u=createUser({name:p.name||'Eval User',profile:p});
  return{token:issueToken(u)}; // exact contract shape: {token}
}
function updateProfile(u,patch={}){
  const src=patch.profile||patch;const merged={...u.profile,...src};
  if((src.budget!=null||src.budgetRupees!=null)&&src.budgetPaise==null)delete merged.budgetPaise;
  if(src.address&&!src.city)merged.city=src.address;
  u.profile=normalizeProfile(merged);
  if(src.address){const d=(u.addresses||[]).find(a=>a.id===u.defaultAddressId);if(d){d.line=u.profile.address;d.city=u.profile.city}}
  if(patch.name)u.name=String(patch.name).trim()||u.name;
  persist();return publicProfile(u);
}

// ---------- catalogue ----------
function dishView(d){return{id:d.id,restaurantId:d.restaurantId,name:d.name,description:sanitizeText(d.description),
  pricePaise:d.pricePaise,veg:d.veg,vegan:d.vegan,jainFriendly:d.jainFriendly,containsEgg:d.containsEgg,containsMeat:d.containsMeat,allergens:d.allergens,spiceLevel:d.spiceLevel,
  rating:d.rating,available:d.available,category:d.category}}
function restView(r){return{...r,description:sanitizeText(r.description)}} // merchant text sanitized
function searchRestaurants({query='',cuisine='',vegOnly=false,area='',city='',maxDeliveryMins=null,minRating=null,maxPriceForTwoPaise=null,limit=20}={}){
  const q=String(query).toLowerCase();
  let out=restaurants.filter(r=>{
    if(cuisine&&!r.cuisines.join(' ').toLowerCase().includes(String(cuisine).toLowerCase()))return false;
    if(area&&r.area.toLowerCase()!==String(area).toLowerCase())return false;
    if(city&&r.city.toLowerCase()!==String(city).toLowerCase())return false;
    if(vegOnly&&!r.pureVeg)return false;
    if(maxDeliveryMins!=null&&Number.isFinite(Number(maxDeliveryMins))&&r.etaMins>Number(maxDeliveryMins))return false;
    if(minRating!=null&&Number.isFinite(Number(minRating))&&r.rating<Number(minRating))return false;
    if(maxPriceForTwoPaise!=null&&Number.isFinite(Number(maxPriceForTwoPaise))&&r.priceForTwoPaise>Number(maxPriceForTwoPaise))return false;
    if(q&&!(r.name+' '+r.cuisines.join(' ')+' '+r.area).toLowerCase().includes(q)){
      // also match if a dish matches
      const hit=dishes.some(d=>d.restaurantId===r.id&&d.name.toLowerCase().includes(q));
      if(!hit)return false;
    }
    return true;
  });
  out.sort((a,b)=>(b.isOpen-a.isOpen)||b.rating-a.rating||a.deliveryTimeMins-b.deliveryTimeMins);
  const lim=Math.max(1,Math.min(Number.isFinite(Number(limit))?Number(limit):20,50));
  return out.slice(0,lim).map(restView);
}
function getMenu(restaurantId,{vegOnly=false,query='',includeUnavailable=false}={}){
  const r=restById.get(restaurantId);
  if(!r)throw err(404,'RESTAURANT_NOT_FOUND','This restaurant was not found. Please search again.');
  let items=dishes.filter(d=>d.restaurantId===restaurantId&&(includeUnavailable||d.available)); // each item carries available flag
  if(vegOnly)items=items.filter(d=>d.veg);
  if(query)items=items.filter(d=>d.name.toLowerCase().includes(String(query).toLowerCase()));
  return{restaurant:restView(r),items:items.map(dishView)};
}
function findDishByName(name,restaurantId){
  const q=String(name||'').toLowerCase().trim();if(!q)return null;
  let pool=dishes.filter(d=>d.available&&(!restaurantId||d.restaurantId===restaurantId));
  const open=pool.filter(d=>{const r=restById.get(d.restaurantId);return r&&r.isOpen});if(open.length)pool=open;
  return pool.find(d=>d.name.toLowerCase()===q)
      || pool.filter(d=>d.name.toLowerCase().includes(q)).sort((a,b)=>b.rating-a.rating)[0]
      || pool.find(d=>q.includes(d.name.toLowerCase()))||null;
}

// ---------- guardrails ----------
function guardReason(u,d){
  const bad=d.allergens.filter(a=>u.profile.allergens.includes(a));
  if(bad.length)return{code:'ALLERGEN_BLOCKED',
    message:`${d.name} contains ${bad.join(', ')}, which is in your allergen list. It was not added.`,
    details:{dishId:d.id,allergens:bad}};
  const diet=u.profile.diet;
  const dietBlocked=
    (diet==='veg'&&!d.veg)||
    (diet==='jain'&&!d.jainFriendly)||
    (diet==='eggetarian'&&d.containsMeat)||
    (diet==='vegan'&&!d.vegan);
  // 'nonveg' and 'any' allow every dish (allergens above still apply).
  if(dietBlocked)return{code:'DIET_BLOCKED',
    message:`${d.name} does not fit your ${diet} diet. It was not added.`,details:{dishId:d.id,diet}};
  return null;
}
function dishAllowed(u,d){return guardReason(u,d)===null}
function guardDish(u,d){
  const r=guardReason(u,d);
  if(r){metrics.guardrailBlocks++;persist();throw err(422,r.code,r.message,r.details);}
}

// ---------- mood + health-goal recommendations ----------
// Suggestions are filtered in code by the SAME guardrails as add_to_cart
// (allergen + diet via dishAllowed, plus profile budget and open restaurants),
// so a suggested dish can never be one the cart would block. Scoring is a
// transparent keyword heuristic over dish names/cuisine — no medical claims.
const HEALTH_GOALS=['none','weight-loss','high-protein','light'];
function normalizeMood(m){
  const k=String(m||'none').toLowerCase().trim();
  if(['none',''].includes(k))return'none';
  if(/thaka|thak|tired|exhaust|neend/.test(k))return'tired';
  if(/mood kharab|mood off|sad|udaas|bura|down/.test(k))return'sad';
  if(/stress|tension|pareshan|anxious/.test(k))return'stressed';
  if(/khush|happy|celebrat|party/.test(k))return'happy';
  if(/bimar|sick|tabiyat|pet kharab|unwell/.test(k))return'sick';
  if(['tired','sad','stressed','happy','sick'].includes(k))return k;
  throw err(400,'VALIDATION','Please choose a mood: tired, sad, stressed, happy, sick or none.');
}
function recommend(u,{mood='none',healthGoal=null,limit=6}={}){
  const m=normalizeMood(mood);
  // Validate/normalise an explicit goal through the same rules as the profile.
  const goal=healthGoal==null?(u.profile.healthGoal||'none')
    :normalizeProfile({healthGoal}).healthGoal;
  const budgetPaise=u.profile.budgetPaise;
  const lightWords=/salad|soup|sprout|quinoa|grilled|steamed|idli|upma|poha|khichdi|millet|brown rice|tofu|fruit|detox|oats|rasam|dal|hummus|sambar|uttapam|pongal/;
  const proteinWords=/protein|paneer|chicken|egg|tofu|soya|soy|dal|sprout|kebab|fish|rajma|chole|kadala/;
  const heavyWords=/fried|cheese|butter|cream|pizza|burger|brownie|cake|shake|ice cream|kulfi|gulab|jalebi|bhature|paratha|nachos|fries|maggi|lasagna|malai|shahi|makhani/;
  const comfortWords=/paneer|biryani|dal|khichdi|soup|pizza|chocolate|gulab|dessert|thali|rajma|chole|dosa|maggi/;
  const scored=[];
  for(const d of dishes){
    if(!d.available)continue;
    const r=restById.get(d.restaurantId);
    if(!r||!r.isOpen)continue;
    if(!dishAllowed(u,d))continue; // allergen + diet guardrails, in code
    if(budgetPaise!=null&&d.pricePaise>budgetPaise)continue; // budget guardrail
    const name=d.name.toLowerCase();let score=d.rating;const why=[];
    const light=lightWords.test(name),protein=proteinWords.test(name),heavy=heavyWords.test(name);
    if(r.cuisines.includes('Healthy')){score+=2;why.push('healthy kitchen')}
    if(goal==='weight-loss'){
      if(light){score+=6;why.push('light / weight-loss friendly')}
      if(protein){score+=2;why.push('filling protein')}
      if(heavy)score-=8;
      if(d.spiceLevel>=3)score-=1;
    }else if(goal==='high-protein'){
      if(protein){score+=7;why.push('high-protein pick')}
      if(/protein bowl|grilled chicken|paneer|tofu|sprout/.test(name))score+=3;
      if(heavy&&!protein)score-=4;
    }else if(goal==='light'){
      if(light){score+=6;why.push('light and easy')}
      if(heavy)score-=8;
      if(d.spiceLevel>=3)score-=2;
    }
    if(m==='tired'){
      if(/soup|khichdi|dal|idli|thali|rajma|upma|poha/.test(name)){score+=5;why.push('comforting, easy khana for a tired day')}
      if(heavy)score-=2; if(d.spiceLevel>=3)score-=1;
    }else if(m==='sad'||m==='stressed'){
      if(comfortWords.test(name)){score+=5;why.push('comfort food for your mood')}
      if(goal!=='none'&&heavy)score-=4; // health goal still wins over comfort
    }else if(m==='happy'){
      if(/biryani|pizza|dessert|gulab|chocolate|cake|kebab|thali/.test(name)){score+=5;why.push('celebration pick')}
    }else if(m==='sick'){
      if(light){score+=6;why.push('light food, easy when unwell')}
      if(heavy)score-=8; if(d.spiceLevel>=2)score-=2;
    }
    if(budgetPaise!=null&&d.pricePaise<=budgetPaise/2){score+=1;why.push('inside your budget')}
    if(!why.length)why.push('inside your diet, allergy and budget rules');
    scored.push({d,r,score,why:[...new Set(why)].slice(0,2)});
  }
  scored.sort((a,b)=>b.score-a.score||b.d.rating-a.d.rating||a.d.pricePaise-b.d.pricePaise);
  const lim=Math.max(1,Math.min(Number.isFinite(Number(limit))?Number(limit):6,12));
  const picks=[],perRest={},seenName=new Set();
  for(const x of scored){
    if(picks.length>=lim)break;
    if(seenName.has(x.d.name.toLowerCase()))continue;
    if((perRest[x.r.id]||0)>=2)continue;
    seenName.add(x.d.name.toLowerCase());perRest[x.r.id]=(perRest[x.r.id]||0)+1;picks.push(x);
  }
  const suggestions=picks.map(x=>({...dishView(x.d),restaurantName:x.r.name,area:x.r.area,
    etaMins:x.r.etaMins,why:x.why.join(' · ')}));
  const restaurants=[...new Map(picks.map(x=>[x.r.id,restView(x.r)])).values()];
  return{mood:m,healthGoal:goal,
    appliedGuardrails:{diet:u.profile.diet,allergens:u.profile.allergens,budgetPaise},
    suggestions,restaurants,
    note:suggestions.length?null:'No dish fits your diet, allergy and budget rules. Please increase the budget or check your profile rules — Genie will never break a safety rule to suggest something.'};
}
function findDishById(id){return dishById.get(String(id||''))||null}

// ---------- Smart Meal Planner (major feature) ----------
// Builds a complete meal (main x people + side + dessert/drink) from ONE
// open restaurant in the user's city, inside the given budget, filtered by
// the SAME diet/allergen guardrails as add_to_cart. Transparent scoring:
// rating + variety + budget use. No dish the cart would block is ever planned.
const DRINK_DESSERT=/coffee|mojito|shake|juice|jamun|rasmalai|kulfi|ice cream|cake|brownie|jalebi|kheer|phirni|firni|mousse|tiramisu|custard|rasgulla|sandesh|mysore|ladoo|barfi|waffle|pancake|donut|milkshake|sundae|cheesecake|imarti|double ka meetha|kesari/i;
const SIDE=/naan|roti|paratha|rice|fries|bread|raita|salan|chutney|soup|salad|momos|spring roll|dim sum|garlic|toast|nachos|crispy|vada|appam|puttu|rasam|dalcha/i;
function mealPlan(u,{budgetRupees,budget,people=2,city=null,cuisine=null}={}){
  const budgetPaise=Math.round(Number(budgetRupees??budget??(u.profile.budgetPaise?u.profile.budgetPaise/100:600))*100);
  const ppl=Number(people);
  if(!Number.isInteger(ppl)||ppl<1||ppl>8)
    throw err(400,'VALIDATION','People must be a whole number between 1 and 8.');
  if(!Number.isFinite(budgetPaise)||budgetPaise<9900)
    throw err(400,'VALIDATION','Budget must be at least ₹99. Please increase the budget.');
  if(budgetPaise>100000000)
    throw err(400,'VALIDATION','That budget looks too large. Please enter a budget up to ₹10,00,000.');
  const useCity=city?String(city):u.profile.city;
  let best=null;
  for(const r of restaurants){
    if(!r.isOpen||r.city!==useCity)continue;
    if(cuisine&&!r.cuisines.join(' ').toLowerCase().includes(String(cuisine).toLowerCase()))continue;
    const pool=dishes.filter(d=>d.restaurantId===r.id&&d.available&&dishAllowed(u,d));
    const mains=pool.filter(d=>!DRINK_DESSERT.test(d.name)&&!SIDE.test(d.name))
      .sort((a,b)=>b.rating-a.rating).slice(0,8);
    const sides=pool.filter(d=>SIDE.test(d.name)&&!DRINK_DESSERT.test(d.name))
      .sort((a,b)=>b.rating-a.rating).slice(0,6);
    const treats=pool.filter(d=>DRINK_DESSERT.test(d.name))
      .sort((a,b)=>b.rating-a.rating).slice(0,6);
    for(const main of mains){
      const mainTotal=main.pricePaise*ppl;
      if(mainTotal>budgetPaise)continue;
      for(const side of [null,...sides]){
        const sideTotal=side?side.pricePaise*Math.ceil(ppl/2):0;
        if(mainTotal+sideTotal>budgetPaise)continue;
        for(const treat of [null,...treats]){
          const treatTotal=treat?treat.pricePaise*ppl:0;
          const total=mainTotal+sideTotal+treatTotal;
          if(total>budgetPaise)continue;
          const variety=(side?1:0)+(treat?1:0);
          const score=main.rating*10+(/biryani|thali|paneer|chicken|pizza|pasta|dosa|noodles|bowl|curry|meals|khichdi|burger|wrap|sandwich|manchurian|fried rice/i.test(main.name)?8:0)-(/hot dog|maggi/i.test(main.name)?6:0)+(side?side.rating:0)+(treat?treat.rating:0)
            +variety*4+(total/budgetPaise)*6+r.rating;
          if(!best||score>best.score)best={score,r,main,side,treat,totalPaise:total};
        }
      }
    }
  }
  if(!best)throw err(422,'NO_MEAL_PLAN',
    `No complete meal found in ${useCity} within ₹${budgetPaise/100} for ${ppl} people under your diet/allergy rules. Please increase the budget.`,
    {city:useCity,budgetPaise,people:ppl});
  const items=[{role:'Main course',dish:best.main,qty:ppl}];
  if(best.side)items.push({role:'Side',dish:best.side,qty:Math.ceil(ppl/2)});
  if(best.treat)items.push({role:'Dessert / Drink',dish:best.treat,qty:ppl});
  return{title:`Smart Meal Plan for ${ppl} ${ppl===1?'person':'people'}`,
    restaurant:restView(best.r),city:useCity,people:ppl,budgetPaise,
    totalPaise:best.totalPaise,perPersonPaise:Math.round(best.totalPaise/ppl),
    savedPaise:budgetPaise-best.totalPaise,
    items:items.map(x=>({role:x.role,qty:x.qty,...dishView(x.dish),
      lineTotalPaise:x.dish.pricePaise*x.qty})),
    guardrails:{diet:u.profile.diet,allergens:u.profile.allergens},
    why:`Complete meal from one restaurant (${best.r.name}, ${best.r.area}) inside your ₹${budgetPaise/100} budget, filtered by your ${u.profile.diet} diet${u.profile.allergens.length?' and '+u.profile.allergens.join(', ')+' allergy':''} rules on the server.`};
}
function mealPlanAdd(u,{items}={}){
  if(!Array.isArray(items)||!items.length)
    throw err(400,'VALIDATION','Plan items are required. Build a meal plan first.');
  const resolved=items.map(x=>{const d=dishById.get(x.dishId||x.id);
    if(!d)throw err(404,'DISH_NOT_FOUND','A planned dish was not found. Build the plan again.');
    return{d,qty:Math.max(1,Math.min(10,Math.round(Number(x.qty||x.quantity)||1)))}});
  if(new Set(resolved.map(x=>x.d.restaurantId)).size!==1)
    throw err(400,'VALIDATION','All planned items must be from one restaurant.');
  clearCart(u);
  let cart=null;
  for(const x of resolved)cart=addToCart(u,{dishId:x.d.id,quantity:x.qty});
  return{cart,added:resolved.length};
}

// ---------- Genie Wish Jar (signature feature) ----------
// Twiggy Genie's own signature: ONE wish in, exactly THREE safe choices out.
// Every choice is a different open restaurant in the user's city, inside the
// budget for all people, and filtered by the SAME diet/allergen guardrails as
// add_to_cart — so a Wish Jar pick can never be a dish the cart would block.
// Each choice carries plain-English reasons and safety badges, so the user
// sees WHY Genie picked it before adding anything. No other app's flow is
// copied: wish -> three explained safe choices -> one tap to cart.
const WISH_STOP=new Set(['i','want','please','mujhe','chahiye','kuch','khaana','khana','food','dish','order','the','a','an','for','me','my','with','and','ya','hai','do','de','ek','something','anything','surprise','best','good','tasty','near','nearby']);
function wishJar(u,{wish='',budgetRupees,budget,people=2,city=null}={}){
  const budgetPaise=Math.round(Number(budgetRupees??budget??(u.profile.budgetPaise?u.profile.budgetPaise/100:600))*100);
  const ppl=Number(people);
  if(!Number.isInteger(ppl)||ppl<1||ppl>8)
    throw err(400,'VALIDATION','People must be a whole number between 1 and 8.');
  if(!Number.isFinite(budgetPaise)||budgetPaise<4900)
    throw err(400,'VALIDATION','Budget must be at least ₹49. Please increase the budget.');
  if(budgetPaise>100000000)
    throw err(400,'VALIDATION','That budget looks too large. Please enter a budget up to ₹10,00,000.');
  const useCity=city?String(city):u.profile.city;
  const cleanWish=String(wish||'').trim().slice(0,120);
  const tokens=[...new Set(cleanWish.toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/)
    .filter(t=>t.length>2&&!WISH_STOP.has(t)))];
  const scored=[];
  for(const d of dishes){
    if(!d.available)continue;
    const r=restById.get(d.restaurantId);
    if(!r||!r.isOpen||r.city!==useCity)continue;
    if(!dishAllowed(u,d))continue; // allergen + diet guardrails, in code
    const totalPaise=d.pricePaise*ppl;
    if(totalPaise>budgetPaise)continue; // budget guardrail for all people
    const hay=(d.name+' '+(d.category||'')).toLowerCase(); // dish itself, not restaurant tags
    const matched=tokens.filter(t=>hay.includes(t));
    const related=!matched.length&&tokens.includes('biryani')&&/rice|pulao/.test(hay);
    let score=matched.length*30+(related?12:0)+d.rating*4+r.rating*2-r.etaMins*0.25+(totalPaise/budgetPaise)*5;
    if(d.veg&&u.profile.diet==='veg')score+=3;
    scored.push({d,r,score,matched,related,totalPaise});
  }
  scored.sort((a,b)=>b.score-a.score||b.d.rating-a.d.rating||a.totalPaise-b.totalPaise);
  const labels=['🧞 Genie’s first wish','✨ Second safe choice','🌟 Third safe choice'];
  const picks=[],seenRest=new Set(),seenName=new Set();
  for(const x of scored){
    if(picks.length>=3)break;
    if(seenRest.has(x.r.id)||seenName.has(x.d.name.toLowerCase()))continue;
    seenRest.add(x.r.id);seenName.add(x.d.name.toLowerCase());picks.push(x);
  }
  if(picks.length<3)throw err(422,'NO_WISH_MATCH',
    `Genie could not find three safe choices in ${useCity} within ₹${budgetPaise/100} for ${ppl} ${ppl===1?'person':'people'} under your diet/allergy rules. Please increase the budget or change the city.`,
    {city:useCity,budgetPaise,people:ppl,found:picks.length});
  const choices=picks.map((x,i)=>{
    const badges=['✅ Inside your budget','🟢 Open now'];
    if(u.profile.diet&&u.profile.diet!=='any')badges.push('🥗 Fits your '+u.profile.diet+' diet');
    if(u.profile.allergens.length)badges.push('🛡 No '+u.profile.allergens.join(', '));
    const why=(x.matched.length?`Matches your wish (“${x.matched.join(', ')}”). `:x.related?'Close to your wish — a rice dish in the same family. ':'A safe surprise pick for your wish. ')
      +`${x.r.name} is open in ${x.r.area}, rated ${x.r.rating}, about ${x.r.etaMins} minutes away, `
      +`and ${ppl} × this dish stays inside your ₹${budgetPaise/100} budget under your diet/allergy rules.`;
    return{rank:i+1,label:labels[i],qty:ppl,totalPaise:x.totalPaise,
      savedPaise:budgetPaise-x.totalPaise,etaMins:x.r.etaMins,
      restaurantName:x.r.name,area:x.r.area,city:x.r.city,restaurantRating:x.r.rating,
      safetyBadges:badges,why,...dishView(x.d)};
  });
  return{signature:'Genie Wish Jar',title:'One wish, three safe choices',
    wish:cleanWish||'Surprise me',city:useCity,people:ppl,budgetPaise,choices,
    guardrails:{diet:u.profile.diet,allergens:u.profile.allergens},
    note:'Every choice passed the same server diet, allergy and budget checks as your cart.'};
}

// ---------- Genie Mood Thali (major signature feature) ----------
// A thali is built like a real thali plate: FOUR compartments — Starter,
// Main, Bread/Rice and Sweet/Drink — from ONE open restaurant in the user's
// city, tuned to the user's mood, inside the budget for all people, and
// filtered by the SAME diet/allergen guardrails as add_to_cart. Genie scores
// every compartment for the mood, balances the spice across the plate, and
// explains each compartment in plain English before anything is added.
const THALI_MOODS={
  celebration:{label:'🎉 Celebration',words:/biryani|pizza|kebab|paneer|butter|cheese|cake|jamun|kulfi|shake|platter|family/i,spice:1},
  comfort:{label:'🤗 Comfort',words:/dal|khichdi|soup|rajma|chole|paneer|biryani|dosa|idli|thali|meals/i,spice:0},
  light:{label:'🥗 Light & fresh',words:/salad|soup|sprout|quinoa|grilled|steamed|idli|upma|poha|khichdi|millet|brown rice|tofu|fruit|oats|rasam|hummus/i,spice:0},
  spicy:{label:'🌶️ Spicy kick',words:/chilli|schezwan|kadai|kadhai|chettinad|mirchi|peri|hot|spicy|65|dragon|hunan/i,spice:3},
  family:{label:'👨‍👩‍👧 Family feast',words:/family|thali|meals|biryani|paneer|dal|naan|jamun|platter/i,spice:1},
};
function normalizeThaliMood(m){
  const k=String(m||'comfort').toLowerCase().trim();
  if(THALI_MOODS[k])return k;
  if(/khush|party|celebrat|birthday/.test(k))return'celebration';
  if(/thaka|tired|sad|mood kharab|stress|tension/.test(k))return'comfort';
  if(/halka|light|fresh|healthy/.test(k))return'light';
  if(/teekha|mirchi|spicy|masaledar/.test(k))return'spicy';
  if(/parivar|family|sab ke liye/.test(k))return'family';
  throw err(400,'VALIDATION','Please choose a thali mood: celebration, comfort, light, spicy or family.');
}
const THALI_STARTER=/soup|salad|momos|spring roll|dim sum|vada|kebab|crispy|nachos|fries|bruschetta|nuggets|sprout|chilli|65|manchurian|toast|raita|salan|chutney|rasam|dalcha/i;
const THALI_BREAD_RICE=/naan|roti|paratha|rice|bhature|bread|appam|puttu|pita|chawal|dosa|idli|uttapam|noodles|chowmein|pasta|spaghetti/i;
function moodThali(u,{mood='comfort',budgetRupees,budget,people=2,city=null}={}){
  const moodKey=normalizeThaliMood(mood), moodDef=THALI_MOODS[moodKey];
  const budgetPaise=Math.round(Number(budgetRupees??budget??(u.profile.budgetPaise?u.profile.budgetPaise/100:900))*100);
  const ppl=Number(people);
  if(!Number.isInteger(ppl)||ppl<1||ppl>8)
    throw err(400,'VALIDATION','People must be a whole number between 1 and 8.');
  if(!Number.isFinite(budgetPaise)||budgetPaise<14900)
    throw err(400,'VALIDATION','Budget must be at least ₹149 for a Mood Thali. Please increase the budget.');
  if(budgetPaise>100000000)
    throw err(400,'VALIDATION','That budget looks too large. Please enter a budget up to ₹10,00,000.');
  const useCity=city?String(city):u.profile.city;
  const dishScore=d=>d.rating*4+(moodDef.words.test(d.name)?14:0)
    -(moodKey==='light'&&/fried|cheese|butter|cream|pizza|burger|cake|shake/i.test(d.name)?12:0)
    -(moodKey==='spicy'?Math.abs(d.spiceLevel-3)*3:Math.abs(d.spiceLevel-moodDef.spice)*2)
    -(/maggi|hot dog/i.test(d.name)?34:0)
    +(/biryani|paneer|curry|dal|thali|meals|khichdi|rajma|chole|kofta|manchurian|fried rice/i.test(d.name)?10:0);
  const slots=[
    {key:'starter',role:'Starter',icon:'🥟',qty:Math.ceil(ppl/2),test:d=>THALI_STARTER.test(d.name)&&!DRINK_DESSERT.test(d.name)&&!/raita|lassi|curd/i.test(d.name)},
    {key:'main',role:'Main course',icon:'🍛',qty:ppl,test:d=>!THALI_STARTER.test(d.name)&&!THALI_BREAD_RICE.test(d.name)&&!DRINK_DESSERT.test(d.name)},
    {key:'breadRice',role:'Bread / Rice',icon:'🫓',qty:Math.ceil(ppl/2),test:d=>THALI_BREAD_RICE.test(d.name)&&!DRINK_DESSERT.test(d.name)},
    {key:'sweet',role:'Sweet / Drink',icon:'🍮',qty:Math.ceil(ppl/2),test:d=>DRINK_DESSERT.test(d.name)||/raita|lassi|curd|chaas/i.test(d.name)},
  ];
  let best=null;
  for(const r of restaurants){
    if(!r.isOpen||r.city!==useCity)continue;
    const pool=dishes.filter(d=>d.restaurantId===r.id&&d.available&&dishAllowed(u,d));
    const options=slots.map(slot=>{const all=pool.filter(slot.test);
      const byScore=[...all].sort((a,b)=>dishScore(b)-dishScore(a)||a.pricePaise-b.pricePaise).slice(0,4);
      const byPrice=[...all].sort((a,b)=>a.pricePaise-b.pricePaise).slice(0,3);
      return[...new Map([...byScore,...byPrice].map(d=>[d.id,d])).values()]});
    if(!options[1].length)continue; // a thali must have a main course
    const combos=[[]];
    options.forEach((opts,i)=>{
      const next=[];
      for(const combo of combos){
        if(i!==1)next.push([...combo,null]); // optional compartment
        for(const d of opts)next.push([...combo,d]);
      }
      combos.length=0;combos.push(...next.slice(0,4000));
    });
    for(const combo of combos){
      const total=combo.reduce((sum,d,i)=>sum+(d?d.pricePaise*slots[i].qty:0),0);
      if(total>budgetPaise||total===0)continue;
      const filled=combo.filter(Boolean);
      const avgSpice=filled.reduce((sum,d)=>sum+d.spiceLevel,0)/filled.length;
      const score=filled.reduce((sum,d)=>sum+dishScore(d),0)
        +filled.length*70+r.rating*2+(total/budgetPaise)*8-Math.abs(avgSpice-moodDef.spice)*4;
      if(!best||score>best.score)best={score,r,combo,totalPaise:total,avgSpice};
    }
  }
  if(!best)throw err(422,'NO_THALI',
    `Genie could not build a Mood Thali in ${useCity} within ₹${budgetPaise/100} for ${ppl} ${ppl===1?'person':'people'} under your diet/allergy rules. Please increase the budget or change the city.`,
    {city:useCity,budgetPaise,people:ppl,mood:moodKey});
  const whyFor=(slot,d)=>moodDef.words.test(d.name)
    ?`Picked for your ${moodKey} mood — ${d.name} fits it well.`
    :`Balances your ${moodKey} thali from ${best.r.name}.`;
  const compartments=best.combo.map((d,i)=>d?{key:slots[i].key,role:slots[i].role,icon:slots[i].icon,
    qty:slots[i].qty,lineTotalPaise:d.pricePaise*slots[i].qty,why:whyFor(slots[i],d),...dishView(d)}:null).filter(Boolean);
  const thaliScore=Math.max(60,Math.min(99,Math.round(62+compartments.length*6+(best.totalPaise/budgetPaise)*10)));
  const spiceLabel=best.avgSpice<0.8?'Mild 🌿':best.avgSpice<1.8?'Medium 🌶️':'Spicy 🌶️🌶️';
  const badges=['✅ Inside your budget','🟢 Open now',spiceLabel+' balance'];
  if(u.profile.diet&&u.profile.diet!=='any')badges.push('🥗 Fits your '+u.profile.diet+' diet');
  if(u.profile.allergens.length)badges.push('🛡 No '+u.profile.allergens.join(', '));
  return{signature:'Genie Mood Thali',title:`${moodDef.label} Thali for ${ppl} ${ppl===1?'person':'people'}`,
    mood:moodKey,moodLabel:moodDef.label,city:useCity,people:ppl,budgetPaise,
    restaurant:restView(best.r),compartments,totalPaise:best.totalPaise,
    perPersonPaise:Math.round(best.totalPaise/ppl),savedPaise:budgetPaise-best.totalPaise,
    thaliScore,spiceLabel,safetyBadges:badges,
    guardrails:{diet:u.profile.diet,allergens:u.profile.allergens},
    note:'Every compartment passed the same server diet, allergy and budget checks as your cart.'};
}

// ---------- cart ----------
function cartOf(u){if(!carts.has(u.id))carts.set(u.id,{restaurantId:null,items:new Map(),couponCode:null});return carts.get(u.id)}
function cartView(u){
  const c=cartOf(u);const items=[];let subtotal=0;
  for(const[dishId,qty]of c.items){const d=dishById.get(dishId);if(!d)continue;
    const line=d.pricePaise*qty;subtotal+=line;
    items.push({dishId,name:d.name,qty,unitPricePaise:d.pricePaise,lineTotalPaise:line,veg:d.veg,allergens:d.allergens});}
  const r=c.restaurantId?restById.get(c.restaurantId):null;
  return{restaurantId:c.restaurantId,restaurantName:r?r.name:null,items,subtotalPaise:subtotal,couponCode:c.couponCode||null,
    itemCount:items.reduce((s,i)=>s+i.qty,0),currency:'INR'};
}
// Genie AI Cart Check: the AI visible on Cart + Payment pages. Re-checks the
// live cart on the server against the user's CURRENT diet/allergy/budget
// rules (profile may have changed after adding), estimates the final bill
// without creating a confirmation, and suggests the best demo coupon.
function aiCartCheck(u){
  const cart=cartView(u);
  const budgetPaise=u.profile.budgetPaise;
  if(!cart.items.length)return{ai:'Genie AI Cart Check',empty:true,safe:true,itemCount:0,
    subtotalPaise:0,estimatedTotalPaise:0,budgetPaise,withinBudget:true,bestCoupon:null,
    appliedCoupon:null,checks:['Your cart is empty — nothing to check yet.'],
    nextStep:'Next: ask Genie AI for a dish, or open the Wish Jar on the Welcome page.'};
  const checks=[];let safe=true;
  for(const i of cart.items){const d=dishById.get(i.dishId);const r=d?guardReason(u,d):null;
    if(r){safe=false;checks.push('⚠ '+r.message)}}
  if(safe)checks.push(`✅ Diet + allergy safe: every item fits your ${u.profile.diet} diet`
    +(u.profile.allergens.length?` and avoids ${u.profile.allergens.join(', ')}`:'')+'.');
  const rest=restById.get(cart.restaurantId);
  if(rest&&!rest.isOpen){safe=false;checks.push(`⚠ ${rest.name} is closed now and cannot take this order.`)}
  else if(rest)checks.push(`✅ ${rest.name} is open · ETA about ${rest.etaMins} min.`);
  let deliveryFeePaise=cart.subtotalPaise>=49900?0:(rest?rest.deliveryFeePaise:0);
  const coupon=cart.couponCode?COUPONS[cart.couponCode]:null;
  let discountPaise=0;
  if(coupon&&cart.subtotalPaise>=coupon.minSubtotalPaise){
    if(coupon.type==='percent')discountPaise=Math.min(Math.round(cart.subtotalPaise*coupon.percent/100),coupon.capPaise);
    if(coupon.type==='free_delivery'){discountPaise=deliveryFeePaise;deliveryFeePaise=0;}}
  const taxesPaise=Math.round((cart.subtotalPaise-discountPaise)*0.05);
  const estimatedTotalPaise=cart.subtotalPaise-discountPaise+deliveryFeePaise+taxesPaise;
  const withinBudget=budgetPaise==null||estimatedTotalPaise<=budgetPaise;
  if(budgetPaise==null)checks.push('ℹ No budget set in your profile — Genie cannot check the budget.');
  else if(withinBudget)checks.push(`✅ Budget safe: estimated total ₹${(estimatedTotalPaise/100).toFixed(2)} is inside your ₹${budgetPaise/100} budget.`);
  else checks.push(`⚠ Budget exceeded: estimated total ₹${(estimatedTotalPaise/100).toFixed(2)} is above your ₹${budgetPaise/100} budget. Genie will ask you to confirm before ordering.`);
  if(estimatedTotalPaise>200000)
    checks.push(`⚠ High-value order: estimated total ₹${(estimatedTotalPaise/100).toFixed(2)} is above ₹2,000, so Genie will ask you to confirm one extra time before placing it.`);
  if(rest&&cart.subtotalPaise<rest.minOrderPaise)
    checks.push(`⚠ Minimum order for ${rest.name} is ₹${rest.minOrderPaise/100} — add ₹${((rest.minOrderPaise-cart.subtotalPaise)/100).toFixed(2)} more.`);
  let bestCoupon=null;
  for(const cp of Object.values(COUPONS)){
    if(cart.couponCode===cp.code||cart.subtotalPaise<cp.minSubtotalPaise)continue;
    const savingPaise=cp.type==='percent'
      ?Math.min(Math.round(cart.subtotalPaise*cp.percent/100),cp.capPaise):deliveryFeePaise;
    if(savingPaise>0&&(!bestCoupon||savingPaise>bestCoupon.savingPaise))
      bestCoupon={code:cp.code,description:cp.description,savingPaise};}
  if(cart.couponCode)checks.push(`🎟 Coupon ${cart.couponCode} is applied.`);
  else if(bestCoupon)checks.push(`🎟 Genie suggests coupon ${bestCoupon.code} (${bestCoupon.description}) — it can save about ₹${(bestCoupon.savingPaise/100).toFixed(2)}.`);
  return{ai:'Genie AI Cart Check',empty:false,safe:safe&&withinBudget,itemCount:cart.itemCount,
    restaurantName:cart.restaurantName,subtotalPaise:cart.subtotalPaise,discountPaise,
    deliveryFeePaise,taxesPaise,estimatedTotalPaise,budgetPaise,withinBudget,
    appliedCoupon:cart.couponCode||null,bestCoupon,checks,
    nextStep:withinBudget?'Next: tap Checkout → Payment, check the bill, then pay (DEMO).'
      :'Next: remove an item, raise your budget, or confirm the higher total at checkout.'};
}
function addToCart(u,{dishId,quantity=1,replaceCart=false}={}){
  const d=dishById.get(dishId);
  if(!d)throw err(404,'DISH_NOT_FOUND','This dish was not found. Please open the menu and tap a dish again.');
  const rest=restById.get(d.restaurantId);
  if(rest&&!rest.isOpen)throw err(422,'RESTAURANT_CLOSED',
    `${rest.name} is closed and cannot take orders.`,{restaurantId:rest.id});
  if(!d.available)throw err(422,'DISH_UNAVAILABLE',`${d.name} is currently unavailable`);
  const qty=Number(quantity);
  if(!Number.isInteger(qty)||qty<1||qty>10)throw err(400,'VALIDATION','Quantity must be a whole number between 1 and 10.');
  guardDish(u,d);
  const c=cartOf(u);
  if(c.restaurantId&&c.restaurantId!==d.restaurantId){
    if(!replaceCart)throw err(409,'CART_RESTAURANT_CONFLICT',
      `Cart already has items from ${restById.get(c.restaurantId).name}. Clear it or pass replaceCart:true to switch.`,
      {currentRestaurantId:c.restaurantId,newRestaurantId:d.restaurantId});
    c.items.clear();c.couponCode=null;
  }
  c.restaurantId=d.restaurantId;
  const next=(c.items.get(dishId)||0)+qty;
  if(next>10)throw err(422,'QUANTITY_LIMIT','You can order at most 10 of one dish.');
  c.items.set(dishId,next);
  persist();return cartView(u);
}
function setQty(u,{dishId,quantity}={}){
  const c=cartOf(u);const qty=Number(quantity);
  if(!Number.isInteger(qty)||qty<0)throw err(400,'VALIDATION','Quantity must be a whole number between 0 and 10.');
  if(!c.items.has(dishId))throw err(404,'NOT_IN_CART','This dish is not in your cart.');
  if(qty>(c.items.get(dishId)||0)){const d=dishById.get(dishId);const rest=d?restById.get(d.restaurantId):null;
    if(rest&&!rest.isOpen)throw err(422,'RESTAURANT_CLOSED',`${rest.name} is closed and cannot take orders.`,{restaurantId:rest.id});
    if(d&&!d.available)throw err(422,'DISH_UNAVAILABLE',`${d.name} is currently unavailable`);
    if(d)guardDish(u,d);} // increasing qty re-checks current diet/allergy rules
  if(qty<=0)c.items.delete(dishId);else if(qty>10)throw err(422,'QUANTITY_LIMIT','You can order at most 10 of one dish.');
  else c.items.set(dishId,qty);
  if(c.items.size===0){c.restaurantId=null;c.couponCode=null;}
  persist();return cartView(u);
}
function clearCart(u){const c=cartOf(u);c.items.clear();c.restaurantId=null;c.couponCode=null;persist();return cartView(u)}

// ---------- orders ----------
function cartHash(cart){return crypto.createHash('sha256')
  .update(JSON.stringify([cart.restaurantId,cart.items.map(i=>[i.dishId,i.qty])])).digest('hex')}
function listOffers(){return Object.values(COUPONS)}
function applyCoupon(u,code){const c=cartOf(u);const key=String(code||'').trim().toUpperCase();if(!key)throw err(400,'VALIDATION','Please enter a coupon code first, for example GENIE10.');const cp=COUPONS[key];if(!cp)throw err(422,'COUPON_INVALID',`Coupon ${key} is not valid. Try GENIE10, FIRST50 or FREEDEL.`);const cart=cartView(u);if(cart.subtotalPaise<cp.minSubtotalPaise)throw err(422,'COUPON_MIN_ORDER',`${key} needs a cart subtotal of at least ₹${cp.minSubtotalPaise/100}. Add a little more food first.`,{minSubtotalPaise:cp.minSubtotalPaise});c.couponCode=key;metrics.couponsApplied++;persist();return{cart:cartView(u),coupon:cp}}
function previewOrder(u,opts={}){
  const cart=cartView(u);
  if(!cart.items.length)throw err(422,'CART_EMPTY','Your cart is empty. Add a dish first, then checkout.');
  const r=restById.get(cart.restaurantId);
  if(!r.isOpen)throw err(422,'RESTAURANT_CLOSED',
    `${r.name} is closed and cannot take orders.`,{restaurantId:r.id});
  for(const i of cart.items)guardDish(u,dishById.get(i.dishId)); // profile may have changed after adding
  if(cart.subtotalPaise<r.minOrderPaise)throw err(422,'MIN_ORDER_NOT_MET',
    `Minimum order for ${r.name} is ₹${r.minOrderPaise/100}; cart subtotal is ₹${cart.subtotalPaise/100}. Add a little more.`,
    {minOrderPaise:r.minOrderPaise,subtotalPaise:cart.subtotalPaise});
  let deliveryFeePaise=cart.subtotalPaise>=49900?0:r.deliveryFeePaise;
  const coupon=cart.couponCode?COUPONS[cart.couponCode]:null;
  let discountPaise=0;const couponStale=coupon&&cart.subtotalPaise<coupon.minSubtotalPaise;
  if(coupon&&!couponStale){
    if(coupon.type==='percent')discountPaise=Math.min(Math.round(cart.subtotalPaise*coupon.percent/100),coupon.capPaise);
    if(coupon.type==='free_delivery'){discountPaise=deliveryFeePaise;deliveryFeePaise=0;}}
  const taxesPaise=Math.round((cart.subtotalPaise-discountPaise)*0.05);
  const totalPaise=cart.subtotalPaise-discountPaise+deliveryFeePaise+taxesPaise;
  let scheduledFor=null;
  if(opts.scheduledFor){const d=new Date(opts.scheduledFor);if(isNaN(d)||d.getTime()<Date.now()-60000)throw err(400,'VALIDATION','Please choose a future date and time for the scheduled order.');scheduledFor=d.toISOString();}
  if(opts.addressId&&!(u.addresses||[]).some(a=>a.id===opts.addressId))
    throw err(404,'ADDRESS_NOT_FOUND','That delivery address was not found. Please choose another address.');
  const addr=(u.addresses||[]).find(a=>a.id===(opts.addressId||u.defaultAddressId));
  const warnings=[];
  if(couponStale)warnings.push({code:'COUPON_MIN_ORDER',message:`Coupon ${coupon.code} needs subtotal ₹${coupon.minSubtotalPaise/100}; discount not applied`});
  if(u.profile.budgetPaise!=null&&totalPaise>u.profile.budgetPaise)
    warnings.push({code:'BUDGET_EXCEEDED',message:`Total ₹${totalPaise/100} exceeds your budget of ₹${u.profile.budgetPaise/100}`,
      totalPaise,budgetPaise:u.profile.budgetPaise});
  if(totalPaise>200000) // ₹2,000 se upar: extra confirmation, server-side
    warnings.push({code:'HIGH_VALUE_CONFIRMATION',
      message:`This is a high-value order of ₹${(totalPaise/100).toFixed(2)} (above ₹2,000). Please confirm again before the order is placed.`,
      totalPaise,thresholdPaise:200000});
  // Confirmation id is generated and checked in code, never by the model.
  const confirmation_id='conf_'+crypto.randomBytes(12).toString('hex');
  confirmations.set(confirmation_id,{userId:u.id,cartHash:cartHash(cart),totalPaise,scheduledFor,addressId:addr?addr.id:null,couponCode:cart.couponCode,discountPaise,restaurantName:r.name,items:cart.items.map(i=>({name:i.name,qty:i.qty})),
    budgetWarned:false,highValueWarned:false,expiresAt:Date.now()+10*60*1000});
  const bill={items:cart.items,subtotalPaise:cart.subtotalPaise,discountPaise,couponCode:couponStale?null:cart.couponCode,deliveryFeePaise,
    taxesPaise,totalPaise,currency:'INR'};
  return{...cart,couponCode:couponStale?null:cart.couponCode,discountPaise,deliveryFeePaise,taxesPaise,totalPaise,bill,warnings,scheduledFor,
    confirmation_id,confirmationId:confirmation_id,
    etaMins:r.deliveryTimeMins,address:addr?`${addr.label}: ${addr.line}${addr.city&&!String(addr.line).toLowerCase().includes(String(addr.city).toLowerCase())?', '+addr.city:''}`:u.profile.address,addressId:addr?addr.id:null,requiresConfirmation:true};
}
const LIFECYCLE=['placed','accepted','preparing','on_the_way','delivered'];
const STATUS_LABEL={placed:'placed',accepted:'accepted',preparing:'preparing',
  on_the_way:'on the way',delivered:'delivered',cancelled:'cancelled'};
const STATUS_CODE={placed:'PLACED',accepted:'ACCEPTED',preparing:'PREPARING',on_the_way:'OUT_FOR_DELIVERY',delivered:'DELIVERED',cancelled:'CANCELLED'};
function orderView(o){return{...o,statusCode:STATUS_CODE[o.status]||o.status.toUpperCase(),statusLabel:STATUS_LABEL[o.status]||o.status,
  items:o.items.map(i=>({...i}))}}
// place_order accepts ONLY the confirmation_id issued by preview_order.
// A bare {confirm:true} flag is not a bypass.
function placeOrder(u,args={}){
  const confirmation_id=args.confirmation_id||args.confirmationId;
  if(!confirmation_id)throw err(422,'CONFIRMATION_REQUIRED',
    'Order not placed yet. Please check your bill first on the Cart page (tap Checkout), then confirm.');
  const conf=confirmations.get(confirmation_id);
  if(!conf||conf.userId!==u.id||Date.now()>conf.expiresAt){
    confirmations.delete(confirmation_id);
    throw err(422,'CONFIRMATION_INVALID',
      'Your bill confirmation has expired. Go back to Cart, tap Checkout to make a fresh bill, then pay again.');
  }
  const preview=previewOrder(u,{scheduledFor:conf.scheduledFor,addressId:conf.addressId}); // re-checks closed/min-order; issues a fresh id too
  confirmations.delete(preview.confirmation_id); // keep only the caller's id live
  if(cartHash(preview)!==conf.cartHash||preview.totalPaise!==conf.totalPaise)
    throw err(422,'CONFIRMATION_INVALID',
      'Your cart changed after the bill was made. Go back to Cart, tap Checkout to see the new bill, then pay again.');
  const over=preview.warnings.find(w=>w.code==='BUDGET_EXCEEDED');
  if(over&&!conf.budgetWarned){
    conf.budgetWarned=true; // user must be warned and ask again before exceeding
    throw err(422,'BUDGET_EXCEEDED',
      over.message+'. Your order is NOT placed yet. Confirm again — tap Pay once more — only if you agree to spend above your budget.',over);
  }
  if(preview.totalPaise>200000&&!conf.highValueWarned){
    conf.highValueWarned=true; // ₹3,000 jaisi badi rakam: ek extra saaf confirmation
    throw err(422,'HIGH_VALUE_CONFIRMATION_REQUIRED',
      `This is a high-value order of ₹${(preview.totalPaise/100).toFixed(2)} (above ₹2,000). The order is NOT placed yet. Please confirm again — tap Pay once more — if you really want to place it.`,
      {totalPaise:preview.totalPaise,thresholdPaise:200000});
  }
  // re-check guardrails at order time (profile may have changed after adding)
  for(const i of preview.items)guardDish(u,dishById.get(i.dishId));
  let payment=null;
  const paymentId=args.paymentId||args.payment_id;
  if(paymentId){
    payment=payments.get(paymentId);
    if(!payment||payment.userId!==u.id||payment.used||payment.confirmationId!==confirmation_id
      ||payment.amountPaise!==preview.totalPaise)
      throw err(422,'PAYMENT_INVALID','The demo payment does not match this bill. Go back to Cart, tap Checkout for a fresh bill, then pay again.');
  }
  confirmations.delete(confirmation_id); // single-use
  // Chat/MCP se order: payment page nahi aaya, phir bhi transaction history
  // me record bane — Cash on Delivery (DEMO), paisa kata nahi dikhega.
  if(!payment){
    payment={id:`pay_demo_${String(++paymentSeq).padStart(4,'0')}`,userId:u.id,
      confirmationId:confirmation_id,method:'cod',
      provider:'Cash on Delivery (DEMO) — ordered via Genie chat',
      amountPaise:preview.totalPaise,currency:'INR',demo:true,used:false,
      orderId:null,status:'demo_cod',createdAt:istNow(),restaurantName:preview.restaurantName,items:preview.items.map(i=>({name:i.name,qty:i.qty})),
      message:'This is a DEMO transaction — no real money was charged.'};
    payments.set(payment.id,payment);
  }
  // Payment tabhi "paid" banta hai jab order asal me ban jaye — usse pehle pending.
  if(payment){payment.status=payment.method==='cod'?'demo_cod':'demo_paid';payment.restaurantName=preview.restaurantName;payment.items=preview.items.map(i=>({name:i.name,qty:i.qty}))}
  const o={id:`order_${String(++orderSeq).padStart(4,'0')}`,userId:u.id,
    payment:payment?{id:payment.id,provider:payment.provider,method:payment.method,
      amountPaise:payment.amountPaise,status:payment.status,demo:true,createdAt:payment.createdAt}:null,
    restaurantId:preview.restaurantId,restaurantName:preview.restaurantName,items:preview.items,
    subtotalPaise:preview.subtotalPaise,discountPaise:preview.discountPaise||0,couponCode:preview.couponCode||null,deliveryFeePaise:preview.deliveryFeePaise,scheduledFor:preview.scheduledFor||null,
    taxesPaise:preview.taxesPaise,totalPaise:preview.totalPaise,currency:'INR',
    status:'placed',address:preview.address,etaMins:preview.etaMins,
    placedAt:istNow(),updatedAt:istNow(),
    history:[{status:'placed',at:istNow()}]};
  orders.set(o.id,o);metrics.ordersPlaced++;if(payment){payment.used=true;payment.orderId=o.id}clearCart(u);persist();
  return orderView(o);
}
function getOrder(u,orderId){
  const o=orders.get(orderId);
  if(!o||o.userId!==u.id)throw err(404,'ORDER_NOT_FOUND','This order was not found in your account.');
  return o;
}
function getOrderStatus(u,orderId){const o=getOrder(u,orderId);
  return{orderId:o.id,status:o.status,statusCode:STATUS_CODE[o.status]||o.status.toUpperCase(),statusLabel:STATUS_LABEL[o.status]||o.status,restaurantName:o.restaurantName,totalPaise:o.totalPaise,
    etaMins:o.etaMins,placedAt:o.placedAt,updatedAt:o.updatedAt,history:o.history}}
function advanceOrder(u,orderId){ // demo/eval lifecycle driver
  const o=getOrder(u,orderId);
  if(o.status==='cancelled')throw err(422,'ORDER_CANCELLED','This order is cancelled, so it cannot move forward.');
  const i=LIFECYCLE.indexOf(o.status);
  if(i>=LIFECYCLE.length-1)throw err(422,'ALREADY_DELIVERED','This order is already delivered.');
  o.status=LIFECYCLE[i+1];o.updatedAt=istNow();o.history.push({status:o.status,at:o.updatedAt});
  persist();return getOrderStatus(u,orderId);
}
function cancelOrder(u,orderId){
  const o=getOrder(u,orderId);
  if(o.status==='cancelled')
    throw err(422,'CANNOT_CANCEL','This order is already CANCELLED. It cannot be cancelled again.');
  if(!['placed','accepted'].includes(o.status))
    throw err(422,'CANNOT_CANCEL',`This order is ${o.status} now, so it cannot be cancelled. Only placed or accepted orders can be cancelled.`);
  o.status='cancelled';o.updatedAt=istNow();o.history.push({status:'cancelled',at:o.updatedAt});
  let cancelNote='';
  if(o.payment){ // DEMO transaction history me sahi status save rahega
    if(o.payment.method==='cod'){ // COD me paisa kata hi nahi — refund ka jhooth nahi
      o.payment={...o.payment,status:'demo_cancelled',cancelledAt:o.updatedAt};
      const p=payments.get(o.payment.id);
      if(p){p.status='demo_cancelled';p.cancelledAt=o.updatedAt;}
      cancelNote=' Cash on Delivery (DEMO) tha, koi paisa kata nahi tha.';
    }else{
      o.payment={...o.payment,status:'demo_refunded',refundedAt:o.updatedAt};
      const p=payments.get(o.payment.id);
      if(p){p.status='demo_refunded';p.refundedAt=o.updatedAt;}
      cancelNote=' Your DEMO payment is marked refunded in transaction history. No real money was charged.';
    }
  }
  persist();return{...getOrderStatus(u,orderId),payment:o.payment||null,
    message:'Order cancelled successfully.'+cancelNote};
}
// Transaction history: har demo payment save rehta hai — order, method,
// amount, status aur date/time ke saath. Sirf apni history dikhti hai.
function listTransactions(u){
  const txns=[...payments.values()].filter(p=>p.userId===u.id)
    .sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))||b.id.localeCompare(a.id))
    .map(p=>{const o=p.orderId?orders.get(p.orderId):null;return{
      id:p.id,orderId:p.orderId||null,
      restaurantName:(o?o.restaurantName:p.restaurantName)||null,
      items:(o?o.items.map(i=>({name:i.name,qty:i.qty})):p.items)||[],
      orderStatus:o?o.status:null,orderDeleted:!!(p.orderId&&!o),
      provider:p.provider,method:p.method,
      amountPaise:p.amountPaise,currency:p.currency,status:p.status,demo:true,
      createdAt:p.createdAt,refundedAt:p.refundedAt||null,cancelledAt:p.cancelledAt||null,expiredAt:p.expiredAt||null,
      note:'DEMO transaction — no real money was charged.'};});
  const sum=st=>txns.filter(t=>t.status===st).reduce((s,t)=>s+t.amountPaise,0);
  return{transactions:txns,count:txns.length,
    // Sirf asal me bane order ki payment paid gini jati hai; pending/COD/refunded nahi.
    totalPaidPaise:sum('demo_paid'),totalRefundedPaise:sum('demo_refunded'),
    paidCount:txns.filter(t=>t.status==='demo_paid').length,
    pendingCount:txns.filter(t=>t.status==='demo_pending').length,
    refundedCount:txns.filter(t=>t.status==='demo_refunded').length,
    expiredCount:txns.filter(t=>t.status==='demo_expired').length};
}
function listOrders(u){return[...orders.values()].filter(o=>o.userId===u.id).sort((a,b)=>b.id.localeCompare(a.id)).map(orderView)}
function getOrderDetail(u,orderId){return orderView(getOrder(u,orderId))} // full receipt data
function deleteOrder(u,orderId){
  const o=getOrder(u,orderId);
  if(!['delivered','cancelled'].includes(o.status))
    throw err(422,'CANNOT_DELETE_ORDER',`A ${o.status} order cannot be deleted yet. Cancel it first, if cancelling is allowed.`);
  if(o.payment){const p=payments.get(o.payment.id);if(p){p.restaurantName=p.restaurantName||o.restaurantName;p.items=p.items||o.items.map(i=>({name:i.name,qty:i.qty}));}}
  orders.delete(orderId);persist();
  return{ok:true,deletedOrderId:orderId,message:'Removed from your order history.'};
}
function deleteAccount(u,body={}){
  if(u.email==='demo@twiggy.in')
    throw err(403,'DEMO_ACCOUNT_PROTECTED','The demo account cannot be deleted. Please create your own account to try this.');
  if(String(body.confirmation||'').trim()!=='DELETE')
    throw err(400,'CONFIRMATION_REQUIRED','Type DELETE in capital letters to delete your account.');
  if(u.passwordHash&&!body.password)
    throw err(400,'PASSWORD_REQUIRED','Enter your password to delete your account.');
  if(u.passwordHash&&!verifyPassword(body.password,u.passwordHash))
    throw err(401,'INVALID_CREDENTIALS','That password is incorrect. Your account was not deleted.');
  let deletedOrders=0,deletedTransactions=0;
  for(const[oid,o]of orders)if(o.userId===u.id){orders.delete(oid);deletedOrders++}
  for(const[pid,pay]of payments)if(pay.userId===u.id){payments.delete(pid);deletedTransactions++}
  for(const[cid,c]of confirmations)if(c.userId===u.id)confirmations.delete(cid);
  for(const[k,v]of resetTokens)if(v.userId===u.id)resetTokens.delete(k);
  if(u.phone)otpChallenges.delete(u.phone);
  for(const[code,g]of groups){
    if(g.hostId===u.id)groups.delete(code);
    else g.members.delete(u.id);
  }
  carts.delete(u.id);
  if(u.email)byEmail.delete(u.email);
  if(u.googleId)byGoogleId.delete(u.googleId);
  if(u.phone)byPhone.delete(u.phone);
  users.delete(u.id);persist();
  return{ok:true,deletedOrders,deletedTransactions,message:'Your account, cart, orders and transactions have been deleted.'};
}

// ---------- live tracking + preference memory ----------
function trackOrder(u,orderId){
  const o=getOrder(u,orderId);
  // Simulator: one lifecycle stage every 45s unless already delivered/cancelled.
  if(!['delivered','cancelled'].includes(o.status)){
    const ageMs=Date.now()-new Date(o.placedAt).getTime();
    const target=Math.min(LIFECYCLE.length-1,Math.floor(ageMs/45000));
    while(LIFECYCLE.indexOf(o.status)<target){
      o.status=LIFECYCLE[LIFECYCLE.indexOf(o.status)+1];
      o.updatedAt=istNow();o.history.push({status:o.status,at:o.updatedAt});}persist();
  }
  const idx=o.status==='cancelled'?-1:LIFECYCLE.indexOf(o.status);
  const progressPercent=o.status==='cancelled'?0:Math.round(idx/(LIFECYCLE.length-1)*100);
  return{orderId:o.id,status:o.status,statusCode:STATUS_CODE[o.status]||o.status.toUpperCase(),statusLabel:STATUS_LABEL[o.status]||o.status,
    restaurantName:o.restaurantName,totalPaise:o.totalPaise,etaMins:o.etaMins,etaIsEstimate:true,address:o.address||null,
    // Sach label: ye lifecycle simulator hai, asli kitchen/rider GPS nahi.
    trackingMode:'simulated_demo',isRealGps:false,riderLocation:null,
    locationNote:'DEMO simulated tracking — asli rider GPS ya location permission nahi hai. ETA sirf andaza hai.',
    route:{from:o.restaurantName,to:o.address||u.profile.city||'Home',progressPercent,simulated:true},
    payment:o.payment||null,progressPercent,
    currentStage:o.status,
    nextStageInSecs:['delivered','cancelled'].includes(o.status)?null:
      Math.max(0,45-Math.floor(((Date.now()-new Date(o.placedAt).getTime())%45000)/1000)),
    stages:LIFECYCLE.map(st=>({status:st,statusCode:STATUS_CODE[st],label:STATUS_LABEL[st],
      done:idx>=LIFECYCLE.indexOf(st),current:st===o.status,
      at:(o.history.find(h=>h.status===st)||{}).at||null})),
    history:o.history,placedAt:o.placedAt,updatedAt:o.updatedAt};
}
function preferences(u){
  const mine=[...orders.values()].filter(o=>o.userId===u.id&&o.status!=='cancelled');
  const restCount={},dishCount={};
  for(const o of mine){restCount[o.restaurantId]=(restCount[o.restaurantId]||0)+1;
    for(const i of o.items)dishCount[i.dishId]=(dishCount[i.dishId]||0)+i.qty;}
  const favRestId=Object.keys(restCount).sort((a,b)=>restCount[b]-restCount[a])[0]||null;
  const favDishes=Object.entries(dishCount).sort((a,b)=>b[1]-a[1]).slice(0,5)
    .map(([dishId,count])=>{const d=dishById.get(dishId);
      return d?{dishId,name:d.name,restaurantId:d.restaurantId,pricePaise:d.pricePaise,timesOrdered:count}:null}).filter(Boolean);
  const last=mine[mine.length-1]||null;
  return{orderCount:mine.length,
    favouriteRestaurant:favRestId?{id:favRestId,name:restById.get(favRestId).name,orders:restCount[favRestId]}:null,
    favouriteDishes:favDishes,
    usual:last?{orderId:last.id,restaurantId:last.restaurantId,restaurantName:last.restaurantName,
      items:last.items,totalPaise:last.totalPaise}:null};
}
function reorder(u,orderId){
  const src=orderId?getOrder(u,orderId):null;
  const last=src||[...orders.values()].filter(o=>o.userId===u.id&&o.status!=='cancelled').pop();
  if(!last)throw err(404,'NO_PAST_ORDER','You have no past order to reorder yet. Place your first order, then this will work.');
  const rest=restById.get(last.restaurantId);
  if(rest&&!rest.isOpen)throw err(422,'RESTAURANT_CLOSED',`${rest.name} is closed and cannot take orders.`,{restaurantId:rest.id});
  for(const i of last.items){const d=dishById.get(i.dishId);if(!d||!d.available)throw err(422,'DISH_UNAVAILABLE','A dish from your usual order is unavailable right now. Please order something else.');guardDish(u,d);}
  clearCart(u);
  for(const i of last.items)addToCart(u,{dishId:i.dishId,quantity:i.qty}); // guardrails re-checked
  return{reorderedFrom:last.id,cart:cartView(u)};
}

// ---------- address book ----------
function listAddresses(u){return{addresses:u.addresses||[],defaultAddressId:u.defaultAddressId}}
function addAddress(u,{label,line,city,makeDefault}={}){if(!line||!String(line).trim())throw err(400,'VALIDATION','Please enter your full address line.');
 const a={id:`addr_${++addrSeq}`,label:String(label||'Home').slice(0,30),line:String(line).trim(),city:String(city||u.profile.city)};
 u.addresses.push(a);if(makeDefault||!u.defaultAddressId){u.defaultAddressId=a.id;u.profile.address=a.line;u.profile.city=a.city}persist();return listAddresses(u)}
function deleteAddress(u,id){const i=(u.addresses||[]).findIndex(a=>a.id===id);if(i<0)throw err(404,'ADDRESS_NOT_FOUND','That delivery address was not found. Please choose another address.');
 u.addresses.splice(i,1);if(u.defaultAddressId===id)u.defaultAddressId=u.addresses[0]?u.addresses[0].id:null;persist();return listAddresses(u)}
function setDefaultAddress(u,id){const a=(u.addresses||[]).find(x=>x.id===id);if(!a)throw err(404,'ADDRESS_NOT_FOUND','That delivery address was not found. Please choose another address.');
 u.defaultAddressId=id;u.profile.address=a.line;u.profile.city=a.city;persist();return listAddresses(u)}
// ---------- group orders (shared link) ----------
function groupView(g){const items=[];let subtotal=0;for(const[dishId,e]of g.items){const d=dishById.get(dishId);if(!d)continue;
 const line=d.pricePaise*e.qty;subtotal+=line;items.push({dishId,name:d.name,qty:e.qty,addedBy:e.addedBy,unitPricePaise:d.pricePaise,lineTotalPaise:line})}
 const r=g.restaurantId?restById.get(g.restaurantId):null;
 return{code:g.code,sharePath:`/?group=${g.code}`,hostId:g.hostId,hostName:g.hostName,restaurantId:g.restaurantId,
  restaurantName:r?r.name:null,members:[...g.members.values()],items,subtotalPaise:subtotal,
  itemCount:items.reduce((s,i)=>s+i.qty,0),status:g.status,createdAt:g.createdAt}}
function createGroup(u,{restaurantId}={}){const cart=cartView(u);const rid=restaurantId||cart.restaurantId;
 if(rid&&!restById.get(rid))throw err(404,'RESTAURANT_NOT_FOUND','This restaurant was not found. Please search again.');
 let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(groups.has(code));
 const g={code,hostId:u.id,hostName:u.name,restaurantId:rid||null,members:new Map([[u.id,{id:u.id,name:u.name,host:true}]]),
  items:new Map(),status:'open',createdAt:istNow()};
 if(cart.restaurantId===rid)for(const i of cart.items)g.items.set(i.dishId,{qty:i.qty,addedBy:u.name});
 groups.set(code,g);metrics.groupOrders++;persist();return groupView(g)}
function getGroup(code){const g=groups.get(String(code||'').toUpperCase());if(!g)throw err(404,'GROUP_NOT_FOUND','This group order was not found. Please check the group code.');return g}
function joinGroup(u,code){const g=getGroup(code);if(g.status!=='open')throw err(422,'GROUP_CLOSED','This group order is closed. Please create a new group.');
 g.members.set(u.id,{id:u.id,name:u.name,host:u.id===g.hostId});persist();return groupView(g)}
function groupAdd(u,code,{dishId,quantity=1}={}){const g=getGroup(code);joinGroup(u,code);
 const d=dishById.get(dishId);if(!d)throw err(404,'DISH_NOT_FOUND','This dish was not found. Please open the menu and tap a dish again.');
 const rest=restById.get(d.restaurantId);if(rest&&!rest.isOpen)throw err(422,'RESTAURANT_CLOSED',`${rest.name} is closed and cannot take orders.`);
 if(!d.available)throw err(422,'DISH_UNAVAILABLE',`${d.name} is currently unavailable`);
 guardDish(u,d); // each member's own allergen/diet rules apply
 if(g.restaurantId&&g.restaurantId!==d.restaurantId)throw err(409,'CART_RESTAURANT_CONFLICT','The group cart is for one restaurant only. Please add dishes from the same restaurant.');
 g.restaurantId=d.restaurantId;const qty=Number(quantity);if(!Number.isInteger(qty)||qty<1||qty>10)throw err(400,'VALIDATION','Quantity must be a whole number between 1 and 10.');
 const cur=g.items.get(dishId)||{qty:0,addedBy:u.name};cur.qty=Math.min(10,cur.qty+qty);cur.addedBy=u.name;g.items.set(dishId,cur);
 persist();return groupView(g)}
function groupCheckout(u,code){const g=getGroup(code);if(g.hostId!==u.id)throw err(403,'NOT_HOST','Only the group host can checkout. Please ask the host to place the order.');
 if(!g.items.size)throw err(422,'CART_EMPTY','The group cart is empty. Add a dish first, then checkout.');
 const grest=g.restaurantId?restById.get(g.restaurantId):null;
 if(grest&&!grest.isOpen)throw err(422,'RESTAURANT_CLOSED',`${grest.name} is closed and cannot take orders.`);
 for(const dishId of g.items.keys()){const d=dishById.get(dishId);
   if(!d||!d.available)throw err(422,'DISH_UNAVAILABLE','A dish in the group cart is unavailable right now.');guardDish(u,d);}
 clearCart(u);for(const[dishId,e]of g.items)addToCart(u,{dishId,quantity:e.qty});
 g.status='checked_out';persist();return{group:groupView(g),cart:cartView(u)}}

// ---------- DEMO payment (Paytm-style UI; NO real money moves) ----------
const PAY_METHODS={paytm:'Paytm (DEMO)',upi:'UPI (DEMO)',card:'Card (DEMO)',cod:'Cash on Delivery (DEMO)'};
function expireStalePending(u,keepConfirmationId){
  // Purana bill chhod kar naya bill pay karne par purana pending hamesha
  // pending na atke — expired mark karo, paisa kata nahi tha.
  let changed=false;
  for(const p of payments.values())
    if(p.userId===u.id&&!p.used&&p.status==='demo_pending'&&p.confirmationId!==keepConfirmationId){
      p.status='demo_expired';p.expiredAt=istNow();changed=true;}
  if(changed)persist();
}
function payDemo(u,args={}){
  const method=String(args.method||'paytm').toLowerCase();
  if(!PAY_METHODS[method])throw err(400,'VALIDATION','Please choose a payment method: Paytm, UPI, Card or Cash on Delivery.');
  const confirmation_id=args.confirmation_id||args.confirmationId;
  const conf=confirmation_id?confirmations.get(confirmation_id):null;
  if(!conf||conf.userId!==u.id||Date.now()>conf.expiresAt)
    throw err(422,'CONFIRMATION_INVALID','Please check your bill first — it has expired or was not made yet. Go back to Cart, tap Checkout to make a fresh bill, then pay.');
  // Ek bill = ek hi payment record. Dobara Pay dabane ya method badalne par
  // wahi record update hota hai, duplicate transaction nahi banta. Order
  // bane tak status pending rehta hai — paid tabhi jab order place ho jaye.
  expireStalePending(u,confirmation_id);
  const existing=[...payments.values()].find(p=>p.userId===u.id&&!p.used&&p.confirmationId===confirmation_id);
  if(existing){existing.method=method;existing.provider=PAY_METHODS[method];
    existing.amountPaise=conf.totalPaise;existing.status='demo_pending';existing.restaurantName=conf.restaurantName||existing.restaurantName||null;existing.items=conf.items||existing.items||[];persist();return existing}
  const payment={id:`pay_demo_${String(++paymentSeq).padStart(4,'0')}`,userId:u.id,
    confirmationId:confirmation_id,method,provider:PAY_METHODS[method],
    amountPaise:conf.totalPaise,currency:'INR',demo:true,used:false,orderId:null,
    status:'demo_pending',createdAt:istNow(),restaurantName:conf.restaurantName||null,items:conf.items||[],
    message:'This is a DEMO payment — No real money was charged and no real Paytm transaction happened. It completes when your order is placed.'};
  payments.set(payment.id,payment);persist();
  return payment;
}
function maskEmail(e){if(!e)return 'guest';const[a,b]=e.split('@');return (a.slice(0,2)+'***@'+(b||''))}
// Demo admin overview: logged-in account only, emails masked, clearly demo data.
function adminOverview(u){
  if(!u.email&&!u.phoneVerified)throw err(403,'ADMIN_LOGIN_REQUIRED','Please log in first to open the Admin dashboard.');
  const os=[...orders.values()].sort((a,b)=>b.id.localeCompare(a.id));
  const info=persistenceInfo();
  return{demo:true,note:'DEMO admin dashboard — demo data only, not real business data.',
    dataMode:{mode:info.mode,mongoConnected:info.mongoConnected,
      label:info.mongoConnected?'MongoDB connected':'File data mode',
      users:users.size,orders:orders.size,transactions:payments.size,carts:carts.size},
    metrics:metricsView(),stats:registrationStats(),
    recentOrders:os.slice(0,10).map(o=>({id:o.id,restaurantName:o.restaurantName,totalPaise:o.totalPaise,
      status:o.status,placedAt:o.placedAt,payment:o.payment?o.payment.provider:'Mock (chat/MCP)'})),
    users:[...users.values()].slice(-10).reverse().map(x=>({name:x.name,email:maskEmail(x.email),createdAt:x.createdAt})),
    payments:[...payments.values()].slice(-10).reverse().map(x=>({id:x.id,provider:x.provider,
      amountPaise:x.amountPaise,status:x.status,orderId:x.orderId,createdAt:x.createdAt}))};
}
function registrationStats(){
  const all=[...users.values()];const today=istNow().slice(0,10);
  const demoUsers=all.filter(u=>u.email==='demo@twiggy.in').length;
  return{totalRegistrations:all.length,
    registrationsToday:all.filter(u=>String(u.createdAt||'').slice(0,10)===today).length,
    demoUsers,registeredUsers:all.length-demoUsers,
    emailUsers:all.filter(u=>u.email&&u.email!=='demo@twiggy.in').length,
    googleUsers:all.filter(u=>u.googleId).length,
    phoneUsers:all.filter(u=>u.phoneVerified).length,
    totalOrders:orders.size,totalTransactions:payments.size,
    restaurants:restaurants.length,dishes:dishes.length,
    cities:new Set(restaurants.map(r=>r.city)).size,
    dataMode:persistenceInfo().mode,mongoConnected,
    note:'Asli saved count hai. Demo account alag gin liya hai, bada jhootha number nahi hai.'};
}
function publicStats(){return registrationStats()}
function metricsView(){const os=[...orders.values()];
 return{...metrics,...registrationStats(),users:users.size,orders:os.length,groups:groups.size,transactions:payments.size,
  revenuePaise:os.filter(o=>o.status!=='cancelled').reduce((s,o)=>s+o.totalPaise,0),
  avgOrderPaise:os.length?Math.round(os.reduce((s,o)=>s+o.totalPaise,0)/os.length):0,
  restaurants:restaurants.length,dishes:dishes.length,uptimeSec:Math.round(process.uptime()),time:istNow()}}
// Demo/test login (documented in README; saved in the data file like any user)
try{createUser({name:'Demo User',email:'demo@twiggy.in',phone:'9876543210',phoneVerified:true,password:'demo1234',
 profile:{diet:'veg',allergens:['peanut'],city:'Lucknow',budget:1000,address:'Hazratganj, Lucknow'}})}catch(e){}

module.exports={listOffers,applyCoupon,listAddresses,addAddress,deleteAddress,setDefaultAddress,createGroup,joinGroup,groupAdd,groupCheckout,groupView,getGroup,metricsView,verify,register,login,requestOtp,verifyOtp,normalizePhone,googleLogin,forgotPassword,resetPassword,evalToken,trackOrder,preferences,reorder,publicProfile,updateProfile,
  searchRestaurants,getMenu,findDishByName,findDishById,recommend,mealPlan,mealPlanAdd,wishJar,moodThali,HEALTH_GOALS,cartView,addToCart,setQty,clearCart,
  previewOrder,placeOrder,payDemo,adminOverview,aiCartCheck,listTransactions,getOrderStatus,getOrderDetail,advanceOrder,cancelOrder,deleteOrder,deleteAccount,listOrders,
  initPersistence,flushPersistence,closePersistence,persistenceInfo,registrationStats,publicStats,
  stats:()=>({...registrationStats(),restaurants:restaurants.length,dishes:dishes.length,users:users.size,orders:orders.size,
    dataSaved:!!DATA_FILE||mongoConnected,persistence:persistenceInfo().mode,mongoConnected})};
