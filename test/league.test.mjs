import { once } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createLeague, currentWeek } from '../server.mjs';
import { readUsage } from '../collector.mjs';

test('weeks run from Monday to Monday in UTC', () => {
  assert.deepEqual(currentWeek(new Date('2026-12-01T20:30:00Z')), {
    start: '2026-11-30', end: '2026-12-07', today: '2026-12-01',
  });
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
  await mkdir(join(codex, 'sessions'), { recursive: true });
  await mkdir(join(claude, 'projects'), { recursive: true });
  const timestamp = new Date().toISOString();
  const localNote = 'private fixture text';
  const line = (type, fields) => JSON.stringify({ timestamp, type, ...fields }) + '\n';
  await writeFile(join(codex, 'sessions', 'rollout-test.jsonl'),
    line('event_msg', { payload: { type: 'token_count', info: { total_token_usage: { total_tokens: 120 } } } }) +
    line('response_item', { payload: { content: localNote } }));
  await writeFile(join(claude, 'projects', 'test.jsonl'),
    line('assistant', { message: { id: 'test', content: localNote, usage: { input_tokens: 20, output_tokens: 40 } } }));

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
    env: { ...process.env, CODEX_HOME: codex, CLAUDE_CONFIG_DIR: claude, LEAGUE_DEVICE_KEY: key },
    timeout: 15_000,
  });
  assert.ok(!stdout.includes(localNote));
  const response = await fetch(base + '/api/tokens', { headers: { Cookie: cookie } });
  const result = await response.json();
  assert.deepEqual(result.totals.map(({ provider, tokens }) => [provider, tokens]).sort(), [['claude-code', 60], ['codex', 120]]);
  assert.ok(!JSON.stringify(result).includes(localNote));
});
