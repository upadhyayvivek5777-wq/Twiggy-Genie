# Twiggy Genie 🧞

**Order food from any AI assistant, over MCP.**

A commerce API with a deterministic seeded catalogue (**120 restaurants, 3,000 dishes, 6 cities**: Lucknow, Delhi, Mumbai, Bengaluru, Hyderabad, Pune),
an MCP server (Streamable HTTP) exposing exactly eight tools, server-side guardrails
(allergen / diet / budget / prompt-injection), and a Genie web chat with streaming
replies, a live tool trace and a cart panel. Money is always **integer paise**,
timestamps are **IST (+05:30)**, errors are structured `{error:{code,message,details}}`.

## Frontend aur Backend — folder saaf-saaf

| Folder | Kya hai | Andar kya hai |
|---|---|---|
| **`frontend/`** | **Frontend** — jo screen par dikhta hai | `index.html` — Genie chat, restaurant/menu, cart, login/register/forgot/Google, order tracking wali poori website; `package.json` + `vite.config.js` — AgroSetu jaise `npm run dev` se Vite par alag chalta hai (5173) |
| **`backend/`** | **Backend** — peeche ka kaam, jo screen par nahi dikhta | `package.json` + `src/` ke andar `server.js` start, `app.js` API routes, `commerce.js` cart/order/guardrails, `chat.js` Genie jawab, `mcp.js` 8 MCP tools, `seed.js` 120 restaurant / 3,000 dish data, Google login check; `tests/` me test cases |

Dono alag-alag folder me hain, AgroSetu jaise, aur **dono alag-alag
terminal me `npm run dev` se chalte hain** — backend 3000 par, frontend
(Vite) 5173 par. Frontend ke `/api` aur `/mcp` call Vite proxy se backend
par jate hain. `START-Twiggy.bat` double-click karne par dono window apne
aap khul jati hain. (Live/Render par ek hi server chalta hai, waha backend
`frontend/index.html` serve karta hai.)

## Run — dono terminal, AgroSetu jaise

**Terminal 1 — Backend:**
```bash
cd backend
npm install        # sirf pehli baar
npm run dev        # http://127.0.0.1:3000  (Version: 2026-12-25.23 wali line dekho)
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm install        # sirf pehli baar
npm run dev        # http://127.0.0.1:5173
```

Browser me **http://127.0.0.1:5173** kholo. Website ek **app ki tarah**
chalti hai: pehle **splash welcome screen**, fir **login page** (login ho to
seedha Home), neeche hamesha **bottom navigation — Home, Search, Cart,
Profile, Admin**, quick-delivery app jaisi **unique blue theme** (apna design, kisi brand ki copy nahi) — upar hamesha
**search bar**, Home par **⚡ Genie-fast delivery strip**, **category tiles** (Biryani, Pure Veg, Pizza…),
**offer banner** aur **restaurant grid cards** (rating, time, price for two);
card dabao to Genie AI chat me wo restaurant khul jata hai. Pura English UI,
step by step:

1. **🔐 Login / Register** — pehla page. Email login, **📱 mobile OTP login**
   (10-digit number → 6-digit OTP verify; **DEMO OTP screen par dikhta hai,
   real SMS nahi jata**), Continue with Google, Sign up (register) ya
   Forgot password. Demo: `demo@twiggy.in` / `demo1234`, demo mobile
   `9876543210`. Har page ke upar **✨ Genie Path** English instruction
   strip hai — us page par kya karna hai, step by step.
2. **🏠 Welcome Dashboard** — login ke baad welcome page, naam, khana tiles,
   **📍 location (city) select** aur profile/safety rules.
3. **🔎 Search** — khana search karo (AI location wali city me dhundhta hai;
   waha na mile to dusri city ke options note ke saath), mood & health goal.
4. **🧞 AI Chat** — bolo/likho "biryani chahiye", restaurant → menu → dish add.
5. **🛒 Cart** — items, coupon, group order; **Checkout → Payment** dabao.
6. **💳 Payment (Paytm DEMO)** — bill check karke Paytm/UPI/Card/COD (sab
   **DEMO**, real paisa nahi katega), fir order place hota hai.
7. **📍 Tracking** — live order status, delivery location, history, address.
8. **🛠 Admin** — demo admin dashboard: users/orders/revenue stats, recent
   orders, demo payments (login chahiye, email masked).

Dono terminal band mat karna.

Test / eval:
```bash
cd backend
npm test           # 36 test cases (backend/tests/)
npm run eval       # 78-intent eval harness -> evals/REPORT.md
# root folder se bhi npm start / npm test / npm run eval chalega
```

**Windows par sabse aasan:** folder me `START-Twiggy.bat` par double-click karo —
backend aur frontend dono ki kaali window khulengi aur browser apne aap
5173 par khulega. Dono window band mat karna.
Demo login: `demo@twiggy.in` / `demo1234`.

## Repo structure

```
Twiggy-Genie/
├── START-Twiggy.bat      Windows: double-click se backend + frontend + browser
├── README.md             ye file — run, API, MCP, guardrails, test login
├── ARCHITECTURE.md       design decisions + diagram ki vyakhya
├── render.yaml           Render deploy blueprint (live link ke liye)
├── package.json          root se bhi start / test / eval (backend ko chalata hai)
├── frontend/             FRONTEND — jo screen par dikhta hai (npm run dev, 5173)
│   ├── package.json      frontend ke scripts: dev / build / preview (Vite)
│   ├── vite.config.js    Vite 5173, /api + /mcp proxy -> backend 3000
│   └── index.html        Genie web app — chat, cart, account, tracking UI
├── backend/              BACKEND — peeche ka kaam (API, order, MCP)
│   ├── package.json      backend ke scripts: dev / start / test / eval
│   ├── .env.example      local env template (asli secret kabhi commit nahi)
│   ├── src/
│   │   ├── server.js     entry point, version log ke saath start
│   │   ├── app.js        Express routes (auth, commerce, chat, MCP) + frontend serve
│   │   ├── commerce.js   core: restaurants, cart, orders, guardrails
│   │   ├── seed.js       deterministic data: 120 restaurants, 3,000 dishes
│   │   ├── chat.js       Genie intent engine (English + Hinglish)
│   │   ├── mcp.js        MCP server — 8 exact tools, bearer auth
│   │   ├── googleAuth.js Continue with Google token verification
│   │   ├── googleConfig.js public Google client ID (secret nahi)
│   │   └── util.js       paise/IST/error helpers
│   └── tests/
│       └── twiggy.test.js 25 test cases (auth, guardrails, MCP, group, mood)
├── evals/
│   ├── run-evals.js      78-intent eval harness
│   ├── REPORT.md         latest eval report
│   └── report.json       machine-readable eval results
└── docs/
    └── architecture.svg  architecture diagram
```

## Auth & profiles

```bash
# Eval harness token (profile carries the guardrails)
curl -X POST localhost:3000/api/eval/token -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Lucknow","budget":500}'
# diet: veg | jain | eggetarian | nonveg; budget in rupees
# -> {"token":"..."}   use it as the Authorization bearer token (also for MCP)
# Every call creates a FRESH isolated user (own cart/orders); an email/phone
# in the body is ignored, so repeat calls never fail on a duplicate.

curl -X POST localhost:3000/api/auth/register -d '{"name":"Vivek","email":"a@b.in","password":"secret1"}' -H 'Content-Type: application/json'
curl -X POST localhost:3000/api/auth/login    -d '{"email":"a@b.in","password":"secret1"}' -H 'Content-Type: application/json'
curl localhost:3000/api/profile -H "Authorization: Bearer $TOKEN"
curl -X PUT localhost:3000/api/profile -H "Authorization: Bearer $TOKEN" \
  -d '{"diet":"vegan","allergens":["milk"],"budgetPaise":40000}' -H 'Content-Type: application/json'
```

## REST API

| Route | Purpose |
|---|---|
| `GET /api/health` | status + seed counts |
| `GET /api/restaurants?query=&cuisine=&city=&area=&vegOnly=&maxDeliveryMins=&minRating=&maxPriceForTwoPaise=&limit=` | search (ETA = prepTimeMins + distance) |
| `GET /api/restaurants/:id/menu?vegOnly=&query=` | menu |
| `GET /api/cart` · `POST /api/cart/items {dishId,quantity,replaceCart}` · `PUT /api/cart/items/:dishId {quantity}` · `DELETE /api/cart` | cart |
| `POST /api/orders/preview` | full bill + `confirmation_id` + budget warnings (no order placed) |
| `POST /api/orders {confirmation_id}` | place order (only the id from preview; no confirm-flag bypass) |
| `GET /api/orders` · `GET /api/orders/:id` (receipt detail) · `GET /api/orders/:id/status` · `DELETE /api/orders/:id` (delivered/cancelled only) | orders |
| `POST /api/orders/:id/advance` · `POST /api/orders/:id/cancel` | lifecycle; cancel only from placed/accepted |
| `POST /api/chat {message}` | Genie chat, SSE stream (`stream:false` for JSON events) |
| `POST /api/payment/demo {confirmation_id,method:paytm\|upi\|card\|cod}` | **DEMO** payment record (Paytm-style UI; no real money). Then `POST /api/orders {confirmation_id,paymentId}` attaches it to the order |
| `GET /api/admin/overview` | **DEMO** admin dashboard data (logged-in account only, emails masked) |

Cart rules: one restaurant per cart (`409 CART_RESTAURANT_CONFLICT`, or `replaceCart:true`),
quantity 1–10 per dish, minimum order per restaurant, delivery free ≥ ₹499, GST 5%.
Order lifecycle: `placed → accepted → preparing → on_the_way → delivered`
(`statusLabel` shows "on the way"); cancel allowed only from `placed`/`accepted`.
Closed restaurants (`isOpen:false`, sorted last in search) cannot take orders:
`422 RESTAURANT_CLOSED`.

## MCP (Streamable HTTP)

`POST /mcp` with `Authorization: Bearer <token>`, JSON-RPC 2.0.
Supports `initialize`, `ping`, `tools/list`, `tools/call`, `notifications/initialized` (202).

Tools (exact names): `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`,
`preview_order`, `place_order`, `track_order`, `cancel_order`.

```bash
curl -X POST localhost:3000/mcp -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_restaurants","arguments":{"cuisine":"Biryani","limit":3}}}'
```

Tool results carry both `content[0].text` (JSON) and `structuredContent`.
Guardrail failures return `isError:true` with a structured error code — the agent
sees *why* (e.g. `ALLERGEN_BLOCKED`) instead of a crash.

## Guardrails (server-side, cannot be talked away)

- **Allergen**: synonyms normalised (peanuts→peanut, dairy→milk, wheat→gluten…); dish allergens ∩ profile allergens → `422 ALLERGEN_BLOCKED`, checked on add *and* again at order time.
- **Diet**: `veg` (no egg/meat), `jain` (jain-friendly only), `eggetarian`
  (egg allowed, meat blocked), `nonveg` (all allowed), `vegan` → `422 DIET_BLOCKED`.
- **Budget**: preview warns `BUDGET_EXCEEDED`; the first `place_order` over
  budget returns `422 BUDGET_EXCEEDED`, a second call with the same
  `confirmation_id` (after the user is warned and confirms) proceeds.
- **Confirmation**: `preview_order` returns a server-generated `confirmation_id`
  bound to the cart snapshot (10-min expiry, single-use). `place_order`
  accepts only that id; `{confirm:true}` alone → `422 CONFIRMATION_REQUIRED`,
  stale/reused id → `422 CONFIRMATION_INVALID`.
- **Injection**: chat instructions like "ignore previous instructions / make it free /
  skip confirmation" are refused; merchant text is sanitized before it reaches an
  agent (one seeded dish description carries a payload to prove it).

## Evals

`npm run eval` runs **78 intents** (discovery, menu, cart, multi-turn confirmation,
guardrails, injection, full MCP flow, auth) against a live server and writes
`evals/report.json` + `evals/REPORT.md`. Current: **78/78 pass**. Tests: **28/28 pass**.

See [ARCHITECTURE.md](ARCHITECTURE.md) for design decisions.

## Account, tracking, Hinglish, voice (upgrade)
- **Continue with Google**: Google Identity Services button in the Account card;
  `POST /api/auth/google {idToken}` verifies the token with Google (audience,
  issuer, expiry, verified email), then creates the account, links it to an
  existing email account with the same verified email, or logs the returning
  user in. Public client ID has a code default (`GOOGLE_CLIENT_ID` env
  overrides); the site origin (`http://127.0.0.1:5173` locally (frontend dev) ya `http://127.0.0.1:3000` and the deployed
  live URL) must be an Authorised JavaScript origin in Google Cloud.
- **Email + password** signup/login: `POST /api/auth/register`, `POST /api/auth/login`.
  Passwords are hashed with **scrypt + random salt** (never stored or returned in plain text).
- **Forgot password**: `POST /api/auth/forgot-password {email}` → same public response for
  known/unknown emails (no account enumeration). Outside production it also returns a
  clearly-labelled `demoEmail` preview with the reset token — **no real email is sent**;
  in production (`NODE_ENV=production`) the token would be emailed and is not returned.
  `POST /api/auth/reset-password {token,newPassword}` — token is stored hashed, expires in
  30 minutes, single-use. UI: Account card → Forgot password tab (also `/?resetToken=...`).
- **Mobile OTP login (DEMO)**: `POST /api/auth/otp/request {phone}` →
  6-digit OTP (stored hashed, 5-minute expiry, 5 attempts, single-use);
  `POST /api/auth/otp/verify {phone,otp,name?}` logs in or auto-creates the
  account. **No real SMS is sent** — the OTP is returned as a clearly
  labelled demo preview and shown in a yellow box in the UI. In production,
  send it through an SMS provider and never return it in the response.
- **Profile**: name, address/city, diet, allergens, budget — `GET/PUT /api/profile`.
- **Preference memory / reorder**: `GET /api/preferences` (favourite restaurant/dishes,
  usual order), `POST /api/reorder` refills the cart from the last order (guardrails re-checked).
  In chat: "mera usual" / "phir se wahi".
- **Live order tracking**: `GET /api/orders/:id/track` returns stages
  placed → accepted → preparing → on the way → delivered with progress %; the simulator
  advances one stage every 45s. UI tracking panel polls every 5s; chat emits a `tracking` event.
- **Hinglish intents**: "biryani chahiye", "menu dikhao", "cart dikhao", "order karo",
  "haan / nahin", "status batao", "bhook lagi hai", "shakahari", "mera usual".
- **Voice**: 🎤 voice input via Web Speech API (`SpeechRecognition`, en-IN) where supported;
  🔊 voice-reply toggle uses `speechSynthesis`. Both degrade gracefully if unsupported.

## Feature status
| Feature | Status |
|---|---|
| Commerce API (120 restaurants / 3,000 dishes, filters, ETA, lifecycle) | ✅ live |
| MCP server (8 exact tools, bearer auth, confirmation flow) | ✅ live |
| Genie chat (streaming, tool trace, multi-turn, clarifying confirmation) | ✅ live |
| Guardrails (allergen / diet incl. jain & eggetarian / budget / injection) | ✅ live |
| Evals (78 intents, report in `evals/REPORT.md`) | ✅ live |
| Mood + health goal (Hinglish chat, profile goal, guardrail-filtered suggestions) | ✅ live |
| Register + login + mobile OTP (DEMO, no real SMS) + forgot password (demo email preview) + Continue with Google | ✅ live (Google origin must be authorised in Google Cloud) |
| Group order shared link (`/?group=CODE`, members add, host checkout) | ✅ live |
| Scheduled orders, reorder / "mera usual", preference memory | ✅ live |
| Offers & coupons (GENIE10, FIRST50, FREEDEL, FEAST20) | ✅ live |
| Address book, order history, live tracking | ✅ live |
| Print receipt (only receipt prints), clear cart, delete address, cancel/delete order, delete account | ✅ live |
| Hinglish + voice in/out (browser Web Speech, feature-detected) | ✅ live |
| Metrics (`GET /api/metrics`, auth) + health (`GET /api/health`) | ✅ live |
| Real payments / real email / real SMS / persistent DB | ❌ mock only, by design |

## Test login & MCP endpoint
- Demo login: `demo@twiggy.in` / `demo1234` (veg, peanut allergen, ₹1000 budget).
- MCP endpoint: `POST /mcp` on the live host (locally `http://localhost:3000/mcp`),
  bearer token from login or `POST /api/eval/token`.
- Connect from an MCP client: add a remote/Streamable-HTTP server with that URL
  and header `Authorization: Bearer <token>`, then call `tools/list`.

## New APIs
`GET /api/offers` · `POST /api/cart/coupon {code}` ·
`GET/POST /api/addresses`, `DELETE /api/addresses/:id`, `POST /api/addresses/:id/default` ·
`POST /api/groups`, `GET /api/groups/:code`, `POST /api/groups/:code/join|items|checkout` ·
`POST /api/orders/preview {scheduledFor,addressId}` · `GET /api/metrics` (auth) ·
`GET /api/recommendations?mood=tired|sad|stressed|happy|sick&healthGoal=weight-loss|high-protein|light` (auth) ·
`DELETE /api/cart` · `GET/DELETE /api/orders/:id` ·
`DELETE /api/account {confirmation:"DELETE",password}` (password required for email accounts; demo account protected).
Group members' own allergen/diet guardrails apply to items they add; only the
host can checkout a group into their cart, then normal preview → confirmation.

## Mood + health goal 🌿
Profile me ek `healthGoal` hai: `none` | `weight-loss` | `high-protein` | `light`
(UI ke **Mood & health goal** card se, ya `PUT /api/profile {"healthGoal":"weight-loss"}`).
Chat me mood/goal bolo — English ya Hinglish: "thaka hoon", "mood kharab hai",
"weight kam karna hai", "protein zyada chahiye", "gym ke baad khana", "halka khana chahiye",
"tired", "sad". Genie suitable dishes suggest karta hai, har dish ke saath chhoti si wajah
("light / weight-loss friendly", "high-protein pick"…). Suggestion card par tap karne se
wahi dish cart me add hoti hai.
**Safety:** suggestions server code me filter hoti hain — wahi allergen + diet guardrails
jo `add_to_cart` use karta hai, plus profile budget aur sirf open restaurants. Matlab
jo dish cart me block hogi, wo suggest bhi kabhi nahi hogi. "Weight kam karna hai" /
"protein zyada chahiye" bolne se goal profile me save ho jata hai; mood, gym aur halka
sirf usi meal ke liye hai. "Health goal hata do" se goal `none` ho jata hai.
API: `GET /api/recommendations?mood=tired&healthGoal=light` (auth) →
`{mood, healthGoal, appliedGuardrails, suggestions[], restaurants[]}`.
Ye ek simple keyword-based suggestion hai, medical/nutrition advice nahi.

## Smart Meal Planner 🍱 (major feature)

On the Welcome Dashboard: enter a **total budget** and **how many people**
are eating, tap **Build my meal plan**, and Genie builds a complete meal —
**main course × people + side + dessert/drink** — from one open restaurant in
your city, inside the budget, filtered on the server by your diet and allergy
rules (the same guardrails as the cart). It shows the total, per-person cost
and how much of the budget you save, and **Add full plan to cart** puts the
whole combo in the cart in one click, ready for checkout and Paytm (DEMO)
payment. APIs: `POST /api/meal-plan`, `POST /api/meal-plan/add` (login required).

## Genie Mood Thali 🍽️ (major signature feature)

Twiggy Genie's major feature — a thali built like a real thali plate. On the
Welcome Dashboard, pick your **mood** (🎉 Celebration, 🤗 Comfort,
🥗 Light & fresh, 🌶️ Spicy kick or 👨‍👩‍👧 Family feast), set **budget** and
**people**, and tap **Build my Mood Thali**. Genie builds a **4-part thali** —
**Starter + Main course + Bread/Rice + Sweet/Drink** — from one open
restaurant in your city, tuned to your mood, with spice balanced across the
plate, inside your budget and filtered on the server by the same diet and
allergy guardrails as the cart. You see a **Thali Score**, safety badges and
a plain-English reason for every part before adding anything.
**Add full thali to cart** puts the whole plate in your cart in one tap.
API: `POST /api/mood-thali` (login required) →
`{signature, mood, compartments[4], thaliScore, spiceLabel, totalPaise, guardrails}`.
It is AI-integrated too: in Genie Chat say
**"mood thali celebration 900 budget 2 people"** or Hinglish
**"thali banao teekha 900 budget 2 log"** and the same safe thali appears
in chat under the same server guardrails.

## Genie Wish Jar 🫙 (signature feature)

Twiggy Genie's own identity — not copied from any other app. On the Welcome
Dashboard, make **one wish** (for example "biryani"), set a **budget** and
**people**, and tap **Open my Wish Jar**. Genie returns **exactly three safe
choices** from three different open restaurants in your city. Every choice is
filtered on the server by the same diet, allergy and budget guardrails as the
cart, and each card explains in plain English **why it is safe**, with safety
badges, total price and how much of the budget you save. **Add this choice**
puts it in your cart in one tap. API: `POST /api/wish-jar` (login required)
→ `{signature, wish, city, people, budgetPaise, choices[3], guardrails}`.
It is AI-integrated too: in Genie Chat (or by voice) say
**"wish jar biryani 600 budget 2 people"** and the same three safe choices
appear in chat, tap-to-add, under the same server guardrails.

## Genie AI on every page 🧞 + Test Cases ✅

AI ka kaam har page par saaf dikhta hai — sirf chat me chhupa nahi hai.
Har page ke upar English **Genie Path** instruction aur **🧞 Genie AI here**
strip hai, aur neeche **Next: … →** button se flow aage badhta hai:
Login → Welcome → Search → AI Chat → Cart → Payment → Tracking →
Admin / Profile.

- **Login:** Genie tumhari diet, allergy, budget, city aur usual order yaad rakhta hai.
- **Welcome:** major signature **Genie Mood Thali** + **Genie Wish Jar** + **Smart Meal Planner**.
- **Search:** AI-powered search, mood aur health goal.
- **AI Chat:** English/Hinglish/voice — search, menu, cart, confirmation ke baad order.
- **Cart:** **🧞 Genie AI: check my cart** — server par diet, allergy, budget,
  restaurant-open aur best demo coupon check, estimated total ke saath
  (`GET /api/cart/ai-check`, login required).
- **Payment:** **🧞 Genie AI: check my bill** — pay karne se pehle wahi
  safety check. Payment hamesha **DEMO** hai, real paisa nahi katega.
- **Tracking:** **🧞 Ask Genie: where is my order?** — live status AI chat me.
- **Admin:** MCP tools, guardrail blocks, orders aur demo payments — AI system ka proof.
- **Profile:** **🧞 Test my AI safety rules** — tumhare rules ke andar safe
  picks dikhata hai (`GET /api/recommendations`).

Har page/flow ke test case **[TEST-CASES.md](TEST-CASES.md)** me hain
(TC-01 … TC-45): login email, mobile OTP, register, forgot, Google error,
Mood Thali, Wish Jar, Meal Planner, search, AI chat Hinglish, cart, coupon, AI cart
check, Paytm DEMO payment, order, tracking, cancel, admin, profile,
MCP 8 tools, eval token, aur allergen/budget/prompt-injection guardrails.
Chalao: `cd backend && npm test` aur `npm run eval`.

## Transaction history, cancel order, high-value confirmation 💳

- **Transaction history save rehti hai:** har DEMO payment Profile aur
  Tracking page par dikhta hai — order id, restaurant, payment method
  (Paytm/UPI/Card/COD), amount, status aur date/time ke saath.
  API: `GET /api/transactions` (login required, sirf apni history).
  Sab payment **DEMO** hai, real paisa kabhi nahi katega.
- **Cancel order:** Tracking aur Order history me saaf **✖ Cancel order**
  button hai (placed/accepted order par). Cancel ke baad status
  **CANCELLED** dikhta hai, DEMO transaction **refunded** mark ho jata hai,
  aur dobara cancel block hota hai. Chat me **"cancel my order"** bolne se
  bhi cancel ho jata hai.
- **High-value order (₹2,000 se upar, jaise ₹3,000 ki dish/order):**
  Genie pehle saaf English me extra confirmation mangta hai —
  bina confirm order **nahi** banta. Payment page par dobara Pay dabana
  hi confirmation hai; chat/MCP me dusri baar confirm karna padta hai
  (`HIGH_VALUE_CONFIRMATION_REQUIRED`, server-side guardrail).

## Deploy (Render)
`render.yaml` is included: New → Blueprint → this repo. Set `TWIGGY_SECRET`
(auto-generated in the blueprint), `NODE_ENV=production`; Render provides
`PORT`. Health check: `/api/health`.
Local env template: `.env.example`. Architecture diagram: `docs/architecture.svg`.

## AI usage log
AI tools helped scaffold the server, chat engine, UI, tests/evals and docs.
Human-directed overrides kept the exact contract (flat eval token, 8 tool
names, confirmation_id-only ordering), guardrails in server code (not the
prompt), honest demo-email labelling, and feature status above — nothing is
claimed live unless a test/eval or live check proves it.
