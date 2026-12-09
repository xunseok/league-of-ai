import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createGoogleAuth } from '../google-auth.mjs';
import { createLeague } from '../server.mjs';

function fakeGoogle() {
  return {
    async start(state) {
      return { url: 'https://accounts.google.com/?state=' + state, nonce: 'test-nonce', verifier: 'test-verifier' };
    },
    async finish(query, flow) {
      const params = new URLSearchParams(query);
      assert.equal(params.get('state'), flow.state);
      assert.equal(flow.nonce, 'test-nonce');
      assert.equal(flow.verifier, 'test-verifier');
      return params.get('code');
    },
  };
}

async function listen(params) {
  const server = createLeague(params).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function browser(base) {
  const jar = new Map();
  async function call(path, data, extraHeaders = {}) {
    const headers = {
      Cookie: [...jar].map(([name, value]) => name + '=' + value).join('; '),
      ...(data === undefined ? {} : { 'Content-Type': 'application/json', Origin: base }),
      ...extraHeaders,
    };
    const res = await fetch(base + path, {
      headers, method: data === undefined ? 'GET' : 'POST', body: JSON.stringify(data), redirect: 'manual',
    });
    for (const item of res.headers.getSetCookie()) {
      const [pair] = item.split(';');
      const [name, value] = pair.split('=');
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    return res;
  }
  const auth = async (mode, subject) => {
    const start = await call('/api/google/start', { mode });
    assert.equal(start.status, 200);
    const state = new URL((await start.json()).url).searchParams.get('state');
    const next = await call('/auth/google/callback?' + new URLSearchParams({ state, code: subject }));
    assert.equal(next.status, 303);
    return next.headers.get('location');
  };
  return { call, auth, session: () => jar.get('league_session') };
}

test('Google-required registration binds one profile per verified identity, including parallel setups', async (t) => {
  const app = await listen({ googleAuth: fakeGoogle() });
  t.after(app.close);
  const first = browser(app.url);
  const other = browser(app.url);
  const guest = browser(app.url);
  const direct = await guest.call('/api/register', { nickname: 'Bypass' });
  assert.equal(direct.status, 403);
  assert.deepEqual(await direct.json(), { error: 'googleRequired' });
  assert.equal((await guest.call('/api/google/start', { mode: 'link' })).status, 401);
  assert.equal((await guest.call('/api/google/start', { mode: 'signIn' }, { Origin: 'https://other.example' })).status, 403);
  assert.equal(await first.auth('signIn', 'same-sub'), '/?google=googleChooseNickname');
  assert.equal(await other.auth('signIn', 'same-sub'), '/?google=googleChooseNickname');
  assert.equal((await first.call('/api/tokens').then((r) => r.json())).auth.canRegister, true);
  assert.equal((await first.call('/api/register', { nickname: 'Sky' })).status, 201);
  assert.equal((await other.call('/api/register', { nickname: 'Different' })).status, 200);
  assert.equal((await other.call('/api/tokens').then((r) => r.json())).player.nickname, 'Sky');
  assert.equal((await other.call('/api/tokens').then((r) => r.json())).auth.linked, true);
  const cookie = other.session();
  assert.match(cookie, /^g_[a-f0-9]{64}$/);
  assert.equal(await guest.auth('signIn', 'same-sub'), '/?google=googleSignedIn');
  assert.equal((await guest.call('/api/state').then((r) => r.json())).player.nickname, 'Sky');
  assert.equal((await other.call('/api/logout', {})).status, 200);
  const replay = await fetch(app.url + '/api/state', { headers: { Cookie: 'league_session=' + cookie } }).then((r) => r.json());
  assert.equal(replay.player, null);
  assert.equal((await guest.call('/api/account/delete', {})).status, 200);
  assert.equal((await first.call('/api/state').then((r) => r.json())).player, null);
  assert.equal(await guest.auth('signIn', 'same-sub'), '/?google=googleChooseNickname');
});

test('OAuth state is browser-bound, short-lived and one-time', async (t) => {
  let now = new Date('2026-12-08T00:00:00Z');
  const app = await listen({ googleAuth: fakeGoogle(), clock: () => now });
  t.after(app.close);
  const owner = browser(app.url);
  const attacker = browser(app.url);
  const start = await owner.call('/api/google/start', { mode: 'signIn' });
  const oauthCookie = start.headers.getSetCookie().find((s) => s.startsWith('league_google_flow='));
  assert.match(oauthCookie, /; HttpOnly; SameSite=Lax; Max-Age=600/);
  const state = new URL((await start.json()).url).searchParams.get('state');
  const callback = '/auth/google/callback?' + new URLSearchParams({ state, code: 'legitimate-sub' });
  assert.equal((await attacker.call(callback)).headers.get('location'), '/?google=googleFailed');
  assert.equal((await owner.call(callback + '&state=duplicate')).headers.get('location'), '/?google=googleFailed');
  assert.equal((await owner.call(callback)).headers.get('location'), '/?google=googleChooseNickname');
  assert.equal((await owner.call(callback)).headers.get('location'), '/?google=googleFailed');
  now = new Date('2026-12-08T00:11:00Z');
  assert.equal((await owner.call('/api/register', { nickname: 'Expired' })).status, 403);
});

test('preview mode can test Google login without locking out nickname-only registration', async (t) => {
  const app = await listen({ googleAuth: fakeGoogle(), googleSignupRequired: false });
  t.after(app.close);
  const legacy = browser(app.url);
  const verified = browser(app.url);
  const { auth } = await legacy.call('/api/tokens').then((r) => r.json());
  assert.equal(auth.google, true);
  assert.equal(auth.legacyRegistration, true);
  const registration = await legacy.call('/api/register', { nickname: 'Legacy preview' });
  assert.equal(registration.status, 201);
  assert.match((await registration.json()).recoveryKey, /^[a-f0-9]{64}$/);
  assert.equal(await verified.auth('signIn', 'preview-subject'), '/?google=googleChooseNickname');
  const oauthRegistration = await verified.call('/api/register', { nickname: 'Verified preview' });
  assert.equal(oauthRegistration.status, 201);
  assert.deepEqual(await oauthRegistration.json(), {});
  assert.equal((await verified.call('/api/tokens').then((r) => r.json())).auth.linked, true);
});

test('legacy profiles keep recovery access, devices and leagues; Google linking needs confirmation and cannot merge', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'league-google-test-'));
  let upgraded;
  t.after(async () => {
    await upgraded?.close();
    await rm(dir, { recursive: true });
  });
  const filename = join(dir, 'league.sqlite');
  const old = await listen({ filename });
  const prior = browser(old.url);
  const { recoveryKey } = await prior.call('/api/register', { nickname: 'Original' }).then((r) => r.json());
  const secondary = browser(old.url);
  const { recoveryKey: secondKey } = await secondary.call('/api/register', { nickname: 'Other' }).then((r) => r.json());
  const { code } = await prior.call('/api/rooms/create', { name: 'Friends' }).then((r) => r.json());
  await prior.call('/api/tokens/devices/create', { name: 'My Mac' });
  await old.close();
  upgraded = await listen({ filename, googleAuth: fakeGoogle() });
  const owner = browser(upgraded.url);
  await owner.call('/api/login', { key: recoveryKey });
  assert.equal(await owner.auth('link', 'linked-sub'), '/?google=googleConfirm');
  const prepared = await owner.call('/api/tokens').then((r) => r.json());
  assert.equal(prepared.auth.linked, false);
  assert.equal(prepared.auth.canLink, true);
  assert.equal((await owner.call('/api/google/link', {})).status, 200);
  assert.equal((await owner.call('/api/google/link', {})).status, 403);
  const googleLogin = browser(upgraded.url);
  assert.equal(await googleLogin.auth('signIn', 'linked-sub'), '/?google=googleSignedIn');
  const profile = await googleLogin.call('/api/tokens').then((r) => r.json());
  assert.equal(profile.player.nickname, 'Original');
  assert.equal(profile.devices[0].name, 'My Mac');
  assert.equal(profile.rooms[0].code, code);
  const someone = browser(upgraded.url);
  assert.equal((await someone.call('/api/login', { key: secondKey })).status, 200);
  await someone.auth('link', 'linked-sub');
  assert.equal((await someone.call('/api/google/link', {})).status, 409);
  assert.equal((await someone.call('/api/state').then((r) => r.json())).player.nickname, 'Other');
});

test('Google adapter validates provider signature, nonce, state and PKCE using OIDC', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'fixture-key', use: 'sig', alg: 'RS256' };
  const issuer = 'https://accounts.google.com';
  const clientID = 'fixture-client';
  const clientSecret = 'fixture-secret';
  const origin = 'https://league.example';
  const redirect = origin + '/auth/google/callback';
  let flow;
  let bad = '';
  const metadata = {
    issuer, token_endpoint: issuer + '/token', authorization_endpoint: issuer + '/authorize',
    jwks_uri: issuer + '/keys', id_token_signing_alg_values_supported: ['RS256'],
    response_types_supported: ['code'], subject_types_supported: ['public'],
    token_endpoint_auth_methods_supported: ['client_secret_post'], code_challenge_methods_supported: ['S256'],
  };
  const part = (json) => Buffer.from(JSON.stringify(json)).toString('base64url');
  const fetcher = async (url, opts) => {
    switch (String(url)) {
      case issuer + '/.well-known/openid-configuration': return Response.json(metadata);
      case issuer + '/keys': return Response.json({ keys: [jwk] });
      case issuer + '/token': {
        const params = new URLSearchParams(opts.body);
        assert.equal(params.get('redirect_uri'), redirect);
        assert.equal(params.get('code_verifier'), flow.verifier);
        assert.equal(params.get('client_secret'), clientSecret);
        const now = Math.floor(Date.now() / 1000);
        const body = part({ alg: 'RS256', kid: jwk.kid }) + '.' + part({
          iss: issuer, aud: clientID, sub: 'verified-id', iat: now, exp: now + 120,
          nonce: bad === 'nonce' ? 'not-the-nonce' : flow.nonce,
        });
        const signature = bad === 'signature' ? Buffer.from('invalid') : sign('sha256', Buffer.from(body), privateKey);
        return Response.json({ token_type: 'Bearer', access_token: 'discarded', id_token: body + '.' + signature.toString('base64url') });
      }
      default: throw new Error('unexpected request: ' + url);
    }
  };
  const google = createGoogleAuth({ origin, clientID, clientSecret, fetcher });
  flow = { state: 'random-state', ...await google.start('random-state') };
  const authz = new URL(flow.url);
  assert.equal(authz.searchParams.get('scope'), 'openid');
  assert.equal(authz.searchParams.get('redirect_uri'), redirect);
  assert.equal(authz.searchParams.get('code_challenge_method'), 'S256');
  const query = '?code=test-code&state=random-state';
  assert.equal(await google.finish(query, flow), 'verified-id');
  await assert.rejects(google.finish('?code=test-code&state=wrong', flow));
  bad = 'nonce';
  await assert.rejects(google.finish(query, flow));
  bad = 'signature';
  await assert.rejects(google.finish(query, flow));
});
