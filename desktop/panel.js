import { providers } from '../public/providers.mjs';

const ko = {
  setup: '웹에서 기기 연결 키를 만든 뒤 붙여넣으세요. 연결하면 터미널 없이 토큰 합계가 동기화돼요.',
  key: '기기 연결 키', connect: '연결', hide: '닫기', notConnected: '기기 연결 필요',
  site: '웹 리그 · 설정', disconnect: '이 앱 연결 끊기', onLogin: '로그인 시 실행',
  sessionKey: 'Linux에서는 앱을 종료하면 다음 실행 때 같은 기기 키를 다시 입력해야 해요.', quit: '종료',
  syncing: '백그라운드 동기화 중', waiting: '지원 로그 대기 중', partial: '일부 로컬 로그를 읽지 못했어요.',
  offline: '서버 연결 실패 · 마지막 수신 기록', oldServer: '리그 서버 업데이트가 필요해요.',
  badDevice: '기기 키가 없거나 해제됐어요.', credentials: '기기 연결 키 64자리를 확인하세요.',
  storage: '기기 키를 저장하거나 읽을 수 없어요.', loginUnavailable: '시스템에서 자동 실행을 설정하지 못했어요.',
  weekly: '이번 주 · 전체 리그 순위', tokens: '토큰', noRank: '순위 없음', private: '비공개', noLogs: '기록 없음',
};
const en = {
  setup: 'Create a device key on the web and paste it here. Token totals then sync without a terminal.',
  key: 'Device key', connect: 'Connect', hide: 'Hide', notConnected: 'Connect a device',
  site: 'Web league & settings', disconnect: 'Unlink this app', onLogin: 'Start at login',
  sessionKey: 'On Linux, enter the same device key again after quitting the app.', quit: 'Quit',
  syncing: 'Syncing in the background', waiting: 'Waiting for supported logs', partial: 'Some local logs could not be read.',
  offline: 'Connection lost · last received data', oldServer: 'The league server needs an update.',
  badDevice: 'This device key is invalid or revoked.', credentials: 'Check the 64-character device key.',
  storage: 'The device key could not be saved or read.', loginUnavailable: 'Could not set the system login item.',
  weekly: 'This week · Global ranks', tokens: 'tokens', noRank: 'Unranked', private: 'Private', noLogs: 'No logs yet',
};
const korean = navigator.language.toLowerCase().startsWith('ko');
const t = (id) => (korean ? ko : en)[id] ?? (korean ? ko : en).offline;
document.documentElement.lang = korean ? 'ko' : 'en';
document.querySelectorAll('[data-label]').forEach((item) => { item.textContent = t(item.dataset.label); });
const $ = (id) => document.getElementById(id);
const create = (tag, value, cls) => {
  const item = document.createElement(tag);
  if (value) item.textContent = value;
  if (cls) item.className = cls;
  return item;
};
const number = (value) => new Intl.NumberFormat(korean ? 'ko' : 'en').format(value);
let cardKey;
let current;

function render(state) {
  current = state;
  $('status').textContent = t(state.status);
  $('connect').hidden = state.connected;
  $('connected').hidden = !state.connected;
  $('disconnect').hidden = !state.connected && !state.loadError;
  $('start').hidden = !state.loginSupported;
  $('session-key').hidden = !state.sessionKeyOnly;
  $('quit').hidden = !state.sessionKeyOnly;
  $('login').checked = state.login;
  if (!state.connected) return;

  const totals = new Map(state.totals.map((entry) => [entry.provider, entry.tokens]));
  const nextCardKey = JSON.stringify([state.preferences.pinned, state.ranks, [...totals], state.publicLeague]);
  if (cardKey === nextCardKey) return;
  cardKey = nextCardKey;
  $('cards').replaceChildren(...state.preferences.pinned.map((id) => {
    const tool = providers.find((item) => item.id === id);
    const card = create('button', null, 'card');
    card.type = 'button';
    card.onclick = () => void window.league.open(id);
    const title = create('span', null, 'tool');
    title.append(create('span', tool.glyph, 'glyph'), create('span', tool.name));
    const summary = create('span', null, 'summary');
    const tokens = totals.get(id);
    const rank = state.ranks[id];
    summary.append(create('strong', tokens == null ? t('noLogs') : number(tokens) + ' ' + t('tokens')),
      create('span', rank != null ? '#' + number(rank) : t(state.publicLeague === false ? 'private' : 'noRank'), 'rank'));
    card.append(title, summary);
    return card;
  }));
}

async function update(button, action) {
  button.disabled = true;
  $('error').hidden = true;
  try {
    const result = await action();
    if (result.error) {
      $('error').textContent = t(result.error);
      $('error').hidden = false;
      if (current) $('login').checked = current.login;
      return false;
    }
    render(result);
    return true;
  } finally { button.disabled = false; }
}

$('hide').setAttribute('aria-label', t('hide'));
$('connect').onsubmit = (event) => {
  event.preventDefault();
  const input = $('key');
  void update(event.submitter, () => window.league.connect(input.value)).then((saved) => { if (saved) input.value = ''; });
};
$('disconnect').onclick = (event) => void update(event.currentTarget, () => window.league.disconnect());
$('login').onchange = (event) => {
  const checkbox = event.currentTarget;
  void update(checkbox, () => window.league.login(checkbox.checked));
};
$('site').onclick = () => void window.league.open();
$('hide').onclick = () => void window.league.hide();
$('quit').onclick = () => void window.league.quit();
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') void window.league.hide(); });
window.league.onUpdate(render);
void window.league.state().then(render);
