# Walkthrough Q&A — Twiggy Genie (20 min)

## 30-second pitch
"Twiggy Genie lets a user order food by chatting — in English or Hinglish, by
voice or text — and lets any AI assistant order through the same MCP server.
Allergen, diet and budget rules are enforced by server code, and no order is
placed without a preview and a server-generated confirmation_id."

## Likely questions, short answers
1. **Why does confirmation_id live in code?** So the model can never invent or
   skip confirmation. preview_order issues an id bound to the cart hash +
   total, 10-min expiry, single-use. place_order accepts only that id;
   {confirm:true} alone is rejected. If the cart changes, the id is invalid.
2. **How are guardrails enforced?** In commerce.js, not the prompt:
   guardDish checks allergen + diet on add AND again at order time; budget
   warns in preview and blocks the first over-budget place_order; closed
   restaurants are rejected. Chat injection attempts are refused and merchant
   text is sanitized (a seeded dish carries a payload to prove it).
3. **Ask vs act?** The agent acts on clear intent (search/add), clarifies when
   ambiguous (which restaurant?), and always asks before placing an order or
   exceeding budget. Multi-turn edits: "make it two", "swap paneer for mushroom".
4. **MCP design?** Streamable HTTP POST /mcp, bearer auth per user, exactly 7
   tools with typed schemas, structuredContent + structured error codes so an
   agent can explain blocks (ALLERGEN_BLOCKED etc.).
5. **Money/time?** Integer paise everywhere, IST timestamps, GST 5%, delivery
   free ≥ ₹499, coupons applied server-side in the bill.
6. **Data?** Deterministic seed (mulberry32): same 120 restaurants / 3,000
   dishes every boot, so evals are reproducible. In-memory stores; swapping
   to SQLite/Postgres only replaces the Maps in commerce.js.
7. **Auth?** Email+password, scrypt+salt, HMAC bearer tokens. Forgot password:
   hashed single-use reset token, no account enumeration; demo email preview
   only outside production (no real email claimed).
8. **One eval failure & fix?** Early evals caught: confirm-flag bypass,
   budget warning code, closed-restaurant ordering, "make it two"/swap falling
   through to search, duplicate UI text. Each became a regression test.
9. **Where did AI tools help / where did you override?** AI helped scaffold
   code, tests and docs. Overrides: exact contract (flat eval token, tool
   names, confirmation-only ordering), guardrails in code not prompt, honest
   demo-email labelling, no invented features in README.
10. **Bonus features?** Group order shared link, scheduled orders, coupons,
    address book, order history/reorder, preference memory, live tracking,
    Hinglish, voice in/out, metrics endpoint, mood + health-goal suggestions.
11. **Mood + health goal kaise kaam karta hai?** User bolta hai "thaka hoon",
    "mood kharab hai", "weight kam karna hai", "gym ke baad khana" (English bhi:
    "tired", "sad"). Profile me healthGoal hai (none/weight-loss/high-protein/
    light, UI card se editable). Server dishes ko score karta hai (light/protein/
    comfort keywords) lekin pehle wahi guardrails lagata hai jo add_to_cart par
    hain — allergen, diet, budget, open restaurant — isliye blocked dish kabhi
    suggest nahi hoti. Explicit goal chat se profile me save hota hai, mood sirf
    us meal ke liye. Simple heuristic hai, medical advice nahi.
12. **What would production add?** Persistent DB, real payments/email,
    geocoding, restaurant-side app, rate limiting, LLM front-end on same tools.

## Demo script (5 min)
Login demo@twiggy.in → Mood card se "😴 Thaka hoon" (suggestions + wajah) → "biryani chahiye" → menu → add → apply GENIE10 →
checkout (show bill + discount) → "haan" → live tracking → order history →
group order link → MCP tools/list in terminal → allergen block demo.
