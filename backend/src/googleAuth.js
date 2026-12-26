'use strict';
// Verify a Google Identity Services ID token with Google's tokeninfo endpoint,
// then check audience / issuer / expiry / verified email. fetchImpl is
// injectable so tests mock Google instead of calling the real service.
async function verifyGoogleIdToken(idToken, clientId, fetchImpl = fetch) {
  if (!idToken || typeof idToken !== 'string') throw new Error('google token missing');
  if (!clientId) throw new Error('google login not configured');
  let r;
  try {
    const opts = {};
    if (fetchImpl === fetch && typeof AbortSignal !== 'undefined' && AbortSignal.timeout)
      opts.signal = AbortSignal.timeout(8000);
    r = await fetchImpl(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`, opts);
  } catch { throw new Error('google verify service unreachable'); }
  if (!r || !r.ok) throw new Error('google rejected token');
  let p;
  try { p = await r.json(); } catch { throw new Error('google rejected token'); }
  const issuers = ['accounts.google.com', 'https://accounts.google.com'];
  if (p.aud !== clientId) throw new Error('google token audience mismatch');
  if (!issuers.includes(p.iss)) throw new Error('google token issuer mismatch');
  if (!p.exp || Number(p.exp) * 1000 < Date.now()) throw new Error('google token expired');
  if (!p.sub || !p.email) throw new Error('google token missing profile');
  if (!(p.email_verified === true || String(p.email_verified) === 'true'))
    throw new Error('google email not verified');
  return { sub: String(p.sub), email: String(p.email).trim().toLowerCase(), name: p.name || null, picture: p.picture || null };
}
module.exports = { verifyGoogleIdToken };
