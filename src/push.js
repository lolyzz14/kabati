// Phone notifications (Web Push), sent straight from the worker with WebCrypto.
// The VAPID key pair is made once and kept in the database, so there is nothing to set up by hand.
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };

export async function vapidKeys(env) {
  const row = await env.DB.prepare("SELECT value FROM config WHERE key = 'vapid'").first();
  if (row) return JSON.parse(row.value);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const keys = { pub, jwk };
  await env.DB.prepare("INSERT OR IGNORE INTO config (key, value) VALUES ('vapid', ?)").bind(JSON.stringify(keys)).run();
  return JSON.parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'vapid'").first()).value);
}

async function vapidAuth(endpoint, keys, subject) {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.pub}`;
}

async function hkdf(salt, ikm, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, len * 8));
}

// RFC 8291 (aes128gcm): encrypt the message for one phone.
async function encrypt(sub, text) {
  const uaPub = unb64u(sub.p256dh), auth = unb64u(sub.auth);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(enc.encode(text), new Uint8Array([2]));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

// Send one message to every phone this person turned alerts on for. Phones that are gone are forgotten.
export async function pushTo(env, userId, msg) {
  const subs = (await env.DB.prepare('SELECT * FROM push_subs WHERE user_id = ?').bind(userId).all()).results;
  if (!subs.length) return 0;
  const keys = await vapidKeys(env);
  let sent = 0;
  for (const s of subs) {
    try {
      const body = await encrypt(s, JSON.stringify(msg));
      const r = await fetch(s.endpoint, {
        method: 'POST',
        headers: { Authorization: await vapidAuth(s.endpoint, keys, 'mailto:19kabati88@gmail.com'), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal' },
        body,
      });
      if (r.status === 404 || r.status === 410) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(s.endpoint).run();
      else if (r.ok) sent++;
    } catch (e) { /* one bad phone shouldn't stop the rest */ }
  }
  return sent;
}

// Stage 7c: pushes from the timed jobs (7am, 7pm, Sunday) go through the kabati-alerts queue in groups of 15 people.
// Each group is sent by its own short run, so no run passes the Free plan's 50 outside calls (one per phone),
// however many people get alerts. Without the queue (it isn't set up), they are sent straight away as before.
export const GROUP = 15;
export async function pushLater(env, list) {
  if (!list.length) return 0;
  if (!env.ALERTS) { for (const [u, m] of list) await pushTo(env, u, m); return list.length; }
  const msgs = [];
  for (let i = 0; i < list.length; i += GROUP) msgs.push({ body: { p: list.slice(i, i + GROUP) } });
  for (let i = 0; i < msgs.length; i += 100) await env.ALERTS.sendBatch(msgs.slice(i, i + 100));
  return list.length;
}
// The queue's side: send one group.
export async function pushGroup(env, body) {
  for (const [u, m] of (body && body.p) || []) await pushTo(env, u, m);
}

// For tests: decrypt what encrypt() made, given the phone's private key.
export const _test = { encrypt, b64u, unb64u, hkdf, concat };
