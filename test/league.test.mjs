import { once } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createLeague, currentWeek } from '../server.mjs';
import { readUsage } from '../collector.mjs';

test('weeks run from Monday to Monday in UTC', () => {
  assert.deepEqual(currentWeek(new Date('2026-12-01T20:30:00Z')), {
    start: '2026-11-30', end: '2026-12-07', today: '2026-12-01',
  });
});

test('concurrent registrations cannot claim the same nickname under different spellings', async (t) => {
  const server = createLeague().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const api = 'http://127.0.0.1:' + server.address().port + '/api/';
  const post = (path, body, cookie) => fetch(api + path, {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
  });
  const responses = await Promise.all(['  Moon   하늘 ', 'ｍｏｏｎ 하늘'].map((nickname) => post('register', { nickname })));
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
  const duplicate = responses.find((response) => response.status === 409);
  assert.deepEqual(await duplicate.json(), { error: 'nicknameTaken' });
  assert.equal(duplicate.headers.get('set-cookie'), null);
  const owner = responses.find((response) => response.status === 201);
  const { recoveryKey } = await owner.json();
  assert.equal((await post('login', { key: recoveryKey })).status, 200);
  assert.equal((await post('register', { nickname: 'Moon 하늘 2' })).status, 201);
  await post('account/delete', {}, owner.headers.get('set-cookie').split(';')[0]);
  assert.equal((await post('register', { nickname: 'MOON 하늘' })).status, 201);
});

test('migration reserves names without changing existing profiles or recovery keys', async (t) => {
  const route = await mkdtemp(join(tmpdir(), 'league-nickname-migration-'));
  const filename = join(route, 'old.sqlite');
  const old = new DatabaseSync(filename);
  old.exec(`
    CREATE TABLE players (
      id TEXT PRIMARY KEY, nickname TEXT NOT NULL, secret_hash TEXT UNIQUE NOT NULL,
      public_league INTEGER NOT NULL DEFAULT 0
    );
  `);
  const seed = old.prepare('INSERT INTO players VALUES (?, ?, ?, 1)');
  const existing = [['a'.repeat(64), 'River'], ['b'.repeat(64), 'river']];
  for (const [key, nickname] of existing) {
    seed.run(key[0], nickname, createHash('sha256').update(key).digest('hex'));
  }
  old.close();
  const server = createLeague({ filename }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(route, { recursive: true });
  });
  const api = 'http://127.0.0.1:' + server.address().port + '/api/';
  const post = (path, body, cookie) => fetch(api + path, {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
  });
  const cookies = [];
  for (const [key, nickname] of existing) {
    const login = await post('login', { key });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    cookies.push(cookie);
    const result = await fetch(api + 'state', { headers: { Cookie: cookie } }).then((r) => r.json());
    assert.deepEqual(result.player, { nickname, publicLeague: true });
  }
  assert.equal((await post('register', { nickname: 'RIVER' })).status, 409);
  assert.equal((await post('account/delete', {}, cookies[0])).status, 200);
  assert.equal((await post('register', { nickname: 'RIVER' })).status, 409);
  assert.equal((await post('account/delete', {}, cookies[1])).status, 200);
  assert.equal((await post('register', { nickname: 'RIVER' })).status, 201);
});

test('two browser sessions share a friend league and can opt in to the global board', async (t) => {
  let now = new Date('2026-12-02T12:00:00Z');
  const server = createLeague({ clock: () => now }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}`;

  function browser() {
    let cookie;
    return async (path, body, expected = 200, extraHeaders = {}) => {
      const headers = { ...extraHeaders };
      if (cookie) headers.Cookie = cookie;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetch(`${base}${path}`, {
        headers, method: body === undefined ? 'GET' : 'POST', body: JSON.stringify(body),
      });
      assert.equal(response.status, expected, `${path} returned ${response.status}`);
      const nextCookie = response.headers.get('set-cookie');
      if (nextCookie) cookie = nextCookie.split(';')[0];
      return response.headers.get('content-type').includes('json') ? response.json() : response.text();
    };
  }

  const alice = browser();
  const bob = browser();
  const guest = browser();
  assert.match(await guest('/'), /리그오브 에이아이/);
  assert.deepEqual(await guest('/api/health'), { ok: true });
  assert.match(await guest('/app.js'), /Weekly standings/);
  assert.match(await guest('/style.css'), /\.glass/);
  assert.match(await guest('/collector.mjs'), /token_count/);
  assert.match(await guest('/providers.mjs'), /OpenCode/);
  const { recoveryKey } = await alice('/api/register', { nickname: '하늘' }, 201);
  await bob('/api/register', { nickname: 'Leo' }, 201);

  const activity = { provider: 'ChatGPT', category: 'chat', day: '2026-12-01', amount: 8 };
  await alice('/api/activity', { ...activity, day: '2026-11-31' }, 400);
  await alice('/api/activity', { ...activity, day: '2026-12-03' }, 400);
  await alice('/api/activity', { ...activity, amount: 12.5 }, 400);
  await guest('/api/activity', activity, 401);
  await alice('/api/activity', activity);
  await alice('/api/activity', { ...activity, provider: 'chatgpt', amount: 9 });
  await alice('/api/activity', { ...activity, provider: 'My Local AI', category: 'image', amount: 40 });
  await bob('/api/activity', { ...activity, provider: 'Gemini', amount: 15 });
  await bob('/api/activity', { ...activity, provider: 'Claude', day: '2026-12-02', amount: 1 });
  assert.equal((await alice('/api/state')).activity.length, 2);
  assert.deepEqual((await guest('/api/leaderboard')).entries, []);

  const { code } = await alice('/api/rooms/create', { name: '친구들' }, 201);
  const board = `/api/leaderboard?room=${code}`;
  await guest(board, undefined, 404);
  await bob(board, undefined, 404);
  await bob('/api/rooms/join', { code });
  assert.deepEqual((await bob(board)).entries.map((entry) => [entry.nickname, entry.score]), [['Leo', 2], ['하늘', 1]]);
  assert.deepEqual((await bob(`${board}&category=chat`)).entries.map((entry) => entry.score), [16, 9]);
  assert.deepEqual((await bob(`${board}&category=image`)).entries.map((entry) => entry.score), [40]);

  await alice('/api/public', { enabled: true }, 403, { Origin: 'https://example.org' });
  await alice('/api/public', { enabled: true });
  const [publicEntry] = (await guest('/api/leaderboard')).entries;
  assert.deepEqual(publicEntry, { rank: 1, nickname: '하늘', score: 1, days: 1, self: false });

  assert.deepEqual((await guest('/api/tokens')).entries, []);
  const { key: mini } = await alice('/api/tokens/devices/create', { name: 'Mac mini' }, 201);
  const { key: laptop } = await alice('/api/tokens/devices/create', { name: 'Laptop' }, 201);
  const { key: friend } = await bob('/api/tokens/devices/create', { name: 'PC' }, 201);
  const sync = (key, totals, status = 200, week = '2026-11-30') => guest('/api/tokens/sync', { week, totals }, status, { Authorization: 'Bearer ' + key });
  await sync('f'.repeat(64), { codex: 100 }, 401);
  await sync(mini, { codex: -1 }, 400);
  await sync(mini, { codex: 120 }, 409, '2026-12-07');
  await sync(mini, { codex: 100, 'claude-code': 50 });
  await sync(mini, { codex: 120, 'claude-code': 50 });
  await sync(laptop, { codex: 80 });
  await sync(friend, { 'claude-code': 300 });
  const personal = await alice('/api/tokens');
  assert.deepEqual(personal.totals.map((entry) => [entry.provider, entry.tokens]).sort(), [['claude-code', 50], ['codex', 200]]);
  assert.equal(personal.rank, 1);
  assert.deepEqual((await guest('/api/tokens')).entries, [{ nickname: '하늘', tokens: 250, rank: 1, self: false }]);
  assert.deepEqual((await guest('/api/tokens')).totals, []);
  await guest('/api/tokens?room=' + code, undefined, 404);
  assert.equal((await alice('/api/tokens?room=' + code)).rank, 2);
  assert.equal((await alice('/api/tokens?room=' + code + '&provider=codex')).rank, 1);
  const laptopID = personal.devices.find((device) => device.name === 'Laptop').id;
  await bob('/api/tokens/devices/remove', { id: laptopID });
  assert.equal((await alice('/api/tokens')).totals.find((entry) => entry.provider === 'codex').tokens, 200);
  await alice('/api/tokens/devices/remove', { id: laptopID });
  await sync(laptop, { codex: 90 }, 401);
  assert.equal((await alice('/api/tokens')).totals.find((entry) => entry.provider === 'codex').tokens, 120);
  await alice('/api/logout', {});
  assert.equal((await alice('/api/state')).player, null);
  const otherComputer = browser();
  await otherComputer('/api/login', { key: recoveryKey });
  assert.equal((await otherComputer('/api/state')).player.nickname, '하늘');

  now = new Date('2026-12-07T00:00:00Z');
  assert.deepEqual((await bob(board)).entries, []);
  assert.deepEqual((await otherComputer('/api/tokens')).totals, []);
  await otherComputer('/api/account/delete', {});
  await bob(board, undefined, 404);
  await otherComputer('/api/login', { key: recoveryKey }, 401);
});

test('two display picks and one Home board follow the profile without exposing private rank', async (t) => {
  const server = createLeague({ clock: () => new Date('2026-12-02T12:00:00Z') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const fetchAPI = async (path, body, headers = {}, status = 200) => {
    const response = await fetch(base + '/api/' + path, {
      headers: { 'Content-Type': 'application/json', ...headers },
      method: body === undefined ? 'GET' : 'POST', body: JSON.stringify(body),
    });
    assert.equal(response.status, status, path);
    return { body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  const profile = async (nickname) => {
    const registered = await fetchAPI('register', { nickname }, {}, 201);
    return {
      key: registered.body.recoveryKey,
      call: (path, body, status) => fetchAPI(path, body, { Cookie: registered.cookie }, status),
    };
  };
  const alice = await profile('Alice');
  const bob = await profile('Bob');
  const { body: defaults } = await alice.call('tokens?provider=home');
  assert.deepEqual(defaults.preferences, { pinned: ['codex', 'claude-code'], home: 'all' });
  assert.equal(defaults.board, 'all');
  const picks = { pinned: ['gemini-cli', 'opencode'], home: 'opencode' };
  await fetchAPI('preferences', picks, {}, 401);
  await alice.call('preferences', { ...picks, pinned: ['codex', 'codex'] }, 400);
  await alice.call('preferences', { ...picks, pinned: ['codex', 'chatgpt-web'] }, 400);
  await alice.call('preferences', { ...picks, home: 'invalid' }, 400);
  await alice.call('preferences', picks);
  const { cookie } = await fetchAPI('login', { key: alice.key });
  assert.deepEqual((await fetchAPI('tokens', undefined, { Cookie: cookie })).body.preferences, picks);
  assert.deepEqual((await bob.call('tokens')).body.preferences, defaults.preferences);

  const { body: first } = await alice.call('tokens/devices/create', { name: 'Mac' }, 201);
  const { body: other } = await bob.call('tokens/devices/create', { name: 'Windows' }, 201);
  const auth = (key) => ({ Authorization: 'Bearer ' + key });
  const upload = (key, totals) => fetchAPI('tokens/sync', { week: '2026-11-30', totals }, auth(key));
  await upload(first.key, { 'gemini-cli': 45, opencode: 35, codex: 30 });
  await upload(other.key, { 'gemini-cli': 80, opencode: 20 });
  await fetchAPI('tokens/device', undefined, {}, 401);
  const device = async (status) => (await fetchAPI('tokens/device', undefined, auth(first.key), status)).body;
  const privateView = await device();
  assert.deepEqual(privateView.preferences, picks);
  assert.deepEqual(privateView.ranks, {});
  assert.equal(privateView.publicLeague, false);
  assert.deepEqual(privateView.totals.map((item) => item.provider).sort(), ['gemini-cli', 'opencode']);
  assert.equal(privateView.devices, undefined);
  assert.equal(privateView.rooms, undefined);
  assert.equal(privateView.entries, undefined);
  await fetchAPI('preferences', picks, auth(first.key), 401);

  await alice.call('public', { enabled: true });
  await bob.call('public', { enabled: true });
  assert.deepEqual((await device()).ranks, { 'gemini-cli': 2, opencode: 1 });
  const { body: home } = await alice.call('tokens?provider=home');
  assert.equal(home.board, 'opencode');
  assert.deepEqual(home.entries.map((row) => row.tokens), [35, 20]);
  const { body: gemini } = await alice.call('tokens?provider=gemini-cli');
  assert.deepEqual(gemini.entries.map((row) => row.tokens), [80, 45]);
  const { body: { devices } } = await alice.call('tokens');
  await alice.call('tokens/devices/remove', { id: devices[0].id });
  await device(401);
});

test('collector uses provider counters and avoids repeated event inflation', async () => {
  const codex = (timestamp, total, last) => JSON.stringify({ timestamp, type: 'event_msg', payload: {
    type: 'token_count', info: { total_token_usage: { total_tokens: total }, last_token_usage: { total_tokens: last } },
  } });
  const codexUsage = await readUsage([
    codex('2026-11-29T23:59:59Z', 100, 40),
    codex('2026-11-30T00:01:00Z', 130, 30),
    codex('2026-11-30T00:01:03Z', 130, 30),
    codex('2026-11-30T00:02:00Z', 10, 10),
    codex('2026-11-30T00:02:02Z', 30, 20),
  ], 'codex', '2026-11-30', '2026-12-02');
  assert.deepEqual([...codexUsage.results.values()], [30, 10, 20]);
  const claude = (id, output) => JSON.stringify({ timestamp: '2026-12-02T11:00:00Z', type: 'assistant',
    message: { id, usage: { input_tokens: 7, output_tokens: output, cache_read_input_tokens: 10, cache_creation_input_tokens: 5 } } });
  const claudeUsage = await readUsage([claude('one', 1), claude('one', 3), claude('two', 2)], 'claude-code', '2026-11-30', '2026-12-02');
  assert.deepEqual([...claudeUsage.results.values()], [25, 24]);
});

test('CLI reads local usage files and delivers only weekly provider totals', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'league-collector-test-'));
  t.after(() => rm(temp, { recursive: true }));
  const codex = join(temp, 'codex');
  const claude = join(temp, 'claude');
  const gemini = join(temp, '.gemini', 'tmp', 'fixture', 'chats');
  const opencode = join(temp, 'opencode');
  await mkdir(join(codex, 'sessions'), { recursive: true });
  await mkdir(join(claude, 'projects'), { recursive: true });
  await mkdir(gemini, { recursive: true });
  await mkdir(opencode, { recursive: true });
  const timestamp = new Date().toISOString();
  const localNote = 'private fixture text';
  const line = (type, fields) => JSON.stringify({ timestamp, type, ...fields }) + '\n';
  await writeFile(join(codex, 'sessions', 'rollout-test.jsonl'),
    line('event_msg', { payload: { type: 'token_count', info: { total_token_usage: { total_tokens: 120 } } } }) +
    line('response_item', { payload: { content: localNote } }));
  await writeFile(join(claude, 'projects', 'test.jsonl'),
    line('assistant', { message: { id: 'test', content: localNote, usage: { input_tokens: 20, output_tokens: 40 } } }));
  const geminiMessage = { id: 'one', timestamp, type: 'gemini', content: localNote, tokens: { total: 50, input: 40, output: 10, cached: 25 } };
  await writeFile(join(gemini, 'session-one.json'), JSON.stringify({ messages: [geminiMessage] }));
  await writeFile(join(gemini, 'session-one.jsonl'), [
    JSON.stringify(geminiMessage),
    line('gemini', { id: 'two', tokens: { input: 20, output: 5, cached: 15, thoughts: 3 } }).trimEnd(),
  ].join('\n'));
  const openCodeDB = new DatabaseSync(join(opencode, 'opencode.db'));
  openCodeDB.exec('CREATE TABLE part (time_created INTEGER, data TEXT)');
  const insertStep = openCodeDB.prepare('INSERT INTO part VALUES (?, ?)');
  const time = Date.parse(timestamp);
  const step = { type: 'step-finish', tokens: { input: 12, output: 8, reasoning: 2, cache: { read: 6, write: 2 }, total: 120 } };
  insertStep.run(time, JSON.stringify(step));
  insertStep.run(time, JSON.stringify({ ...step, type: 'text', text: localNote }));
  insertStep.run(time, 'invalid');
  insertStep.run(time + 172_800_000, JSON.stringify(step));
  openCodeDB.close();

  const server = createLeague().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  function post(path, values, cookie) {
    return fetch(base + '/api/' + path, {
      method: 'POST', body: JSON.stringify(values),
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    });
  }
  const registration = await post('register', { nickname: 'Collector Test' });
  const cookie = registration.headers.get('set-cookie').split(';')[0];
  const { key } = await (await post('tokens/devices/create', { name: 'Test PC' }, cookie)).json();
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL('../collector.mjs', import.meta.url)), base, '--once'], {
    env: { ...process.env, CODEX_HOME: codex, CLAUDE_CONFIG_DIR: claude, GEMINI_CLI_HOME: temp, XDG_DATA_HOME: temp, LEAGUE_DEVICE_KEY: key },
    timeout: 15_000,
  });
  assert.ok(!stdout.includes(localNote));
  const response = await fetch(base + '/api/tokens', { headers: { Cookie: cookie } });
  const result = await response.json();
  assert.deepEqual(result.totals.map(({ provider, tokens }) => [provider, tokens]).sort(),
    [['claude-code', 60], ['codex', 120], ['gemini-cli', 78], ['opencode', 30]]);
  assert.ok(!JSON.stringify(result).includes(localNote));
});
