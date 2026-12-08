# 기기 연결 · Device setup

[한국어](#한국어) · [English](#english)

## 한국어

**Codex, Claude Code, Gemini CLI 또는 OpenCode를 쓰는 컴퓨터**에서 설정하세요. 데스크톱 앱에서는 Node.js를 따로 설치할 필요가 없고, 터미널 수집기에는 Node.js 24 이상이 필요합니다.

### 0. 앱 다운로드와 설치

[GitHub Releases](https://github.com/xunseok/league-of-ai/releases)에서 최신 테스트 릴리스를 열고 **Assets**에서 아래 파일을 고릅니다. 비공개 저장소라 GitHub 로그인과 저장소 접근 권한이 필요합니다. **Source code** 파일은 설치용이 아닙니다.

| 내 컴퓨터 | 받을 파일 이름 끝부분 |
| --- | --- |
| Mac, Apple M 시리즈 | `macOS-arm64.zip` |
| Mac, Intel | `macOS-x64.zip` |
| Windows, Intel·AMD x64 | `Windows-x64.zip` |
| Linux, Intel·AMD x86_64 | `Linux-x64.tar.gz` |
| Linux, ARM64/aarch64 | `Linux-arm64.tar.gz` |

1. **Mac:** 압축을 풀고 `League of AI.app`을 **응용 프로그램**으로 옮겨 엽니다. 실행하면 메뉴바에 아이콘이 생깁니다.
2. **Windows:** ZIP을 **전부 압축 해제**하고 폴더 안의 `League of AI.exe`를 실행합니다. 실행 파일만 다른 폴더로 옮기지 마세요. 시계 옆에 아이콘이 없으면 숨겨진 아이콘을 확인합니다.
3. **Linux:** `.tar.gz`를 풀고 압축이 풀린 폴더에서 `./league-of-ai`를 실행합니다. 트레이가 없는 환경에서도 앱 창에서 연결할 수 있습니다.

Mac은 Apple 공증 전이고 Windows는 배포 서명 전인 테스트 빌드입니다. OS에서 실행이 차단되면 보안 설정을 끄지 말고 아래의 터미널 수집기를 사용하세요. `SHA256SUMS.txt`는 파일 무결성 확인용입니다.

### 1. 계정과 기기 연결 키 만들기

1. [리그오브 에이아이](https://league.tokenfuel.app/)를 열고 **연결 및 설정**을 누릅니다.
2. 닉네임으로 프로필을 만들고 **복구 키**를 보관합니다. 기존 프로필이 있다면 같은 화면에서 복구 키로 로그인합니다.
3. **기기 연결**에 `Mac mini`, `노트북`처럼 구분할 이름을 적고 **연결 키 만들기**를 누릅니다.
4. 표시된 **기기 연결 키**를 보관합니다.

복구 키는 계정 로그인용이고, 기기 연결 키는 해당 컴퓨터의 토큰 동기화에 사용합니다. 둘 다 GitHub, 채팅, 화면 캡처에 공개하지 마세요.

### 2. 데스크톱 앱 또는 터미널 수집기 연결하기

[GitHub Releases](https://github.com/xunseok/league-of-ai/releases)의 **Assets**에서 운영체제별 앱을 받고 압축을 풉니다. 비공개 저장소 접근 권한이 필요합니다. Mac의 메뉴바·Windows의 알림 영역(시계 옆, 필요하면 **숨겨진 아이콘 표시**) 또는 Linux의 앱 창에서 **League of AI**를 열고 기기 연결 키를 붙여넣습니다. Linux는 압축을 푼 폴더에서 `./league-of-ai`를 실행합니다.

Mac과 Windows는 **로그인 시 실행**을 켤 수 있습니다. Linux는 앱을 종료 후 다시 열 때 같은 기기 키를 입력합니다. 터미널 수집기에서 옮겨오면 기존 터미널 수집기를 종료한 후 **같은 기기 키**를 사용하세요. 새 키를 만들면 기존 기록과 중복될 수 있습니다.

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

### 0. Download and install

Open the latest preview under [GitHub Releases](https://github.com/xunseok/league-of-ai/releases) and download from **Assets**, not **Source code**. Sign in with an account that has access to the private repository.

- **Mac:** Pick `macOS-arm64.zip` for Apple silicon or `macOS-x64.zip` for Intel. Extract the ZIP, move `League of AI.app` to **Applications**, and open it.
- **Windows:** Pick `Windows-x64.zip`. Extract the entire folder, then run `League of AI.exe` from it. Check the hidden icons next to the clock if you don't see the app.
- **Linux:** Pick `Linux-x64.tar.gz` for x86_64 or `Linux-arm64.tar.gz` for aarch64. Extract the archive and run `./league-of-ai` from its folder.

The Mac preview is not notarized, and the Windows preview is not distribution-signed. If your OS blocks it, use the command-line collector below instead of turning off protection. Use `SHA256SUMS.txt` to check the downloads.

### 1. Create a profile and a device key

1. Open [League of AI](https://league.tokenfuel.app/) and select **Connections & settings**.
2. Create a nickname and save the **recovery key**. If you already have a profile, use its recovery key to sign in.
3. Under **Device connections**, enter a name such as `Mac mini` or `Laptop`, then select **Create device key**.
4. Save the **device key**.

The recovery key signs you into your profile. The device key authorizes token sync from that computer. Keep both out of GitHub, chat, and screenshots.

### 2. Connect in the tray app or terminal

Download the appropriate build under **Assets** on [GitHub Releases](https://github.com/xunseok/league-of-ai/releases), then extract it. You need access to the private repository. Open **League of AI** in the Mac menu bar, Windows notification area (check hidden icons if needed), or Linux desktop window and paste your device key. On Linux, run `./league-of-ai` from the extracted directory.

On Mac and Windows you can enable **Start at login**. On Linux, enter the same key after quitting and reopening the app. When switching from the terminal on the same computer, stop the old collector and **reuse that computer’s device key** to avoid double-counting.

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
