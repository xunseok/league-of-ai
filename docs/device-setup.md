# 기기 연결 · Device setup

[한국어](#한국어) · [English](#english)

## 한국어

**Codex, Claude Code, Gemini CLI 또는 OpenCode를 쓰는 컴퓨터**에서 설정하세요. 데스크톱 앱에서는 Node.js를 따로 설치할 필요가 없고, 터미널 수집기에는 Node.js 24 이상이 필요합니다.

### 1. 계정과 기기 연결 키 만들기

1. [리그오브 에이아이](https://league.tokenfuel.app/)를 열고 **연결 및 설정**을 누릅니다.
2. 닉네임으로 프로필을 만들고 **복구 키**를 보관합니다. 기존 프로필이 있다면 같은 화면에서 복구 키로 로그인합니다.
3. **기기 연결**에 `Mac mini`, `노트북`처럼 구분할 이름을 적고 **연결 키 만들기**를 누릅니다.
4. 표시된 **기기 연결 키**를 보관합니다.

복구 키는 계정 로그인용이고, 기기 연결 키는 해당 컴퓨터의 토큰 동기화에 사용합니다. 둘 다 GitHub, 채팅, 화면 캡처에 공개하지 마세요.

### 2. 데스크톱 앱 또는 터미널 수집기 연결하기

Mac의 메뉴바·Windows의 알림 영역(시계 옆, 필요하면 **숨겨진 아이콘 표시**)에서 **League of AI**를 열고 기기 연결 키를 붙여넣습니다. **로그인 시 실행**을 켜면 다음 로그인에도 자동으로 수집합니다. 터미널 수집기에서 옮겨오면 기존 터미널 수집기를 종료한 후 **같은 기기 키**를 사용하세요. 새 키를 만들면 기존 기록과 중복될 수 있습니다. 데스크톱 앱과 서버가 모두 이 버전이어야 하며, 앱 빌드 방법은 [README](../README.md#메뉴바--windows-알림-영역--desktop-tray)에 있습니다.

데스크톱 앱 대신 터미널을 쓰려면 웹의 **수집기 다운로드**로 `collector.mjs`를 받은 뒤 아래 명령을 실행합니다. 다운로드 위치가 다르면 첫 줄의 폴더를 바꾸세요.

macOS / Linux

```sh
cd ~/Downloads
node collector.mjs https://league.tokenfuel.app
```

Windows PowerShell

```powershell
cd "$env:USERPROFILE\Downloads"
node .\collector.mjs https://league.tokenfuel.app
```

`기기 연결 키 / Device key:`가 나오면 **기기 연결 키**를 붙여넣고 Enter를 누릅니다. 수집기를 켜둔 동안 약 15초마다 토큰 합계가 동기화됩니다. 종료하려면 `Ctrl+C`를 누르고, 다시 시작할 때는 같은 명령과 같은 키를 사용하세요.

### 3. 토큰과 순위 확인하기

- **연결 및 설정 → 대표 AI**에서 AI 두 개와 홈 리그 하나를 고릅니다. 홈은 대표 리그 하나만 보여주고, **AI별 리그 보기**에서 각각 비교할 수 있습니다. 데스크톱은 대표 AI의 전체 리그 순위를 보여줍니다. 집계 기간은 UTC 기준 월요일부터 일요일까지입니다.
- 전체 순위에 참여하려면 **연결 및 설정 → 리그 → 전체 리그에 내 순위 공개**를 켭니다. 친구 리그는 초대 코드로 참여할 수 있습니다.
- 컴퓨터가 여러 대라면 **같은 프로필**을 사용하고 **컴퓨터마다 다른 기기 연결 키**를 만드세요. 계정 하나에 합산됩니다. 같은 로그를 여러 기기에서 동기화하면 중복 집계될 수 있습니다.

**숫자가 안 보이면** 수집기를 켜둔 상태에서 지원 도구로 한 번 작업을 마치고 대시보드를 확인하세요. 이번 주에 지원되는 로컬 기록이 없으면 숫자가 비어 있을 수 있습니다. 브라우저 채팅은 집계하지 않으며, Windows 트레이 앱은 WSL 내부 로그를 자동으로 읽지 않습니다.

서버로 보내는 사용 정보는 AI별 주간 토큰 합계입니다. 프롬프트, 답변, 코드와 로그 경로는 기기에 남습니다. **기기 해제**를 누르면 해당 기기가 올린 점수도 삭제됩니다.

## English

Set up each computer where you **use Codex, Claude Code, Gemini CLI, or OpenCode**. The desktop app bundles its runtime. The command-line collector requires Node.js 24 or later.

### 1. Create a profile and a device key

1. Open [League of AI](https://league.tokenfuel.app/) and select **Connections & settings**.
2. Create a nickname and save the **recovery key**. If you already have a profile, use its recovery key to sign in.
3. Under **Device connections**, enter a name such as `Mac mini` or `Laptop`, then select **Create device key**.
4. Save the **device key**.

The recovery key signs you into your profile. The device key authorizes token sync from that computer. Keep both out of GitHub, chat, and screenshots.

### 2. Connect in the tray app or terminal

Open **League of AI** in the Mac menu bar or the Windows notification area by the clock (check hidden icons if needed), then paste your device key. Enable **Start at login** to resume automatically after signing in. When switching from the terminal on the same computer, stop the old collector and **reuse that computer’s device key** to avoid double-counting. The desktop app and server both need the current version. See [README](../README.md) for build instructions.

If using the terminal instead, select **Download collector** in the web settings. Run these commands from the download folder. Adjust the first line if needed.

macOS / Linux

```sh
cd ~/Downloads
node collector.mjs https://league.tokenfuel.app
```

Windows PowerShell

```powershell
cd "$env:USERPROFILE\Downloads"
node .\collector.mjs https://league.tokenfuel.app
```

At the `Device key:` prompt, paste the **device key** and press Enter. Totals sync roughly every 15 seconds while the collector is running. Press `Ctrl+C` to stop. To resume later, run the same command and use the same key.

### 3. Check your usage and rank

- In **Connections & settings → Pinned AI tools**, select two tools and one Home league. Home shows one board; use **Browse AI leagues** for the others. The desktop app shows global ranks for your pinned tools. Weeks run Monday through Sunday in UTC.
- To appear on the global board, turn on **Show my rank in the global league** under **Connections & settings → Leagues**. You can also join a friend league with an invite code.
- Use **one profile and a separate device key per computer**. The totals add up under the same profile. Syncing the same logs from multiple devices can double-count them.

**If no numbers appear**, leave the collector running and finish a task with a supported tool. Totals appear once the collector finds supported local logs for this week. Browser chats aren't counted, and the Windows tray app doesn't automatically read logs inside WSL.

The collector sends weekly token totals per tool. Prompts, responses, code, and log paths stay on your device. Disconnecting a device deletes the totals it uploaded.
