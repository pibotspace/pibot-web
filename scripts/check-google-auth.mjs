// Run with node scripts/check-google-auth.mjs (Node 22.15+). No server or real credentials.
import assert from 'node:assert/strict';
import { createDecipheriv, createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

// Import the real router and Durable Object. Only the Workers base class and
// storage adapter are fake, so the SQL, expiry and one-shot behavior run here.
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name !== 'cloudflare:workers') return next(name, context);
    const stub = 'export class DurableObject { constructor(ctx) { this.ctx = ctx } }';
    return { url: 'data:text/javascript,' + encodeURIComponent(stub), shortCircuit: true };
  },
});
const { default: worker, GmailAuth } = await import('../worker/index.js');
hooks.deregister();

const objects = new Map();
const storage = {
  idFromName: name => name,
  get(name) {
    if (!objects.has(name)) {
      const db = new DatabaseSync(':memory:');
      const fake = {
        sql: { exec(query, ...args) {
          const rows = db.prepare(query).all(...args);
          return { toArray: () => rows };
        } },
        async setAlarm(time) { this.alarm = time; },
      };
      objects.set(name, new GmailAuth({ storage: fake }, {}));
    }
    return objects.get(name);
  },
};

const origin = 'https://auth.pibot.space';
const callback = origin + '/google/callback';
const redirect = 'http://127.0.0.1:42123/oauth/callback';
const state = 'opaque_state_'.padEnd(43, 's');
const verifier = 'private_verifier_'.padEnd(128, 'v');
const challenge = createHash('sha256').update(verifier).digest('base64url');
const client = 'test-client.apps.googleusercontent.com';
const secret = 'private-client-secret';
const code = 'private-authorization-code';
const access = 'private-access-token-12345';
const refresh = 'private-refresh-token-12345';
const email = 'private-user@example.test';
const diagnostic = 'private-google-error-description';
const env = { GMAIL_AUTH: storage, GMAIL_OAUTH_CLIENT_ID: client, GMAIL_OAUTH_CLIENT_SECRET: secret };
const input = { state, redirect_uri: redirect, code_verifier: verifier, code_challenge: challenge, product: 'tasks' };
const refreshInput = { refresh_token: refresh, client_id: client };
const prefix = 'https://www.googleapis.com/auth/';
const products = {
  calendar: ['calendar.calendarlist.readonly', 'calendar.events', 'calendar.events.freebusy'],
  tasks: ['tasks'], docs: ['documents'], sheets: ['spreadsheets'], slides: ['presentations'],
  contacts: ['contacts.readonly', 'userinfo.profile'], drive: ['drive.file'],
  gmail: ['gmail.readonly', 'gmail.compose', 'gmail.modify'],
};
const taskScope = 'openid email ' + prefix + 'tasks';
const tokens = { access_token: access, refresh_token: refresh, expires_in: 3600, scope: taskScope };
const profile = { email, email_verified: true };

let now = Date.now();
Date.now = () => now;
const calls = [];
const replies = [];
globalThis.fetch = async (url, options) => {
  calls.push({ url, ...options });
  const reply = replies.shift();
  if (reply instanceof Error) throw reply;
  if (!reply) throw new Error('unexpected_fetch');
  return reply instanceof Response ? reply : Response.json(reply);
};

function checkCalls(...expected) {
  assert.equal(replies.length, 0);
  assert.equal(calls.length, expected.length);
  for (const kind of expected) {
    const call = calls.shift();
    assert.equal(call.redirect, 'manual');
    assert.ok(call.signal instanceof AbortSignal);
    if (kind === 'userinfo') {
      assert.equal(call.url, 'https://openidconnect.googleapis.com/v1/userinfo');
      assert.equal(new Headers(call.headers).get('authorization'), 'Bearer ' + access);
    } else {
      assert.equal(call.url, 'https://oauth2.googleapis.com/token');
      assert.equal(call.method, 'POST');
      const fields = kind === 'refresh_token' ? { refresh_token: refresh }
        : { code, code_verifier: verifier, redirect_uri: callback };
      assert.deepEqual(Object.fromEntries(call.body), {
        client_id: client, client_secret: secret, grant_type: kind, ...fields,
      });
    }
  }
}

async function send(path, body, status, config = env, host = origin) {
  const init = body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  };
  const response = await worker.fetch(new Request(host + path, init), config);
  assert.equal(response.status, status);
  const headers = response.headers;
  assert.equal(headers.get('cache-control'), 'no-store');
  assert.equal(headers.get('referrer-policy'), 'no-referrer');
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  const text = await response.text();
  // Only the refresh success schema deliberately exposes the new access token.
  const visible = path === '/google/refresh' && status === 200
    ? text.replace('"access_token":"' + access + '"', '') : text;
  const answer = visible + JSON.stringify([...headers]);
  for (const value of [secret, verifier, code, refresh, access, email, diagnostic]) {
    assert.ok(!answer.includes(value), 'Sensitive value in Worker response');
  }
  return { text, headers };
}

async function post(route, body, status, config, host) {
  const { text } = await send('/google/' + route, body, status, config, host);
  return JSON.parse(text);
}

async function start(product = 'tasks') {
  const answer = await post('start', { ...input, product, scope: 'ignored' }, 200);
  assert.deepEqual(Object.keys(answer).sort(), ['authorizationUrl', 'clientId']);
  assert.equal(answer.clientId, client);
  const url = new URL(answer.authorizationUrl);
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  const scope = [...products[product].map(name => prefix + name), 'openid', 'email'].join(' ');
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: client, redirect_uri: callback, response_type: 'code', state,
    access_type: 'offline', prompt: 'consent select_account',
    code_challenge: challenge, code_challenge_method: 'S256', scope,
  });
  const object = objects.get('google:' + state);
  assert.equal(object.ctx.storage.alarm, now + 300000);
  const rows = object.sql.exec('SELECT value FROM states').toArray();
  assert.deepEqual(rows.map(row => JSON.parse(row.value)), [{ redirectUri: redirect, challenge, verifier, product }]);
  return scope;
}

const callbackPath = params => '/google/callback?' + new URLSearchParams({ state, ...params });

async function form(params, expectedError) {
  const { text, headers } = await send(callbackPath(params), undefined, 200);
  assert.match(headers.get('content-type'), /^text\/html/);
  assert.ok(text.includes(`<form method="post" action="${redirect}">`));
  assert.match(text, /<button type="submit">.*返回.*Return.*<\/button>/);
  const nonce = text.match(/<script nonce="([\w-]+)">document\.forms\[0\]\.submit\(\)<\/script>/)?.[1];
  assert.ok(nonce);
  assert.deepEqual(headers.get('content-security-policy').split('; '), [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'",
    `script-src 'nonce-${nonce}'`, 'form-action http://127.0.0.1:42123',
  ]);
  const fields = [...text.matchAll(/<input type="hidden" name="(\w+)" value="([^"]+)">/g)];
  assert.deepEqual(fields.map(match => match[1]), ['state', expectedError ? 'error' : 'code']);
  assert.equal(fields[0][2], state);
  if (expectedError) assert.equal(fields[1][2], expectedError);
  assert.equal(objects.get('google:' + state).sql.exec('SELECT id FROM states').toArray().length, 0);
  return fields[1][2];
}

// Decode independently with Node's AES-GCM API, including the trailing 16-byte tag.
function decrypt(ticket) {
  assert.match(ticket, /^v1\.[\w-]{16}\.[\w-]+$/);
  const [, iv, data] = ticket.split('.');
  const key = createHash('sha256').update('Pi Bot Google ticket v1\0').update(verifier).digest();
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  const bytes = Buffer.from(data, 'base64url');
  decipher.setAuthTag(bytes.subarray(-16));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(0, -16)), decipher.final()]));
}

for (const product of Object.keys(products)) {
  const requested = await start(product);
  const scope = requested.replace(' email', ' ' + prefix + 'userinfo.email').split(' ').reverse().join(' ');
  replies.push({ ...tokens, scope }, profile);
  assert.deepEqual(decrypt(await form({ code })), { refresh, access, expires_in: 3600, scope, email });
  checkCalls('authorization_code', 'userinfo');
  await send(callbackPath({ code }), undefined, 400);
  checkCalls();
}

for (const [patch, error] of [
  [{ code_challenge: 'x'.repeat(43) }, 'invalid_pkce'],
  [{ product: '__proto__' }, 'unknown_product'],
  [{ product: ['tasks'] }, 'unknown_product'],
  [{ state: 'a'.repeat(42) }, 'invalid_request'],
  [{ code_verifier: 'a'.repeat(129) }, 'invalid_request'],
  [{ code_challenge: [challenge] }, 'invalid_request'],
  ...['1023', '65536', '42123/oauth/callback?x=', '42123@localhost:4000'].map(port =>
    [{ redirect_uri: `http://127.0.0.1:${port}/oauth/callback` }, 'invalid_request']),
]) {
  assert.deepEqual(await post('start', { ...input, ...patch }, 400), { error });
}
assert.deepEqual(await post('start', input, 503, { ...env, GMAIL_OAUTH_CLIENT_SECRET: '' }),
  { error: 'google_oauth_not_configured' });
for (const body of ['{', { ...input, padding: 'x'.repeat(16384) }]) {
  assert.deepEqual(await post('start', body, 400), { error: 'invalid_request' });
}
await start();
assert.deepEqual(await post('start', input, 409), { error: 'state_exists' });
for (const host of ['https://pibot.space', origin + '.example.test', origin + ':8443']) {
  await post('start', input, 404, env, host);
  await post('refresh', refreshInput, 404, env, host);
  await send(callbackPath({ code }), undefined, 404, env, host);
}
await form({ error: 'access_denied', error_description: diagnostic }, 'access_denied');
await send(callbackPath({ code }), undefined, 400);
await start();
now += 299999;
await form({ error: 'access_denied' }, 'access_denied');
await start();
now += 300000;
await send(callbackPath({ code }), undefined, 400);
checkCalls();

// Identical state strings in the two protocols must never consume each other.
const gmail = await send('/gmail/start', { ...input, scope: prefix + 'gmail.readonly' }, 200);
assert.equal(new URL(JSON.parse(gmail.text).authorizationUrl).searchParams.get('redirect_uri'), origin + '/gmail/callback');
await start();
await form({}, 'exchange_failed');
await start();
now += 300000;
await objects.get('google:' + state).alarm();
assert.equal(objects.get('google:' + state).sql.exec('SELECT id FROM states').toArray().length, 0);
// Legacy Gmail still includes the deadline millisecond.
assert.equal((await objects.get(state).take(state)).scope, prefix + 'gmail.readonly');
checkCalls();

await start('calendar');
replies.push({ ...tokens, scope: 'openid email ' + prefix + 'calendar.events ' + prefix + 'calendar.calendarlist.readonly' });
await form({ code, scope: prefix + 'calendar.events.freebusy' }, 'scope_missing');
checkCalls('authorization_code');
for (const [reply, error] of [
  [{ ...tokens, refresh_token: undefined }, 'no_refresh_token'],
  [{ ...tokens, scope: undefined }, 'scope_missing'],
  [Response.json({ error: diagnostic }, { status: 400 }), 'exchange_failed'],
  [new Error(diagnostic), 'exchange_failed'],
  [new Response(diagnostic, { status: 302, headers: { Location: 'https://example.test/' } }), 'exchange_failed'],
]) {
  await start();
  replies.push(reply);
  await form({ code }, error);
  checkCalls('authorization_code');
}
await start();
replies.push(tokens, { ...profile, email_verified: false });
await form({ code }, 'exchange_failed');
checkCalls('authorization_code', 'userinfo');

replies.push(tokens);
assert.deepEqual(await post('refresh', refreshInput, 200), { access_token: access, expires_in: 3600, scope: taskScope });
checkCalls('refresh_token');
const rejected = status => Response.json({ error: 'invalid_grant', error_description: diagnostic }, { status });
replies.push(rejected(400));
assert.deepEqual(await post('refresh', refreshInput, 401), { error: 'invalid_grant' });
checkCalls('refresh_token');
for (const reply of [
  rejected(503), Response.json({ error: 'invalid_client', error_description: diagnostic }, { status: 400 }),
  new Response(diagnostic, { status: 429 }), new Response(diagnostic), new Error(diagnostic),
  { ...tokens, expires_in: null }, { ...tokens, scope: { diagnostic } }, { ...tokens, padding: 'x'.repeat(65536) },
]) {
  replies.push(reply);
  assert.deepEqual(await post('refresh', refreshInput, 502), { error: 'google_unavailable' });
  checkCalls('refresh_token');
}
for (const data of [{ ...refreshInput, client_id: 'foreign' }, { ...refreshInput, padding: 'x'.repeat(16384) }]) {
  assert.deepEqual(await post('refresh', data, 502), { error: 'google_unavailable' });
}
checkCalls();
console.log('Google auth offline checks passed for all 8 products, callbacks, session isolation and refresh.');
