const ORIGIN = 'https://auth.pibot.space';
const CALLBACK = ORIGIN + '/google/callback';
const SCOPE_PREFIX = 'https://www.googleapis.com/auth/';
const PRODUCTS = {
  calendar: ['calendar.calendarlist.readonly', 'calendar.events', 'calendar.events.freebusy'],
  tasks: ['tasks'],
  docs: ['documents'],
  sheets: ['spreadsheets'],
  slides: ['presentations'],
  contacts: ['contacts.readonly', 'userinfo.profile'],
  drive: ['drive.file'],
  gmail: ['gmail.readonly', 'gmail.compose', 'gmail.modify'],
};
const HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};
const encoder = new TextEncoder();

function scopesFor(product) {
  return [...PRODUCTS[product].map(name => SCOPE_PREFIX + name), 'openid', 'email'];
}

function hasRequiredScopes(product, scope) {
  if (typeof scope !== 'string') return false;
  const granted = new Set(scope.split(/\s+/));
  // Google can spell the same identity grant as an OIDC name or a full URL.
  if (granted.has(SCOPE_PREFIX + 'userinfo.email')) granted.add('email');
  if (granted.has('profile')) granted.add(SCOPE_PREFIX + 'userinfo.profile');
  return scopesFor(product).every(name => granted.has(name));
}

function failure(error, status = 400) {
  return Response.json({ error }, { status, headers: HEADERS });
}

function configured(env) {
  return env.GMAIL_OAUTH_CLIENT_ID && env.GMAIL_OAUTH_CLIENT_SECRET;
}

function validRedirect(uri) {
  const match = typeof uri === 'string' && /^http:\/\/127\.0\.0\.1:([1-9]\d{3,4})\/oauth\/callback$/.exec(uri);
  return !!match && Number(match[1]) >= 1024 && Number(match[1]) <= 65535;
}

function validParam(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43,128}$/.test(value);
}

function validToken(value) {
  return typeof value === 'string' && /^[\x21-\x7e]{1,4096}$/.test(value);
}

async function readJson(message, limit) {
  // Count bytes as they arrive, including when there is no Content-Length.
  if (!message.body || Number(message.headers.get('content-length')) > limit) throw new Error('invalid_body');
  const reader = message.body.getReader();
  const bytes = new Uint8Array(limit);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > limit) {
        await reader.cancel();
        throw new Error('invalid_body');
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('invalid_body');
  return data;
}

async function input(request) {
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return null;
  return readJson(request, 16384).catch(() => null);
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function sha256(text) {
  return crypto.subtle.digest('SHA-256', encoder.encode(text));
}

function sessions(env, state) {
  // A colon cannot occur in a legacy Gmail state. The existing object already
  // provides five-minute expiry and atomic take for both session shapes.
  const id = env.GMAIL_AUTH.idFromName('google:' + state);
  return env.GMAIL_AUTH.get(id);
}

async function start(request, env) {
  if (!configured(env) || !env.GMAIL_AUTH) return failure('google_oauth_not_configured', 503);
  const data = await input(request);
  if (!data) return failure('invalid_request');
  const { product, redirect_uri: redirectUri, state, code_challenge: challenge, code_verifier: verifier } = data;
  if (!validRedirect(redirectUri) || ![state, challenge, verifier].every(validParam)) {
    return failure('invalid_request');
  }
  if (typeof product !== 'string' || !Object.hasOwn(PRODUCTS, product)) return failure('unknown_product');
  if (base64url(await sha256(verifier)) !== challenge) return failure('invalid_pkce');

  try {
    await sessions(env, state).put(state, { redirectUri, challenge, verifier, product });
  } catch (error) {
    if (error?.message === 'gmail_state_exists') return failure('state_exists', 409);
    throw error;
  }
  const clientId = env.GMAIL_OAUTH_CLIENT_ID;
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: clientId, redirect_uri: CALLBACK, response_type: 'code',
    access_type: 'offline', prompt: 'consent select_account', state,
    code_challenge: challenge, code_challenge_method: 'S256',
    scope: scopesFor(product).join(' '),
  });
  return Response.json({ authorizationUrl: url.href, clientId }, { headers: HEADERS });
}

function googleFetch(url, options) {
  // Never forward credentials to a redirect target. Workers supports manual mode.
  return fetch(url, { ...options, redirect: 'manual', signal: AbortSignal.timeout(15000) });
}

async function requestToken(env, fields) {
  const response = await googleFetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GMAIL_OAUTH_CLIENT_ID,
      client_secret: env.GMAIL_OAUTH_CLIENT_SECRET,
      ...fields,
    }),
  });
  const token = await readJson(response, 65536);
  if (!response.ok || token.error) {
    // Only a definite OAuth rejection should make the app discard its refresh token.
    if ([400, 401].includes(response.status) && token.error === 'invalid_grant') return null;
    throw new Error('token_request_failed');
  }
  if (!validToken(token.access_token) || !Number.isSafeInteger(token.expires_in) || token.expires_in <= 0) {
    throw new Error('invalid_token_response');
  }
  return token;
}

async function refresh(request, env) {
  const data = await input(request);
  if (!configured(env) || !validToken(data?.refresh_token) || data.client_id !== env.GMAIL_OAUTH_CLIENT_ID) {
    return failure('google_unavailable', 502);
  }
  const token = await requestToken(env, { grant_type: 'refresh_token', refresh_token: data.refresh_token });
  if (!token) return failure('invalid_grant', 401);
  const { access_token, expires_in, scope } = token;
  if (typeof scope !== 'string' || !scope.trim()) return failure('google_unavailable', 502);
  return Response.json({ access_token, expires_in, scope }, { headers: HEADERS });
}

async function verifiedEmail(access) {
  const response = await googleFetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + access },
  });
  if (!response.ok) throw new Error('userinfo_failed');
  const { email, email_verified } = await readJson(response, 65536);
  if (email_verified !== true || typeof email !== 'string' || email.length > 320 || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    throw new Error('invalid_profile');
  }
  return email;
}

async function encryptTicket(verifier, payload) {
  const keyBytes = await sha256(`Pi Bot Google ticket v1\0${verifier}`);
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = encoder.encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return `v1.${base64url(iv)}.${base64url(ciphertext)}`;
}

async function exchange(params, session, env) {
  if (params.has('error')) {
    return { error: params.get('error') === 'access_denied' ? 'access_denied' : 'exchange_failed' };
  }
  const code = params.get('code');
  if (!configured(env) || !code || code.length > 4096) return { error: 'exchange_failed' };
  const token = await requestToken(env, {
    grant_type: 'authorization_code', code, redirect_uri: CALLBACK, code_verifier: session.verifier,
  });
  if (!token) return { error: 'exchange_failed' };
  const { refresh_token: refresh, access_token: access, expires_in, scope } = token;
  if (!hasRequiredScopes(session.product, scope)) return { error: 'scope_missing' };
  if (!validToken(refresh)) return { error: 'no_refresh_token' };
  const email = await verifiedEmail(access);
  return { code: await encryptTicket(session.verifier, { refresh, access, expires_in, scope, email }) };
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function returnForm(redirectUri, state, result) {
  const nonce = base64url(crypto.getRandomValues(new Uint8Array(16)));
  const field = result.error ? 'error' : 'code';
  const html = `<!doctype html>
<meta charset="utf-8">
<title>Pi Bot · Google</title>
<p lang="zh-CN">正在返回 Pi Bot。如未自动跳转，请点击下方按钮。</p>
<p lang="en">Returning to Pi Bot. If nothing happens, use the button below.</p>
<form method="post" action="${escapeHtml(redirectUri)}">
  <input type="hidden" name="state" value="${escapeHtml(state)}">
  <input type="hidden" name="${field}" value="${escapeHtml(result[field])}">
  <button type="submit">返回 Pi Bot / Return to Pi Bot</button>
</form>
<script nonce="${nonce}">document.forms[0].submit()</script>`;
  const policy = [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'",
    `script-src 'nonce-${nonce}'`, `form-action ${new URL(redirectUri).origin}`,
  ].join('; ');
  return new Response(html, { headers: {
    ...HEADERS, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': policy,
  } });
}

async function callback(params, env) {
  const state = params.get('state');
  if (!validParam(state)) return failure('invalid_request');
  // Consume before any Google I/O, including on cancellation. Only a stored
  // session can tell us where it is safe to send the browser.
  const session = await sessions(env, state).take(state);
  if (!session || !validRedirect(session.redirectUri)) {
    return new Response('授权已失效，请返回 Pi Bot 重试。 / Authorization expired. Return to Pi Bot and try again.',
      { status: 400, headers: HEADERS });
  }
  const result = await exchange(params, session, env).catch(() => ({ error: 'exchange_failed' }));
  return returnForm(session.redirectUri, state, result);
}

export async function googleAuth(request, env) {
  const url = new URL(request.url);
  if (url.origin !== ORIGIN) return failure('not_found', 404);
  try {
    switch (url.pathname) {
      case '/google/start':
        return request.method === 'POST' ? await start(request, env) : failure('invalid_request', 405);
      case '/google/callback':
        return request.method === 'GET' ? await callback(url.searchParams, env) : failure('invalid_request', 405);
      case '/google/refresh':
        return request.method === 'POST' ? await refresh(request, env) : failure('invalid_request', 405);
      default:
        return failure('not_found', 404);
    }
  } catch {
    // Upstream exceptions can contain OAuth credentials or provider diagnostics.
    return failure('google_unavailable', 502);
  }
}
