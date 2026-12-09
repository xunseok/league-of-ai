import { defaultPreferences, isProvider, providers as sources } from './providers.mjs';

const ko = {
  brand: '리그오브 에이아이', title: '토큰 사용량', mine: '내 사용량', standings: '주간 순위',
  coverage: '지원되는 도구에 기록된 토큰 기준 · 브라우저 채팅은 집계하지 않아요.',
  settings: '연결 및 설정', close: '닫기', nickname: '닉네임', createProfile: '프로필 만들기',
  existing: '기존 프로필로 로그인', recoveryKey: '복구 키', signIn: '로그인',
  recoveryNote: '다른 브라우저에서 로그인하려면 이 키가 필요해요. 지금 저장해 두세요.',
  devices: '기기 연결', deviceNote: 'Mac 메뉴바 또는 Windows 작업 표시줄 앱에 기기 연결 키를 입력하세요. 토큰 합계만 동기화됩니다.',
  deviceName: '기기 이름', makeKey: '연결 키 만들기', deviceKey: '기기 연결 키', download: '수집기 다운로드',
  collectorNote: 'Node.js 24 이상에서 수집기를 내려받고, 다운로드한 폴더의 터미널에서 아래 명령을 실행한 뒤 키를 붙여넣으세요.',
  leagues: '리그', publicToggle: '전체 리그에 내 순위 공개', roomName: '친구 리그 이름', create: '만들기',
  invite: '초대 코드', join: '참여', leave: '나가기', logOut: '로그아웃', deleteProfile: '프로필 삭제',
  all: '전체', global: '전체 리그', tokens: '토큰', rank: '순위', myRank: '내 순위', me: '나',
  signedOut: '프로필을 연결하세요', waiting: '로그 대기 중', disabled: '미연결', received: '동기화 중',
  stale: '업데이트 대기 중', updated: '최근 수신', unranked: '집계된 순위 없음', private: '전체 리그에 비공개',
  empty: '이번 주 등록된 토큰이 없어요.', remove: '해제', roomSelect: '리그 선택', sourceSelect: 'AI 선택',
  confirmRemove: '이 기기의 수집을 중단하고 기기에서 동기화한 토큰을 삭제할까요?',
  confirmDelete: '프로필과 기록을 삭제할까요? 내가 만든 친구 리그도 삭제됩니다.',
  invalidLabel: '문자, 숫자, 공백과 일반적인 기호를 사용하세요.', badKey: '복구 키를 확인하세요.',
  nicknameTaken: '이미 사용 중인 별명이에요. 다른 별명을 입력하세요.',
  googleSignIn: 'Google 계정으로 로그인', googleAccount: 'Google 계정', googleLink: 'Google 계정 연결',
  googleLegacyHint: '기존 프로필이 있다면 먼저 복구 키로 로그인한 다음 Google 계정을 연결하세요.',
  googlePreview: 'Google 로그인을 시험 운영 중이에요. 당분간 기존 가입 방식도 사용할 수 있어요.',
  googleChooseNickname: 'Google 계정 확인이 끝났어요. 새 프로필에 쓸 별명을 정하세요.',
  googleSignedIn: 'Google 계정으로 로그인했어요.', googleLinked: 'Google 계정이 이 프로필에 연결됐어요.',
  googleLinkHint: '지금 기록과 친구 리그를 유지하면서 Google 계정을 연결할 수 있어요.',
  googleConfirm: 'Google 계정을 확인했어요. 아래 버튼을 누르면 현재 프로필과 연결됩니다.',
  googleApprove: '이 프로필에 연결하기', googleAlreadyLinked: '이미 Google 계정이 연결된 프로필이에요.',
  googleChooseOther: '다른 Google 계정 선택',
  googleCancelled: 'Google 로그인을 취소했어요.',
  googleFailed: 'Google 인증을 완료하지 못했어요. 다시 시도하세요.',
  googleRequired: '먼저 Google 계정을 확인해 주세요. 인증이 만료됐다면 다시 시도하세요.',
  googleConflict: '이 Google 계정은 다른 프로필에 연결돼 있어요. 계정이나 기록은 합치지 않았어요.',
  googleBusy: '로그인 요청이 많아요. 잠시 후 다시 시도하세요.',
  roomMissing: '리그 또는 초대 코드를 확인하세요.', deviceLimit: '연결할 수 있는 기기 수에 도달했어요.',
  generic: '연결을 확인하고 다시 시도하세요.', retry: '서버 연결이 끊겼어요. 표시된 값은 마지막 기록이에요.',
  loading: '불러오는 중…', storageHint: '받은 토큰 합계는 기기별로 합산돼요.',
  allBoards: 'AI별 리그 보기', home: '홈', homeBoard: '홈에 표시할 리그', picks: '대표 AI',
  first: '첫 번째 AI', second: '두 번째 AI', save: '저장', saved: '대표 AI와 홈 리그를 저장했어요.',
  invalidPreferences: '서로 다른 AI 두 개를 선택하세요.', preferencesNote: '대표 AI 두 개는 홈과 데스크톱에서 함께 보여요. 다른 AI 사용량도 계속 집계돼요.',
  desktopGuide: 'Mac · Windows 연결 방법', noRank: '순위 없음',
};
const en = {
  brand: 'League of AI', title: 'Token usage', mine: 'My usage', standings: 'Weekly standings',
  coverage: 'Counts come from supported local tools. Browser chats aren’t counted.',
  settings: 'Connections & settings', close: 'Done', nickname: 'Nickname', createProfile: 'Create profile',
  existing: 'Sign in to an existing profile', recoveryKey: 'Recovery key', signIn: 'Sign in',
  recoveryNote: 'Save this key now. You’ll need it to sign in from another browser.',
  devices: 'Device connections', deviceNote: 'Enter a device key in the Mac menu bar or Windows tray app. Only token totals sync.',
  deviceName: 'Device name', makeKey: 'Create device key', deviceKey: 'Device key', download: 'Download collector',
  collectorNote: 'With Node.js 24 or newer, download the collector, run this command in its folder, and paste the key when prompted.',
  leagues: 'Leagues', publicToggle: 'Show my rank in the global league', roomName: 'Friend league name', create: 'Create',
  invite: 'Invite code', join: 'Join', leave: 'Leave', logOut: 'Sign out', deleteProfile: 'Delete profile',
  all: 'All', global: 'Global league', tokens: 'tokens', rank: 'Rank', myRank: 'My rank', me: 'you',
  signedOut: 'Connect your profile', waiting: 'Waiting for logs', disabled: 'Not connected', received: 'Syncing',
  stale: 'Waiting for update', updated: 'Last received', unranked: 'Unranked', private: 'Hidden from global',
  empty: 'No token activity on this board yet.', remove: 'Disconnect', roomSelect: 'Choose a league', sourceSelect: 'Choose an AI',
  confirmRemove: 'Disconnect this device and delete the tokens synced from it?',
  confirmDelete: 'Delete your profile and records? Any leagues you created will also be deleted.',
  invalidLabel: 'Use letters, numbers, spaces, and ordinary punctuation.', badKey: 'Check your recovery key.',
  nicknameTaken: 'That nickname is already in use. Choose another one.',
  googleSignIn: 'Sign in with Google', googleAccount: 'Google Account', googleLink: 'Connect a Google Account',
  googleLegacyHint: 'Already have a profile? Sign in with its recovery key first, then connect Google.',
  googlePreview: 'Google sign-in is in preview. Nickname-only sign-up is still available for now.',
  googleChooseNickname: 'Google confirmed your account. Choose a nickname for your new profile.',
  googleSignedIn: 'Signed in with Google.', googleLinked: 'Your Google Account is connected to this profile.',
  googleLinkHint: 'Connect Google without losing your activity or friend leagues.',
  googleConfirm: 'Google confirmed your account. Confirm below to connect it to this profile.',
  googleApprove: 'Connect to this profile', googleAlreadyLinked: 'This profile is already connected to Google.',
  googleChooseOther: 'Choose another Google Account',
  googleCancelled: 'You cancelled Google sign-in.',
  googleFailed: 'Google sign-in could not be completed. Try again.',
  googleRequired: 'Confirm your Google Account first. If verification expired, try again.',
  googleConflict: 'That Google Account belongs to another profile. No accounts or records were merged.',
  googleBusy: 'Too many sign-in requests. Try again shortly.',
  roomMissing: 'Check the league or invite code.', deviceLimit: 'You’ve reached the connected device limit.',
  generic: 'Check your connection and try again.', retry: 'Connection lost. Showing the last received data.',
  loading: 'Loading…', storageHint: 'Token totals are added across devices.',
  allBoards: 'Browse AI leagues', home: 'Home', homeBoard: 'League shown on Home', picks: 'Pinned AI tools',
  first: 'First AI', second: 'Second AI', save: 'Save', saved: 'Your pinned AI tools and Home league are saved.',
  invalidPreferences: 'Choose two different AI tools.', preferencesNote: 'Your two picks appear on Home and desktop. Other supported tools still sync.',
  desktopGuide: 'Mac and Windows setup', noRank: 'Unranked',
};
const $ = (id) => document.getElementById(id);
const node = (tag, text, cls) => {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (cls) element.className = cls;
  return element;
};
let lang = localStorage.getItem('league-language') === 'en' ? 'en' : 'ko';
let state;
let room = '';
const route = () => {
  const params = new URLSearchParams(location.search);
  const id = params.get('ai');
  return { browsing: params.has('ai'), provider: isProvider(id) ? id : 'codex' };
};
let { browsing, provider } = route();
const selectedBoard = () => browsing ? provider : 'home';
const boardKey = () => room + ':' + selectedBoard();
const boardName = (id) => sources.find((source) => source.id === id)?.name ?? t('global');
let displayedBoard = '';
let usageKey;
let busy = false;
let request = 0;
let offline = false;
let notice;
const t = (key) => (lang === 'ko' ? ko : en)[key];
const number = (value) => new Intl.NumberFormat(lang).format(value);
const time = (value) => new Date(value).toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });

async function api(path, body) {
  const response = await fetch('/api/' + path, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function renderUsage() {
  const totals = new Map(state?.totals.map((entry) => [entry.provider, entry]) ?? []);
  const selected = state?.preferences.pinned ?? defaultPreferences.pinned;
  const fresh = (entry) => !offline && Date.now() - Date.parse(entry.updatedAt) < 60_000;
  const nextKey = JSON.stringify([lang, selected.map((id) => [id, totals.get(id), state?.ranks[id], totals.has(id) && fresh(totals.get(id))]), !!state, !!state?.devices.length, state?.player?.publicLeague, room]);
  if (usageKey !== nextKey) $('providers').replaceChildren(...selected.map((id) => {
    const source = sources.find((tool) => tool.id === id);
    const card = node('a', null, 'provider');
    card.href = '/?ai=' + id;
    card.onclick = (event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(id);
    };
    const title = node('div', null, 'provider-name');
    const icon = node('span', source.glyph, 'provider-icon');
    icon.setAttribute('aria-hidden', 'true');
    title.append(icon, node('span', source.name));
    const entry = totals.get(source.id);
    const amount = node('div', entry ? number(entry.tokens) : t(!state ? 'loading' : state.devices.length ? 'waiting' : 'disabled'), 'provider-amount');
    if (entry) amount.append(node('small', t('tokens')));
    else amount.classList.add('waiting');
    card.append(title, amount);
    const rank = state?.ranks[id];
    const meta = node('div', null, 'provider-meta small');
    meta.append(node('strong', rank == null ? t(state?.player && !room && !state.player.publicLeague ? 'private' : 'noRank') : t('myRank') + ' #' + number(rank)));
    if (entry && !fresh(entry)) meta.append(node('span', t('updated') + ' ' + time(entry.updatedAt), 'muted'));
    card.append(meta);
    return card;
  }));
  usageKey = nextKey;
  const last = [...totals.values()].reduce((latest, entry) => entry.updatedAt > latest ? entry.updatedAt : latest, '');
  $('sync-time').textContent = last ? t('updated') + ' ' + time(last) : '';
  $('connection').textContent = !state ? '' : !state.player ? t('signedOut') : !state.devices.length ? t('disabled') :
    !offline && last && Date.now() - Date.parse(last) < 60_000 ? t('received') : t('stale');
}

function renderBoard() {
  const rank = $('personal-rank');
  rank.replaceChildren();
  if (displayedBoard !== boardKey()) {
    $('board').replaceChildren(node('p', t(offline ? 'generic' : 'loading'), 'empty'));
    return;
  }
  if (state?.player) {
    if (state.rank != null) rank.append(node('strong', '#' + number(state.rank)), node('span', t('myRank') + ' · ' + number(state.population)));
    else rank.textContent = t(!room && !state.player.publicLeague ? 'private' : 'unranked');
  }
  const board = $('board');
  if (!state?.entries.length) {
    board.replaceChildren(node('p', t(state ? 'empty' : 'loading'), 'empty'));
    return;
  }
  const table = node('table');
  const head = table.createTHead().insertRow();
  for (const [key, cls] of [['rank', ''], ['nickname', ''], ['tokens', 'end']]) {
    const col = node('th', t(key), cls);
    col.scope = 'col';
    head.append(col);
  }
  const body = table.createTBody();
  for (const entry of state.entries) {
    const row = body.insertRow();
    if (entry.self) row.className = 'own';
    row.append(node('td', number(entry.rank)), node('td', entry.nickname + (entry.self ? ' · ' + t('me') : '')), node('td', number(entry.tokens), 'end'));
  }
  board.replaceChildren(table);
}

function renderFilters() {
  const group = $('filters');
  if (!group.children.length) {
    for (const entry of sources) {
      const button = node('button', entry.name, 'segment');
      button.type = 'button';
      button.dataset.source = entry.id;
      button.onclick = () => { if (provider !== entry.id) navigate(entry.id); };
      group.append(button);
    }
  }
  group.hidden = !browsing;
  for (const button of group.children) button.setAttribute('aria-pressed', String(browsing && button.dataset.source === provider));
}

function renderSettings() {
  $('welcome').hidden = !!state?.player;
  const auth = state?.auth ?? {};
  $('google-signin-panel').hidden = !auth.google || auth.canRegister === true;
  $('register').hidden = !state || (!!auth.google && !auth.canRegister && !auth.legacyRegistration);
  $('google-register-note').hidden = !auth.canRegister;
  $('google-preview-note').hidden = !auth.google || !auth.legacyRegistration || !!auth.canRegister;
  $('google-account').hidden = !auth.google;
  $('google-link-start').hidden = !!auth.linked;
  $('google-link-start').dataset.text = auth.canLink ? 'googleChooseOther' : 'googleLink';
  $('google-link-confirm').hidden = !auth.canLink;
  $('google-account-note').textContent = t(auth.linked ? 'googleLinked' : auth.canLink ? 'googleConfirm' : 'googleLinkHint');
  $('member-settings').hidden = !state?.player;
  $('public-toggle').checked = !!state?.player?.publicLeague;
  $('profile-name').textContent = state?.player?.nickname ?? '';
  const prefs = state?.preferences ?? defaultPreferences;
  for (const [id, value] of [['first-ai', prefs.pinned[0]], ['second-ai', prefs.pinned[1]], ['home-ai', prefs.home]]) {
    const select = $(id);
    select.replaceChildren(...(id === 'home-ai' ? [new Option(t('global'), 'all')] : []),
      ...sources.map((tool) => new Option(tool.name, tool.id)));
    select.value = value;
  }
  const active = state?.rooms.find((item) => item.code === room);
  $('room-info').hidden = !active;
  $('invite-value').textContent = active?.code ?? '';
  $('device-list').replaceChildren(...(state?.devices ?? []).map((device) => {
    const item = node('li');
    const remove = node('button', t('remove'), 'soft');
    remove.type = 'button';
    remove.setAttribute('aria-label', t('remove') + ' ' + device.name);
    remove.onclick = () => {
      if (window.confirm(t('confirmRemove'))) void act(remove, () => api('tokens/devices/remove', { id: device.id }));
    };
    item.append(node('span', device.name), remove);
    return item;
  }));
}

function render() {
  document.documentElement.lang = lang;
  document.title = t('brand') + ' · League of AI';
  for (const element of document.querySelectorAll('[data-text]')) element.textContent = t(element.dataset.text);
  $('language').textContent = lang === 'ko' ? 'EN' : '한국어';
  $('language').setAttribute('aria-label', lang === 'ko' ? 'Switch to English' : '한국어로 변경');
  $('room-select').setAttribute('aria-label', t('roomSelect'));
  $('filters').setAttribute('aria-label', t('sourceSelect'));
  const options = [new Option(t('global'), ''), ...(state?.rooms ?? []).map((item) => new Option(item.name, item.code))];
  if ([...$('room-select').options].map((item) => item.value + ':' + item.text).join('|') !== options.map((item) => item.value + ':' + item.text).join('|')) {
    $('room-select').replaceChildren(...options);
  }
  $('room-select').value = room;
  $('home-link').hidden = !browsing;
  $('browse-link').hidden = browsing;
  $('usage-panel').hidden = browsing;
  const activeBoard = browsing ? provider : (state?.preferences.home ?? defaultPreferences.home);
  $('league-title').textContent = boardName(activeBoard) + ' · ' + t('standings');
  const week = state?.week;
  if (week) {
    const end = new Date(week.end + 'T00:00:00Z');
    end.setUTCDate(end.getUTCDate() - 1);
    const format = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', timeZone: 'UTC' });
    $('week').textContent = format.formatRange(new Date(week.start + 'T00:00:00Z'), end) + ' · UTC';
  }
  $('page-error').hidden = !offline;
  $('page-error').textContent = t(state ? 'retry' : 'generic');
  $('notice').hidden = !notice;
  $('notice').textContent = notice ? (t(notice) ?? t('generic')) : '';
  renderUsage();
  renderFilters();
  renderBoard();
}

async function refresh({ settings = false } = {}) {
  const id = ++request;
  const params = new URLSearchParams({ provider: selectedBoard() });
  if (room) params.set('room', room);
  try {
    const result = await api('tokens?' + params);
    if (id !== request) return;
    state = result;
    displayedBoard = boardKey();
    offline = false;
    if (settings) renderSettings();
  } catch (error) {
    if (id !== request) return;
    if (error.message === 'roomMissing' && room) {
      room = '';
      return refresh({ settings: true });
    }
    offline = true;
  }
  render();
}

async function act(button, action) {
  if (busy) return;
  busy = true;
  notice = '';
  if (button) button.disabled = true;
  try { await action(); } catch (error) { notice = error.message; }
  finally {
    await refresh({ settings: true });
    if (button) button.disabled = false;
    busy = false;
  }
}

function bind(name, submit) {
  $(name).onsubmit = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    void act(event.submitter, async () => { await submit(values); form.reset(); });
  };
}

bind('register', async (values) => {
  const { recoveryKey } = await api('register', values);
  if (recoveryKey) {
    $('recovery-key').value = recoveryKey;
    $('recovery').hidden = false;
  } else notice = 'googleSignedIn';
});
for (const [button, mode] of [['google-signin', 'signIn'], ['google-link-start', 'link']]) {
  $(button).onclick = (event) => void act(event.currentTarget, async () => {
    const { url } = await api('google/start', { mode });
    location.assign(url);
  });
}
$('google-link-confirm').onclick = (event) => void act(event.currentTarget, async () => {
  await api('google/link', {});
  notice = 'googleLinked';
});
bind('login', ({ key }) => api('login', { key: key.trim() }));
bind('add-device', async (values) => {
  const { key } = await api('tokens/devices/create', values);
  $('device-key').value = key;
  $('device-key-panel').hidden = false;
});
// Saving preferences must not reset the selects after the API response.
$('display-settings').onsubmit = (event) => {
  event.preventDefault();
  const { firstAI, secondAI, home } = Object.fromEntries(new FormData(event.currentTarget));
  void act(event.submitter, async () => {
    await api('preferences', { pinned: [firstAI, secondAI], home });
    notice = 'saved';
  });
};
for (const name of ['create', 'join']) bind(name + '-room', async (values) => { ({ code: room } = await api('rooms/' + name, values)); });
$('public-toggle').onchange = (event) => {
  if (busy) { event.currentTarget.checked = !!state?.player?.publicLeague; return; }
  const enabled = event.currentTarget.checked;
  void act(event.currentTarget, () => api('public', { enabled }));
};
$('room-select').onchange = (event) => { room = event.currentTarget.value; renderBoard(); void refresh({ settings: true }); };
$('leave-room').onclick = (event) => {
  void act(event.currentTarget, async () => { await api('rooms/leave', { code: room }); room = ''; });
};
$('language').onclick = () => {
  lang = lang === 'ko' ? 'en' : 'ko';
  localStorage.setItem('league-language', lang);
  renderSettings();
  render();
};
$('settings').onclick = () => { renderSettings(); $('settings-dialog').showModal(); };
function applyRoute() {
  ({ browsing, provider } = route());
  render();
  void refresh();
}
function navigate(id) {
  history.pushState(null, '', id ? '/?ai=' + id : '/');
  applyRoute();
}
$('home-link').onclick = (event) => {
  if (!event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(null); }
};
$('browse-link').onclick = (event) => {
  if (!event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    navigate(state?.preferences.pinned[0] ?? defaultPreferences.pinned[0]);
  }
};
window.addEventListener('popstate', applyRoute);
$('collector-command').textContent = 'node collector.mjs ' + location.origin;
for (const id of ['recovery-key', 'device-key']) $(id).onclick = (event) => event.currentTarget.select();
function clearKeys() {
  for (const [id, section] of [['recovery-key', 'recovery'], ['device-key', 'device-key-panel']]) {
    $(id).value = '';
    $(section).hidden = true;
  }
}
for (const [button, path] of [['logout', 'logout'], ['delete-account', 'account/delete']]) {
  $(button).onclick = (event) => {
    if (button === 'delete-account' && !window.confirm(t('confirmDelete'))) return;
    void act(event.currentTarget, async () => { await api(path, {}); room = ''; clearKeys(); });
  };
}
const callbackLocation = new URL(location.href);
const callbackNotice = callbackLocation.searchParams.get('google');
if (['googleSignedIn', 'googleChooseNickname', 'googleConfirm', 'googleCancelled', 'googleFailed'].includes(callbackNotice)) {
  notice = callbackNotice;
  callbackLocation.searchParams.delete('google');
  history.replaceState(history.state, '', callbackLocation);
  $('settings-dialog').showModal();
}
render();
void refresh({ settings: true });
setInterval(() => { if (!busy && !document.hidden) void refresh(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!busy && !document.hidden) void refresh(); });
