'use strict';
// Public Google OAuth client ID (not a secret). Env GOOGLE_CLIENT_ID overrides.
// Same Google Cloud client Vivek already created; the site origin
// (e.g. http://localhost:3000 and the deployed live URL) must be listed as an
// Authorised JavaScript origin in Google Cloud for the button to complete.
const DEFAULT_GOOGLE_CLIENT_ID = '591598565970-qfmrtvm319hhmf8qbcj7sc11ias8j45m.apps.googleusercontent.com';
function googleClientId(env = process.env) {
  return String(env.GOOGLE_CLIENT_ID || '').trim() || DEFAULT_GOOGLE_CLIENT_ID;
}
module.exports = { DEFAULT_GOOGLE_CLIENT_ID, googleClientId };
