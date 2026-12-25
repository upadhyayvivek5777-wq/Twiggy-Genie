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
                                  └─ in-memory stores: users, carts, orders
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
   In-memory stores keep the demo zero-config; swapping in SQLite/Postgres
   means replacing the Maps in `commerce.js` only.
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
- Trade-off kept throughout: in-memory stores + deterministic seed for a
  zero-config, reproducible demo; the commerce core is the only file a real
  DB/payment/email integration would touch. Diagram: `docs/architecture.svg`.
