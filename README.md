# Twiggy Genie 🧞

**Order food safely with AI.**

- 120 restaurants, 3,000 dishes, 6 cities.
- Genie chat in English and Hinglish.
- Diet, allergy and budget safety on the server.
- MCP server with exactly 8 tools.
- Demo payment only. No real money.

## Run

Terminal 1 — backend:
```bash
cd backend
npm install
npm run dev
```
Check: `Version: 2026-12-26.4` at http://127.0.0.1:3000

Terminal 2 — frontend:
```bash
cd frontend
npm install
npm run dev
```
Open http://127.0.0.1:5173

Windows: double-click `START-Twiggy.bat`.

Demo login: `demo@twiggy.in` / `demo1234`
Demo mobile OTP number: `9876543210` (demo code shows on screen, no real SMS)

## How to use

1. **Login** — email, mobile OTP, or Google.
2. **Home** — pick city and food.
3. **Search** — type a dish.
4. **AI Chat** — type or speak, for example `biryani chahiye`.
5. **Cart** — check items and coupon.
6. **Payment** — Paytm / UPI / Card / COD, all DEMO.
7. **Tracking** — live order status.
8. **Admin** — users, orders and demo payments.

## Main features

- **🍽️ Genie Mood Thali** — pick a mood, get a safe 4-part thali.
- **🫙 Genie Wish Jar** — one wish, three safe choices.
- **🍱 Smart Meal Planner** — full meal in your budget.
- Search, menu, cart, coupon and group order.
- Order history, transaction history and cancel order — saved on this computer, restart ke baad bhi bacha rahe.
- Voice and Hinglish chat.
- Profile with diet, allergies, budget and city.

## MongoDB (optional)

Bina MongoDB bhi app chalega — data file me save hoga.
MongoDB connect karna ho to:

1. MongoDB Atlas par free cluster banao, database user aur password banao.
2. Atlas se connection link copy karo.
3. `backend/.env.example` ko copy karke `backend/.env` banao.
4. `.env` me apna link dalo: `MONGODB_URI=mongodb+srv://...`
5. Backend dobara chalao. Line dikhegi: `Data: ✅ MongoDB connected`

Asli link chat me ya GitHub par kabhi mat dalo. `.env` gitignore me hai.
Link galat ho to app rukega nahi, file data mode chalega.

## Test

```bash
cd backend
npm test
npm run eval
```

Current: **41/41 tests pass, 78/78 evals pass.**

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

- Allergy and diet are checked on the server.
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

## Honest limits

- Your account, cart, orders and demo transactions are saved in MongoDB if `MONGODB_URI` is set in `backend/.env`, otherwise in `backend/data/` on this computer. A restart does not clear them.
- Payment, OTP and forgot-password email are DEMO.
- Google login needs the site address added in Google Cloud.

See [ARCHITECTURE.md](ARCHITECTURE.md) and [TEST-CASES.md](TEST-CASES.md).
