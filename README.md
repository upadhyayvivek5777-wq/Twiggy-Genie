# Twiggy Genie 🧞

**Order food safely with AI chat.**

- 120 restaurants, 3,000 dishes, 6 cities.
- Genie chat in English and Hinglish — any question, instant answer.
- Diet, allergy and budget safety checked on the server.
- MCP server with exactly 8 tools.
- Demo payment only. No real money.

## Run

Terminal 1 — backend:

```bash
cd backend
npm install
npm run dev
```

Check the line: `Version: 2026-12-26.26` and `Data: ✅ MongoDB connected`
(or `Data: 📁 File data mode` if MongoDB is not set).

Terminal 2 — frontend:

```bash
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173

Windows shortcut: double-click `START-Twiggy.bat`. It checks Node 18+, installs missing packages, starts backend first, waits for Version 2026-12-26.26 health, then starts frontend and opens the browser. Keep both black windows open. If a port is busy, it stops with a clear Hindi message instead of opening the wrong page.

Demo login: `demo@twiggy.in` / `demo1234`
Demo mobile OTP number: `9876543210` (demo code shows on screen, no real SMS)

## How to use — page by page

1. **Login** — email, mobile OTP, Google, register or forgot password.
2. **Home** — registration count ke bade asli number dekho (total, aaj, demo alag), city aur food chuno.
3. **Search** — type a dish name.
4. **AI Chat** — type or speak, for example `biryani chahiye`.
5. **Cart** — check items, apply a coupon.
6. **Payment** — Paytm / UPI / Card / COD, all DEMO.
7. **Tracking** — live order status, cancel order.
8. **Admin** — total/aaj registration, total order, transaction, restaurant, dish, city ke bade asli count, users, orders, demo payments and data-save status.
9. **Profile** — diet, allergies, budget, city, order and transaction history, and Delete account (password + type DELETE; demo account is protected).

## Ask the AI anything

Genie answers instantly, in English or Hinglish:

- `biryani chahiye` — finds restaurants
- `thali banao teekha 900 budget 2 log` — builds a Mood Thali
- `meri wish pizza 600 budget 2 people` — three safe choices
- `mera budget 800` — sets your budget
- `mujhe peanut allergy hai` — saves allergy, such dishes get blocked
- `payment kaise karu` · `delivery time kitna hai` · `mera order kahan hai`
- `help` — full help menu. Unknown questions get the help menu, never a wrong guess.

## Main features

- **🍽️ Genie Mood Thali** — pick a mood, get a safe 4-part thali with a score.
- **🫙 Genie Wish Jar** — one wish, three safe choices.
- **🍱 Smart Meal Planner** — full meal inside your budget.
- Search, menu, cart, coupon, group order and reorder.
- Order history, transaction history and cancel order — saaf card, status pill, IST date, items, filter/search, summary; saved, restart ke baad bhi bacha rahe. COD cancel par refund ka jhooth nahi (paisa kata hi nahi), order delete ke baad bhi payment record restaurant ke saath bacha rehta hai.
- Voice and Hinglish chat.
- **Har page background image** — splash, login, home, search, chat, cart, payment, tracking, admin aur profile par alag khana image. Image app ke andar hai, internet nahi chahiye, halka overlay hai isliye text saaf padhta hai.
- **3D UI** — dish and restaurant cards tilt with depth, Mood Thali plate looks raised, buttons press in 3D. Phone par halka hai, reduced-motion setting ka respect karta hai.

## MongoDB (optional, recommended)

Without MongoDB the app still runs — data saves in a file on this computer.
To connect MongoDB so every user's data is saved and checkable in Admin:

1. Create a free cluster on MongoDB Atlas, make a database user and password.
2. Copy the connection link from Atlas.
3. Copy `backend/.env.example` to `backend/.env`.
4. Put your link in `.env`: `MONGODB_URI=mongodb+srv://...`
5. Restart the backend. The line will show: `Data: ✅ MongoDB connected`

Never put the real link in chat or on GitHub. `.env` is gitignored.
If the link is wrong, the app does not stop — file data mode runs instead.

## Test — har baar check wala process

Ek command, sab check. **Har GitHub push se pehle yahi chalana hai:**

```bash
cd backend
npm run check-all
```

Ye ek-ek karke check karta hai aur saaf PASS/FAIL report deta hai:

1. Version har jagah ek jaisa hai
2. Secret scan — asli MongoDB link ya band naam kahin nahi
3. Frontend duplicate id nahi, JS syntax sahi
4. Backend test (`npm test`)
5. Evals (`npm run eval`)
6. Frontend build (`npm run build`)
7. Live flow — asli server chala ke demo login, eval token, MCP
   exactly 8 tools, AI chat, cart, bill, Paytm DEMO payment,
   order PLACED aur tracking

Sab pass ho to `✅ SAB PASS — GitHub push kar sakte ho` ayega.
Kuch fail ho to `❌` ke saath naam ayega — pehle theek karo, push mat karo.

Current: **62/62 tests pass, 78/78 evals pass.**
Page-wise cases are listed in [TEST-CASES.md](TEST-CASES.md) (TC-01 to TC-77).

## 2-minute demo flow

1. Login with the demo account. Home shows the safe-order strip:
   allergy, diet, budget and confirm-first checks.
2. In AI Chat type `biryani chahiye` — restaurants appear instantly.
3. Open a menu, add a dish, go to Cart and Checkout.
4. On Payment pick Paytm (DEMO) and pay — order is placed only
   after confirmation, never before.
5. Tracking shows the live stage. Admin shows registration count,
   users, orders and whether data is saved in MongoDB or in a file.

## Proof numbers

| What | Number |
|---|---|
| Restaurants / dishes / cities | 120 / 3,000 / 6 |
| MCP tools | exactly 8 |
| Automated tests | 62/62 pass |
| Eval intents | 78/78 pass |
| Guardrails | allergy, diet, budget, over ₹2,000, closed restaurant, hidden instructions in restaurant text |

## Get a test token

```bash
curl -X POST localhost:3000/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Lucknow","budget":500}'
```

Reply: `{"token":"..."}`

Use it as `Authorization: Bearer <token>`.
Every call makes a fresh user with its own cart and orders.
Diet: `veg`, `jain`, `eggetarian`, or `nonveg`. Budget is in rupees.

## MCP tools

`POST /mcp` with the bearer token. Exactly 8 tools:

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`,
`preview_order`, `place_order`, `track_order`, `cancel_order`

`place_order` needs the `confirmation_id` from `preview_order`.
Without it, the order fails. This is by design.

## Safety rules

- Allergy and diet are checked on the server, not just in the UI.
- Over budget: user must confirm again.
- Over ₹2,000: extra confirmation.
- Closed restaurant cannot take an order.
- Instructions hidden in restaurant text are ignored.
- Each user has a separate cart and orders.

## Folders

```
frontend/   Website (Vite, port 5173)
backend/    API, chat, MCP, tests (port 3000)
evals/      Eval report
```

## Live karne se pehle checklist (shaam wala step)

1. Render par `render.yaml` se deploy karo. Build: `cd backend && npm ci`, start: `cd backend && npm start`, health: `/api/health`.
2. Render dashboard me env dalo: `MONGODB_URI` (asli link sirf dashboard me, GitHub/chat me kabhi nahi), `GOOGLE_CLIENT_ID`, `NODE_ENV=production`. `TWIGGY_SECRET` khud banega.
3. Live URL bante hi Google Cloud → APIs & Services → Credentials → OAuth client → **Authorised JavaScript origins** me exact live URL jodo (jaise `https://twiggy-genie.onrender.com`). Bina iske Google login nahi khulega, Demo login chalega.
4. Live URL khol kar check karo: `/api/health` me Version 2026-12-26.26, Demo login, AI chat, cart, Paytm DEMO, order, tracking, history.
5. MongoDB Atlas me Network Access me live server ko allow karo, warna file mode chalega aur restart par data ud sakta hai.

## Honest limits

- Account, cart, orders and demo transactions save in MongoDB if
  `MONGODB_URI` is set in `backend/.env`, otherwise in `backend/data/`
  on this computer. A restart does not clear them.
- Payment, OTP and forgot-password email are DEMO — no real money, no real SMS.
- Google login needs the exact site address added in Google Cloud → Credentials → OAuth client → Authorised JavaScript origins (for local Vite: `http://127.0.0.1:5173`; if you open `http://localhost:5173`, add that exact address too). If Google does not open, the login page shows this step and Demo login still works.

See [ARCHITECTURE.md](ARCHITECTURE.md) and [TEST-CASES.md](TEST-CASES.md).
