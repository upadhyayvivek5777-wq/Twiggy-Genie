# Twiggy Genie 🧞

**Order food safely from a web app or any AI assistant.**

Twiggy Genie is a full-stack food-ordering application with a deterministic
catalogue of **120 restaurants and 3,000 dishes across 6 cities**
(Lucknow, Delhi, Mumbai, Bengaluru, Hyderabad and Pune). The same commerce
core powers the Genie web app, the English/Hinglish AI chat and an MCP server
with **exactly 8 tools**.

Diet, allergy, budget and confirmation checks run on the server, so an unsafe
or unconfirmed order is blocked even when the request comes from an AI agent.

> **Current version:** `2026-12-26.27`
> **Status:** ready for deployment; no public live URL is claimed yet.
> **Payments, OTP and forgot-password email are DEMO only** — no real money,
> SMS or email is sent.

![Twiggy Genie architecture](docs/architecture.svg)

## Highlights

- **AI chat in English and Hinglish** — search, menu, cart, checkout,
  order status and help, with voice input where the browser supports it.
- **Signature Genie features** — Mood Thali, Wish Jar and Smart Meal Planner,
  all using the same server-side safety rules as the cart.
- **Complete ordering flow** — search, restaurant menu, cart, coupon,
  AI bill check, DEMO payment, order placement, tracking and cancellation.
- **Order and transaction history** — clean cards, IST dates, status pills,
  filters, search, reorder, receipt and honest DEMO refund states.
- **Four sign-in paths** — email/password, mobile OTP (DEMO), registration
  with forgot/reset password, and Continue with Google.
- **Profile and safety preferences** — diet, allergens, budget, city,
  addresses, preferences and protected account deletion.
- **Admin view** — registration, user, order, transaction and guardrail
  counts with masked account details.
- **Backend recovery UX** — if the backend is stopped, the page shows a clear
  banner and reconnects automatically when it returns.
- **Production hardening** — security headers, rate limits, safe request logs,
  SPA fallback, cache rules, favicon, web manifest and health endpoint.

## Architecture

```text
Browser (Vite frontend, port 5173)
        │  REST + streaming chat
        ▼
Express backend (port 3000)
        ├── Genie chat engine        backend/src/chat.js
        ├── MCP JSON-RPC endpoint    backend/src/mcp.js
        ├── Google token check       backend/src/googleAuth.js
        └── Commerce core            backend/src/commerce.js
                ├── Deterministic seed: 120 restaurants / 3,000 dishes
                ├── Users, carts, orders and DEMO transactions
                └── MongoDB when configured, otherwise a local data file
```

The web UI, chat and MCP tools all call the same commerce functions. A
guardrail therefore behaves the same way on every surface. See
[ARCHITECTURE.md](ARCHITECTURE.md) for design decisions and trade-offs.

### Tech stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript, Vite |
| Backend | Node.js 18+, Express |
| AI surfaces | Deterministic Genie chat engine, MCP over HTTP |
| Auth | Scrypt password hashing, HMAC bearer tokens, Google ID-token verification |
| Data | MongoDB (optional) or atomic local JSON file |
| Tests | Node test runner, eval harness, production simulation |

## MCP tools — exactly 8

`POST /mcp` accepts JSON-RPC requests with a bearer token.

| Tool | Purpose |
|---|---|
| `search_restaurants` | Find open restaurants by city, cuisine or search text |
| `get_menu` | Read a restaurant menu with prices and safety metadata |
| `add_to_cart` | Add a dish after diet/allergy checks |
| `view_cart` | Read the current user's cart |
| `preview_order` | Calculate the bill and return a `confirmation_id` |
| `place_order` | Place the order only with that confirmation |
| `track_order` | Read the current order stage |
| `cancel_order` | Cancel an eligible placed/accepted order |

There are no extra MCP tools. `place_order` without the confirmation returned
by `preview_order` is rejected by design.

### Get an isolated test token

```bash
curl -X POST http://127.0.0.1:3000/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Lucknow","budget":500}'
```

Response:

```json
{"token":"..."}
```

Use the token as `Authorization: Bearer <token>`. Every call creates a fresh
isolated user with its own cart and orders. Supported diets are `veg`,
`jain`, `eggetarian` and `nonveg`; budget is in rupees.

## Safety guardrails

- Allergy and diet rules are enforced on the server, not only in the UI.
- Over-budget orders require another explicit confirmation.
- Orders above **₹2,000** require high-value confirmation.
- Closed restaurants and unavailable dishes cannot be ordered.
- Instructions hidden inside restaurant/dish text are sanitized and ignored.
- Each user has an isolated cart, order history and transaction history.
- Passwords are hashed; reset tokens are hashed, single-use and time-limited.
- Login/OTP and general API traffic are rate-limited.
- Secrets belong only in `backend/.env` or the deployment dashboard — never in
  GitHub, chat, frontend code or example files.

## Quick start

### Windows — recommended

1. Install **Node.js 18 or newer**.
2. Double-click **`START-Twiggy.bat`** in the project root.
3. Keep both black windows open.
4. Wait for **`SAB READY HAI`**. The browser opens automatically.
5. Confirm the backend window shows **`Version: 2026-12-26.27`**.

The starter checks the folder, Node, npm and packages; starts the backend
first; verifies its exact version; then starts the frontend and opens
`http://127.0.0.1:5173`. If a port is busy or an old version is running, it
stops with a clear Hindi message instead of opening the wrong page.

### Manual start — any OS

Terminal 1, backend:

```bash
cd backend
npm install
npm run dev
```

Terminal 2, frontend:

```bash
cd frontend
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. `http://localhost:5173` also works locally.

### Demo account

| Field | Value |
|---|---|
| Email | `demo@twiggy.in` |
| Password | `demo1234` |
| Demo mobile | `9876543210` |

The mobile OTP is a DEMO code shown by the app; no real SMS is sent. The demo
account is protected from deletion.

## Page-by-page flow

1. **Login / Register** — email, DEMO mobile OTP, Google or forgot password.
2. **Home** — city, offers, registration counts and safe-order summary.
3. **Search** — instant dish/restaurant search.
4. **AI Chat** — try `biryani chahiye`, `thali banao teekha 900 budget 2 log`
   or `meri wish pizza 600 budget 2 people`.
5. **Cart** — quantities, coupon and AI bill/safety check.
6. **Payment** — Paytm, UPI, Card or COD, all clearly marked DEMO.
7. **Tracking** — order stage, cancel, order history and recent payments.
8. **Profile** — safety preferences, addresses, transaction history and
   account deletion.
9. **Admin** — users, orders, DEMO transactions, metrics and data status.

## Environment setup

The app runs with zero configuration using local file data. Optional settings
go in `backend/.env`; start from `backend/.env.example`.

| Variable | Required | Purpose |
|---|---:|---|
| `MONGODB_URI` | No | MongoDB connection string; without it, local file data is used |
| `GOOGLE_CLIENT_ID` | No | Override the public Google OAuth client ID |
| `TWIGGY_SECRET` | Production | Secret used to sign login tokens |
| `PORT` | No | Backend port; default `3000` |
| `NODE_ENV` | Deployment | Set to `production` on the live server |

Never commit a real `.env` file or connection string. `.env` is gitignored.

### MongoDB (optional, recommended for deployment)

1. Create a MongoDB Atlas cluster and database user.
2. Copy `backend/.env.example` to `backend/.env`.
3. Put the Atlas connection string in `MONGODB_URI`.
4. Restart the backend and look for `Data: ✅ MongoDB connected`.

If MongoDB is unavailable, the app falls back to `backend/data/` instead of
stopping. On a hosted server, file data may be lost when the instance
restarts, so MongoDB should be configured before public use.

### Continue with Google

Google sign-in works only when the exact site origin is authorised:

1. Open Google Cloud → APIs & Services → Credentials.
2. Open the OAuth web client.
3. Under **Authorised JavaScript origins**, add the exact origin, for example
   `http://127.0.0.1:5173` locally or the final HTTPS live URL.
4. Save and wait briefly before retrying.

If the origin is not authorised, the login page shows the setup step and the
demo/email login still works. A real Google account login must be verified on
the final authorised origin.

## Testing

Run the complete pre-push check:

```bash
cd backend
npm run check-all
```

It verifies, in order:

1. Version consistency
2. Secret and banned-name scan
3. Frontend duplicate IDs and JavaScript syntax
4. Backend automated tests
5. Eval intents
6. Frontend production build
7. Live flow: health, demo login, eval token, exactly 8 MCP tools, AI chat,
   cart, bill preview, Paytm DEMO payment, order placement and tracking

Current verified results for version `2026-12-26.27` are recorded after the
final check run in this release:

| Check | Result |
|---|---:|
| Backend tests | 63/63 pass |
| Eval intents | 78/78 pass |
| `check-all` | 7/7 pass |
| MCP tools | exactly 8 |

Page-wise cases are listed in [TEST-CASES.md](TEST-CASES.md).

## Useful API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Service, version, uptime and environment |
| `GET` | `/api/config` | Public frontend configuration |
| `GET` | `/api/restaurants?city=Lucknow` | Restaurant list |
| `GET` | `/api/restaurants/:id/menu` | Restaurant menu |
| `POST` | `/api/chat` | Genie chat, streaming or JSON |
| `POST` | `/api/eval/token` | Fresh isolated test user |
| `POST` | `/mcp` | MCP JSON-RPC endpoint |
| `GET` | `/api/orders` | Current user's order history |
| `GET` | `/api/transactions` | Current user's DEMO transaction history |

Most account, cart, order and MCP endpoints require
`Authorization: Bearer <token>`. API errors use a structured
`{ "error": { "code": "...", "message": "..." } }` response.

## Deployment checklist

The repository includes `render.yaml`, but deployment is a separate explicit
step. Before calling the app live:

1. Deploy with build `cd backend && npm ci` and start
   `cd backend && npm start`; health path `/api/health`.
2. Set `NODE_ENV=production`, `TWIGGY_SECRET`, `MONGODB_URI` and, if needed,
   `GOOGLE_CLIENT_ID` only in the hosting dashboard.
3. Allow the hosted server in MongoDB Atlas Network Access.
4. Add the exact HTTPS live origin to Google Authorised JavaScript origins.
5. Verify `/api/health` reports version `2026-12-26.27`.
6. Test demo login, Google login, AI chat, cart, DEMO payment, order,
   tracking, order history and transaction history on the live URL.
7. Only then publish the live URL.

## Project structure

```text
Twiggy-Genie/
├── START-Twiggy.bat       One-click Windows starter
├── README.md              This guide
├── ARCHITECTURE.md        Design decisions and trade-offs
├── TEST-CASES.md          Page-wise test cases
├── render.yaml            Deployment configuration
├── docs/
│   └── architecture.svg   Architecture diagram
├── frontend/
│   ├── index.html         Web app UI
│   ├── images/            Page illustrations/backgrounds
│   └── vite.config.js     Dev server and API proxy
├── backend/
│   ├── src/               API, chat, MCP, auth and commerce core
│   ├── scripts/           check-all release verification
│   └── tests/             Automated backend tests
└── evals/                 Eval runner and report
```

## Honest limits

- Restaurants and dishes are a deterministic demo catalogue, not live merchant
  data.
- Paytm/UPI/Card/COD checkout is simulated; no real money moves.
- Mobile OTP and forgot-password email are simulated; no real SMS/email.
- Order tracking is a lifecycle simulator, not a kitchen/rider GPS system.
- Google login depends on the exact authorised origin described above.
- Without MongoDB on a hosted server, file data may not survive restarts.

## Author

Built by **Vivek Upadhyay** — final-year B.Tech CSE (AI & ML) student and
full-stack developer.

- GitHub: <https://github.com/upadhyayvivek5777-wq>
- LinkedIn: <https://www.linkedin.com/in/vivek-upadhyay-51696232b/>
