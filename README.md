# Folio — 개인용 로컬 마크다운 워크스페이스 (macOS)

**Folio**는 개인 생산성과 데이터 소유권에 집중한 **로컬 마크다운(`.md`) 기반 블록 노트 · 워크스페이스 macOS 데스크톱 앱**입니다.  
모든 페이지, 데이터베이스 항목, 이미지, 음성 녹음, 버전 히스토리를 내 Mac(또는 Google Drive / iCloud Drive)의 실제 파일로 소유하면서 블록 에디터·칸반·캘린더·AI·실시간 받아쓰기를 독립 앱 창에서 바로 사용할 수 있습니다.

---

## 설치 및 실행 방법 (macOS · Windows)

### 1) macOS (Apple Silicon) 설치하기
1. **[Releases 페이지](https://github.com/dlfm890-lgtm/folio-notes/releases/latest)**에서 최신 **`Folio-1.2.1-arm64.dmg`** 파일을 다운로드합니다.
2. 다운로드한 `.dmg` 파일을 더블 클릭해 연 뒤, **`Folio.app`** 을 **`Applications` (응용 프로그램)** 폴더로 드래그합니다.
3. Spotlight(`Cmd + Space`)에서 **`Folio`** 를 검색하거나 응용 프로그램 폴더에서 실행합니다.

> **macOS 처음 실행 시 "확인되지 않은 개발자" 또는 "앱이 손상되었습니다" 안내가 뜨는 경우**  
> 개인 배포(미서명) 빌드이기 때문에 macOS Gatekeeper가 처음 1회 차단할 수 있습니다. 아래 방법 중 하나로 바로 실행할 수 있습니다.
> - **방법 A**: `Applications` 폴더에서 `Folio.app`을 **우클릭(Control + 클릭) → 열기** 선택
> - **방법 B**: 터미널에서 아래 명령어 1줄 실행 후 `Folio` 실행
>   ```bash
>   xattr -cr /Applications/Folio.app && open -a Folio
>   ```

### 2) Windows (64비트) 설치 및 실행하기
- **설치 버전 (추천)**: **[Releases 페이지](https://github.com/dlfm890-lgtm/folio-notes/releases/latest)**에서 **`Folio-Setup-1.2.1-x64.exe`** 를 다운로드해 실행하면 일반 Windows 프로그램처럼 설치(바탕화면·시작 메뉴 바로가기 자동 생성)됩니다.
- **포터블 무설치 버전**: **`Folio-1.2.1-win-x64.zip`** 압축 해제 후 `Folio.exe` 바로 실행.
- 처음 실행 시 **Windows Defender SmartScreen("Windows의 PC 보호")** 창이 뜨면 **`추가 정보`** → **`실행`** 을 누르면 바로 열립니다.
  *(Windows에서는 `Cmd` 대신 `Ctrl`, `Option` 대신 `Alt` 단축키를 사용하며, 앱 좌측 하단의 **`📖 사용 가이드 & API 연동`** 에서 모든 설정 방법을 바로 확인하실 수 있습니다.)*

### 3) 소스 코드에서 직접 실행하기 (개발자용)
```bash
git clone https://github.com/dlfm890-lgtm/folio-notes.git
cd folio-notes
npm install
npm start
```

---

## 주요 기능

### 1. 100% 로컬 마크다운(`.md`) 보관함 · 실제 OS 폴더 · 범용 YAML
- 기본 보관함(`~/Documents/FolioVault`)에 모든 문서가 표준 **Markdown + YAML Frontmatter**(`.md`)로 저장됩니다.
- **무한 계층 OS 중첩 폴더 트리 (`v1.2.0`)**: 폴더 안에 하위 폴더를 무한히 생성(예: `개발 업무 → 3D 설계 / 2D 설계 / 설계변경통보서 작성 / BOM / 타부서 이관 자료`), 폴더 이름 바꾸기·삭제·드래그 앤 드롭 페이지 이동, 탐색기/Finder 바로 열기를 지원하며 실제 OS 디렉토리로 저장되어 표준 Markdown 도구 · 외부 AI 에이전트 · RAG 파이프라인과 호환됩니다.
- **범용 YAML 속성 편집기 (`v1.1.0`)**: 모든 일반 페이지 상단에서 임의의 YAML Frontmatter 키-값(`author`, `category`, `source` 등)을 UI로 바로 추가·편집할 수 있습니다.
- 첨부 이미지·음성 파일은 `_assets/`, 삭제된 문서는 `.trash/`, 버전 스냅샷은 `.history/` 폴더에 자동 정리됩니다.
- **외부 파일 실시간 감시(`fs.watch`, 하위 폴더 포함)**: VS Code, Finder, 탐색기 등 외부 도구에서 `.md` 파일이나 폴더를 수정하면 Folio에 즉시 반영됩니다.
- **GitHub 자동 업데이트 알림 (`v1.2.2`)**: 앱 실행 시 GitHub Releases의 최신 버전을 자동 확인해 새 버전이 올라오면 상단 알림 배너와 사이드바 배지로 안내하며, 원클릭으로 GitHub 릴리즈 페이지로 이동합니다.
- **외부 AI 에이전트(MCP · REST API) & 캘린더(`.ics`) 연동 (`v1.2.2`)**: 로컬 전용(`127.0.0.1`) Bearer 토큰 인증 브릿지와 무의존성 MCP 서버를 내장해 **Codex · Claude · Muse Code · Antigravity · Cursor** 등 외부 에이전트가 Folio의 노트와 일정을 조회·추가할 수 있으며, 표준 `.ics` 파일 내보내기 및 같은 컴퓨터에서 구독할 수 있는 읽기 전용 로컬 피드를 지원합니다.

### 2. 블록 에디터 · 아웃라이너(Outliner) & `/` 슬래시 명령어
- **아웃라이너 모드 (`v1.1.0`)**: `Tab` / `Shift+Tab` 다단계 중첩 들여쓰기(표준 2칸 마크다운 리스트), `Cmd + .` 하위 트리 접기/펼치기, `Option + ↑/↓` 하위 트리 통째 이동, 불릿 클릭 **줌인(Zoom-in)** & 경로 바 지원.
- **한글 IME 최적화**: 조합 끊김 없는 쾌적한 한글 입력과 인라인 서식(`**굵게**`, `*기울임*`, `~~취소선~~`, `` `코드` ``, 링크) 플로팅 툴바 지원.
- **다양한 블록**: 제목(H1~H3), 할 일 체크리스트(완료율 진행 바 포함), 글머리/번호 목록, 토글(`<details>`), 콜아웃(이모지 변경), 인용문, 코드 블록(구문 강조 + 복사), **인라인 표(행/열 편집)**, **웹 북마크 카드**, 구분선, 이미지(붙여넣기 `Cmd+V` · 드래그 앤 드롭 · 확대 라이트박스).
- **블록 관리**: 드래그 순서 변경, `Shift + 클릭` 다중 블록 일괄 복사/삭제, 블록 단위 실행 취소(`Cmd + Z`) / 다시 실행(`Cmd + Shift + Z`).
- **개인용 템플릿**: `/템플릿`으로 KPT 회고, 독서 노트 양식을 즉시 삽입.

### 3. 개인 지식 연결 & 데일리 워크플로우
- **오늘의 노트 (`Cmd + Shift + T`)**: 클릭 한 번으로 오늘 날짜 데일리 노트를 생성/이동.
- **어디서나 빠른 메모 (`Option + Shift + N`)**: 다른 앱을 쓰는 중에도 전역 단축키로 즉시 메모 창을 띄워 오늘의 노트에 기록.
- **양방향 `[[위키 링크]]` & 백링크**: `[[` 입력 시 페이지 자동완성, 제목 변경 시 다른 노트의 `[[링크]]` 자동 동기화, 하단 백링크 자동 표시.
- **사이드바 `#태그` 브라우저**: 본문과 데이터베이스의 `#태그`를 자동 수집해 클릭 한 번으로 필터링.
- **페이지 스타일(`Aa`)**: 페이지별 글꼴(기본 / 명조 / 고정폭), 전체 너비 보기, 문서 목차(H1~H3) 지원.

### 4. 데이터베이스 뷰 (표 · 칸반 보드 · 캘린더 · 간트 차트 · 갤러리)
- 하나의 데이터베이스를 **표(Table) · 칸반 보드(Kanban) · 캘린더(Calendar) · 간트 차트 · 갤러리(Gallery)** 사이를 자유롭게 전환할 수 있습니다.
- **사용자 정의 속성**: 기본 속성(상태, 우선순위, 마감일, 태그, 완료) 외에 텍스트·숫자·URL 커스텀 속성을 자유롭게 추가할 수 있습니다.
- 표, 캘린더의 사이드 피크, 간트 차트에서 시작일과 마감일을 설정할 수 있습니다. 캘린더 막대를 끌면 기간을 유지한 채 날짜가 이동합니다.

#### 뮤즈로 일정 조회

- **Muse Code**는 **외부 AI 에이전트 연동 → Muse Code → 자동 연결**을 누르고, 새 세션의 `/mcp`에서 `folio`를 확인하세요. 기존 연결은 다시 등록하세요. [Muse Code MCP 설정 문서](https://meta-models.github.io/muse-code-sdk/next/guides/extend/mcp-servers/)
- **Meta Muse 데스크톱**에서 컴퓨터 제어를 사용할 수 있다면 **뮤즈 연동 가이드**에서 요청 예시를 복사해 열린 Folio 캘린더를 조작하도록 요청하세요. 컴퓨터 제어를 사용할 수 없으면 필요한 일정을 `.ics`로 내보낼 수 있습니다.
- 브릿지 인증은 Folio가 실행 중일 때 생성하는 로컬 사용자 프로필의 세션 파일을 사용합니다. MCP 설정에는 파일 경로가 저장됩니다. 기존 로컬 캘린더 구독자는 Folio에서 새 읽기 전용 주소를 복사해 교체하세요.

### 5. AI 어시스턴트 (Gemini · Codex · Claude) & 실시간 음성 받아쓰기
- **3종 AI 통합 (`Cmd + J`)**: 우측 AI 패널에서 **Gemini**, **Codex** (로컬 CLI 또는 OpenAI API), **Claude** (Anthropic API 또는 로컬 Claude Code CLI)를 탭 하나로 전환하며 요약, 문장 다듬기, 할 일 추출, 이어 쓰기, 코드 리뷰, 번역을 요청하고 결과를 페이지에 바로 추가/교체할 수 있습니다.
- **실시간 음성 받아쓰기 (`Cmd + Shift + D`)**: VAD 침묵 감지 기반 스마트 청킹으로 말하는 도중 **현재 커서(블록) 위치에 실시간으로 텍스트가 입력**됩니다. (Gemini API 키 설정 후 바로 사용 가능)

### 6. 클라우드 동기화 · 버전 히스토리 · PDF 내보내기
- **클라우드 동기화 (`☁️ 클라우드 동기화`)**: Mac에 연결된 **Google Drive**, **iCloud Drive** 보관함으로 원클릭 전환 및 **GitHub 비공개 저장소** 자동 `commit / pull / push` 지원.
- **로컬 버전 히스토리 (`🕒`)**: 자동 스냅샷 저장 및 1클릭 이전 버전 복원.
- **PDF 내보내기 (`Cmd + P`)**: 에디터 본문만 깔끔하게 A4 PDF로 저장.

### 7. 11종 Appearance 테마
- **Essentials**: `Paper` (라이트) · `Charcoal` (다크) · `Auto` (시스템)
- **Seasons**: `Rosé Dawn` (봄) · `Sea Breeze` (여름) · `Amber Paper` (가을) · `Nordic Frost` (겨울)
- **Atmosphere**: `Solar Latte` (맑음) · `Silver Mist` (흐림) · `Monsoon Slate` (비) · `Velvet Mocha` (심야)

---

## 주요 단축키

| 단축키 | 기능 |
| --- | --- |
| `/` | 블록 슬래시 명령어 메뉴 열기 (`/제목`, `/할일`, `/표`, `/토글`, `/코드`, `/북마크`, `/이미지`, `/받아쓰기`, `/ai`) |
| `[[` | 다른 페이지 `[[위키 링크]]` 자동완성 삽입 |
| `Cmd + K` | 빠른 검색 및 명령 팔레트 |
| `Cmd + J` | AI 어시스턴트 패널 (Gemini · Codex · Claude) |
| `Cmd + Shift + D` | 실시간 음성 받아쓰기 시작 |
| `Cmd + Shift + T` | 오늘의 노트 열기 |
| `Option + Shift + N` | 어디서나 빠른 메모 (macOS 전역 단축키) |
| `Cmd + P` | 현재 페이지 PDF로 내보내기 |
| `Cmd + ,` | AI 및 받아쓰기 설정 |
| `Cmd + N` | 새 페이지 만들기 |
| `Cmd + \` | 사이드바 접기/펼치기 |
| `Cmd + B / I / E` | 굵게 / 기울임 / 인라인 코드 |
| `Tab` / `Shift + Tab` | 아웃라이너 목록 다단계 들여쓰기 / 내어쓰기 |
| `Option + ↑ / ↓` | 아웃라이너 하위 트리 통째로 위/아래 이동 |
| `Cmd + .` | 아웃라이너 하위 항목 접기 / 펼치기 |
| `Cmd + V` | 클립보드 이미지/스크린샷 바로 붙여넣기 |

---

## 라이선스, 상표 및 프라이버시 안내

- **라이선스**: 본 프로젝트는 [MIT License](./LICENSE)로 배포되는 독립적인 개인 오픈소스 소프트웨어입니다. 배포 바이너리(`.dmg`)에는 Electron 및 Chromium의 오픈소스 라이선스 고지(`LICENSES.chromium.html`, `LICENSE`)가 함께 포함되어 있습니다.
- **상표 귀속**: 본 문서 및 앱에 언급된 모든 타사 제품명과 상표(Google Gemini, Google Drive, Apple macOS, iCloud Drive, OpenAI Codex, Anthropic Claude, GitHub 등)는 각 소유권자의 자산이며, Folio는 해당 기업들과 제휴하거나 공식 승인된 제품이 아닙니다.
- **프라이버시 및 데이터 처리**: Folio는 별도의 개발자 서버를 운영하지 않습니다. 모든 노트와 파일은 사용자의 로컬 기기(또는 사용자가 직접 연결한 클라우드 드라이브)에만 저장되며, AI 어시스턴트 및 음성 받아쓰기 기능 사용 시에만 사용자가 직접 입력한 API 키 또는 로컬 CLI를 통해 해당 AI 제공사로 데이터가 전송됩니다.
- **독립 프로젝트 및 상표 고지 (Trademark Notice)**: Folio는 독자적으로 설계·개발된 오픈소스 프로젝트이며 Notion Labs, Inc., Dynalist Inc.(Obsidian) 등 제3자 소프트웨어 개발사와 제휴·승인·후원 관계가 없습니다. 본 저장소와 앱은 제3자의 소스코드, 상표, 로고, 아이콘 또는 저작 자산을 사용하지 않으며, 표준 Markdown/YAML/iCalendar(`.ics`)/MCP 규격을 기반으로 동작합니다.
- **오픈소스 참고 및 감사의 글 (Acknowledgments)**: `.hwpx` / `.docx` 문서의 표·각주 구조 마크다운 추출 방식 설계 시 오픈소스 [IeumOffice](https://github.com/pblsketch/ieumoffice) / [GenOffice](https://github.com/genspark-ai/genoffice) (Apache-2.0)의 문서 파싱 접근 방식을 참고했습니다. 수식 렌더링에는 [KaTeX](https://katex.org/) (MIT), ZIP/XML 처리에는 [JSZip](https://stuk.github.io/jszip/) (MIT), PDF 텍스트 추출에는 `pdf-parse` (MIT)를 사용합니다.
