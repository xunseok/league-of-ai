import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const interval = 15_000;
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
    if (provider === 'codex' ? !line.includes('"token_count"') : !line.includes('"usage"')) continue;
    let item;
    try { item = JSON.parse(line); } catch { continue; }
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
}

async function* findLogs(directory, provider, depth = 0) {
  if (depth > 12) return;
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  for (const entry of entries) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) yield* findLogs(file, provider, depth + 1);
    if (entry.isFile() && entry.name.endsWith('.jsonl') && (provider !== 'codex' || basename(file).startsWith('rollout-'))) yield file;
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
          const stream = createReadStream(file, { encoding: 'utf8' });
          entry = { fingerprint, ...await readUsage(jsonLines(stream), provider, firstDay, lastDay) };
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

async function run() {
  const rawUrl = process.argv[2] ?? 'http://127.0.0.1:4173';
  const base = new URL(rawUrl);
  if (base.username || base.password || base.search || base.hash || base.pathname !== '/' ||
    !(base.protocol === 'https:' || (base.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)))) {
    throw new Error('공식 리그 HTTPS 주소 또는 로컬 주소가 필요합니다. / Use the league HTTPS or loopback URL.');
  }
  let key = process.env.LEAGUE_DEVICE_KEY;
  if (!key) {
    const terminal = createInterface({ input: process.stdin, output: process.stdout, historySize: 0 });
    try { key = (await terminal.question('기기 연결 키 / Device key: ')).trim(); }
    finally { terminal.close(); }
  }
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('기기 연결 키를 확인하세요. / Check your device key.');

  const codex = process.env.CODEX_HOME ?? join(homedir(), '.codex');
  const claude = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude');
  const providers = [
    ['codex', [join(codex, 'sessions'), join(codex, 'archived_sessions')], new Map()],
    ['claude-code', [join(claude, 'projects')], new Map()],
  ];
  let lastStatus = '';
  while (true) {
    const now = new Date();
    const totals = {};
    for (const [provider, directories, cache] of providers) {
      try {
        const count = await scanProvider(provider, directories, now, cache);
        if (count !== null && validCount(count) && count <= 1_000_000_000_000) totals[provider] = count;
      } catch {
        console.warn(provider + ': 로컬 로그를 읽지 못했어요. / Could not read local logs.');
      }
    }
    try {
      const response = await fetch(new URL('/api/tokens/sync', base), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ week: weekStart(now), totals }),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 401) throw new Error('badDevice');
      if (!response.ok) throw new Error('syncFailed');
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
