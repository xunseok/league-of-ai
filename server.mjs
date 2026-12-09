import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { defaultPreferences, isBoard, isProvider, validPreferences } from './public/providers.mjs';
import { googleAuthFromEnv, googleCallbackPath } from './google-auth.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/providers.mjs', ['providers.mjs', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/collector.mjs', ['../collector.mjs', 'text/plain; charset=utf-8']],
].map(([path, [file, type]]) => [path, { body: readFileSync(new URL(`./public/${file}`, import.meta.url)), type }]));

const categories = new Set(['chat', 'code', 'image', 'video', 'audio', 'other']);
const safeLabel = /^[\p{L}\p{N}\p{M} ._&+()/-]+$/u;
const sessionPattern = /^[a-f0-9]{64}$/;
const webSessionPattern = /^g_[a-f0-9]{64}$/;
const freshSecret = () => randomBytes(32).toString('hex');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const dayString = (date) => date.toISOString().slice(0, 10);
const flowSeconds = 600;
const sessionSeconds = 2_592_000;

function readCookie(request, name) {
  const item = request.headers.cookie?.split(/;\s*/).find((part) => part.startsWith(name + '='));
  return item?.slice(name.length + 1);
}

export function currentWeek(now) {
  const start = new Date(`${dayString(now)}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 7);
  return { start: dayString(start), end: dayString(end), today: dayString(now) };
}

function problem(status, code) {
  return Object.assign(new Error(code), { status, code });
}

function label(value, max) {
  const clean = typeof value === 'string' ? value.trim().normalize('NFC') : '';
  if (clean.length > max || !safeLabel.test(clean)) throw problem(400, 'invalidLabel');
  return clean;
}

function nicknameKey(nickname) {
  return nickname.normalize('NFKC').trim().replace(/ +/g, ' ').toLowerCase().normalize('NFKC');
}

function enforceNicknameUniqueness(db) {
  db.exec('BEGIN IMMEDIATE');
  try {
    if (!db.prepare('PRAGMA table_info(players)').all().some(({ name }) => name === 'nickname_key')) {
      db.exec('ALTER TABLE players ADD COLUMN nickname_key TEXT');
    }
    // Preserve existing names, including any duplicates on older self-hosted databases.
    // Resuming after an old-version rollback also fills keys for any profiles it added.
    const fill = db.prepare('UPDATE players SET nickname_key = ? WHERE id = ?');
    for (const { id, nickname } of db.prepare('SELECT id, nickname FROM players WHERE nickname_key IS NULL').all()) {
      fill.run(nicknameKey(nickname), id);
    }
    db.exec(`
      CREATE INDEX IF NOT EXISTS players_nickname_key ON players(nickname_key);
      CREATE TRIGGER IF NOT EXISTS players_no_duplicate_nickname
      BEFORE INSERT ON players
      WHEN NEW.nickname_key IS NOT NULL AND EXISTS (
        SELECT 1 FROM players WHERE nickname_key = NEW.nickname_key
      )
      BEGIN
        SELECT RAISE(ABORT, 'nicknameTaken');
      END;
      COMMIT;
    `);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

async function payload(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw problem(415, 'invalidRequest');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 8192) throw problem(413, 'invalidRequest');
    chunks.push(chunk);
  }
  let parsed;
  try { parsed = JSON.parse(Buffer.concat(chunks)); } catch { throw problem(400, 'invalidRequest'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw problem(400, 'invalidRequest');
  return parsed;
}

export function createLeague({
  filename = ':memory:', clock = () => new Date(), secureCookies = false, publicOrigin, googleAuth,
  googleSignupRequired = !!googleAuth,
} = {}) {
  const expectedOrigin = publicOrigin && new URL(publicOrigin).origin;
  if (filename !== ':memory:') mkdirSync(dirname(resolve(filename)), { mode: 0o700, recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY, nickname TEXT NOT NULL, secret_hash TEXT UNIQUE NOT NULL,
      public_league INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS google_accounts (
      subject_key TEXT PRIMARY KEY,
      player_id TEXT UNIQUE NOT NULL REFERENCES players(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS web_sessions (
      token_hash TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS web_sessions_expiry ON web_sessions(expires_at);
    CREATE INDEX IF NOT EXISTS web_sessions_player ON web_sessions(player_id);
    CREATE TABLE IF NOT EXISTS activity (
      id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      day TEXT NOT NULL, provider TEXT NOT NULL COLLATE NOCASE,
      category TEXT NOT NULL, amount INTEGER NOT NULL,
      UNIQUE (player_id, day, provider, category)
    );
    CREATE INDEX IF NOT EXISTS activity_week ON activity(day, player_id);
    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY, name TEXT NOT NULL,
      owner_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS members (
      room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
      player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      PRIMARY KEY (room_code, player_id)
    );
    CREATE TABLE IF NOT EXISTS token_devices (
      id TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      name TEXT NOT NULL, secret_hash TEXT UNIQUE NOT NULL
    );
    CREATE INDEX IF NOT EXISTS token_devices_player ON token_devices(player_id);
    CREATE TABLE IF NOT EXISTS ui_preferences (
      player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
      first_ai TEXT NOT NULL, second_ai TEXT NOT NULL, home TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS token_snapshots (
      device_id TEXT NOT NULL REFERENCES token_devices(id) ON DELETE CASCADE,
      week TEXT NOT NULL, provider TEXT NOT NULL, tokens INTEGER NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY (device_id, week, provider)
    );
    CREATE INDEX IF NOT EXISTS token_snapshots_week ON token_snapshots(week, provider);
  `);
  enforceNicknameUniqueness(db);

  const resultCookie = (name, secret, age, site = 'Strict') => `${name}=${secret}; Path=/; HttpOnly; SameSite=${site}; Max-Age=${secret ? age : 0}${secureCookies ? '; Secure' : ''}`;
  const cookie = (secret) => resultCookie('league_session', secret, sessionSeconds);
  const flowCookie = (secret) => resultCookie('league_google_flow', secret, flowSeconds, 'Lax');
  const setupCookie = (secret) => resultCookie('league_google_setup', secret, flowSeconds);
  const oauth = new Map();
  const takeOAuth = (kind, token, now) => {
    if (!sessionPattern.test(token ?? '')) return undefined;
    const entry = oauth.get(token);
    return entry?.kind === kind && entry.expires > now ? entry : undefined;
  };
  const holdOAuth = (kind, data, now) => {
    for (const [secret, entry] of oauth) if (entry.expires <= now) oauth.delete(secret);
    if (oauth.size >= 2048) throw problem(429, 'googleBusy');
    const secret = freshSecret();
    oauth.set(secret, { ...data, kind, expires: now + flowSeconds * 1000 });
    return secret;
  };
  const forgetOAuth = (request, response) => {
    for (const [name, kind, clear] of [['league_google_flow', 'flow', flowCookie], ['league_google_setup', 'setup', setupCookie]]) {
      const secret = readCookie(request, name);
      if (!secret) continue;
      if (oauth.get(secret)?.kind === kind) oauth.delete(secret);
      response.appendHeader('Set-Cookie', clear(''));
    }
  };
  const playerFor = (secret) => sessionPattern.test(secret ?? '')
    ? db.prepare('SELECT id, nickname, public_league FROM players WHERE secret_hash = ?').get(digest(secret))
    : undefined;
  const playerForRequest = (request, now) => {
    const secret = readCookie(request, 'league_session');
    if (!webSessionPattern.test(secret ?? '')) return playerFor(secret);
    return db.prepare(`
      SELECT p.id, p.nickname, p.public_league
      FROM web_sessions s JOIN players p ON p.id = s.player_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `).get(digest(secret), now);
  };
  const issueSession = (id, now) => {
    db.prepare('DELETE FROM web_sessions WHERE expires_at <= ?').run(now);
    const secret = 'g_' + freshSecret();
    db.prepare('INSERT INTO web_sessions VALUES (?, ?, ?)').run(digest(secret), id, now + sessionSeconds * 1000);
    return cookie(secret);
  };
  const revokeSession = (request) => {
    const secret = readCookie(request, 'league_session');
    if (webSessionPattern.test(secret ?? '')) db.prepare('DELETE FROM web_sessions WHERE token_hash = ?').run(digest(secret));
  };
  const googleForPlayer = (id) => id && db.prepare('SELECT subject_key FROM google_accounts WHERE player_id = ?').get(id);
  const playerForGoogle = (key) => db.prepare('SELECT player_id FROM google_accounts WHERE subject_key = ?').get(key)?.player_id;
  function createPlayer(nickname, secret) {
    const id = randomUUID();
    try {
      db.prepare('INSERT INTO players (id, nickname, secret_hash, nickname_key) VALUES (?, ?, ?, ?)')
        .run(id, nickname, digest(secret), nicknameKey(nickname));
    } catch (error) {
      if (error.message === 'nicknameTaken') throw problem(409, 'nicknameTaken');
      throw error;
    }
    return id;
  }
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const roomsFor = (id) => db.prepare(`SELECT r.code, r.name FROM rooms r JOIN members m ON m.room_code = r.code WHERE m.player_id = ? ORDER BY r.name`).all(id);
  const preferencesFor = (id) => {
    const row = id && db.prepare('SELECT first_ai, second_ai, home FROM ui_preferences WHERE player_id = ?').get(id);
    const prefs = row && { pinned: [row.first_ai, row.second_ai], home: row.home };
    return validPreferences(prefs) ? prefs : defaultPreferences;
  };
  const totalsFor = (id, week) => id ? db.prepare(`
    SELECT s.provider, SUM(s.tokens) AS tokens, MAX(s.updated_at) AS updatedAt
    FROM token_snapshots s JOIN token_devices d ON d.id = s.device_id
    WHERE d.player_id = ? AND s.week = ? GROUP BY s.provider
  `).all(id, week.start) : [];
  const deviceFor = (request) => {
    const key = request.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    const device = key && db.prepare(`
      SELECT d.id AS deviceID, p.id, p.nickname, p.public_league
      FROM token_devices d JOIN players p ON p.id = d.player_id WHERE d.secret_hash = ?
    `).get(digest(key));
    if (!device) throw problem(401, 'badDevice');
    return device;
  };

  function toolRanks(week, player, room, ids) {
    if (!player || (!room && !player.public_league)) return {};
    const filter = room ? 'EXISTS (SELECT 1 FROM members m WHERE m.player_id = p.id AND m.room_code = ?)' : 'p.public_league = 1';
    const query = db.prepare(`
      SELECT COUNT(*) AS higher FROM (
        SELECT p.id FROM token_snapshots s JOIN token_devices d ON d.id = s.device_id
        JOIN players p ON p.id = d.player_id
        WHERE s.week = ? AND s.provider = ? AND ${filter}
        GROUP BY p.id HAVING SUM(s.tokens) > ?
      )
    `);
    const own = new Map(totalsFor(player.id, week).map((item) => [item.provider, item.tokens]));
    return Object.fromEntries(ids.filter((id) => (own.get(id) ?? 0) > 0).map((id) => {
      const { higher } = query.get(week.start, id, ...(room ? [room] : []), own.get(id));
      return [id, higher + 1];
    }));
  }

  function leaderboard(week, player, room, category) {
    if (room && !db.prepare('SELECT 1 FROM members WHERE room_code = ? AND player_id = ?').get(room, player?.id ?? '')) {
      throw problem(404, 'roomMissing');
    }
    // Overall ranks by distinct active days. Counts are comparable only within a category.
    const score = category === 'all' ? 'COUNT(DISTINCT a.day)' : 'SUM(a.amount)';
    const filter = room ? 'EXISTS (SELECT 1 FROM members m WHERE m.player_id = p.id AND m.room_code = ?)' : 'p.public_league = 1';
    const order = db.prepare(`
      SELECT p.id, p.nickname, ${score} AS score, COUNT(DISTINCT a.day) AS days
      FROM players p JOIN activity a ON a.player_id = p.id
      WHERE a.day >= ? AND a.day < ? AND (? = 'all' OR a.category = ?) AND ${filter}
      GROUP BY p.id ORDER BY score DESC, p.nickname, p.id LIMIT 100
    `).all(week.start, week.end, category, category, ...(room ? [room] : []));
    let rank = 0;
    return order.map((row, index) => {
      if (index === 0 || order[index - 1].score !== row.score) rank = index + 1;
      return { rank, nickname: row.nickname, score: row.score, days: row.days, self: row.id === player?.id };
    });
  }

  function tokenBoard(week, player, room, provider) {
    if (room && !db.prepare('SELECT 1 FROM members WHERE room_code = ? AND player_id = ?').get(room, player?.id ?? '')) {
      throw problem(404, 'roomMissing');
    }
    const filter = room ? 'EXISTS (SELECT 1 FROM members m WHERE m.player_id = p.id AND m.room_code = ?)' : 'p.public_league = 1';
    const rows = db.prepare(`
      WITH totals AS (
        SELECT p.id, p.nickname, SUM(s.tokens) AS tokens
        FROM token_snapshots s JOIN token_devices d ON d.id = s.device_id JOIN players p ON p.id = d.player_id
        WHERE s.week = ? AND (? = 'all' OR s.provider = ?) AND ${filter}
        GROUP BY p.id HAVING SUM(s.tokens) > 0
      ), ranked AS (
        SELECT *, RANK() OVER (ORDER BY tokens DESC) AS rank, COUNT(*) OVER () AS population FROM totals
      )
      SELECT * FROM ranked WHERE rank <= 100 OR id = ? ORDER BY rank, nickname, id
    `).all(week.start, provider, provider, ...(room ? [room] : []), player?.id ?? '');
    const own = rows.find((row) => row.id === player?.id);
    return {
      rank: own?.rank ?? null,
      population: rows[0]?.population ?? 0,
      entries: rows.slice(0, 100).map((row) => ({ nickname: row.nickname, tokens: row.tokens, rank: row.rank, self: row.id === player?.id })),
    };
  }

  const server = createServer({ headersTimeout: 10_000, requestTimeout: 30_000 }, async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    const send = (status, result) => {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(JSON.stringify(result));
    };

    try {
      const url = new URL(request.url, 'http://localhost');
      const { pathname } = url;
      const method = request.method;
      if (method === 'GET' && assets.has(pathname)) {
        const { body, type } = assets.get(pathname);
        response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
        return response.end(body);
      }
      if (method === 'GET' && pathname === '/api/health') {
        db.prepare('SELECT 1 FROM players LIMIT 1').get();
        return send(200, { ok: true });
      }

      if (method === 'POST') {
        const origin = request.headers.origin;
        const parsedOrigin = origin ? URL.parse(origin) : null;
        const sameOrigin = expectedOrigin ? parsedOrigin?.origin === expectedOrigin : parsedOrigin?.host === request.headers.host;
        if (request.headers['sec-fetch-site'] === 'cross-site' || (origin && !sameOrigin)) {
          throw problem(403, 'invalidRequest');
        }
      }

      const now = clock();
      const player = playerForRequest(request, now.valueOf());
      const week = currentWeek(now);
      const setupToken = readCookie(request, 'league_google_setup');
      const setup = googleAuth && takeOAuth('setup', setupToken, now.valueOf());

      if (method === 'GET' && pathname === googleCallbackPath) {
        if (!googleAuth) throw problem(404, 'missing');
        const redirect = (notice) => {
          response.writeHead(303, { Location: '/?google=' + notice, 'Cache-Control': 'no-store' });
          return response.end();
        };
        const flowToken = readCookie(request, 'league_google_flow');
        const flow = takeOAuth('flow', flowToken, now.valueOf());
        if (!flow || url.searchParams.getAll('state').length !== 1 || url.searchParams.get('state') !== flow.state) {
          return redirect('googleFailed');
        }
        oauth.delete(flowToken);
        response.appendHeader('Set-Cookie', flowCookie(''));
        if (url.searchParams.get('error') === 'access_denied') return redirect('googleCancelled');
        try {
          const subjectKey = digest('google:' + await googleAuth.finish(url.search, flow));
          const finishedAt = clock().valueOf();
          const own = playerForGoogle(subjectKey);
          if (flow.mode === 'signIn' && own) {
            response.appendHeader('Set-Cookie', issueSession(own, finishedAt));
            response.appendHeader('Set-Cookie', setupCookie(''));
            return redirect('googleSignedIn');
          }
          const token = holdOAuth('setup', { mode: flow.mode, playerID: flow.playerID, subjectKey }, finishedAt);
          response.appendHeader('Set-Cookie', setupCookie(token));
          return redirect(flow.mode === 'link' ? 'googleConfirm' : 'googleChooseNickname');
        } catch {
          return redirect('googleFailed');
        }
      }
      if (method === 'GET' && pathname === '/api/tokens/device') {
        const device = deviceFor(request);
        const preferences = preferencesFor(device.id);
        return send(200, {
          week, preferences, ranks: toolRanks(week, device, null, preferences.pinned),
          totals: totalsFor(device.id, week).filter((entry) => preferences.pinned.includes(entry.provider)),
          publicLeague: !!device.public_league,
        });
      }
      if (method === 'GET' && pathname === '/api/tokens') {
        const preferences = preferencesFor(player?.id);
        const provider = url.searchParams.get('provider') || 'all';
        const board = provider === 'home' ? preferences.home : provider;
        const room = url.searchParams.get('room');
        if (!isBoard(board)) throw problem(400, 'invalidCategory');
        const standings = tokenBoard(week, player, room, board);
        const totals = totalsFor(player?.id, week);
        const devices = player ? db.prepare('SELECT id, name FROM token_devices WHERE player_id = ? ORDER BY name, id').all(player.id) : [];
        return send(200, {
          week, totals, devices, preferences, board, ranks: toolRanks(week, player, room, preferences.pinned),
          player: player ? { nickname: player.nickname, publicLeague: !!player.public_league } : null,
          rooms: player ? roomsFor(player.id) : [],
          auth: {
            google: !!googleAuth,
            legacyRegistration: !googleAuth || !googleSignupRequired,
            linked: !!(googleAuth && googleForPlayer(player?.id)),
            canRegister: !!(googleAuth && !player && setup?.mode === 'signIn'),
            canLink: !!(googleAuth && player && setup?.mode === 'link' && setup.playerID === player.id),
          },
          ...standings,
        });
      }
      if (method === 'GET' && pathname === '/api/state') {
        return send(200, {
          week,
          player: player ? { nickname: player.nickname, publicLeague: !!player.public_league } : null,
          rooms: player ? roomsFor(player.id) : [],
          activity: player ? db.prepare(`SELECT id, day, provider, category, amount FROM activity WHERE player_id = ? AND day >= ? AND day < ? ORDER BY day DESC, provider`).all(player.id, week.start, week.end) : [],
        });
      }
      if (method === 'GET' && pathname === '/api/leaderboard') {
        const category = url.searchParams.get('category') || 'all';
        if (category !== 'all' && !categories.has(category)) throw problem(400, 'invalidCategory');
        return send(200, { entries: leaderboard(week, player, url.searchParams.get('room'), category) });
      }
      if (method !== 'POST' || !pathname.startsWith('/api/')) throw problem(404, 'missing');
      const data = await payload(request);

      if (pathname === '/api/google/start') {
        if (!googleAuth) throw problem(404, 'missing');
        if (data.mode !== 'signIn' && data.mode !== 'link') throw problem(400, 'invalidRequest');
        if (data.mode === 'signIn' && player) throw problem(409, 'alreadySignedIn');
        if (data.mode === 'link' && !player) throw problem(401, 'signIn');
        if (data.mode === 'link' && googleForPlayer(player.id)) throw problem(409, 'googleAlreadyLinked');
        const state = freshSecret();
        let start;
        try { start = await googleAuth.start(state); }
        catch { throw problem(503, 'googleFailed'); }
        forgetOAuth(request, response);
        const token = holdOAuth('flow', {
          mode: data.mode, state, playerID: player?.id, nonce: start.nonce, verifier: start.verifier,
        }, clock().valueOf());
        response.appendHeader('Set-Cookie', flowCookie(token));
        return send(200, { url: start.url });
      }

      if (pathname === '/api/tokens/sync') {
        const { deviceID } = deviceFor(request);
        if (data.week !== week.start) throw problem(409, 'invalidWeek');
        if (!data.totals || typeof data.totals !== 'object' || Array.isArray(data.totals)) throw problem(400, 'invalidRequest');
        const totals = Object.entries(data.totals);
        for (const [provider, value] of totals) {
          if (!isProvider(provider) || !Number.isSafeInteger(value) || value < 0 || value > 1_000_000_000_000) {
            throw problem(400, 'invalidRequest');
          }
        }
        const write = db.prepare(`
          INSERT INTO token_snapshots VALUES (?, ?, ?, ?, ?)
          ON CONFLICT (device_id, week, provider) DO UPDATE SET tokens = excluded.tokens, updated_at = excluded.updated_at
        `);
        db.exec('BEGIN');
        try {
          for (const [provider, value] of totals) write.run(deviceID, week.start, provider, value, now.toISOString());
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
        return send(200, { ok: true });
      }

      if (pathname === '/api/register') {
        if (player) throw problem(409, 'alreadySignedIn');
        const googleRegistration = googleAuth && setup?.mode === 'signIn';
        if (googleAuth && googleSignupRequired && !googleRegistration) throw problem(403, 'googleRequired');
        const nickname = label(data.nickname, 24);
        if (googleRegistration) {
          const { session, created } = transaction(() => {
            const current = playerForGoogle(setup.subjectKey);
            if (current) return { session: issueSession(current, now.valueOf()), created: false };
            const id = createPlayer(nickname, freshSecret());
            db.prepare('INSERT INTO google_accounts VALUES (?, ?)').run(setup.subjectKey, id);
            return { session: issueSession(id, now.valueOf()), created: true };
          });
          response.appendHeader('Set-Cookie', session);
          forgetOAuth(request, response);
          return send(created ? 201 : 200, {});
        }
        const secret = freshSecret();
        createPlayer(nickname, secret);
        response.setHeader('Set-Cookie', cookie(secret));
        return send(201, { recoveryKey: secret });
      }
      if (pathname === '/api/login') {
        if (typeof data.key !== 'string' || !playerFor(data.key)) throw problem(401, 'badKey');
        revokeSession(request);
        response.setHeader('Set-Cookie', cookie(data.key));
        forgetOAuth(request, response);
        return send(200, {});
      }
      if (pathname === '/api/logout') {
        revokeSession(request);
        response.setHeader('Set-Cookie', cookie(''));
        forgetOAuth(request, response);
        return send(200, {});
      }
      if (!player) throw problem(401, 'signIn');

      switch (pathname) {
        case '/api/google/link': {
          if (!googleAuth) throw problem(404, 'missing');
          if (setup?.mode !== 'link' || setup.playerID !== player.id) throw problem(403, 'googleRequired');
          transaction(() => {
            const previous = googleForPlayer(player.id)?.subject_key;
            const owner = playerForGoogle(setup.subjectKey);
            if ((previous && previous !== setup.subjectKey) || (owner && owner !== player.id)) {
              throw problem(409, 'googleConflict');
            }
            if (!previous) db.prepare('INSERT INTO google_accounts VALUES (?, ?)').run(setup.subjectKey, player.id);
          });
          forgetOAuth(request, response);
          return send(200, {});
        }
        case '/api/preferences': {
          if (!validPreferences(data)) throw problem(400, 'invalidPreferences');
          db.prepare(`
            INSERT INTO ui_preferences (player_id, first_ai, second_ai, home) VALUES (?, ?, ?, ?)
            ON CONFLICT (player_id) DO UPDATE SET first_ai = excluded.first_ai, second_ai = excluded.second_ai, home = excluded.home
          `).run(player.id, ...data.pinned, data.home);
          return send(200, {});
        }
        case '/api/tokens/devices/create': {
          const name = label(data.name, 32);
          const count = db.prepare('SELECT COUNT(*) AS count FROM token_devices WHERE player_id = ?').get(player.id).count;
          if (count >= 20) throw problem(409, 'deviceLimit');
          const key = randomBytes(32).toString('hex');
          db.prepare('INSERT INTO token_devices VALUES (?, ?, ?, ?)').run(randomUUID(), player.id, name, digest(key));
          return send(201, { key });
        }
        case '/api/tokens/devices/remove': {
          if (typeof data.id !== 'string') throw problem(400, 'invalidRequest');
          db.prepare('DELETE FROM token_devices WHERE id = ? AND player_id = ?').run(data.id, player.id);
          return send(200, {});
        }
        case '/api/public': {
          if (typeof data.enabled !== 'boolean') throw problem(400, 'invalidRequest');
          db.prepare('UPDATE players SET public_league = ? WHERE id = ?').run(+data.enabled, player.id);
          return send(200, {});
        }
        case '/api/activity': {
          const provider = label(data.provider, 32);
          const { category, day, amount } = data;
          if (!categories.has(category)) throw problem(400, 'invalidCategory');
          const date = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T00:00:00Z`) : null;
          if (!date || !Number.isFinite(date.valueOf()) || dayString(date) !== day || day < week.start || day > week.today) throw problem(400, 'invalidDay');
          if (!Number.isInteger(amount) || amount < 1 || amount > 10000) throw problem(400, 'invalidAmount');
          db.prepare(`INSERT INTO activity (id, player_id, day, provider, category, amount) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (player_id, day, provider, category) DO UPDATE SET amount = excluded.amount
          `).run(randomUUID(), player.id, day, provider, category, amount);
          return send(200, {});
        }
        case '/api/activity/delete': {
          if (typeof data.id !== 'string') throw problem(400, 'invalidRequest');
          db.prepare('DELETE FROM activity WHERE id = ? AND player_id = ?').run(data.id, player.id);
          return send(200, {});
        }
        case '/api/rooms/create': {
          const name = label(data.name, 32);
          const code = randomBytes(8).toString('hex');
          db.exec('BEGIN');
          try {
            db.prepare('INSERT INTO rooms VALUES (?, ?, ?)').run(code, name, player.id);
            db.prepare('INSERT INTO members VALUES (?, ?)').run(code, player.id);
            db.exec('COMMIT');
          } catch (error) {
            db.exec('ROLLBACK');
            throw error;
          }
          return send(201, { code });
        }
        case '/api/rooms/join': {
          const code = typeof data.code === 'string' ? data.code.trim().toLowerCase() : '';
          if (!db.prepare('SELECT 1 FROM rooms WHERE code = ?').get(code)) throw problem(404, 'roomMissing');
          db.prepare('INSERT OR IGNORE INTO members VALUES (?, ?)').run(code, player.id);
          return send(200, { code });
        }
        case '/api/rooms/leave': {
          if (typeof data.code !== 'string') throw problem(400, 'invalidRequest');
          db.prepare('DELETE FROM members WHERE room_code = ? AND player_id = ?').run(data.code, player.id);
          return send(200, {});
        }
        case '/api/account/delete': {
          db.prepare('DELETE FROM players WHERE id = ?').run(player.id);
          response.setHeader('Set-Cookie', cookie(''));
          forgetOAuth(request, response);
          return send(200, {});
        }
        default: throw problem(404, 'missing');
      }
    } catch (error) {
      if (!error.status) console.error('League request failed', error.name);
      if (!response.headersSent) send(error.status ?? 500, { error: error.code ?? 'serverError' });
      else response.end();
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 4173);
  const googleAuth = googleAuthFromEnv(process.env);
  const server = createLeague({
    filename: process.env.LEAGUE_DB ?? './data/league.sqlite',
    secureCookies: process.env.SECURE_COOKIES === '1',
    publicOrigin: process.env.PUBLIC_ORIGIN,
    googleAuth,
    googleSignupRequired: !!googleAuth && process.env.GOOGLE_SIGNUP_REQUIRED !== '0',
  })
    .listen(port, host, () => console.log(`League of AI: http://${host}:${port}`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
}
