import displayGuide from '../../electron/modules/display-guide.md?raw';
import { printNote } from '../components/PrintNote';
import {
  AgentBridgeStatus,
  AIRunPayload,
  AIRunResult,
  AISettings,
  CloudStatus,
  ExternalAgentStatus,
  HistorySnapshot,
  PageDoc,
  ThemeMode,
  TranscribePayload,
  TranscribeResult,
  UpdateCheckResult,
  VaultInfo,
} from '../types';

const WEB_PAGES_KEY = 'folio_web_pages_v1';
const WEB_ASSETS_KEY = 'folio_web_assets';
const WEB_THEME_KEY = 'folio_web_theme';
const WEB_AI_KEY = 'folio_web_ai_settings';

const DEFAULT_WEB_AI: AISettings = {
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  openaiApiKey: '',
  codexMode: 'cli',
  codexModel: '',
  claudeApiKey: '',
  claudeMode: 'api',
  claudeModel: 'claude-sonnet-5-5',
  dictationEngine: 'browser',
  dictationLanguage: 'ko-KR',
  dictationCleanup: true,
  detected: {
    codexPath: null,
    geminiCliPath: null,
    claudePath: null,
    hasEnvGeminiKey: false,
    hasEnvOpenAIKey: false,
    hasEnvClaudeKey: false,
  },
};

function buildWebStarterPages(): PageDoc[] {
  const now = new Date();
  const iso = now.toISOString();
  const formatDay = (offset: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  return [
    {
      id: 'pg_welcome',
      title: 'Folio 시작 가이드',
      icon: '✨',
      cover: 'gradient-aurora',
      parentId: null,
      order: 0,
      isFavorite: true,
      isTrashed: false,
      type: 'page',
      fileName: 'Folio 시작 가이드.md',
      createdAt: iso,
      updatedAt: iso,
      content: `# 나만의 로컬 마크다운 워크스페이스, Folio에 오신 것을 환영합니다

> [!NOTE] 💡 모든 노트는 내 Mac의 실제 \`.md\` 파일로 저장됩니다.

## 핵심 단축키 & 사용법

- [ ] 슬래시(\`/\`)를 입력해 블록 메뉴 열기 (\`/제목\`, \`/할일\`, \`/토글\`, \`/코드\`, \`/이미지\`)
- [ ] \`Cmd + K\`로 모든 페이지와 본문 내용 빠르게 검색하기
- [ ] 텍스트를 드래그해 **굵게**, *기울임*, \`인라인 코드\` 서식 적용하기
- [ ] 이미지 파일이나 스크린샷을 \`Cmd + V\`로 바로 붙여넣기

${displayGuide.trim()}

<details>
<summary>토글 블록을 클릭해 숨겨진 팁 확인하기</summary>

마크다운 단축 문법(\`# \`, \`## \`, \`- \`, \`1. \`, \`[] \`, \`> \`, \`---\`)도 바로 동작합니다!
</details>

\`\`\`typescript
const workspace = {
  name: 'Folio',
  storage: 'Local Markdown (.md)',
  views: ['Block Editor', 'Table', 'Kanban', 'Calendar'],
};
\`\`\`
`,
    },
    {
      id: 'pg_quick_notes',
      title: '빠른 메모 & 아이디어',
      icon: '📝',
      cover: null,
      parentId: 'pg_welcome',
      order: 0,
      isFavorite: false,
      isTrashed: false,
      type: 'page',
      fileName: '빠른 메모 & 아이디어.md',
      createdAt: iso,
      updatedAt: iso,
      content: `## 오늘의 메모

- 주말에 읽을 책 목록 정리하기
- 사이드바에서 페이지 위에 마우스를 올리고 \`+\` 버튼을 눌러 하위 페이지 생성하기
`,
    },
    {
      id: 'db_tasks',
      title: '개인 프로젝트 & 할 일',
      icon: '🗂️',
      cover: 'gradient-sunset',
      parentId: null,
      order: 1,
      isFavorite: true,
      isTrashed: false,
      type: 'database',
      fileName: '개인 프로젝트 & 할 일.md',
      dbSchema: {
        activeView: 'board',
        statuses: [
          { id: 'todo', label: '할 일', color: 'gray' },
          { id: 'in_progress', label: '진행 중', color: 'blue' },
          { id: 'review', label: '검토', color: 'amber' },
          { id: 'done', label: '완료', color: 'emerald' },
        ],
      },
      createdAt: iso,
      updatedAt: iso,
      content: `개인 업무와 프로젝트를 **표 / 칸반 보드 / 캘린더** 뷰로 자유롭게 전환하며 관리해 보세요.`,
    },
    {
      id: 'pg_task_1',
      title: '주간 독서 노트 정리',
      icon: '📚',
      cover: null,
      parentId: 'db_tasks',
      order: 0,
      isFavorite: false,
      isTrashed: false,
      type: 'page',
      fileName: '주간 독서 노트 정리.md',
      props: {
        status: '진행 중',
        priority: '높음',
        dueDate: formatDay(0),
        tags: ['독서', '개인'],
        done: false,
      },
      createdAt: iso,
      updatedAt: iso,
      content: `## 인상 깊은 문장 모음

- 작은 습관이 복리로 쌓여 큰 변화를 만든다.
`,
    },
    {
      id: 'pg_task_2',
      title: '운동 루틴 계획 세우기',
      icon: '🏃',
      cover: null,
      parentId: 'db_tasks',
      order: 1,
      isFavorite: false,
      isTrashed: false,
      type: 'page',
      fileName: '운동 루틴 계획 세우기.md',
      props: {
        status: '할 일',
        priority: '보통',
        dueDate: formatDay(2),
        tags: ['건강'],
        done: false,
      },
      createdAt: iso,
      updatedAt: iso,
      content: `## 주 3회 러닝 & 근력 루틴\n\n- 월/수/금: 30분 조깅`,
    },
    {
      id: 'pg_task_3',
      title: '여행 체크리스트 작성',
      icon: '✈️',
      cover: null,
      parentId: 'db_tasks',
      order: 2,
      isFavorite: false,
      isTrashed: false,
      type: 'page',
      fileName: '여행 체크리스트 작성.md',
      props: {
        status: '검토',
        priority: '높음',
        dueDate: formatDay(4),
        tags: ['여행', '개인'],
        done: false,
      },
      createdAt: iso,
      updatedAt: iso,
      content: `- [x] 여권 확인\n- [ ] 충전기 챙기기`,
    },
    {
      id: 'pg_task_4',
      title: '개인 지식 보관함 세팅',
      icon: '⚙️',
      cover: null,
      parentId: 'db_tasks',
      order: 3,
      isFavorite: false,
      isTrashed: false,
      type: 'page',
      fileName: '개인 지식 보관함 세팅.md',
      props: {
        status: '완료',
        priority: '낮음',
        dueDate: formatDay(-1),
        tags: ['생산성'],
        done: true,
      },
      createdAt: iso,
      updatedAt: iso,
      content: `로컬 마크다운 폴더 기반의 Folio 세팅 완료!`,
    },
  ];
}

function loadWebPages(): PageDoc[] {
  try {
    const raw = localStorage.getItem(WEB_PAGES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  const starter = buildWebStarterPages();
  localStorage.setItem(WEB_PAGES_KEY, JSON.stringify(starter));
  return starter;
}

function saveWebPages(pages: PageDoc[]) {
  localStorage.setItem(WEB_PAGES_KEY, JSON.stringify(pages));
}

export const storage = {
  isElectron(): boolean {
    return Boolean(window.folio?.isElectron);
  },

  async getVaultInfo(): Promise<VaultInfo> {
    if (window.folio) {
      return window.folio.getVaultInfo();
    }
    const theme = (localStorage.getItem(WEB_THEME_KEY) as ThemeMode) || 'system';
    return {
      vaultPath: '~/Documents/FolioVault (웹 미리보기)',
      vaultName: 'FolioVault',
      theme,
      systemDark: window.matchMedia('(prefers-color-scheme: dark)').matches,
    };
  },

  async chooseVaultFolder() {
    if (window.folio) {
      return window.folio.chooseVaultFolder();
    }
    return null;
  },

  async openInFinder(filePath?: string) {
    if (window.folio) {
      return window.folio.openInFinder(filePath);
    }
    return false;
  },

  async listPages(): Promise<PageDoc[]> {
    if (window.folio) {
      return window.folio.listPages();
    }
    return loadWebPages();
  },

  async listFolders(): Promise<string[]> {
    if (window.folio) {
      return window.folio.listFolders();
    }
    const pages = loadWebPages();
    const set = new Set<string>();
    pages.forEach((p) => {
      if (p.folder) set.add(p.folder);
    });
    return Array.from(set).sort();
  },

  async createFolder(relativePath: string): Promise<string[]> {
    if (window.folio) {
      return window.folio.createFolder(relativePath);
    }
    const existing = await storage.listFolders();
    return Array.from(new Set([...existing, relativePath.trim()])).sort();
  },

  async renameFolder(oldPath: string, newName: string) {
    if (window.folio) {
      return window.folio.renameFolder({ oldPath, newName });
    }
    return { folders: await storage.listFolders(), pages: await storage.listPages() };
  },

  async moveFolder(sourcePath: string, targetParentPath: string) {
    if (window.folio?.moveFolder) {
      return window.folio.moveFolder({ sourcePath, targetParentPath });
    }
    return { folders: await storage.listFolders(), pages: await storage.listPages() };
  },

  async deleteFolder(relativePath: string) {
    if (window.folio) {
      return window.folio.deleteFolder(relativePath);
    }
    return { folders: await storage.listFolders(), pages: await storage.listPages() };
  },

  async openFolderInExplorer(relativePath?: string) {
    if (window.folio) {
      return window.folio.openFolderInExplorer(relativePath);
    }
    return false;
  },

  async savePage(page: PageDoc): Promise<PageDoc> {
    if (window.folio) {
      return window.folio.savePage(page);
    }
    const pages = loadWebPages();
    const updated: PageDoc = {
      ...page,
      updatedAt: new Date().toISOString(),
      fileName: `${(page.title || '제목 없음').trim()}.md`,
    };
    const idx = pages.findIndex((p) => p.id === page.id);
    if (idx >= 0) pages[idx] = updated;
    else pages.push(updated);
    saveWebPages(pages);
    return updated;
  },

  async deletePagePermanently(pageId: string): Promise<boolean> {
    if (window.folio) {
      return window.folio.deletePagePermanently(pageId);
    }
    const pages = loadWebPages().filter((p) => p.id !== pageId);
    saveWebPages(pages);
    return true;
  },

  async saveImageFile(file: File): Promise<{ relativePath: string; url: string }> {
    const ext = file.name.split('.').pop() || 'png';
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    if (window.folio) {
      const base64 = dataUrl.split(',')[1] || '';
      return window.folio.saveImageBuffer({
        base64,
        ext,
        originalName: file.name || 'pasted-image.png',
      });
    }

    const relPath = `_assets/${Date.now()}-${file.name || 'image.png'}`;
    try {
      const map = JSON.parse(localStorage.getItem(WEB_ASSETS_KEY) || '{}');
      map[relPath] = dataUrl;
      localStorage.setItem(WEB_ASSETS_KEY, JSON.stringify(map));
    } catch {
      // ignore quota error
    }
    return { relativePath: relPath, url: dataUrl };
  },

  async saveAudioBase64(
    base64: string,
    ext = 'wav',
    label = 'recording'
  ): Promise<{ relativePath: string; url: string }> {
    if (window.folio) {
      return window.folio.saveAudioBuffer({ base64, ext, label });
    }
    const relPath = `_assets/voice-${Date.now()}.${ext}`;
    const dataUrl = `data:audio/${ext};base64,${base64}`;
    try {
      const map = JSON.parse(localStorage.getItem(WEB_ASSETS_KEY) || '{}');
      map[relPath] = dataUrl;
      localStorage.setItem(WEB_ASSETS_KEY, JSON.stringify(map));
    } catch {
      // ignore quota error
    }
    return { relativePath: relPath, url: dataUrl };
  },

  async pickImage(): Promise<{ relativePath: string; url: string } | null> {
    if (window.folio) {
      return window.folio.pickImage();
    }
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        const saved = await storage.saveImageFile(file);
        resolve(saved);
      };
      input.click();
    });
  },

  async importMarkdown(): Promise<PageDoc[]> {
    if (window.folio) {
      return window.folio.importMarkdown();
    }
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.md,.markdown,.txt';
      input.multiple = true;
      input.onchange = async () => {
        const files = Array.from(input.files || []);
        const imported: PageDoc[] = [];
        for (const file of files) {
          const text = await file.text();
          const nowIso = new Date().toISOString();
          const page: PageDoc = {
            id: `pg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
            title: file.name.replace(/\.(md|markdown|txt)$/i, ''),
            icon: '📄',
            cover: null,
            parentId: null,
            order: Date.now(),
            isFavorite: false,
            isTrashed: false,
            type: 'page',
            content: text,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          imported.push(await storage.savePage(page));
        }
        resolve(imported);
      };
      input.click();
    });
  },

  async importDocuments() {
    if (window.folio?.importDocuments) {
      return window.folio.importDocuments();
    }
    return { pages: await storage.importMarkdown(), failures: [] };
  },

  async openAsset(relPath: string): Promise<boolean> {
    if (window.folio?.openAsset) {
      return window.folio.openAsset(relPath);
    }
    return false;
  },

  async aiRefineDocument(payload: {
    relPath: string;
    currentContent?: string;
    fileName?: string;
  }): Promise<{ ok: boolean; markdown: string; method: string }> {
    if (window.folio?.aiRefineDocument) {
      return window.folio.aiRefineDocument(payload);
    }
    throw new Error('데스크톱 앱(Electron)에서만 AI 원본 문서 정밀 변환을 지원합니다.');
  },

  async exportMarkdown(page: PageDoc, includeFrontmatter = false): Promise<string | false> {
    if (window.folio) {
      return window.folio.exportMarkdown({ page, includeFrontmatter });
    }
    const body = includeFrontmatter
      ? `---\nid: ${page.id}\ntitle: "${page.title}"\n---\n\n${page.content}`
      : `# ${page.title}\n\n${page.content}`;
    const blob = new Blob([body], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(page.title || '제목 없음').trim()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    return a.download;
  },

  async setTheme(theme: ThemeMode) {
    if (window.folio) {
      return window.folio.setTheme(theme);
    }
    localStorage.setItem(WEB_THEME_KEY, theme);
    return true;
  },

  async getAISettings(): Promise<AISettings> {
    if (window.folio) {
      return window.folio.getAISettings();
    }
    try {
      const raw = localStorage.getItem(WEB_AI_KEY);
      if (raw) return { ...DEFAULT_WEB_AI, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_WEB_AI;
  },

  async saveAISettings(settings: Partial<AISettings>): Promise<AISettings> {
    if (window.folio) {
      return window.folio.saveAISettings(settings);
    }
    const cur = await storage.getAISettings();
    const next = { ...cur, ...settings };
    localStorage.setItem(WEB_AI_KEY, JSON.stringify(next));
    return next;
  },

  async runAI(payload: AIRunPayload): Promise<AIRunResult> {
    if (window.folio) {
      return window.folio.runAI(payload);
    }
    throw new Error('AI 연동은 Electron 데스크톱 앱에서 실행할 때 사용할 수 있습니다.');
  },

  async transcribeAudio(payload: TranscribePayload): Promise<TranscribeResult> {
    if (window.folio) {
      return window.folio.transcribeAudio(payload);
    }
    throw new Error('서버 음성 인식은 Electron 데스크톱 앱에서 사용할 수 있습니다. 브라우저 음성인식 모드를 선택해 주세요.');
  },

  async testAI(provider: 'gemini' | 'codex' | 'claude', tempSettings?: Partial<AISettings>) {
    if (window.folio) {
      return window.folio.testAI({ provider, tempSettings });
    }
    throw new Error('연결 테스트는 Electron 데스크톱 앱에서 사용할 수 있습니다.');
  },

  async openExternal(url: string) {
    if (window.folio) {
      return window.folio.openExternal(url);
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  },

  async copyText(text: string): Promise<boolean> {
    if (window.folio?.copyText) {
      return window.folio.copyText(text);
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to textarea fallback
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  },

  async setWindowPreset(preset: 'compact' | 'default' | 'wide' | 'maximize'): Promise<boolean> {
    if (window.folio?.setWindowPreset) {
      return window.folio.setWindowPreset(preset);
    }
    return false;
  },

  async setCloudFolderName(folderName: string): Promise<CloudStatus> {
    if (window.folio?.setCloudFolderName) {
      return window.folio.setCloudFolderName(folderName);
    }
    return storage.getCloudStatus();
  },

  async getCloudStatus(): Promise<CloudStatus> {
    if (window.folio) {
      return window.folio.getCloudStatus();
    }
    return {
      activeProvider: 'local',
      currentVaultPath: '~/Documents/FolioVault',
      googleDrives: [],
      icloud: null,
      localDefault: '~/Documents/FolioVault',
      gitAvailable: false,
      gitRemote: '',
      lastGitSyncAt: null,
    };
  },

  async connectCloudDrive(targetPath: string, copyExisting = true) {
    if (window.folio) {
      return window.folio.connectCloudDrive({ targetPath, copyExisting });
    }
    throw new Error('클라우드 드라이브 연동은 데스크톱 앱에서 사용할 수 있습니다.');
  },

  async syncGit(remoteUrl?: string, mode: 'sync' | 'pull' = 'sync') {
    if (window.folio) {
      return window.folio.syncGit({ remoteUrl, mode });
    }
    throw new Error('Git 동기화는 데스크톱 앱에서 사용할 수 있습니다.');
  },

  async reloadVault() {
    if (window.folio?.reloadVault) {
      return window.folio.reloadVault();
    }
    const [pages, folders, cloudStatus] = await Promise.all([
      storage.listPages(),
      storage.listFolders(),
      storage.getCloudStatus(),
    ]);
    return { pages, folders, cloudStatus };
  },

  async listHistory(pageId: string): Promise<HistorySnapshot[]> {
    if (window.folio) {
      return window.folio.listHistory(pageId);
    }
    return [];
  },

  async saveHistoryNow(page: PageDoc): Promise<boolean> {
    if (window.folio) {
      return window.folio.saveHistoryNow(page);
    }
    return false;
  },

  async listGitHistory(pageId: string) {
    if (window.folio?.listGitHistory) {
      return window.folio.listGitHistory(pageId);
    }
    return { isGitRepo: false, currentBranch: '', branches: [], commits: [] };
  },

  async readGitCommit(pageId: string, commitHash: string) {
    if (window.folio?.readGitCommit) {
      return window.folio.readGitCommit({ pageId, commitHash });
    }
    throw new Error('데스크톱 앱에서만 Git 커밋 내용을 조회할 수 있습니다.');
  },

  exportPDF: printNote,

  async checkForUpdates(): Promise<UpdateCheckResult> {
    if (window.folio?.checkForUpdates) {
      return window.folio.checkForUpdates();
    }
    return {
      currentVersion: '1.2.2',
      latestVersion: '1.2.2',
      hasUpdate: false,
      releaseUrl: 'https://github.com/dlfm890-lgtm/folio-notes/releases',
      releaseName: '',
      releaseNotes: '',
      publishedAt: null,
      downloadUrl: 'https://github.com/dlfm890-lgtm/folio-notes/releases',
    };
  },

  async getAgentBridgeStatus(): Promise<AgentBridgeStatus> {
    if (window.folio?.getAgentBridgeStatus) {
      return window.folio.getAgentBridgeStatus();
    }
    return {
      enabled: false,
      running: false,
      port: 43120,
      baseUrl: 'http://127.0.0.1:43120',
      allowWrites: false,
      calendarFeedActive: false,
      credentialPath: '',
      mcpScriptPath: '',
      vaultPath: '~/Documents/FolioVault',
    };
  },

  async setAgentBridgeEnabled(enabled: boolean): Promise<AgentBridgeStatus> {
    if (window.folio?.setAgentBridgeEnabled) {
      return window.folio.setAgentBridgeEnabled(enabled);
    }
    throw new Error('로컬 에이전트 브릿지는 데스크톱 앱에서 사용할 수 있습니다.');
  },

  async setAgentBridgeWriteAccess(enabled: boolean): Promise<AgentBridgeStatus> {
    if (window.folio?.setAgentBridgeWriteAccess) return window.folio.setAgentBridgeWriteAccess(enabled);
    throw new Error('로컬 에이전트 브릿지는 데스크톱 앱에서 사용할 수 있습니다.');
  },

  async revokeCalendarFeed(): Promise<AgentBridgeStatus> {
    if (window.folio?.revokeCalendarFeed) return window.folio.revokeCalendarFeed();
    throw new Error('로컬 구독은 데스크톱 앱에서 사용할 수 있습니다.');
  },

  async getExternalAgents(): Promise<ExternalAgentStatus[]> {
    if (window.folio?.getExternalAgents) {
      return window.folio.getExternalAgents();
    }
    return [];
  },

  async connectExternalAgent(agentId: string) {
    if (window.folio?.connectExternalAgent) {
      return window.folio.connectExternalAgent(agentId);
    }
    throw new Error('원클릭 자동 연결은 데스크톱 앱에서 사용할 수 있습니다.');
  },

  async disconnectExternalAgent(agentId: string) {
    if (window.folio?.disconnectExternalAgent) {
      return window.folio.disconnectExternalAgent(agentId);
    }
    throw new Error('데스크톱 앱에서 사용할 수 있습니다.');
  },

  async connectAllExternalAgents() {
    if (window.folio?.connectAllExternalAgents) {
      return window.folio.connectAllExternalAgents();
    }
    throw new Error('원클릭 자동 연결은 데스크톱 앱에서 사용할 수 있습니다.');
  },

  async testAgentBridge() {
    if (window.folio?.testAgentBridge) {
      return window.folio.testAgentBridge();
    }
    throw new Error('데스크톱 앱에서 사용할 수 있습니다.');
  },

  async exportMcpConfigFile(): Promise<string | false> {
    if (window.folio?.exportMcpConfigFile) {
      return window.folio.exportMcpConfigFile();
    }
    return false;
  },

  async openAppleShortcuts(): Promise<boolean> {
    if (window.folio?.openAppleShortcuts) {
      return window.folio.openAppleShortcuts();
    }
    return false;
  },

  async copyCalendarFeed(): Promise<boolean> {
    return (await window.folio?.copyCalendarFeed?.()) ?? false;
  },

  async exportScheduleICS(): Promise<string | false> {
    if (window.folio?.exportScheduleICS) {
      return window.folio.exportScheduleICS();
    }
    return false;
  },
};
