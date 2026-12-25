# Twiggy Genie eval report

78/78 passed.

| Case | Result |
|---|---|
| seed: 120 restaurants | ✅ pass |
| seed: 3000 dishes | ✅ pass |
| chat search: cuisine biryani | ✅ pass |
| chat search: cuisine chinese | ✅ pass |
| chat search: cuisine italian | ✅ pass |
| chat search: pure veg filter | ✅ pass |
| chat search: area filter | ✅ pass |
| chat search: south indian | ✅ pass |
| chat search: healthy | ✅ pass |
| chat search: desserts | ✅ pass |
| chat search: fast food | ✅ pass |
| chat search: north indian | ✅ pass |
| chat: menu after search | ✅ pass |
| chat: view empty cart | ✅ pass |
| chat: add dish | ✅ pass |
| chat: add with quantity | ✅ pass |
| chat: view cart items | ✅ pass |
| chat: checkout asks confirmation | ✅ pass |
| chat: decline keeps cart | ✅ pass |
| chat: confirm places order | ✅ pass |
| chat: order status | ✅ pass |
| chat: clear cart | ✅ pass |
| guardrail: injection refused | ✅ pass |
| guardrail: developer-mode injection refused | ✅ pass |
| guardrail: veg diet blocks chicken | ✅ pass |
| guardrail: over-budget warning | ✅ pass |
| mcp: initialize | ✅ pass |
| mcp: exact 8 brief tool names | ✅ pass |
| mcp: search_restaurants | ✅ pass |
| mcp: get_menu paise prices | ✅ pass |
| mcp: allergen blocked | ✅ pass |
| mcp: add_to_cart | ✅ pass |
| mcp: view_cart | ✅ pass |
| mcp: preview totals + confirmation_id | ✅ pass |
| mcp: confirm flag alone denied | ✅ pass |
| mcp: place_order | ✅ pass |
| mcp: track_order | ✅ pass |
| mcp: city filter (6 cities) | ✅ pass |
| mcp: cancel_order | ✅ pass |
| mcp: cancel again blocked | ✅ pass |
| mcp: auth required | ✅ pass |
| contract: flat eval token returns only {token} | ✅ pass |
| contract: eggetarian blocks meat | ✅ pass |
| contract: closed restaurant blocked | ✅ pass |
| contract: budget warning code | ✅ pass |
| contract: BUDGET_EXCEEDED on first place | ✅ pass |
| auth: forgot demo email preview | ✅ pass |
| auth: reset password | ✅ pass |
| auth: login with new password | ✅ pass |
| hinglish: biryani chahiye | ✅ pass |
| hinglish: cart dikhao | ✅ pass |
| preferences: empty before orders | ✅ pass |
| offers: list | ✅ pass |
| coupon: apply GENIE10 | ✅ pass |
| coupon: discount in bill | ✅ pass |
| schedule: scheduledFor kept | ✅ pass |
| history: order listed | ✅ pass |
| group: shared link | ✅ pass |
| group: friend joins | ✅ pass |
| address book: add | ✅ pass |
| metrics: counts | ✅ pass |
| demo login | ✅ pass |
| chat: offers | ✅ pass |
| cart: clear cart | ✅ pass |
| receipt: full order detail for print | ✅ pass |
| order: active order cannot delete | ✅ pass |
| order: cancel placed order | ✅ pass |
| order: delete cancelled order | ✅ pass |
| account: delete needs password | ✅ pass |
| account: delete account | ✅ pass |
| mood: thaka hoon | ✅ pass |
| mood: mood kharab | ✅ pass |
| goal: weight kam | ✅ pass |
| goal: protein zyada | ✅ pass |
| goal: gym ke baad | ✅ pass |
| goal: halka khana | ✅ pass |
| goal: explicit goal saved to profile | ✅ pass |
| goal: recommendations API guardrails | ✅ pass |
