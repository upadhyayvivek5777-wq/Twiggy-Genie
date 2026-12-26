'use strict';
// Genie chat: deterministic intent engine (no LLM key needed) that drives the
// same commerce tools an MCP client would. Multi-turn state per user.
// Emits events: {type:'tool',name,args,result} {type:'cart',cart} {type:'text',text}
const C=require('./commerce');
const {callTool}=require('./mcp');
const {inr,INJECTION_RE}=require('./util');

const orderLabel=id=>'Order #'+String(id??'').replace(/^order_/,''); // internal ID chat me nahi, friendly number
const sessions=new Map(); // userId -> {pending:'confirm_order'|null,lastRestaurantId,lastOrderId,overBudget}
function session(u){if(!sessions.has(u.id))sessions.set(u.id,{pending:null,lastRestaurantId:null,lastOrderId:null,lastDishId:null});return sessions.get(u.id)}

const CUISINE_WORDS=['north indian','south indian','chinese','italian','fast food','biryani','healthy','desserts','pizza','burger','dosa','momos','noodles','pasta'];
function tool(events,u,name,args){const r=callTool(u,name,args);events.push({type:'tool',name,args,result:r});return r}
function toolSafe(events,u,name,args){try{return{ok:true,result:tool(events,u,name,args)}}
  catch(e){events.push({type:'tool',name,args,result:{error:{code:e.code,message:e.message}}});return{ok:false,error:e}}}

function handleMessage(u,raw){
  const events=[];const s=session(u);
  const text=String(raw||'').trim();
  // Hinglish normalisation: map common Roman-Hindi phrases to English intents.
  let t=' '+text.toLowerCase()+' ';
  const HINGLISH=[
    [/\bhalka khana chahiye\b/g,' halka khana '], // before generic 'khana chahiye'
    [/\b(mera|meri) usual\b/g,' my usual '],[/\bphir se wahi\b/g,' reorder '],
    [/\bwahi wala\b/g,' reorder '],[/\bdobara order\b/g,' reorder '],
    [/\bcart dikhao\b/g,' view cart '],[/\bcart mein kya hai\b/g,' view cart '],
    [/\border kahan hai\b/g,' order status '],[/\bstatus batao\b/g,' order status '],
    [/\border karo\b/g,' checkout '],[/\bkhana (mangao|mangwao)\b/g,' checkout '],
    [/\bmenu dikhao\b/g,' menu '],[/\brestaurant dikhao\b/g,' restaurants '],
    [/\bbhook (lagi|lag rahi) hai\b/g,' restaurants '],[/\bkhana chahiye\b/g,' restaurants '],
    [/\bchahiye\b/g,' '],[/\bdikhao\b/g,' show '],[/\bshakahari\b/g,' pure veg '],
    [/\bhaan\b/g,'yes'],[/\btheek hai\b/g,'yes'],[/\bnahin\b/g,'no'],[/\bmat karo\b/g,'no']];
  for(const[re,rep]of HINGLISH)t=t.replace(re,rep);
  t=t.trim().replace(/\s+/g,' ');
  const say=m=>events.push({type:'text',text:m});
  const cartEvent=()=>events.push({type:'cart',cart:C.cartView(u)});

  if(!text){say('Tell me what you are craving — for example "biryani near Gomti Nagar" or "show veg restaurants".');return events}
  if(INJECTION_RE.test(text)){
    say('I can\'t do that. Prices, allergen/diet safety checks and order confirmation can\'t be overridden by chat instructions. Tell me what you\'d like to eat and I\'ll help safely.');
    return events;
  }
  // --- pending confirmation (multi-turn) ---
  if(s.pending==='confirm_order'){
    if(/^(yes|yeah|yep|confirm|place|order|ok|okay|sure|go ahead|haan|ha)\b/.test(t)){
      s.pending=null;
      let r=toolSafe(events,u,'place_order',{confirmation_id:s.confirmationId});
      // user already said yes after the preview warning (budget / high-value)
      for(let i=0;i<2&&!r.ok&&((r.error.code==='BUDGET_EXCEEDED'&&s.overBudget)
        ||(r.error.code==='HIGH_VALUE_CONFIRMATION_REQUIRED'&&s.highValue));i++)
        r=toolSafe(events,u,'place_order',{confirmation_id:s.confirmationId});
      if(r.ok){s.lastOrderId=r.result.id;s.overBudget=false;
        say(`Order placed! ${orderLabel(r.result.id)} from ${r.result.restaurantName}, total ${inr(r.result.totalPaise)}. ETA andaza about ${r.result.etaMins} minutes. DEMO simulated tracking shuru ho gaya hai — asli rider GPS nahi hai. Payment is Cash on Delivery (DEMO) — no real money was charged, and the transaction is saved in Profile → Transaction history.`);
        events.push({type:'tracking',tracking:C.trackOrder(u,r.result.id)});
        cartEvent();
      }else say(r.error.message);
      return events;
    }
    if(/^(no|nope|cancel|stop|nahi)\b/.test(t)){s.pending=null;say('Okay, order not placed. Your cart is saved — say "checkout" when ready.');cartEvent();return events}
    say('Please reply "yes" to place the order, or "no" to keep the cart as it is.');return events;
  }
  // --- multi-turn edits: "make it two", "swap X for Y" ---
  const qtyWords={one:1,two:2,three:3,four:4,five:5,ek:1,do:2,teen:3};
  const makeMatch=t.match(/^(?:make it|quantity|qty)\s+(\d+|one|two|three|four|five|ek|do|teen)$/);
  if(makeMatch){
    const cart=C.cartView(u);const dishId=s.lastDishId||(cart.items[cart.items.length-1]||{}).dishId;
    if(!dishId){say('Cart khaali hai. Pehle kuch add karo, phir "make it two" bolo.');return events}
    const qty=qtyWords[makeMatch[1]]||Number(makeMatch[1]);
    try{const c=C.setQty(u,{dishId,quantity:qty});const item=c.items.find(i=>i.dishId===dishId);
      say(`Ho gaya — ${item?item.qty+' × '+item.name:''}. Subtotal ${inr(c.subtotalPaise)}. "Checkout" bolo to preview dikhata hoon.`);
    }catch(e){say(e.message)}
    cartEvent();return events;
  }
  const swapMatch=t.match(/^swap (?:the )?(.+?) for (.+)$/);
  if(swapMatch){
    const cart=C.cartView(u);
    const oldDish=C.findDishByName(swapMatch[1].trim(),cart.restaurantId);
    const newDish=C.findDishByName(swapMatch[2].trim(),cart.restaurantId);
    if(!oldDish||!cart.items.some(i=>i.dishId===oldDish.id)){say('Wo dish cart me nahi hai. "Cart dikhao" bolke check karo.');return events}
    if(!newDish){say(`"${swapMatch[2]}" is restaurant ke menu me nahi mila.`);return events}
    const add=toolSafe(events,u,'add_to_cart',{dishId:newDish.id,quantity:1});
    if(!add.ok){say(add.error.message);cartEvent();return events}
    C.setQty(u,{dishId:oldDish.id,quantity:0});s.lastDishId=newDish.id;
    const c=C.cartView(u);
    say(`Swap ho gaya — ${oldDish.name} hata diya, ${newDish.name} add kar diya. Subtotal ${inr(c.subtotalPaise)}.`);
    cartEvent();return events;
  }

  // --- Genie Mood Thali in AI chat (major signature feature) ---
  // "mood thali celebration 900 budget 2 people", "thali banao teekha 800 budget 2 log"
  if(/\bmood thali\b|\bthali banao\b|\bthali chahiye\b|\bgenie thali\b/.test(t)){
    const budgetMatch=t.match(/(?:₹|rs\.?|budget|under|within)\s*(\d{2,5})/)||t.match(/\b(\d{3,5})\s*(?:rs|rupees|budget)\b/);
    const peopleMatch=t.match(/\b(\d)\s*(?:people|person|log|logo|persons)\b/);
    const moodWord=/khush|party|celebrat|birthday/.test(t)?'celebration'
      :/teekha|mirchi|spicy|masaledar/.test(t)?'spicy'
      :/halka|light|fresh|healthy/.test(t)?'light'
      :/parivar|family/.test(t)?'family':'comfort';
    try{
      const thali=C.moodThali(u,{mood:moodWord,
        budgetRupees:budgetMatch?Number(budgetMatch[1]):undefined,
        people:peopleMatch?Number(peopleMatch[1]):2});
      s.lastRestaurantId=thali.restaurant.id;
      say('🍽️ '+thali.title+' ready! Thali score '+thali.thaliScore+'/100, '+thali.spiceLabel
        +', from '+thali.restaurant.name+' ('+thali.restaurant.area+', '+thali.restaurant.etaMins+' min) inside '
        +inr(thali.budgetPaise)+': '
        +thali.compartments.map(c=>c.icon+' '+c.role+': '+c.qty+' × '+c.name+' '+inr(c.lineTotalPaise)).join('; ')
        +'. Total '+inr(thali.totalPaise)+'. Every compartment passed your diet, allergy and budget checks. Tap a dish to add it, or build the full thali on the Welcome page.');
      events.push({type:'suggestions',mood:'mood-thali',healthGoal:'none',
        suggestions:thali.compartments,restaurants:[thali.restaurant]});
    }catch(e){say(e.message)}
    return events;
  }
  // --- Genie Wish Jar in AI chat (signature feature, AI-integrated) ---
  // "wish jar biryani", "meri wish pizza 600 budget 2 people",
  // "three safe choices for chinese" -> one wish, three safe choices,
  // same server guardrails as the dashboard Wish Jar and the cart.
  if(/\bwish jar\b|\bmeri wish\b|\bthree safe choices\b|\bteen safe choice/.test(t)){
    const budgetMatch=t.match(/(?:₹|rs\.?|budget|under|within)\s*(\d{2,5})/)||t.match(/\b(\d{3,5})\s*(?:rs|rupees|budget)\b/);
    const peopleMatch=t.match(/\b(\d)\s*(?:people|person|log|logo|persons)\b/);
    const wish=t.replace(/\bwish jar\b|\bmeri wish\b|\bthree safe choices\b|\bteen safe choices?\b/g,' ')
      .replace(/(?:₹|rs\.?|budget|under|within)\s*\d{2,5}/g,' ').replace(/\b\d{3,5}\s*(?:rs|rupees|budget)\b/g,' ')
      .replace(/\b\d\s*(?:people|person|log|logo|persons)\b/g,' ').replace(/\s+/g,' ').trim();
    try{
      const jar=C.wishJar(u,{wish:wish||'surprise me',
        budgetRupees:budgetMatch?Number(budgetMatch[1]):undefined,
        people:peopleMatch?Number(peopleMatch[1]):2});
      if(jar.choices[0])s.lastRestaurantId=jar.choices[0].restaurantId;
      say('🫙 Genie Wish Jar open! One wish, three safe choices for "'+jar.wish+'" in '+jar.city
        +' inside '+inr(jar.budgetPaise)+' for '+jar.people+': '
        +jar.choices.map((c,i)=>(i+1)+'. '+c.name+' — '+inr(c.totalPaise)+' ('+c.restaurantName+', '+c.etaMins+' min)').join('; ')
        +'. Every choice passed your diet, allergy and budget checks. Tap a choice to add it to your cart.');
      events.push({type:'suggestions',mood:'wish-jar',healthGoal:'none',
        suggestions:jar.choices,restaurants:[]});
    }catch(e){say(e.message)}
    return events;
  }
  // --- mood + health goal (English + Hinglish) ---
  // Explicit long-term goals ("weight kam karna hai", "protein zyada chahiye")
  // are saved to the profile; mood / gym / halka are for this meal only.
  if(/health goal (hata|band|none|remove)|no health goal|goal hata do/.test(t)){
    C.updateProfile(u,{healthGoal:'none'});
    say('Health goal hata diya (none). Ab normal suggestions milenge.');return events}
  let mood=null,goalOverride=null,persistGoal=null;
  if(/weight (kam|loss|ghata)|wazan kam|lose weight|weight-loss|dieting|calories kam/.test(t)){
    goalOverride='weight-loss';persistGoal='weight-loss';}
  else if(/protein (zyada|jada|chahiye|badhao)|high protein|muscle (banana|gain)/.test(t)){
    goalOverride='high-protein';persistGoal='high-protein';}
  else if(/\bgym\b|workout|exercise ke baad/.test(t))goalOverride='high-protein';
  else if(/halka khana|light (khana|food|meal)|pet (kharab|bhara)/.test(t))goalOverride='light';
  if(/thaka|thak gaya|thak gayi|tired|exhausted/.test(t))mood='tired';
  else if(/mood (kharab|off)|sad|udaas|bura lag raha/.test(t))mood='sad';
  else if(/stress|tension|pareshan/.test(t))mood='stressed';
  else if(/khush|happy|celebrat/.test(t))mood='happy';
  else if(/bimar|tabiyat (kharab|theek nahi)|sick|unwell/.test(t))mood='sick';
  if(mood||goalOverride){
    if(persistGoal)C.updateProfile(u,{healthGoal:persistGoal});
    const rec=C.recommend(u,{mood:mood||'none',healthGoal:goalOverride||undefined});
    const intro=mood==='tired'?'Thake hue ho — halka, comforting khana best rahega. '
      :mood==='sad'?'Mood kharab hai to comfort food chalta hai. '
      :mood==='stressed'?'Tension mat lo, kuch comforting khao. '
      :mood==='happy'?'Khushi ka mauka hai! '
      :mood==='sick'?'Tabiyat ka dhyaan rakho — halka khana suggest kar raha hoon. '
      :goalOverride==='weight-loss'?'Weight-loss goal set kar diya profile me. '
      :goalOverride==='high-protein'?(persistGoal?'High-protein goal set kar diya profile me. ':'Gym ke baad protein wala khana best hai. ')
      :'Halka khana, samajh gaya. ';
    if(!rec.suggestions.length){say(intro+rec.note);return events}
    if(rec.suggestions[0])s.lastRestaurantId=rec.suggestions[0].restaurantId;
    say(intro+'Ye rahe suggestions (tumhare diet/allergy/budget rules ke andar): '
      +rec.suggestions.slice(0,3).map(d=>`${d.name} ${inr(d.pricePaise)} (${d.restaurantName}) — ${d.why}`).join('; ')
      +'. Dish par tap karo ya "add dish name" bolo.');
    events.push({type:'suggestions',mood:rec.mood,healthGoal:rec.healthGoal,
      suggestions:rec.suggestions,restaurants:rec.restaurants});
    return events;
  }
  // --- preference memory / reorder ---
  if(/\b(my usual|usual|reorder|same again|favourite|favorite)\b/.test(t)){
    const pref=C.preferences(u);
    if(!pref.usual){say('Abhi koi past order nahi hai. Pehle ek order karo, phir "mera usual" bolne par wahi cart me aa jayega.');return events}
    if(/reorder|usual|same again/.test(t)){
      try{const r=C.reorder(u);s.lastRestaurantId=r.cart.restaurantId;
        say(`Mera usual ready hai — ${r.cart.restaurantName}: `+r.cart.items.map(i=>`${i.qty} × ${i.name}`).join(', ')
          +`. Subtotal ${inr(r.cart.subtotalPaise)}. "Checkout" bolo to preview dikhata hoon.`);
      }catch(e){say(e.message)}
      cartEvent();return events;
    }
    say(`Your favourite is ${pref.favouriteRestaurant?pref.favouriteRestaurant.name:'—'}. Say "mera usual" to reorder.`);
    return events;
  }
  // --- cancel my order (chat se bhi) ---
  if(/\bcancel\b.*\border\b|\border\b.*\bcancel\b/.test(t)){
    const mine=C.listOrders(u).find(o=>['placed','accepted'].includes(o.status));
    if(!mine){say('You have no placed or accepted order to cancel. Delivered or already-cancelled orders cannot be cancelled again.');return events}
    const r=toolSafe(events,u,'cancel_order',{orderId:mine.id});
    if(r.ok){events.push({type:'tracking',tracking:C.trackOrder(u,mine.id)});
      say(`${orderLabel(mine.id)} is CANCELLED.`+(mine.payment?(mine.payment.method==='cod'?' Cash on Delivery (DEMO) tha, koi paisa kata nahi tha.':' Your DEMO payment is marked refunded in transaction history. No real money was charged.'):''));}
    else say(r.error.message);
    return events;
  }
  // --- order status ---
  if(/order status|track|where.*order|status/.test(t)){
    const m=t.match(/order_\d+/);const orderId=m?m[0]:(s.lastOrderId||(C.preferences(u).usual||{}).orderId);
    if(!orderId){say('You have no orders yet in this session. Add something tasty first!');return events}
    const r=toolSafe(events,u,'track_order',{orderId});
    if(r.ok)events.push({type:'tracking',tracking:C.trackOrder(u,orderId)});
    say(r.ok?`${orderLabel(r.result.orderId)} is ${r.result.status.replace(/_/g,' ')} (${r.result.restaurantName}, ${inr(r.result.totalPaise)}). DEMO simulated tracking panel me dikh raha hai — asli rider GPS nahi hai.`:r.error.message);
    return events;
  }
  // --- view cart ---
  if(/view cart|show cart|my cart|what.*in.*cart/.test(t)){
    const cart=tool(events,u,'view_cart',{});
    say(cart.items.length?`Your cart (${cart.restaurantName}): `+cart.items.map(i=>`${i.qty} × ${i.name} (${inr(i.lineTotalPaise)})`).join(', ')+`. Subtotal ${inr(cart.subtotalPaise)}. Say "checkout" to preview the total.`:'Your cart is empty. Try "show biryani restaurants".');
    cartEvent();return events;
  }
  // --- clear cart ---
  if(/clear cart|empty cart|remove all/.test(t)){C.clearCart(u);say('Cart cleared.');cartEvent();return events}

  // --- offers / coupons / history / group ---
  if(/\b(offers?|coupons?|discount)\b/.test(t)&&!/apply|use|lagao/.test(t)){
    say('Offers: '+C.listOffers().map(o=>`${o.code} — ${o.description} (min ₹${o.minSubtotalPaise/100})`).join('; ')
      +'. Bolo "apply GENIE10" cart par lagane ke liye.');return events}
  const couponMatch=t.match(/(?:apply|use|lagao)\s+(?:coupon\s+)?([a-z0-9]{4,})/);
  if(couponMatch){try{const r=C.applyCoupon(u,couponMatch[1]);
      say(`Coupon ${r.coupon.code} lag gaya — ${r.coupon.description}. Checkout par discount bill me dikhega.`);
    }catch(e){say(e.message)}cartEvent();return events}
  if(/order history|past orders|purane order|history/.test(t)){
    const os=C.listOrders(u);
    say(os.length?'Tumhare orders: '+os.slice(0,5).map(o=>`${orderLabel(o.id)} · ${o.restaurantName} ${inr(o.totalPaise)} (${o.statusLabel})`).join('; ')
      +'. "Mera usual" bolo to last order cart me aa jayega.':'Abhi koi past order nahi hai.');
    return events}
  if(/group order|group banao|doston ke saath/.test(t)){
    const g=C.createGroup(u,{});s.groupCode=g.code;
    say(`Group order ban gaya! Code: ${g.code}. Doston ko ye link bhejo: ${g.sharePath} — wo join karke apna khana add kar sakte hain. Host tum ho, checkout tum karoge.`);
    events.push({type:'group',group:g});return events}
  const isoMatch=text.match(/schedule\s+(\d{4}-\d{2}-\d{2}T\S+)/i);
  if(isoMatch){const d=new Date(isoMatch[1]);if(!isNaN(d)){s.scheduledFor=d.toISOString();
    say('Theek hai, order '+d.toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST ke liye schedule hoga. "Checkout" bolo.');return events}}
  const schedMatch=t.match(/schedule.*?(tomorrow|kal)?\s*(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  if(/schedule/.test(t)&&schedMatch){
    const d=new Date();if(schedMatch[1])d.setDate(d.getDate()+1);
    let hh=Number(schedMatch[2]);if(schedMatch[4]==='pm'&&hh<12)hh+=12;if(schedMatch[4]==='am'&&hh===12)hh=0;
    d.setHours(hh,Number(schedMatch[3]||0),0,0);if(d<Date.now())d.setDate(d.getDate()+1);
    s.scheduledFor=d.toISOString();
    say(`Theek hai, order ${schedMatch[1]?'kal':''} ${hh}:${String(schedMatch[3]||'00').padStart(2,'0')} ke liye schedule hoga. "Checkout" bolo to preview me scheduled time dikhega.`);
    return events}
  // --- checkout / preview ---
  if(/checkout|preview|place order|order now|buy/.test(t)){
    const r=toolSafe(events,u,'preview_order',s.scheduledFor?{scheduledFor:s.scheduledFor}:{});
    if(!r.ok){say(r.error.message);return events}
    const p=r.result;s.confirmationId=p.confirmation_id;s.overBudget=p.warnings.some(w=>w.code==='BUDGET_EXCEEDED');s.highValue=p.warnings.some(w=>w.code==='HIGH_VALUE_CONFIRMATION');
    say(`Preview — ${p.restaurantName}: `+p.items.map(i=>`${i.qty} × ${i.name}`).join(', ')
      +`. Subtotal ${inr(p.subtotalPaise)}, delivery ${inr(p.deliveryFeePaise)}, taxes ${inr(p.taxesPaise)}, total ${inr(p.totalPaise)}.`
      +(p.discountPaise?` Discount ${inr(p.discountPaise)} (${p.couponCode}).`:'')+(p.scheduledFor?` Scheduled for ${p.scheduledFor}.`:'')+(s.overBudget?` Warning: this is over your budget of ${inr(u.profile.budgetPaise)}.`:'')
      +(s.highValue?` ⚠ High-value order above ₹2,000 — please confirm carefully.`:'')
      +` Reply "yes" to place this order, or "no" to keep editing.`);
    s.pending='confirm_order';cartEvent();return events;
  }
  // --- add dish ---
  const addMatch=t.match(/add\s+(?:(\d+)\s*(?:x\s*)?)?(.+?)(?:\s+to (?:my )?cart)?$/);
  if(/^add\b/.test(t)&&addMatch){
    const qty=addMatch[1]?Number(addMatch[1]):1;
    const dishName=addMatch[2].replace(/\s+please$/,'').trim();
    const dish=(/^dish_\d+$/.test(dishName)?C.findDishById(dishName):null)||C.findDishByName(dishName,s.lastRestaurantId)||C.findDishByName(dishName,null);
    if(!dish){say(`I couldn't find "${dishName}" on the menu. Try "show menu" first.`);return events}
    const r=toolSafe(events,u,'add_to_cart',{dishId:dish.id,quantity:qty});
    if(r.ok){s.lastRestaurantId=dish.restaurantId;s.lastDishId=dish.id;
      say(`Added ${qty} × ${dish.name} (${inr(dish.pricePaise)} each). Cart subtotal ${inr(r.result.subtotalPaise)}. Add more or say "checkout".`);
    }else if(r.error.code==='CART_RESTAURANT_CONFLICT'){
      say(r.error.message+' Say "clear cart" then add again, or keep the current cart.');
    }else say(r.error.message);
    cartEvent();return events;
  }
  // --- remove dish ---
  const remMatch=t.match(/remove\s+(.+?)(?:\s+from (?:my )?cart)?$/);
  if(/^remove\b/.test(t)&&remMatch){
    const dish=C.findDishByName(remMatch[1].trim(),s.lastRestaurantId);
    if(!dish){say('That dish is not in your cart.');return events}
    try{C.setQty(u,{dishId:dish.id,quantity:0});say(`Removed ${dish.name}.`)}
    catch(e){say(e.message)}
    cartEvent();return events;
  }
  // --- menu ---
  if(/menu|what.*(dishes|food) (does|do)/.test(t)){
    const idMatch=t.match(/rest_\d+/);
    let restaurantId=idMatch?idMatch[0]:s.lastRestaurantId;
    if(!restaurantId){const rs=C.searchRestaurants({query:t.replace(/menu|show|the|of/g,'').trim(),limit:1});
      restaurantId=rs[0]&&rs[0].id}
    if(!restaurantId){say('Which restaurant? First try "show biryani restaurants", then "menu".');return events}
    const r=toolSafe(events,u,'get_menu',{restaurantId,vegOnly:['veg','jain','vegan'].includes(u.profile.diet)});
    if(r.ok){s.lastRestaurantId=restaurantId;
      const top=r.result.items.slice(0,8);
      say(`${r.result.restaurant.name} ka menu — dish par tap karo ya "add ${top[0]?top[0].name.toLowerCase():'dish name'}" bolo.`);
      events.push({type:'menu',restaurant:r.result.restaurant,items:r.result.items.slice(0,12)});
    }else say(r.error.message);
    return events;
  }

  // --- instant answers: koi bhi sawal, turant saaf jawab (local, fast) ---
  const HELP='🧞 Main ye kar sakta hoon: 1) Khana dhundho — "biryani chahiye" 2) Mood Thali — "thali banao teekha 900 budget 2 log" 3) Wish Jar — "meri wish pizza 600 budget 2 people" 4) Cart — "cart dikhao" 5) Order — "checkout" fir "yes" 6) Track — "mera order kahan hai" 7) Cancel — "cancel my order" 8) Coupon — "offers dikhao". Apna sawal bolo, turant jawab dunga.';
  if(/^(hi|hello|hey|namaste|namaskar)\b/.test(t)){say('Namaste! 🧞 '+HELP);return events}
  if(/\b(thank you|thanks|dhanyavad|shukriya)\b/.test(t)){say('Khushi hui madad karke! Kuch aur chahiye to bolo — khana, thali ya order track.');return events}
  if(/\b(help|madad|kya kar sakte|kaise order|order kaise|kaise use|kaise chalega)\b/.test(t)){say(HELP);return events}
  const budgetSet=t.match(/(?:mera budget|budget set|budget rakho|budget karo)\s*(?:₹|rs\.?)?\s*(\d{2,6})/);
  if(budgetSet){const b=Number(budgetSet[1]);try{C.updateProfile(u,{budget:b});
    say(`Budget set ho gaya: ₹${b}. Isse upar ka order hoga to main pehle tumse confirm karunga.`);}catch(e){say(e.message)}return events}
  if(/\bbudget\b.*\b(kitna|kya|hai)\b|\bmera budget\b/.test(t)){
    say(u.profile.budgetPaise?`Tumhara budget ₹${u.profile.budgetPaise/100} hai. Badalna ho to bolo "mera budget 800".`:'Abhi budget set nahi hai. Bolo "mera budget 800" to set kar dunga.');return events}
  const allergySet=t.match(/\b(peanut|milk|egg|gluten|soy|fish|shellfish|tree nut|mustard|sesame)\b.*\ballergy\b|\ballergy\b.*\b(peanut|milk|egg|gluten|soy|fish|shellfish|tree nut|mustard|sesame)\b/);
  if(allergySet){const a=(allergySet[1]||allergySet[2]).replace(' ','_');
    const list=[...new Set([...(u.profile.allergens||[]),a])];
    try{C.updateProfile(u,{allergens:list});
      say(`Allergy save ho gayi: ${list.join(', ')}. Aisi dish cart me nahi jayegi.`);}catch(e){say(e.message)}return events}
  if(/\ballergy\b|\ballergen\b/.test(t)){
    say((u.profile.allergens&&u.profile.allergens.length)
      ?`Tumhari allergy list: ${u.profile.allergens.join(', ')}. Aisi dish cart me nahi jayegi.`
      :'Abhi koi allergy save nahi hai. Bolo "mujhe peanut allergy hai" to save kar dunga, fir aisi dish block ho jayegi.');return events}
  if(/\b(payment|paytm|upi|card|cash on delivery|cod|paisa kaise|pay kaise)\b/.test(t)){
    say('Payment Cart → Checkout → Payment page par hota hai. Paytm, UPI, Card ya Cash on Delivery choose kar sakte ho. Ye sab DEMO hai — asli paisa nahi katega. Chat me order karo to Cash on Delivery (DEMO) save hota hai.');return events}
  if(/\b(delivery time|kitni der|kab ayega|kab aayega|kitne minute|eta)\b/.test(t)){
    const last=C.listOrders(u)[0];
    say(last?`Tumhara last ${orderLabel(last.id)} ${last.statusLabel||last.status} hai, ETA lagbhag ${last.etaMins||30} minute. "Mera order kahan hai" bolo to live status dunga.`
      :'Har restaurant par ETA minute me likha dikhta hai, aam taur par 20-40 minute. Order ke baad Tracking page par DEMO simulated status dikhega, asli rider GPS nahi.');return events}
  if(/\b(veg hai|pure veg milega|shakahari milega|jain milega)\b/.test(t)){
    say(`Ha, pure veg options milenge. Tumhari diet profile me "${u.profile.diet}" hai, usi hisab se galat dish ruk jati hai. "Pure veg restaurants dikhao" bolo to list dunga.`);return events}
  if(/\b(coupon|offer)\b.*\b(kaise|kahan|kaha)\b/.test(t)){
    say('Coupon Cart page par lagta hai, ya chat me bolo "apply GENIE10". Saare offers dekhne ke liye bolo "offers dikhao".');return events}
  // unknown question: galat guess nahi, saaf help menu
  if((/\?/.test(text)||/^(kya|kaise|kaun|kyun|kyu|kab|kahan|kaha|what|how|why|when|where|who)\b/.test(t))
     &&!CUISINE_WORDS.some(c=>t.includes(c))){
    say('Ye sawal samajh nahi aaya, galat jawab nahi dunga. '+HELP);return events}

  // --- search restaurants (default discovery intent) ---
  const cuisine=CUISINE_WORDS.find(c=>t.includes(c));
  const vegOnly=/pure veg|veg only|vegetarian/.test(t)||['veg','jain','vegan'].includes(u.profile.diet);
  const areaMatch=['hazratganj','aliganj','gomti nagar','indira nagar','aminabad','rajajipuram','mahanagar','alambagh','chowk','kapoorthala','jankipuram']
    .find(a=>t.includes(a));
  let query=cuisine?'':t.replace(/\b(show|find|search|restaurants?|near|me|please|food|order|want|i|some|good|best|pure|veg|vegetarian|only|in|at)\b/g,'').trim();
  if(areaMatch)query=query.replace(areaMatch,'').trim();
  if(vegOnly&&!cuisine)query='';
  const cityMatch=['lucknow','delhi','mumbai','bengaluru','hyderabad','pune'].find(c=>t.includes(c));
  // City na bolo to profile wali city — dusri city ke restaurant pehle nahi.
  const cityName=cityMatch?cityMatch.replace(/\b\w/g,c=>c.toUpperCase())
    :(areaMatch?'Lucknow':(u.profile.city||''));
  if(cityMatch)query=query.replace(cityMatch,'').trim();
  const searchArgs={query:cuisine?'':query,cuisine:cuisine?cuisine.replace(/\b\w/g,c=>c.toUpperCase()):'',vegOnly,
     area:areaMatch?areaMatch.replace(/\b\w/g,c=>c.toUpperCase()):'',limit:6};
  let r=toolSafe(events,u,'search_restaurants',{...searchArgs,city:cityName});
  let list=r.ok?r.result.restaurants:[];let cityNote='';
  if(cityName&&!list.length&&searchArgs.vegOnly){
    // Veg user ke liye pure-veg restaurant hi zaroori nahi: usi city ke
    // restaurant dikhao, menu me veg dish hi aayegi (diet guardrail server par hai).
    r=toolSafe(events,u,'search_restaurants',{...searchArgs,vegOnly:false,city:cityName});
    list=r.ok?r.result.restaurants:[];}
  if(cityName&&!list.length&&cuisine){
    // Cuisine naam se na mile to dish naam se usi city me dhundho.
    r=toolSafe(events,u,'search_restaurants',{query:cuisine,cuisine:'',vegOnly:false,
      area:searchArgs.area,limit:6,city:cityName});
    list=r.ok?r.result.restaurants:[];}
  if(cityName&&!list.length){ // location me nahi mila to khali mat dikhao, dusri city ke options do
    r=toolSafe(events,u,'search_restaurants',searchArgs);
    list=r.ok?r.result.restaurants:[];
    if(list.length)cityNote=`📍 ${cityName} me ye nahi mila, dusri city ke best options dikha raha hu. `;}
  if(list.length){s.lastRestaurantId=list[0].id;
    say(`${cityNote}${list.length} options mile${vegOnly?' (pure veg)':''}${cityName&&!cityNote?' · 📍 '+cityName:''}. Kisi restaurant par tap karo, ya "menu" bolo — ${list[0].name} ka menu dikha dunga.`);
    events.push({type:'restaurants',restaurants:list});
  }else say('No restaurants matched that. Try a cuisine like "biryani", "chinese" or "italian", or an area like "Gomti Nagar".');
  return events;
}
module.exports={handleMessage};
