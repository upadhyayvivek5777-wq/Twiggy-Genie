'use strict';
// backend/.env loader — chhota sa, koi extra package nahi.
// .env file ho to KEY=VALUE padhta hai; pehle se set env ko overwrite NAHI karta.
// .env na ho to kuch nahi hota — app file data mode me waise hi chalta hai.
const fs=require('fs');
const path=require('path');

function parseEnv(text){
  const out={};
  for(const line of String(text||'').split(/\r?\n/)){
    const t=line.trim();
    if(!t||t.startsWith('#'))continue;
    const i=t.indexOf('=');
    if(i<1)continue;
    const key=t.slice(0,i).trim();
    let value=t.slice(i+1).trim();
    if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))
      value=value.slice(1,-1);
    if(key)out[key]=value;
  }
  return out;
}
function loadEnvFile(file=path.join(__dirname,'..','.env')){
  let text;
  try{text=fs.readFileSync(file,'utf8')}catch{return{loaded:false,keys:[]}}
  const parsed=parseEnv(text);
  const keys=[];
  for(const[key,value]of Object.entries(parsed)){
    if(process.env[key]==null){process.env[key]=value;keys.push(key)}
  }
  return{loaded:true,keys};
}
module.exports={parseEnv,loadEnvFile};
