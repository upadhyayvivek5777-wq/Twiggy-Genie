'use strict';
// Optional MongoDB store — sirf tab, jab backend/.env me MONGODB_URI ho.
// Poora app state (users, profile, cart, orders, DEMO transactions, groups)
// ek hi document me save hota hai: db "twiggy_genie", collection "twiggy_state",
// _id "twiggy-state". MONGODB_URI na ho ya connect fail ho to app file data
// mode me chalta hai (backend/data/twiggy-data.json) — kuch rukta nahi.
// Asli link kabhi code/GitHub/chat me nahi, sirf backend/.env me (gitignore hai).

function createMongoStore({uri,clientFactory,dbName}={}){
  let client=null,collection=null,connected=false,queue=Promise.resolve(),lastError=null;
  async function init(){
    if(!uri)throw new Error('MONGODB_URI nahi hai');
    const factory=clientFactory||((u)=>{const{MongoClient}=require('mongodb');
      return new MongoClient(u,{serverSelectionTimeoutMS:5000,connectTimeoutMS:5000})});
    client=factory(uri);
    await client.connect();
    const db=client.db(dbName||undefined);
    await db.command({ping:1});
    collection=db.collection('twiggy_state');
    connected=true;
    return true;
  }
  async function load(){
    if(!collection)return null;
    const doc=await collection.findOne({_id:'twiggy-state'});
    return doc?doc.data:null;
  }
  function save(snapshot){
    if(!collection)return Promise.resolve(false);
    // Ek ke baad ek save — purana save naye ko overwrite na kare.
    queue=queue.then(async()=>{
      await collection.replaceOne({_id:'twiggy-state'},
        {_id:'twiggy-state',data:snapshot,savedAt:new Date()},{upsert:true});
      lastError=null;
    }).catch(e=>{lastError=e.message;console.error('Twiggy MongoDB save failed:',e.message)});
    return queue.then(()=>!lastError);
  }
  async function flush(){await queue}
  async function close(){await queue.catch(()=>{});connected=false;
    if(client&&client.close)await client.close().catch(()=>{});client=null;collection=null}
  return{init,load,save,flush,close,
    get connected(){return connected},get lastError(){return lastError}};
}
module.exports={createMongoStore};
