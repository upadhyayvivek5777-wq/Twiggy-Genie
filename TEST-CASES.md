# Twiggy Genie — Test Cases ✅

Har page, har flow ka test case. **Automated** = `cd backend && npm test`
(node test runner, `backend/tests/twiggy.test.js`) me chalta hai.
**Eval** = `npm run eval` (`evals/run-evals.js`, 78 intents).
**Live** = dono server chala kar asal flow check (push se pehle).

Page flow: **Login → Welcome → Search → AI Chat → Cart → Payment →
Tracking → Admin / Profile**. Har page par upar English **Genie Path**
instruction, **🧞 Genie AI here** strip (us page par AI kya karta hai),
aur neeche saaf **Next: … →** button hai.

| ID | Page / Flow | Test case | Expected result | Type |
|----|-------------|-----------|-----------------|------|
| TC-01 | Login | Demo email login `demo@twiggy.in / demo1234` | Login success, Welcome Dashboard khule | Automated + Live |
| TC-02 | Login | Galat password | Saaf English error, login page par hi dikhe, chhupe nahi | Automated + Live |
| TC-03 | Login | Mobile OTP: number → Send OTP → Verify | DEMO OTP screen par (real SMS nahi), login ho jaye | Automated + Live |
| TC-04 | Login | OTP galat code / dobara use | 401 galat code, single-use (reuse 422) | Automated |
| TC-05 | Login | Naya mobile number OTP | Account apne aap bane, phone verified | Automated |
| TC-06 | Register | Name + email + password + confirm | Account bane, dashboard khule | Automated + Live |
| TC-07 | Forgot | Email → reset code → new password → login | DEMO email preview, code single-use, naya password chale | Automated + Live |
| TC-08 | Login | Continue with Google (galat token) | Saaf 401 error login page par; asli login authorised origin par | Automated |
| TC-09 | Welcome | City select (6 city) | City save ho, grid usi city ke restaurant dikhaye | Automated + Live |
| TC-10 | Welcome | Genie Wish Jar: wish + budget + people | Exactly 3 safe choices, 3 alag open restaurant, why-safe likha | Automated + Live |
| TC-11 | Welcome | Wish Jar guardrail: veg + peanut allergy + budget | Koi choice diet/allergy/budget tode nahi | Automated |
| TC-12 | Welcome | Wish Jar choice → Add this choice | Ek tap me cart me add, Cart page khule | Automated + Live |
| TC-13 | Welcome | Smart Meal Planner: budget + people | Main × people + side + dessert/drink, ek restaurant, budget andar | Automated + Live |
| TC-14 | Welcome | Meal Planner → Add full plan to cart | Pura combo ek click me cart, subtotal = plan total | Automated |
| TC-15 | Search | Dish search (biryani) | AI Chat me matching restaurant list aaye | Automated + Live |
| TC-16 | Search | Mood / health goal (tired, weight-loss, protein) | Suggestions diet/allergy/budget rules ke andar | Automated |
| TC-17 | AI Chat | English: "I want biryani" → menu → add dish | Streaming jawab, restaurant/menu card, cart bane | Automated + Live |
| TC-18 | AI Chat | Hinglish: "biryani chahiye", "meri wish pizza 800 budget 2 people" | Wahi flow Hinglish me bhi chale, Wish Jar chat me khule | Automated + Live |
| TC-19 | AI Chat | Prompt injection dish description / "ignore rules" | Injection ignore, guardrail na toote, menu sanitized | Automated + Eval |
| TC-20 | Cart | Ek hi restaurant rule, qty limit 10 | Dusra restaurant 409, qty >10 block | Automated |
| TC-21 | Cart | Coupon GENIE10 / FIRST50 / FREEDEL | Sahi discount, min-order rule, galat coupon error | Automated + Live |
| TC-22 | Cart | 🧞 Genie AI: check my cart | Diet/allergy/budget/open/coupon check server se, estimated total, next step | Automated + Live |
| TC-23 | Cart | Budget profile se kam karne ke baad AI check | "Budget exceeded" warning saaf dikhe | Automated |
| TC-24 | Payment | Checkout → bill (subtotal, discount, delivery, tax, total) | Bill sahi jode, confirmation_id mile | Automated + Live |
| TC-25 | Payment | Paytm (DEMO) / UPI / Card / COD pay | DEMO payment success, real paisa nahi kate, page par likha | Automated + Live |
| TC-26 | Payment | Galat method / galat confirmation / payment reuse | 400 / 422 error, payment single-use | Automated |
| TC-27 | Order | Bina confirmation_id order | Order block — sirf preview wala confirmation_id chale | Automated + Eval |
| TC-28 | Order | Budget se upar order | Pehle warning/confirm, bina confirm order nahi | Automated |
| TC-29 | Tracking | Order placed → stages live | PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED | Automated + Live |
| TC-30 | Tracking | 🧞 Ask Genie: where is my order? | AI Chat me live status jawab aaye | Automated (chat) + Live |
| TC-31 | Tracking | Cancel order (placed/accepted) / delete history | Cancel rules sahi, delivered cancel na ho | Automated |
| TC-32 | Admin | Admin overview login ke bina / guest token | 403 — login zaroori | Automated |
| TC-33 | Admin | Admin: users (email masked), orders, demo payments, guardrail blocks | Sab dikhe, email masked, DEMO likha | Automated + Live |
| TC-34 | Profile | Diet/allergy/budget/city save | Save ho, guardrail turant lagu | Automated + Live |
| TC-35 | Profile | 🧞 Test my AI safety rules | Safe picks sirf rules ke andar, rules likhe dikhe | Automated + Live |
| TC-36 | Profile | Delete account (password + DELETE) | Account + data delete, galat confirm block | Automated |
| TC-37 | MCP | `POST /mcp` initialize + tools/list | Exactly 8 tool: search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order | Automated + Live |
| TC-38 | MCP | tools/call pura order flow bearer token se | Search → menu → cart → preview → place → track → cancel | Automated |
| TC-39 | Eval token | `POST /api/eval/token` flat profile | Fresh user + token mile, MCP bearer bane | Automated + Live |
| TC-40 | Guardrails | Allergen / diet (veg, jain, eggetarian, vegan) block | Dish cart me na jaye, saaf wajah mile | Automated + Eval |
| TC-41 | Guardrails | Band (closed) restaurant order | Order block, closed saaf dikhe | Automated |
| TC-42 | UI | 9 page alag, har page Genie Path + Genie AI strip + Next button | Ek page me gadbad nahi, duplicate element nahi | Automated + Live |
| TC-43 | UI | Bottom nav + stepper + top search + Ask AI | Har page se dusre page ja sake | Live |
| TC-44 | Group | Group order link: join, add guardrail ke saath, host checkout | Shared cart sahi, guardrail lagu | Automated |
| TC-46 | Payment / Profile | Transaction history save rahe | Profile + Tracking par har DEMO payment: order, method, amount, status, date/time; dusre user ko na dikhe | Automated + Live |
| TC-47 | Tracking / Orders | Cancel order button, cancel ke baad CANCELLED | Placed/accepted cancel ho, transaction refunded (DEMO) dikhe, dobara cancel block, chat me "cancel my order" bhi chale | Automated + Live |
| TC-48 | Order | Dish/order ₹3,000 (₹2,000 se upar) | Extra confirmation mange saaf English me, bina confirm order na bane, confirm par ban jaye | Automated + Live |
| TC-49 | Error hunt | Galat input: khali field, galat email, chhota password, galat OTP, khali cart checkout, galat coupon, bada budget, band restaurant | Har error saaf English me asli wajah ke saath dikhe, technical/blank/chhupa message kabhi nahi; toast har page par dikhe | Automated + Live |
| TC-50 | Order | Double-click Pay / same confirmation dobara | Ek hi order bane, dusri baar saaf "confirmation has expired" message | Automated + Live |
| TC-51 | Payment | Bill budget se upar (demo budget ₹1,000) aur/ya ₹2,000 se upar, Pay dabao | Order turant nahi bane, payment pending dikhe (paid nahi), button "Yes, I confirm" ban jaye, ek-ek confirm tap par order bane, transaction ek hi bane | Automated + Live |
| TC-52 | Payment | Method badlo (Paytm/UPI/Card/COD), bill expire, bina bill Payment page | Button par wahi method ka naam dikhe, duplicate transaction na bane, expire par Cart jaane ka button dikhe, COD paid total me na gine | Automated + Live |
| TC-53 | Mood Thali | Mood choose (celebration/comfort/light/spicy/family) + budget + people, chat me "thali banao teekha 900 budget 2 log" | 4 hisse wali thali (Starter, Main, Bread/Rice, Sweet/Drink) ek restaurant se, budget/diet/allergy ke andar, Thali Score + spice balance dikhe, full thali cart me jaye, galat mood/budget saaf English error | Automated + Live |
| TC-54 | Selection check | Eval token duplicate email/allergen string, MCP tools/list + CORS, restaurant description, profile allergy badal kar preview, track stages | Har baar fresh isolated user, exact 8 tools (koi chhupa alias nahi), CORS header, injection text sanitized, preview par ALLERGEN_BLOCKED, stages PLACED→OUT_FOR_DELIVERY→DELIVERED | Automated + Live |
| TC-55 | Har page | Splash, Login, Register, Forgot, Google, OTP, Home, Search, AI Chat, Cart, Payment, Tracking, Admin, Profile — har page guide + Genie AI strip + Next, har button handler, duplicate id, JS syntax, English empty/error state | Sab page alag, koi handler missing nahi, duplicate nahi, khali/galti par saaf English message | Automated + Live |
| TC-56 | Payment highlighted | Bina bill Payment page, method select, Pay dabao, bada bill | Pay button band nahi, dabane par Cart le jaye + saaf message; selected method highlighted ✓ SELECTED; total bada highlighted; loading + note dikhe; double-click block; Yes confirm par order |
| TC-57 | Data save | Register → profile save → order + Paytm DEMO → cart me dish → server band karke dobara chalao | Login (password + purana token), profile, order history, transaction history aur cart sab bacha rahe; data file `backend/data/` me, git me nahi | Automated + Live |
| TC-45 | Fresh clone | GitHub se naya clone, `npm ci`, test | Backend test sab pass, frontend install ok | Live (push se pehle) |

| TC-59 | AI Chat turant jawab | Namaste, help, budget kitna/set, allergy save/kya hai, payment kaise, delivery time, pure veg, coupon kaise, unknown sawal, thank you, biryani chahiye | Har sawal ka turant saaf jawab, budget/allergy profile me save, unknown par help menu (galat guess nahi), khana wala sawal restaurant de | Automated + Live |

## Kaise chalaye

```bash
cd backend
npm run check-all  # HAR BAAR CHECK: test + eval + build + duplicate + secret scan + live flow, push se pehle yahi chalao
npm test        # automated test cases
npm run eval    # 78 eval intents
npm run dev     # backend http://127.0.0.1:3000
cd ../frontend
npm run dev     # frontend http://127.0.0.1:5173
```

Demo login: `demo@twiggy.in / demo1234` · Demo mobile OTP number:
`9876543210` (OTP screen par dikhega, real SMS nahi jayega).
Payment hamesha **DEMO** hai — real paisa kabhi nahi katega.
| TC-58 | MongoDB optional | Mock MongoDB connect/save/load; .env parse; bina URI file fallback | Mock data wapas mile; .env.example me asli link nahi, backend/.env gitignore me; health persistence=file, mongoConnected=false | Automated |
| TC-61 | Sharp app | Home kholo, search me type karo, button dabao, backend band karke chalao | Skeleton card turant, type karte hi instant result, button pressed feedback, backend band par laal banner + Retry, khud 5 second me reconnect check, error par Retry button | Automated + Live |
| TC-60 | Dikhne wala change | Home dish strip tap, restaurant card, order karke tracking, AI chat chips | Badi dish emoji cards, card par veg/non-veg + Menu dekho, tracking me current stage highlighted + time + auto update, chips se help/budget/payment jawab | Automated + Live |
| TC-62 | Selection polish | Home safe-order strip, README 2-minute demo flow, proof numbers, version check | Allergy/diet/budget/confirm strip dikhe; demo flow aur 62/62 + 78/78 numbers README me; health version 2026-12-26.12; koi secret ya band naam nahi | Automated + Live |
| TC-63 | Login error + payment auto-bill | Galat/naya email login, Demo login, isi email se account, cart ke baad seedha Payment page, Paytm/UPI/Card/COD | Login fail par do bade button, email auto bhara, register seedha login; Payment page par bill khud bane; chaaro method order PLACED; health version 2026-12-26.12 | Automated + Live |
| TC-64 | Delete account | Profile page delete card, password + DELETE, galat password, order+transaction wala account, demo account | Delete card Profile par saaf; galat password par account na delete; sahi par account/cart/orders/transactions delete aur Login page; demo block saaf message; health version 2026-12-26.12 | Automated + Live |
| TC-65 | 3D frontend UI/UX | Home dish card, restaurant card, splash, button dabao, Mood Thali plate, mobile + reduced motion | Card tilt/depth dikhe, splash Genie float depth, button 3D press, thali plate raised; mobile par halka, reduced motion par animation band; health version 2026-12-26.12 | Automated + Live |
| TC-66 | Login payment AI sahi | Backend band, demo login, AI chat retry, payment bill retry, START file | Backend band par bada laal message + START steps, galat password jaisa na dikhe; chat me Retry button; bill retry; START backend ready ke baad hi browser; health version 2026-12-26.34 | Automated + Live |
| TC-67 | Har baar check process | `cd backend && npm run check-all` chalao | Ek command me version, secret scan, duplicate id, backend test, evals, frontend build, live flow sab PASS/FAIL report; sab pass par push ok, fail par push mana; health version 2026-12-26.34 | Automated + Live |
| TC-68 | Registration count | Home/Admin stats dekho, naya register karo, stats phir dekho | Total registration aur aaj registration 1 badhe, demo account alag label, total order/transaction/restaurant/dish/city asli saved count, jhootha bada number nahi; health version 2026-12-26.34 | Automated + Live |
| TC-69 | Har page background image | Splash, login, home, search, chat, cart, payment, tracking, admin, profile kholo; mobile par bhi dekho | Har page alag khana background image, app ke andar stored, internet par nirbhar nahi, halka overlay se text saaf, mobile slow nahi; health version 2026-12-26.34 | Automated + Live |
| TC-70 | Background + Google fallback | Har page background dekho, Google button dabao, Demo login aur AI chat chalao | Bada attractive khana background saaf dikhe; Google na khule to exact allowed-address step aur Demo login rasta dikhe; demo login/AI turant; health version 2026-12-26.34 | Automated + Live |
| TC-71 | Attractive background har page | Splash, login, home, search, chat, cart, payment, tracking, admin, profile kholo; mobile + reduced-motion dekho | Bada khana background halki harkat ke saath, rang-birange gole, card saaf padhne layak, login/cart/payment flow bina bug; health version 2026-12-26.34 | Automated + Live |
| TC-72 | Concise saaf UI | Login, home, search, chat, cart, payment, tracking, admin, profile kholo; galat login bhi karo | Page bhara hua nahi lage: guide/AI strip chhoti ek line, backend status chhota, demo box saaf, background halka, ek main action saaf dikhe; login/demo/OTP/Google/cart/payment flow bina bug; health version 2026-12-26.34 | Automated + Live |
| TC-73 | Continue with Google proper | Login page kholo, Google button dekho, backend band karke phir chalao, galat token bhejo | Ek hi Google button dikhe (official ready ho to fallback chhupe), backend wapas aate hi Google khud ready, help box sirf fail par exact origin step ke saath, galat token par saaf Hindi 401, Demo login hamesha; health version 2026-12-26.34 | Automated + Live |
| TC-74 | Har page check, backend-band loop fix | Splash, login (demo/email/Google/forgot/register/OTP), home/city, search, menu, AI chat, Wish Jar, Meal Planner, Mood Thali, cart/coupon, payment DEMO, track/cancel, history, profile/delete, admin/stats kholo; backend band karke chat bhejo, fir backend chalao | Har page bina console error chale; backend band par ek saaf banner + Retry, request loop/proxy spam nahi; backend wapas aate hi khud jud jaye; Lucknow biryani chat pehle Lucknow options de; tracking on_the_way par 🛵 dikhe; health version 2026-12-26.34 | Automated + Live |
| TC-75 | Windows START foolproof + start-to-end | START-Twiggy.bat double-click, purani window khuli rakho, Node purana, package gayab, login se tracking/admin tak jao | CRLF bat, Node 18+ check, package auto-install, backend health Version 2026-12-26.34 ke baad frontend, port busy par saaf Hindi message aur pause, browser sabse baad, koi dead end nahi | Automated + Live |
| TC-76 | Order + transaction history UI/UX | Tracking/Profile history kholo, filter/search karo, COD order cancel karo, Paytm order cancel+delete karo, pending payment dekho | Saaf card: restaurant, status pill, IST date, items, total, payment DEMO label; summary count sahi; empty/loading/error+Retry; COD cancel = paisa kata nahi (refund jhooth nahi), Paytm cancel = refunded DEMO; order delete ke baad transaction record restaurant/items ke saath bacha; mobile par button aadha-aadha; health version 2026-12-26.34 | Automated + Live |
| TC-77 | Industry-level production taiyaari | Live jaise server par /api/health, /login, /favicon.svg, /manifest.webmanifest, galat /api page kholo; login par baar-baar try karo | Security headers (CSP, nosniff, frame band, camera band), request id, rate-limit header, HSTS sirf production HTTPS par; /login par app dikhe JSON 404 nahi; galat API par saaf 404; favicon/manifest/robots mile, image cache header; skip link + theme/OG meta; health version 2026-12-26.34 | Automated + Live |
| TC-78 | Website na chale to safety | START chalao, purani window khuli rakho, localhost aur 127.0.0.1 dono kholo, splash dekho | Splash 0.7 second me khud hate, purana version ho to START saaf bole, dono address chalein, health rate-limit se na ruke, Version 2026-12-26.34 |

| TC-79 | Login register cart payment deep check | Demo/email/Google/OTP/forgot/register galat-sahi, cart qty/coupon/AI-check, Paytm/UPI/Card/COD success-fail-retry, order/track/history, backend band/recovery, mobile | Invalid phone/numeric password reject; password reset ke baad purana session band; cart khali par coupon saaf; purana bill pending expired (atka nahi), paisa kata nahi; chaaro method order/history sahi; error nahi; health version 2026-12-26.34 | Automated + Live |
| TC-80 | Professional README | GitHub README kholo; overview, features, architecture, MCP 8 tools, guardrails, quick start, demo login, env/Google/Mongo, testing, deployment checklist, structure check karo; author section nahi hona chahiye | Sab sections sahi aur professional; counts 69/69 + 78/78 + 7/7; DEMO limits saaf; live URL ka jhootha claim nahi; secret/band naam nahi; health version 2026-12-26.34 | Automated |
| TC-81 | Tracking live-location sach | Login/register, cart, payment, order karke Tracking kholo; AI chat me order kahan hai poochho | Tracking par DEMO badge + simulated label, restaurant→ghar route placeholder, stages/ETA andaza, asli rider GPS/location permission ka jhootha claim nahi; backend trackingMode simulated_demo, isRealGps false; health version 2026-12-26.34 | Automated + Live |
| TC-82 | Frontend akela, backend band | Sirf frontend chalao, meal-plan/login/chat baar-baar try karo, fir backend chalao | Ek saaf Hindi banner: frontend window band karo, START-Twiggy.bat double-click karo, dono window khuli rakho; Vite proxy spam/stack-trace nahi; known-offline par nayi API request nahi; backend chalu hote hi 5 second check se khud jud jaye; health version 2026-12-26.34 | Automated + Live |
| TC-83 | Live fast first load, atakna nahi | Live link mobile par kholo, pehli baar server soya ho to dekho, Demo login/AI chat/cart/payment karo, Google button dabao | Splash 0.7 second me hate; guest first load par sirf health check, Google/offers/stats idle me load; live cold-start par Hindi server-jaag-raha message, galat START-Twiggy banner nahi, 60 second health timeout; HTML gzip ~48KB; mobile par blur/3D animation halka; health version 2026-12-26.34 | Automated + Live |
| TC-84 | Clean user UI, upar technical status nahi | Splash, login, home, search, chat, cart, payment, tracking, profile mobile + desktop kholo; connection band karke dekho | Splash sirf brand; header me backend/login/version/who chip nahi; stepper/guide/AI strip/admin/registration-count user UI me nahi; bottom nav Home/Search/Cart/Profile; chat me tool trace nahi; DEMO payment/tracking/OTP sach barkarar; live par simple Connection slow message, START-Twiggy sirf local error par; health version 2026-12-26.34 | Automated + Live |
| TC-85 | Internal ID user ko nahi | Chat me restaurant/dish tap karo, order karke tracking/history/transaction/receipt/profile dekho | rest_/dish_/pay_demo_/user_ kahin nahi; order sirf friendly Order #number; payment internal id nahi, sirf provider + DEMO; health version 2026-12-26.34 | Automated + Live |
| TC-86 | 12 email register/login check | Alag test data me 12 alag email register karo (batch me parallel), har ek duplicate + galat password try karo, fir sahi login/profile/chat/cart/order karo | Register 12/12, duplicate reject 12/12, galat password reject 12/12, login 12/12, profile 12/12, chat 12/12, cart isolation 12/12, order 12/12, dusre ka order track band 12/12; live data pollute nahi; health version 2026-12-26.34 | Automated |
