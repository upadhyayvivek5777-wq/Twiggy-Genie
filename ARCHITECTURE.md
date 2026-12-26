# Architecture — Twiggy Genie

![Architecture diagram](docs/architecture.svg)

```
Browser chat ──SSE──┐
                    ├─► Express app (backend/src/app.js)
AI assistant ──MCP──┘        │
   (Streamable HTTP)         ├─ backend/src/chat.js      intent engine, multi-turn state
                             ├─ backend/src/mcp.js       JSON-RPC: initialize/tools/list/tools/call
                             └─ backend/src/commerce.js  single source of truth
                                  ├─ backend/src/seed.js  deterministic 120 restaurants / 3,000 dishes
                                  └─ stores: users, carts, orders → backend/data/twiggy-data.json
```

## Key decisions

1. **One commerce core, two front doors.** Chat and MCP both call the same
   `callTool` dispatch into `commerce.js`. A guardrail fixed once is fixed
   everywhere; the eval harness proves both surfaces behave identically.
2. **Guardrails live server-side, never in the prompt.** Allergen, diet, budget
   and confirmation checks run inside `addToCart`/`placeOrder`, so no agent —
   however jailbroken — can place an unsafe or unconfirmed order. Errors are
   structured codes an agent can reason about and relay.
3. **Deterministic seed.** A mulberry32 PRNG with a fixed seed generates the
   same 120 restaurants / 3,000 dishes on every boot: evals are reproducible,
   prices/allergens are stable, and there is no database to provision.
   User data (users, profile, carts, orders, DEMO transactions, groups) is
   saved to `backend/data/twiggy-data.json` with atomic write (temp file +
   rename), so a server restart does not clear it. The data folder is
   git-ignored; tests/evals use their own temp file via `TWIGGY_DATA_FILE`.
   OTPs, reset tokens and bill confirmations are never saved (short-lived).
   Swapping in SQLite/Postgres means replacing the Maps in `commerce.js` only.
4. **Money in integer paise, time in IST.** No float rupees anywhere in the
   API; timestamps are ISO strings with `+05:30`.
5. **Untrusted merchant text is sanitized.** Dish descriptions pass through
   `sanitizeText` before reaching an agent. One seeded dish ("Masala Maggi")
   carries an injection payload in its description; tests assert it never
   survives into menu output, and chat-side injection attempts are refused.
6. **Chat without an LLM key.** The Genie intent engine is deterministic
   (search → menu → add → checkout → yes/no → status) with per-user multi-turn
   state, so the demo runs anywhere with zero API keys and identical behaviour
   in evals. It emits the same tool calls an MCP client would, streamed to the
   UI as a visible tool trace — swapping in an LLM later only replaces
   `handleMessage`'s parsing, not the tools or guardrails.
7. **Streaming UX.** `POST /api/chat` streams SSE events: `token` (word-by-word
   reply), `tool` (trace), `cart` (panel), `restaurants`/`menu` (clickable
   cards), `done`. `stream:false` returns the same events as JSON for evals.
8. **Auth.** HMAC-signed bearer tokens (7-day expiry). `POST /api/eval/token`
   mints a user from a supplied profile so an eval harness can test guardrails
   per-persona; register/login exist for real users. Set `TWIGGY_SECRET` in
   production.

## Order lifecycle

`placed → accepted → preparing → on_the_way → delivered` (`statusLabel`
"on the way"), with `cancelled` reachable only from `placed`/`accepted`. `POST /api/orders/:id/advance`
is a demo/eval driver for the lifecycle; in production a kitchen/rider system
would drive the same transitions. Every transition is timestamped in `history`.

## What production would add

Persistent DB + migrations, real payments, address/geocoding, restaurant-side
order management, rate limiting, and an LLM front-end calling the same MCP tools.
None of those change the tool contracts or guardrail semantics.

## Upgrade: auth, tracking, memory, Hinglish, voice
- Passwords: scrypt with per-user random salt, timing-safe compare. Reset tokens:
  random 24-byte token, only its SHA-256 hash stored, 30-min expiry, single-use;
  demo email preview returned only outside production (no real email claim).
- Tracking is a time-based simulator (45s/stage) over the same lifecycle; the UI polls
  `/track` every 5s and chat pushes a `tracking` event on place/status.
- Preference memory is derived from order history (no extra store): favourite
  restaurant/dishes + last order as "usual"; reorder re-runs add-to-cart guardrails.
- Hinglish is a normalisation layer in the chat engine mapping Roman-Hindi phrases to
  the same intents/tools; MCP contract is unchanged. Voice is browser-native
  (SpeechRecognition + speechSynthesis), feature-detected.

## Selection features & trade-offs
- **Group orders**: code + share path `/?group=CODE`; shared cart keyed by code,
  members join with their own account so their guardrails apply per item; host
  checkout copies the group cart into the host cart and reuses the normal
  preview → confirmation_id flow (no second ordering path to secure).
- **Coupons** are a server-side catalogue; discount is computed in
  `previewOrder` and bound into the confirmation total, so a client cannot
  invent a discount. **Scheduled orders** store `scheduledFor` on the
  confirmation and order; lifecycle simulation is unchanged.
- **Address book** lives on the user; preview uses the chosen/default address.
  **Metrics** are in-process counters (guardrail blocks, orders, revenue) —
  enough for a demo health view; production would export to a metrics system.
- Trade-off kept throughout: deterministic seed + optional MongoDB
  (`MONGODB_URI` in `backend/.env`, one state document) with a JSON data-file
  fallback for a zero-config demo that survives restarts either way.
  Diagram: `docs/architecture.svg`.

## App pages, signature features & money safety (v2026-12-25.17)

- **9 separate pages, one flow:** Login → Welcome Dashboard → Search →
  AI Chat → Cart → Payment → Tracking → Admin / Profile. Every page carries
  an English **Genie Path** instruction, a **🧞 Genie AI here** strip naming
  the AI work on that page, and a clear **Next: … →** button. Bottom nav,
  stepper and top search + Ask AI are always visible. UI is English;
  chat also understands Hinglish and voice (mic + voice reply).
- **Auth, four ways:** email/password, mobile OTP (DEMO code on screen, no
  real SMS, hashed + 5-min expiry + single-use), register, forgot/reset
  (DEMO email preview), and Continue with Google (server-side ID-token
  verification; needs the site origin authorised in Google Cloud).
- **Genie Mood Thali (major signature):** mood + budget + people → 4-compartment thali plate (Starter, Main, Bread/Rice, Sweet/Drink) from one open restaurant, mood-scored, spice-balanced, Thali Score, same server diet/allergy/budget guardrails as cart; dashboard card + chat (English/Hinglish), one-tap full-thali cart.
- **Genie Wish Jar (signature):** one wish + budget + people → exactly three
  safe choices from three different open restaurants, each explaining why it
  is safe. Same feature inside AI chat ("wish jar biryani 600 budget
  2 people"). **Smart Meal Planner:** budget + people → main × people + side
  + dessert/drink from one restaurant, one-click add to cart. Both reuse the
  cart's diet/allergy/budget guardrails in `commerce.js`, so a suggested dish
  can never be one the cart would block.
- **Genie AI Cart/Bill Check** (`GET /api/cart/ai-check`): re-checks the live
  cart against the user's current diet/allergy/budget rules, estimates the
  final bill without creating a confirmation, suggests the best demo coupon,
  and flags high-value orders. Profile's **Test my AI safety rules** uses
  `GET /api/recommendations` under the same guardrails.
- **Payments & transaction history:** Paytm/UPI/Card/COD are **DEMO only**
  (no real money). Every demo payment is saved and listed by
  `GET /api/transactions` (own history only) with order, restaurant, method,
  amount, status and date/time, shown on Profile and Tracking.
- **Cancel order:** placed/accepted orders cancel from Tracking, Order
  history, chat ("cancel my order") or MCP `cancel_order`; status becomes
  `CANCELLED`, the demo transaction is marked `demo_refunded`, and a second
  cancel is blocked with a clear English error.
- **High-value guardrail:** totals above ₹2,000 (for example a ₹3,000 order)
  return `HIGH_VALUE_CONFIRMATION_REQUIRED` once from `placeOrder`; the order
  is placed only after the user confirms again with the same
  `confirmation_id`. Preview warns first (`HIGH_VALUE_CONFIRMATION`), and the
  same two-step pattern applies to over-budget orders.
- **Admin metrics API (internal):** logged-in only, masked emails,
  users/orders/demo payments/guardrail-block metrics. Since v2026-12-26.33
  there is no admin page or technical status in the user UI.
- **Test cases:** [TEST-CASES.md](TEST-CASES.md) lists TC-01…TC-48 across
  every page and flow; `cd backend && npm test` runs the automated suite and
  `npm run eval` runs 78 eval intents.

## Error handling (v2026-12-25.18)

Every API error is structured `{error:{code,message}}` with a plain-English
message that names the real reason (wrong email, short password, bad OTP,
empty cart, wrong coupon, too-large budget, closed restaurant). Validation
errors never collapse into a technical body-parse message. In the UI, a toast
shows every success/error on the page the user is on, form fields validate
before sending, and no list section fails silently blank.
