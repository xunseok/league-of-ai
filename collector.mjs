import { createReadStream } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

export const interval = 15_000;
const isoDay = (date) => date.toISOString().slice(0, 10);
const validCount = (value) => Number.isSafeInteger(value) && value >= 0;

export function weekStart(now) {
  const monday = new Date(now);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  return isoDay(monday);
}

function sumFields(usage, fields) {
  if (!usage || !fields.some((field) => validCount(usage[field]))) return null;
  const values = fields.map((field) => usage[field] ?? 0);
  if (!values.every(validCount)) return null;
  const sum = values.reduce((total, value) => total + value, 0);
  return validCount(sum) ? sum : null;
}

function codexTotal(value) {
  return validCount(value?.total_tokens) ? value.total_tokens : sumFields(value, ['input_tokens', 'output_tokens']);
}

export async function readUsage(lines, provider, firstDay, lastDay) {
  let previous = null;
  let recognized = false;
  const results = new Map();
  for await (const line of lines) {
    if (line.length > 2_000_000) continue;
    const marker = provider === 'codex' ? '"token_count"' : provider === 'gemini-cli' ? '"tokens"' : '"usage"';
    if (!line.includes(marker)) continue;
    let item;
    try { item = JSON.parse(line); } catch { continue; }
    if (provider === 'gemini-cli') {
      recognized = addGemini(item, firstDay, lastDay, results) || recognized;
      continue;
    }
    const timestamp = typeof item?.timestamp === 'string' ? Date.parse(item.timestamp) : NaN;
    if (!Number.isFinite(timestamp)) continue;
    const day = isoDay(new Date(timestamp));
    if (day > lastDay) continue;

    let count;
    let id;
    if (provider === 'codex') {
      if (item.type !== 'event_msg' || item.payload?.type !== 'token_count') continue;
      const usage = item.payload.info;
      const total = codexTotal(usage?.total_token_usage);
      if (total === null) continue;
      recognized = true;
      // Repeated quota updates can retain the last call's usage.
      if (total === previous) continue;
      count = previous === null ? (codexTotal(usage.last_token_usage) ?? total) : total - previous;
      if (count < 0) count = Math.min(total, codexTotal(usage.last_token_usage) ?? total);
      previous = total;
      id = timestamp + ':' + total;
    } else {
      if (item.type !== 'assistant' || typeof item.message?.id !== 'string') continue;
      count = sumFields(item.message.usage, ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens']);
      if (count === null) continue;
      recognized = true;
      id = item.message.id;
    }
    if (day < firstDay || !validCount(count)) continue;
    // A repeated Claude message may carry additional output tokens as streaming finishes.
    results.set(id, Math.max(count, results.get(id) ?? 0));
  }
  return { recognized, results };
}

function addGemini(record, firstDay, lastDay, results) {
  const timestamp = typeof record?.timestamp === 'string' ? Date.parse(record.timestamp) : NaN;
  if (record?.type !== 'gemini' || typeof record.id !== 'string' || !Number.isFinite(timestamp)) return false;
  const day = isoDay(new Date(timestamp));
  if (day < firstDay || day > lastDay) return false;
  const usage = record.tokens;
  // Cached prompt tokens are already part of input. Prefer the provider's reported total.
  const total = validCount(usage?.total) && usage.total > 0 ? usage.total : sumFields(usage, ['input', 'output', 'thoughts', 'tool']);
  if (total === null) return false;
  results.set(record.id, Math.max(total, results.get(record.id) ?? 0));
  return true;
}

async function readGeminiJson(file, firstDay, lastDay, size) {
  const results = new Map();
  if (size > 64_000_000) return { recognized: false, results };
  try {
    const session = JSON.parse(await readFile(file, 'utf8'));
    for (const record of Array.isArray(session?.messages) ? session.messages : []) addGemini(record, firstDay, lastDay, results);
  } catch (error) { if (!(error instanceof SyntaxError)) throw error; }
  return { recognized: results.size > 0, results };
}

async function* jsonLines(stream) {
  let pending = '';
  let overflow = false;
  for await (const chunk of stream) {
    const parts = chunk.split('\n');
    for (const [index, part] of parts.entries()) {
      if (!overflow && pending.length + part.length <= 2_000_000) pending += part;
      else overflow = true;
      if (index === parts.length - 1) break;
      if (!overflow) yield pending;
      pending = '';
      overflow = false;
    }
  }
  if (!overflow && pending) yield pending;
}

async function* findLogs(directory, provider, depth = 0) {
  if (depth > 12) return;
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  for (const entry of entries) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) yield* findLogs(file, provider, depth + 1);
    if (!entry.isFile()) continue;
    if (provider === 'gemini-cli' ? /^session-.+\.jsonl?$/.test(entry.name) :
      entry.name.endsWith('.jsonl') && (provider !== 'codex' || basename(file).startsWith('rollout-'))) yield file;
  }
}

export async function scanProvider(provider, directories, now, cache) {
  const firstDay = weekStart(now);
  const lastDay = isoDay(now);
  const firstTime = Date.parse(firstDay + 'T00:00:00Z');
  const merged = new Map();
  const seen = new Set();
  let recognized = false;
  for (const directory of directories) {
    for await (const file of findLogs(directory, provider)) {
      try {
        const metadata = await stat(file);
        if (metadata.mtimeMs < firstTime) continue;
        seen.add(file);
        const fingerprint = [firstDay, lastDay, metadata.size, metadata.mtimeMs].join(':');
        let entry = cache.get(file);
        if (entry?.fingerprint !== fingerprint) {
          const parsed = provider === 'gemini-cli' && file.endsWith('.json')
            ? await readGeminiJson(file, firstDay, lastDay, metadata.size)
            : await readUsage(jsonLines(createReadStream(file, { encoding: 'utf8' })), provider, firstDay, lastDay);
          entry = { fingerprint, ...parsed };
          cache.set(file, entry);
        }
        recognized ||= entry.recognized;
        for (const [id, count] of entry.results) merged.set(id, Math.max(count, merged.get(id) ?? 0));
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  }
  for (const file of cache.keys()) if (!seen.has(file)) cache.delete(file);
  return recognized ? [...merged.values()].reduce((sum, count) => sum + count, 0) : null;
}

async function geminiDirectories(home) {
  const tmp = join(home, 'tmp');
  try {
    return (await readdir(tmp, { withFileTypes: true })).filter((project) => project.isDirectory())
      .map((project) => join(tmp, project.name, 'chats'));
  } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}

export async function readOpenCode(file, now) {
  try {
    const metadata = await stat(file);
    if (!metadata.isFile()) return null;
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  const { DatabaseSync } = await import('node:sqlite');
  const database = new DatabaseSync(file, { readOnly: true, timeout: 250 });
  try {
    // Count each completed step, not the assistant summary (which can repeat the last step).
    if (!database.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'part'").get()) return null;
    const rows = database.prepare(`
      SELECT json_extract(data, '$.tokens') AS tokens FROM part
      WHERE time_created >= ? AND time_created <= ?
        AND CASE WHEN json_valid(data) THEN json_extract(data, '$.type') = 'step-finish' ELSE 0 END
    `).iterate(Date.parse(weekStart(now) + 'T00:00:00Z'), now.valueOf());
    let total = null;
    for (const row of rows) {
      const usage = row.tokens && JSON.parse(row.tokens);
      if (!usage || typeof usage !== 'object') continue;
      const components = sumFields({ ...usage, read: usage.cache?.read, write: usage.cache?.write },
        ['input', 'output', 'reasoning', 'read', 'write']);
      const count = components ?? (validCount(usage.total) ? usage.total : null);
      if (count !== null) total = (total ?? 0) + count;
    }
    return total;
  } finally { database.close(); }
}

export function leagueURL(rawUrl) {
  const base = new URL(rawUrl);
  if (base.username || base.password || base.search || base.hash || base.pathname !== '/' ||
    !(base.protocol === 'https:' || (base.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)))) {
    throw new Error('공식 리그 HTTPS 주소 또는 로컬 주소가 필요합니다. / Use the league HTTPS or loopback URL.');
  }
  return base;
}

export function createCollector({ home = homedir(), env = process.env, onReadError = () => {} } = {}) {
  const codex = env.CODEX_HOME ?? join(home, '.codex');
  const claude = env.CLAUDE_CONFIG_DIR ?? join(home, '.claude');
  const gemini = join(env.GEMINI_CLI_HOME ?? home, '.gemini');
  const openCode = join(env.XDG_DATA_HOME ?? join(home, '.local', 'share'), 'opencode', 'opencode.db');
  const scans = [
    ['codex', () => [join(codex, 'sessions'), join(codex, 'archived_sessions')], new Map()],
    ['claude-code', () => [join(claude, 'projects')], new Map()],
    ['gemini-cli', () => geminiDirectories(gemini), new Map()],
    ['opencode'],
  ];
  return async (now = new Date()) => {
    const totals = {};
    for (const [provider, directories, cache] of scans) {
      try {
        const count = directories ? await scanProvider(provider, await directories(), now, cache) : await readOpenCode(openCode, now);
        if (validCount(count) && count <= 1_000_000_000_000) totals[provider] = count;
      } catch { onReadError(provider); }
    }
    return totals;
  };
}

export async function deviceRequest(base, key, path, data) {
  return fetch(new URL(path, base), {
    method: data === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: data === undefined ? undefined : JSON.stringify(data),
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
}

async function run() {
  const base = leagueURL(process.argv[2] ?? 'http://127.0.0.1:4173');
  let key = process.env.LEAGUE_DEVICE_KEY;
  if (!key) {
    const terminal = createInterface({ input: process.stdin, output: process.stdout, historySize: 0 });
    try { key = (await terminal.question('기기 연결 키 / Device key: ')).trim(); }
    finally { terminal.close(); }
  }
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('기기 연결 키를 확인하세요. / Check your device key.');

  const collect = createCollector({ onReadError: (provider) => {
    console.warn(provider + ': 로컬 로그를 읽지 못했어요. / Could not read local logs.');
  } });
  let lastStatus = '';
  while (true) {
    const now = new Date();
    const totals = await collect(now);
    try {
      const response = await deviceRequest(base, key, '/api/tokens/sync', { week: weekStart(now), totals });
      // An older self-hosted server can still receive the original two providers.
      const compatible = response.status === 400 && Object.keys(totals).some((id) => !['codex', 'claude-code'].includes(id))
        ? await deviceRequest(base, key, '/api/tokens/sync', { week: weekStart(now), totals: Object.fromEntries(
          Object.entries(totals).filter(([id]) => ['codex', 'claude-code'].includes(id))) })
        : response;
      if (compatible.status === 401) throw new Error('badDevice');
      if (!compatible.ok) throw new Error('syncFailed');
      const status = JSON.stringify(totals);
      if (lastStatus !== status) {
        const display = Object.entries(totals).map(([name, count]) => name + ' ' + count.toLocaleString()).join(' · ');
        console.log(display || '지원되는 이번 주 로그 없음 / No supported logs found this week');
        lastStatus = status;
      }
    } catch (error) {
      if (error.message === 'badDevice') throw new Error('기기 키가 만료되었거나 해제됐어요. / The device key is invalid or revoked.');
      if (process.argv.includes('--once')) throw new Error('동기화 실패. / Sync failed.');
      console.warn('동기화 실패. 다시 시도합니다. / Sync failed. Retrying.');
    }
    if (process.argv.includes('--once')) break;
    await delay(interval);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
