# 기기 연결 · Device setup

[한국어](#한국어) · [English](#english)

## 한국어

**Codex 또는 Claude Code를 사용하는 컴퓨터**에서 설정하세요. Node.js 24 이상이 필요합니다. 명령 창에서 `node --version`으로 확인할 수 있습니다.

### 1. 계정과 기기 연결 키 만들기

1. [리그오브 에이아이](https://league.tokenfuel.app/)를 열고 **연결 및 설정**을 누릅니다.
2. 닉네임으로 프로필을 만들고 **복구 키**를 보관합니다. 기존 프로필이 있다면 같은 화면에서 복구 키로 로그인합니다.
3. **기기 연결**에 `Mac mini`, `노트북`처럼 구분할 이름을 적고 **연결 키 만들기**를 누릅니다.
4. 표시된 **기기 연결 키**를 보관하고 **수집기 다운로드**를 눌러 `collector.mjs`를 받습니다.

복구 키는 계정 로그인용이고, 기기 연결 키는 해당 컴퓨터의 토큰 동기화에 사용합니다. 둘 다 GitHub, 채팅, 화면 캡처에 공개하지 마세요.

### 2. 수집기 실행하기

`collector.mjs`를 다운로드한 폴더에서 아래 명령을 실행합니다. 다운로드 위치가 다르면 첫 줄의 폴더를 바꾸세요.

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

- 대시보드의 **내 사용량**에서 이번 주 Codex·Claude Code 토큰 합계를 확인합니다. 집계 기간은 UTC 기준 월요일부터 일요일까지입니다.
- 전체 순위에 참여하려면 **연결 및 설정 → 리그 → 전체 리그에 내 순위 공개**를 켭니다. 친구 리그는 초대 코드로 참여할 수 있습니다.
- 컴퓨터가 여러 대라면 **같은 프로필**을 사용하고 **컴퓨터마다 다른 기기 연결 키**를 만드세요. 계정 하나에 합산됩니다. 같은 로그를 여러 기기에서 동기화하면 중복 집계될 수 있습니다.

**숫자가 안 보이면** 수집기를 켜둔 상태에서 해당 컴퓨터의 Codex 또는 Claude Code로 작업 한 건을 끝내고 대시보드를 확인하세요. 이번 주에 지원되는 로컬 로그가 없으면 숫자가 비어 있을 수 있습니다. ChatGPT·Claude 웹 채팅은 현재 수집 범위 밖입니다.

서버로 보내는 사용 정보는 AI별 주간 토큰 합계입니다. 프롬프트, 답변, 코드와 로그 경로는 기기에 남습니다. **기기 해제**를 누르면 해당 기기가 올린 점수도 삭제됩니다.

## English

Set up the collector on each computer where you **use Codex or Claude Code**. It requires Node.js 24 or newer. Check with `node --version` in a terminal.

### 1. Create a profile and a device key

1. Open [League of AI](https://league.tokenfuel.app/) and select **Connections & settings**.
2. Create a nickname and save the **recovery key**. If you already have a profile, use its recovery key to sign in.
3. Under **Device connections**, enter a name such as `Mac mini` or `Laptop`, then select **Create device key**.
4. Save the **device key** and select **Download collector** to get `collector.mjs`.

The recovery key signs you into your profile. The device key authorizes token sync from that computer. Keep both out of GitHub, chat, and screenshots.

### 2. Run the collector

Run the commands from the folder where you saved `collector.mjs`. Use the actual folder if it differs from Downloads.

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

- **My usage** shows your Codex and Claude Code totals for the current week, Monday through Sunday in UTC.
- To appear on the global board, turn on **Show my rank in the global league** under **Connections & settings → Leagues**. You can also join a friend league with an invite code.
- Use **one profile and a separate device key per computer**. The totals add up under the same profile. Syncing the same logs from multiple devices can double-count them.

**If no numbers appear**, leave the collector running, finish a Codex or Claude Code task on that computer, and check the dashboard. Totals may stay blank until the collector finds a supported local log for the current week. ChatGPT and Claude browser chats are outside the current coverage.

The collector sends weekly token totals per tool. Prompts, responses, code, and log paths stay on your device. Disconnecting a device deletes the totals it uploaded.
