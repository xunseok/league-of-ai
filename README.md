# 리그오브 에이아이 · League of AI

지원되는 AI 개발 도구의 주간 토큰 사용량을 자동 집계하는 리그입니다. 대표 AI 두 개와 홈 리그 하나를 고르고, 전체·AI별·친구 리그에서 순위를 확인하세요.

A weekly token league for supported AI coding tools. Pin two tools and pick one Home league. Compare ranks globally, by tool, or in a friends-only league.

## 실행 · Run

Node.js 24 이상에서 프로젝트 디렉터리 안에서 실행하세요. Windows, macOS, Linux를 지원합니다.

Run these commands from this project directory with Node.js 24 or newer. The server supports Windows, macOS and Linux.

```sh
npm ci --ignore-scripts
npm start
```

브라우저에서 `http://localhost:4173`을 여세요. 테스트는 `npm test`로 실행합니다.

Open `http://localhost:4173` in your browser. Run `npm test` to run the integration checks.

## 서버 배포 · Server deployment

Docker Engine과 Compose가 설치된 Linux 서버에서 사용합니다. 도메인 또는 서브도메인의 DNS를 서버 공인 IP로 연결하고, 서버 방화벽에서 TCP 80과 443을 허용하세요. 앱 포트 4173은 Compose 네트워크 안에서만 사용합니다.

Use a Linux server with Docker Engine and Compose. Point the domain or subdomain at the server's public IP and allow TCP ports 80 and 443 through the firewall. Port 4173 is internal to the Compose network.

1. `.env.example`을 `.env`로 복사하고 `LEAGUE_DOMAIN`에 `https://` 없이 실제 호스트 이름만 입력합니다.
2. 프로젝트 폴더에서 아래 명령을 실행합니다.
3. `https://<설정한-호스트-이름>/api/health`에서 `{"ok":true}`를 확인한 뒤 브라우저로 접속합니다. Caddy가 HTTPS 인증서를 발급하고 갱신합니다.

1. Copy `.env.example` to `.env` and set `LEAGUE_DOMAIN` to the actual hostname without `https://`.
2. Run the commands below from the project directory.
3. Check that `https://<your-hostname>/api/health` returns `{"ok":true}`. Caddy obtains and renews the HTTPS certificate.

```sh
docker compose config --quiet
docker compose up -d --build --wait
docker compose ps
```

업데이트할 때 같은 프로젝트 폴더에서 `docker compose up -d --build --wait`를 다시 실행합니다. 계정과 활동은 `league-data` 볼륨에 남습니다. `docker compose down -v`는 데이터를 삭제합니다. 백업은 서버의 SQLite 온라인 백업 기능 또는 앱을 중지한 상태에서의 볼륨 스냅샷을 사용하세요.

For updates, run `docker compose up -d --build --wait` again from the same directory. Accounts and activity persist in the `league-data` volume. `docker compose down -v` deletes those volumes. Back up the database with SQLite's online backup facility or snapshot the volume while the app is stopped.

## Google 로그인 설정 · Google sign-in setup

기본값은 꺼짐입니다. 활성화하면 **새 프로필은 Google 로그인 후에만 생성**되고, Google 계정 하나당 프로필 하나만 허용합니다. 기존 사용자는 복구 키로 로그인한 뒤 **연결 및 설정 → Google 계정 연결 → 이 프로필에 연결하기**를 누릅니다. 이름, 기기 및 리그는 그대로 유지합니다. Google의 이메일·프로필 사진·액세스 토큰은 저장하지 않습니다.

This feature is off by default. When enabled, a Google Account is required for new profiles, with one profile per Google Account. Existing users sign in with their recovery key first, then choose **Connect a Google Account** and confirm the link. Their nickname, devices and leagues stay intact. The app does not store Google emails, profile images or access tokens.

1. Google Auth Platform의 **Clients → Create client → Web application**으로 이동합니다. **Authorized redirect URIs**에 `https://league.tokenfuel.app/auth/google/callback`을 등록합니다. 다른 서버라면 실제 HTTPS 주소로 바꾸되 경로는 같습니다. 먼저 테스트 사용자로 기존 프로필 연결과 새 가입을 각각 검증하세요.
2. 운영 서버의 프로젝트 폴더에만 `.oauth.env`를 만들고 읽기 권한을 제한합니다(`chmod 600 .oauth.env`). GitHub, 채팅, 화면 캡처에 비밀 값을 공유하지 마세요.
3. 아래 값을 서버에 설정한 뒤, `docker compose up -d --build --no-deps --wait app`으로 앱 서비스만 교체합니다. 파일이 없거나 활성화 값이 `1`이 아니면 기존 가입 방식은 바뀌지 않습니다.

1. Create a **Web application** OAuth client in Google Auth Platform. Register `https://league.tokenfuel.app/auth/google/callback` under **Authorized redirect URIs** (use your actual HTTPS hostname if self-hosting). Verify existing-profile linking and new-profile registration with test users before switching production access.
2. Store credentials only in a restricted `.oauth.env` on the server (`chmod 600 .oauth.env`). Do not share them in GitHub, chat or screenshots.
3. Set the variables below, then run `docker compose up -d --build --no-deps --wait app`. Missing the file or leaving the enable flag off preserves the current signup method.

```dotenv
GOOGLE_LOGIN_ENABLED=1
GOOGLE_SIGNUP_REQUIRED=1
GOOGLE_CLIENT_ID=<web-client-id>
GOOGLE_CLIENT_SECRET=<web-client-secret>
```

OAuth 콜백 URL은 `/auth/google/callback`이 붙으며, `PUBLIC_ORIGIN`(Compose에서 자동 지정)과 일치해야 합니다. 자세한 클라이언트 설정은 [Google OpenID Connect 안내](https://developers.google.com/identity/openid-connect/openid-connect)를 참고하세요.

운영 환경에서 Google 로그인을 먼저 시험하려면 일시적으로 `GOOGLE_SIGNUP_REQUIRED=0`을 사용하세요. 실제 로그인과 테스트 대상자 접근을 확인한 뒤 `1`로 바꿔야 별명만으로 새 계정을 만들 수 없게 됩니다.

The callback uses `/auth/google/callback` and must match the configured `PUBLIC_ORIGIN` (set by Compose). See [Google’s OpenID Connect setup guide](https://developers.google.com/identity/openid-connect/openid-connect).

To preview Google sign-in on the live site, temporarily set `GOOGLE_SIGNUP_REQUIRED=0`. Switch to `1` after verifying a real login and confirming audience access. This is what disables nickname-only registration.

## 기기 연결 절차 · Connect a device

공식 리그를 사용한다면 [기기 연결 가이드 · Device setup guide](docs/device-setup.md)를 따라 하세요.

For the hosted league, follow the [device setup guide](docs/device-setup.md).

1. 닉네임으로 프로필을 만들고 복구 키를 보관합니다. 다른 브라우저에서도 같은 서버에 접속한 뒤 복구 키로 로그인할 수 있습니다.
2. 연결 및 설정에서 기기 연결 키를 만든 뒤 AI 도구를 쓰는 컴퓨터에 수집기를 다운로드합니다.
3. 다운로드한 폴더에서 아래 명령을 실행하고 키를 붙여넣습니다. 컴퓨터마다 별도의 키를 발급합니다.
4. 전체 리그 공유를 켜거나 친구 리그를 만들고 초대 코드를 전달합니다.

1. Create a nickname and save your recovery key. Use the key to sign in from another browser on the same server.
2. In Connections & settings, create a device key and download the collector on the computer running the AI tools.
3. Run this command from the download folder and paste the key when prompted. Create a separate key for each computer.
4. Enable global sharing or create a friend league and share its invite code.

~~~sh
node collector.mjs http://127.0.0.1:4173
~~~

공용 서버에서는 리그의 HTTPS 주소를 사용하세요. Codex·Claude Code 로컬 JSONL, Gemini CLI 세션 JSON/JSONL, OpenCode의 호환 SQLite 완료 단계에 기록된 토큰을 약 15초마다 동기화합니다. 웹은 약 5초마다 갱신됩니다. 브라우저 채팅, 압축 로그, WSL 내부 로그(Windows 트레이 앱 기준)는 자동 수집하지 않습니다.

Use the league's HTTPS origin for a public deployment. The collector syncs supported Codex and Claude Code JSONL logs, Gemini CLI JSON/JSONL sessions, and OpenCode's compatible SQLite step records about every 15 seconds. The web UI refreshes roughly every 5 seconds. Browser chats, compressed logs and WSL logs (from the Windows tray app) aren't collected automatically.

모든 참가자가 같은 서버 주소에 접속해야 순위표를 공유합니다. 기본 서버는 내 컴퓨터에서만 열립니다. 같은 네트워크에서 같이 테스트하려면 서버의 `HOST`를 `0.0.0.0`으로 지정하고 호스트 컴퓨터의 주소와 포트를 공유하세요.

Players share standings when they use the same server address. By default the server is available only on the host computer. For a trusted local-network trial, set `HOST` to `0.0.0.0` and share the host computer’s address and port.

## 데스크톱 앱 · Desktop app

Mac 메뉴바나 Windows 작업 표시줄의 알림 영역에서 대표 AI 두 개의 토큰과 전체 리그 순위를 확인하세요. 팝업은 바깥을 클릭하면 닫히고, 앱을 종료하기 전까지 토큰은 계속 동기화됩니다. 설치한 앱의 **로그인 시 실행**을 켜면 다음 로그인에도 자동 실행합니다.

The Mac menu bar or Windows notification area shows the pinned tools' tokens and global ranks. Clicking outside hides the panel; syncing continues until the app quits. Turn on **Start at login** in the packaged app to resume automatically after signing in.

[GitHub Releases](https://github.com/xunseok/league-of-ai/releases)의 **Assets**에서 OS에 맞는 테스트 빌드를 받으세요. 비공개 저장소에 접근 권한이 있어야 합니다. Linux는 압축을 푼 폴더에서 `./league-of-ai`를 실행하세요. 트레이가 없는 데스크톱에서도 앱 창을 사용할 수 있습니다. Linux 앱은 기기 키를 디스크에 저장하지 않으므로 앱 종료 후 다시 실행할 때 같은 키를 넣어야 합니다.

Download the matching preview build under **Assets** on [GitHub Releases](https://github.com/xunseok/league-of-ai/releases). You need access to the private repository. On Linux, extract the archive and run `./league-of-ai` inside the extracted directory. A normal app window is available when your desktop has no tray. The Linux app does not save the device key to disk, so re-enter the same key after quitting and restarting.

```sh
npm ci
npm run desktop:package -- darwin arm64
npm run desktop:package -- win32 x64
npm run desktop:package -- linux x64
```

기본 빌드 경로는 `dist/`입니다. 빌드한 앱은 공식 서버에 연결하며, 서버에도 데스크톱 API가 배포되어 있어야 합니다. 로컬 테스트는 웹 서버를 먼저 시작하고 아래처럼 실행합니다. 정식 배포 전 macOS 서명·공증 및 Windows 서명을 별도로 설정하세요.

Builds are written to `dist/`. The bundled app connects to the hosted league, which must be running the desktop API. To preview on a local Mac, start the web server first and run the command below. Configure macOS signing/notarization and Windows signing before public distribution.

```sh
LEAGUE_DESKTOP_LOCAL=http://127.0.0.1:4173/ npm run desktop
```

In Windows PowerShell: `$env:LEAGUE_DESKTOP_LOCAL='http://127.0.0.1:4173/'; npm run desktop`.

## 순위와 데이터 · Scoring and data

- 새 프로필은 이미 사용 중인 별명을 쓸 수 없습니다. 대소문자, 앞뒤 공백과 연속 공백만 다른 별명도 같은 이름으로 처리합니다.
- 순위는 UTC 월요일부터 일요일까지의 토큰 합계로 계산합니다. 전체 순위와 AI별 순위를 볼 수 있습니다.
- 기기별 재전송은 직전 합계를 교체합니다. 프롬프트, 코드, 응답과 로그 경로는 전송하지 않습니다. 서로 다른 기기 키로 같은 로그를 동기화하면 같은 기록을 두 번 셀 수 있습니다.
- 전체 리그 공개는 선택 사항입니다. 친구 리그 멤버에게는 닉네임과 합계가 보여요. 기기를 해제하면 그 기기에서 전송한 기록이 삭제됩니다.
- 앱에서 연결만 끊으면 기기 키의 로컬 사본만 제거합니다. 서버에서 키를 폐기하고 기록을 지우려면 웹의 **기기 해제**를 사용하세요.

- Standings use weekly token totals in UTC, Monday through Sunday. View combined or per-tool standings.
- New profiles cannot use a nickname that is already taken. Capitalization, leading or trailing spaces, and repeated spaces do not make it distinct.
- Each new snapshot replaces the previous device total. Prompts, code, responses, and log paths stay on device. Syncing the same logs under multiple device keys may double count.
- Global sharing is opt-in. Friend-league members can see nicknames and totals. Disconnecting a device deletes the totals it uploaded.
- Unlinking in the desktop app removes just its locally stored key. Use the website's device removal to revoke the key and erase the device's uploaded totals.
