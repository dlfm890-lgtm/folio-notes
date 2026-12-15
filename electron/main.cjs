const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  protocol,
  nativeTheme,
  net,
  session,
  systemPreferences,
  globalShortcut,
  clipboard,
  Notification,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { pathToFileURL } = require('url');
const matter = require('gray-matter');

const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production' && !!process.env.VITE_DEV_SERVER_URL;

let mainWindow = null;
let vaultWatcher = null;
let watchDebounceTimer = null;
let lastSelfWriteAt = 0;

const DEFAULT_AI_CONFIG = {
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  openaiApiKey: '',
  codexMode: 'cli', // 'cli' | 'api'
  codexModel: '',
  claudeApiKey: '',
  claudeMode: 'api', // 'cli' | 'api'
  claudeModel: 'claude-sonnet-4-20250514',
  dictationEngine: 'gemini', // 'gemini' | 'openai' | 'browser'
  dictationLanguage: 'ko-KR', // 'ko-KR' | 'en-US' | 'auto'
  dictationCleanup: true,
};

const DARK_THEME_IDS = new Set(['dark', 'winter', 'rainy', 'night']);

let config = {
  vaultPath: '',
  theme: 'system',
  ai: { ...DEFAULT_AI_CONFIG },
  cloud: {
    gitRemote: '',
    lastGitSyncAt: null,
    vaultFolderName: 'FolioVault',
  },
  bridge: {
    enabled: false,
    port: 43120,
    token: '',
  },
  windowBounds: {
    width: 1380,
    height: 860,
    isMaximized: false,
  },
};

let bridgeServer = null;
let bridgeRunningPort = 43120;

function getExtendedPath() {
  const home = os.homedir();
  const sep = path.delimiter;
  const extra =
    process.platform === 'win32'
      ? [
          path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'npm'),
          path.join(process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'pnpm'),
          path.join(process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Programs', 'Git', 'cmd'),
          path.join(process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Programs', 'nodejs'),
          process.env.NVM_SYMLINK || '',
          'C:\\Program Files\\Git\\cmd',
          'C:\\Program Files\\nodejs',
          path.join(home, '.npm-global'),
          path.join(home, '.cargo', 'bin'),
          path.join(home, '.local', 'bin'),
        ].filter(Boolean)
      : [
          path.join(home, '.local', 'bin'),
          '/opt/homebrew/bin',
          '/usr/local/bin',
          path.join(home, '.npm-global', 'bin'),
        ];

  // Include latest nvm node bin on macOS/Linux if present
  if (process.platform !== 'win32') {
    try {
      const nvmDir = path.join(home, '.nvm', 'versions', 'node');
      if (fs.existsSync(nvmDir)) {
        const versions = fs.readdirSync(nvmDir).sort();
        if (versions.length > 0) {
          extra.push(path.join(nvmDir, versions[versions.length - 1], 'bin'));
        }
      }
    } catch {
      // ignore
    }
  }
  const current = process.env.PATH || '';
  return [...new Set([...extra, ...current.split(sep).filter(Boolean)])].join(sep);
}

function findBinary(name) {
  const dirs = getExtendedPath().split(path.delimiter);
  const candidates =
    process.platform === 'win32'
      ? [`${name}.exe`, `${name}.cmd`, `${name}.bat`, name]
      : [name];

  for (const dir of dirs) {
    for (const file of candidates) {
      const candidate = path.join(dir, file);
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch {
        // ignore
      }
    }
  }
  return null;
}

function getConfigPath() {
  return path.join(app.getPath('userData'), 'folio-config.json');
}

function generateBridgeToken() {
  return `folio_${crypto.randomBytes(18).toString('hex')}`;
}

function loadConfig() {
  const defaultVault = path.join(app.getPath('documents'), 'FolioVault');
  try {
    const cfgPath = getConfigPath();
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      config = {
        vaultPath: parsed.vaultPath || defaultVault,
        theme: parsed.theme || 'system',
        ai: {
          ...DEFAULT_AI_CONFIG,
          ...(parsed.ai || {}),
        },
        cloud: {
          gitRemote: parsed.cloud?.gitRemote || '',
          lastGitSyncAt: parsed.cloud?.lastGitSyncAt || null,
          vaultFolderName: sanitizeFilename(parsed.cloud?.vaultFolderName || 'FolioVault') || 'FolioVault',
        },
        bridge: {
          enabled: Boolean(parsed.bridge?.enabled),
          port: Number(parsed.bridge?.port) || 43120,
          token: parsed.bridge?.token || generateBridgeToken(),
        },
        windowBounds: {
          width: Math.max(880, Number(parsed.windowBounds?.width) || 1380),
          height: Math.max(560, Number(parsed.windowBounds?.height) || 860),
          isMaximized: Boolean(parsed.windowBounds?.isMaximized),
        },
      };
    } else {
      config = {
        vaultPath: defaultVault,
        theme: 'system',
        ai: { ...DEFAULT_AI_CONFIG },
        cloud: { gitRemote: '', lastGitSyncAt: null },
        bridge: { enabled: false, port: 43120, token: generateBridgeToken() },
      };
    }
  } catch {
    config = {
      vaultPath: defaultVault,
      theme: 'system',
      ai: { ...DEFAULT_AI_CONFIG },
      cloud: { gitRemote: '', lastGitSyncAt: null },
      bridge: { enabled: false, port: 43120, token: generateBridgeToken() },
    };
  }
  ensureVaultStructure(config.vaultPath);
  return config;
}

function saveConfig() {
  try {
    const cfgPath = getConfigPath();
    fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
    fs.writeFileSync(cfgPath, JSON.stringify(config, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save config:', err);
  }
}

function hasAnyMarkdownFile(dirPath) {
  if (!fs.existsSync(dirPath)) return false;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === '_assets' || entry.name === 'node_modules') {
        continue;
      }
      if (entry.isFile() && entry.name.endsWith('.md')) return true;
      if (entry.isDirectory()) {
        if (hasAnyMarkdownFile(path.join(dirPath, entry.name))) return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

function countMarkdownFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  let count = 0;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === '_assets' || entry.name === 'node_modules') {
        continue;
      }
      if (entry.isFile() && entry.name.endsWith('.md')) count += 1;
      else if (entry.isDirectory()) count += countMarkdownFiles(path.join(dirPath, entry.name));
    }
  } catch {
    // ignore
  }
  return count;
}

function ensureVaultStructure(vaultPath, skipSeed = false) {
  fs.mkdirSync(vaultPath, { recursive: true });
  fs.mkdirSync(path.join(vaultPath, '_assets'), { recursive: true });
  fs.mkdirSync(path.join(vaultPath, '.trash'), { recursive: true });
  fs.mkdirSync(path.join(vaultPath, '.history'), { recursive: true });

  if (skipSeed) return;
  const hasNotes = hasAnyMarkdownFile(vaultPath);
  const trashExisting = fs.existsSync(path.join(vaultPath, '.trash'))
    ? fs.readdirSync(path.join(vaultPath, '.trash')).filter((f) => f.endsWith('.md'))
    : [];
  if (!hasNotes && trashExisting.length === 0) {
    seedStarterVault(vaultPath);
  }
}

// ================= CLOUD & HISTORY HELPERS =================

function countICloudStubs(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  let count = 0;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === '_assets' || entry.name === '.history' || entry.name === '.git' || entry.name === 'node_modules') {
        continue;
      }
      if (entry.isFile() && entry.name.endsWith('.md.icloud')) count += 1;
      else if (entry.isDirectory() && !entry.name.startsWith('.')) {
        count += countICloudStubs(path.join(dirPath, entry.name));
      }
    }
  } catch {
    // ignore
  }
  return count;
}

function hydrateICloudFolder(dirPath) {
  if (process.platform !== 'darwin' || !dirPath || !fs.existsSync(dirPath)) return Promise.resolve();
  return new Promise((resolve) => {
    const targets = [dirPath];
    const collectStubs = (d) => {
      try {
        for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
          const full = path.join(d, entry.name);
          if (entry.isFile() && entry.name.endsWith('.icloud')) {
            targets.push(full);
          } else if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== '_assets') {
            collectStubs(full);
          }
        }
      } catch {
        // ignore
      }
    };
    collectStubs(dirPath);
    // Trigger macOS iCloud brctl download in background, wait briefly for small .md files
    execFile('/usr/bin/brctl', ['download', ...targets.slice(0, 60)], { timeout: 6000 }, () => {
      setTimeout(resolve, 650);
    });
  });
}

function getVaultFolderName() {
  return sanitizeFilename(config.cloud?.vaultFolderName || 'FolioVault') || 'FolioVault';
}

function detectCloudDrives() {
  const home = os.homedir();
  const folderName = getVaultFolderName();
  const googleDrives = [];

  if (process.platform === 'win32') {
    // Windows Google Drive for Desktop mounts as a drive letter (G:\My Drive, G:\내 드라이브, etc.)
    const letters = 'DEFGHIJKLMNOPQRSTUVWXYZ';
    for (const drive of letters) {
      const root = `${drive}:\\`;
      try {
        if (!fs.existsSync(root)) continue;
        for (const subName of ['내 드라이브', 'My Drive']) {
          const myDrivePath = path.join(root, subName);
          if (fs.existsSync(myDrivePath)) {
            const vaultTargetPath = path.join(myDrivePath, folderName);
            googleDrives.push({
              account: `Google Drive (${drive}:)`,
              rootPath: myDrivePath,
              vaultTargetPath,
              existingNoteCount: countMarkdownFiles(vaultTargetPath),
              pendingCloudCount: 0,
            });
            break;
          }
        }
      } catch {
        // ignore inaccessible drive letters
      }
    }
    for (const fallback of [path.join(home, 'Google Drive'), path.join(home, 'My Drive')]) {
      if (googleDrives.length === 0 && fs.existsSync(fallback)) {
        const vaultTargetPath = path.join(fallback, folderName);
        googleDrives.push({
          account: 'Google Drive',
          rootPath: fallback,
          vaultTargetPath,
          existingNoteCount: countMarkdownFiles(vaultTargetPath),
          pendingCloudCount: 0,
        });
      }
    }
  } else {
    const cloudStorageDir = path.join(home, 'Library', 'CloudStorage');
    if (fs.existsSync(cloudStorageDir)) {
      try {
        const entries = fs.readdirSync(cloudStorageDir, { withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          if (!entry.name.startsWith('GoogleDrive-')) continue;

          const baseDir = path.join(cloudStorageDir, entry.name);
          const account = entry.name.replace(/^GoogleDrive-/, '');
          let myDrivePath = null;
          try {
            const subs = fs.readdirSync(baseDir, { withFileTypes: true });
            for (const sub of subs) {
              if (!sub.isDirectory() || sub.name.startsWith('.')) continue;
              const nfc = sub.name.normalize('NFC');
              if (nfc === 'My Drive' || nfc === '내 드라이브') {
                myDrivePath = path.join(baseDir, sub.name);
                break;
              }
            }
          } catch {
            // ignore unreadable dir
          }

          if (myDrivePath) {
            const vaultTargetPath = path.join(myDrivePath, folderName);
            googleDrives.push({
              account,
              rootPath: myDrivePath,
              vaultTargetPath,
              existingNoteCount: countMarkdownFiles(vaultTargetPath),
              pendingCloudCount: 0,
            });
          }
        }
      } catch {
        // ignore
      }
    }
  }

  // Detect iCloud Drive (macOS & Windows)
  let icloudRoot = null;
  if (process.platform === 'win32') {
    const winIcloudCandidates = [
      path.join(home, 'iCloudDrive'),
      path.join(home, 'iCloud Drive'),
      process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'iCloudDrive') : '',
      process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'iCloud Drive') : '',
    ].filter(Boolean);
    for (const candidate of winIcloudCandidates) {
      if (fs.existsSync(candidate)) {
        icloudRoot = candidate;
        break;
      }
    }
  } else {
    const macIcloud = path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs');
    if (fs.existsSync(macIcloud)) icloudRoot = macIcloud;
  }

  const icloud = icloudRoot
    ? (() => {
        const vaultTargetPath = path.join(icloudRoot, folderName);
        return {
          rootPath: icloudRoot,
          vaultTargetPath,
          existingNoteCount: countMarkdownFiles(vaultTargetPath),
          pendingCloudCount: countICloudStubs(vaultTargetPath),
        };
      })()
    : null;

  // Detect OneDrive (Windows & macOS)
  let onedrive = null;
  if (process.platform === 'win32') {
    const odCandidates = [
      process.env.OneDrive,
      process.env.OneDriveConsumer,
      process.env.OneDriveCommercial,
      path.join(home, 'OneDrive'),
    ].filter(Boolean);
    for (const odRoot of odCandidates) {
      if (fs.existsSync(odRoot)) {
        const vaultTargetPath = path.join(odRoot, folderName);
        onedrive = {
          rootPath: odRoot,
          vaultTargetPath,
          existingNoteCount: countMarkdownFiles(vaultTargetPath),
          pendingCloudCount: 0,
        };
        break;
      }
    }
  } else {
    const cloudStorageDir = path.join(home, 'Library', 'CloudStorage');
    if (fs.existsSync(cloudStorageDir)) {
      try {
        const odEntry = fs
          .readdirSync(cloudStorageDir, { withFileTypes: true })
          .find((e) => e.isDirectory() && e.name.startsWith('OneDrive-'));
        if (odEntry) {
          const odRoot = path.join(cloudStorageDir, odEntry.name);
          const vaultTargetPath = path.join(odRoot, folderName);
          onedrive = {
            rootPath: odRoot,
            vaultTargetPath,
            existingNoteCount: countMarkdownFiles(vaultTargetPath),
            pendingCloudCount: 0,
          };
        }
      } catch {
        // ignore
      }
    }
  }

  const localDefault = path.join(app.getPath('documents'), folderName);

  // Identify current provider
  let activeProvider = 'local';
  const normVault = (config.vaultPath || '').toLowerCase();
  if (
    normVault.includes('googledrive-') ||
    normVault.includes('google drive') ||
    googleDrives.some((g) => config.vaultPath.startsWith(g.rootPath))
  ) {
    activeProvider = 'google';
  } else if (
    normVault.includes('com~apple~clouddocs') ||
    normVault.includes('iclouddrive') ||
    normVault.includes('icloud drive')
  ) {
    activeProvider = 'icloud';
  } else if (normVault.includes('onedrive')) {
    activeProvider = 'onedrive';
  }

  return {
    activeProvider,
    currentVaultPath: config.vaultPath,
    vaultFolderName: folderName,
    pendingCloudCount: countICloudStubs(config.vaultPath),
    googleDrives,
    icloud,
    onedrive,
    localDefault,
    gitAvailable: Boolean(findBinary('git')),
    gitRemote: config.cloud?.gitRemote || '',
    lastGitSyncAt: config.cloud?.lastGitSyncAt || null,
  };
}

const SKIP_MERGE_EXTS = new Set(['.gdoc', '.gsheet', '.gslides', '.icloud', '.tmp']);
const SKIP_MERGE_NAMES = new Set(['.git', '.DS_Store', 'desktop.ini', 'Thumbs.db', '.history']);

function copyDirectoryMerge(srcDir, destDir, overwriteExisting = false) {
  if (!fs.existsSync(srcDir) || path.resolve(srcDir) === path.resolve(destDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  let entries = [];
  try {
    entries = fs.readdirSync(srcDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (SKIP_MERGE_NAMES.has(entry.name)) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (SKIP_MERGE_EXTS.has(ext)) continue;
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    try {
      if (entry.isDirectory()) {
        copyDirectoryMerge(src, dest, overwriteExisting);
      } else if (entry.isFile()) {
        const destExists = fs.existsSync(dest);
        if (!destExists) {
          fs.copyFileSync(src, dest);
        } else if (overwriteExisting) {
          if (fs.statSync(src).mtimeMs > fs.statSync(dest).mtimeMs) {
            fs.copyFileSync(src, dest);
          }
        }
      }
    } catch (err) {
      // Skip locked or cloud-placeholder files instead of aborting vault switch
      console.error('Skipped file during vault merge:', src, err?.message);
    }
  }
}

function runGit(args, cwd) {
  return new Promise((resolve, reject) => {
    const gitBin = findBinary('git') || (process.platform === 'win32' ? 'git' : '/usr/bin/git');
    execFile(
      gitBin,
      args,
      { cwd, env: { ...process.env, PATH: getExtendedPath() }, timeout: 60000, windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          return reject(new Error((stderr || stdout || err.message).trim()));
        }
        resolve((stdout || '').trim());
      }
    );
  });
}

const lastSnapshotTime = new Map();

function savePageSnapshot(page, force = false) {
  if (!page?.id || page.isTrashed) return;
  const now = Date.now();
  const prev = lastSnapshotTime.get(page.id) || 0;
  // Throttle automatic snapshots to every 3 minutes unless forced
  if (!force && now - prev < 180000) return;

  try {
    const histDir = path.join(config.vaultPath, '.history', page.id);
    fs.mkdirSync(histDir, { recursive: true });
    const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
    const snapPath = path.join(histDir, `${stamp}.md`);
    fs.writeFileSync(snapPath, `# ${page.title || '제목 없음'}\n\n${page.content || ''}`, 'utf-8');
    lastSnapshotTime.set(page.id, now);

    // Keep last 20 snapshots per page
    const files = fs
      .readdirSync(histDir)
      .filter((f) => f.endsWith('.md'))
      .sort()
      .reverse();
    for (const old of files.slice(20)) {
      try {
        fs.unlinkSync(path.join(histDir, old));
      } catch {
        // ignore
      }
    }
  } catch (err) {
    console.error('Failed to save snapshot:', err);
  }
}

function sanitizeFilename(name) {
  const cleaned = (name || '제목 없음')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || '제목 없음';
}

function uniqueFilePath(dir, baseName, ignoreFullPath = null) {
  let candidate = path.join(dir, `${baseName}.md`);
  if (candidate === ignoreFullPath || !fs.existsSync(candidate)) {
    return candidate;
  }
  let counter = 2;
  while (true) {
    candidate = path.join(dir, `${baseName} (${counter}).md`);
    if (candidate === ignoreFullPath || !fs.existsSync(candidate)) {
      return candidate;
    }
    counter += 1;
  }
}

function writeMarkdownFile(filePath, frontmatter, content) {
  lastSelfWriteAt = Date.now();
  const cleanFm = JSON.parse(JSON.stringify(frontmatter));
  const output = matter.stringify(content || '', cleanFm);
  fs.writeFileSync(filePath, output, 'utf-8');
}

function startVaultWatcher() {
  if (vaultWatcher) {
    try {
      vaultWatcher.close();
    } catch {
      // ignore
    }
    vaultWatcher = null;
  }
  if (!config.vaultPath || !fs.existsSync(config.vaultPath)) return;

  try {
    vaultWatcher = fs.watch(config.vaultPath, { recursive: true, persistent: false }, (_eventType, filename) => {
      if (!filename) return;
      const normName = String(filename).replace(/\\/g, '/');
      if (
        normName.startsWith('.history/') ||
        normName.startsWith('.git/') ||
        normName.startsWith('_assets/') ||
        normName.endsWith('.DS_Store')
      ) {
        return;
      }
      // Watch both .md files and folder create/delete events (no extension)
      const base = path.basename(normName);
      if (base.includes('.') && !base.endsWith('.md')) return;
      // Ignore events caused by Folio's own disk writes within the last 1.2s
      if (Date.now() - lastSelfWriteAt < 1200) return;

      if (watchDebounceTimer) clearTimeout(watchDebounceTimer);
      watchDebounceTimer = setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('vault:changed');
        }
      }, 350);
    });
  } catch (err) {
    console.error('Failed to watch vault directory:', err);
  }
}

function seedStarterVault(vaultPath) {
  const now = new Date();
  const iso = now.toISOString();
  const formatDay = (offset) => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  const starterPages = [
    {
      filename: 'Folio 시작 가이드.md',
      frontmatter: {
        id: 'pg_welcome',
        title: 'Folio 시작 가이드',
        icon: '✨',
        cover: 'gradient-aurora',
        parentId: null,
        order: 0,
        isFavorite: true,
        isTrashed: false,
        type: 'page',
        createdAt: iso,
        updatedAt: iso,
      },
      content: `# 나만의 로컬 마크다운 워크스페이스, Folio에 오신 것을 환영합니다

> [!NOTE] 💡 모든 노트는 내 ${process.platform === 'win32' ? 'PC' : 'Mac'}의 실제 \`.md\` 파일로 저장됩니다. 상단 우측의 **${process.platform === 'win32' ? '탐색기' : 'Finder'}** 버튼을 누르면 저장된 마크다운 파일과 \`_assets\` 이미지 폴더를 바로 확인할 수 있습니다.

## 핵심 단축키 & 사용법

- [x] 슬래시(\`/\`)를 입력해 블록 메뉴 열기 (\`/제목\`, \`/할일\`, \`/토글\`, \`/코드\`, \`/이미지\`, \`/받아쓰기\`, \`/ai\`)
- [x] \`Cmd + K\`로 모든 페이지와 본문 내용 빠르게 검색하기
- [ ] \`Cmd + Shift + D\`로 **음성 받아쓰기** 시작하기
- [ ] \`Cmd + J\`로 **Gemini · Codex AI 어시스턴트** 열기
- [ ] 텍스트를 드래그해 **굵게**, *기울임*, \`인라인 코드\` 서식 적용하기

<details>
<summary>토글 블록을 클릭해 숨겨진 팁 확인하기</summary>

마크다운 단축 문법도 바로 동작합니다! 빈 줄에서 \`# \`, \`## \`, \`- \`, \`1. \`, \`[] \`, \`> \`, \`---\`를 입력해 보세요. 상단의 \`</>\` 버튼으로 실시간 마크다운 원본도 확인하고 직접 편집할 수 있습니다.
</details>

## 코드 블록 예시

\`\`\`typescript
const workspace = {
  name: 'Folio',
  storage: 'Local Markdown (.md)',
  ai: ['Gemini 4', 'Codex CLI / OpenAI', 'Voice Dictation'],
};
\`\`\`

---

> "생각을 정리하는 도구는 빠르고, 가볍고, 내 데이터를 내가 완전히 소유할 수 있어야 합니다."
`,
    },
    {
      filename: '빠른 메모 & 아이디어.md',
      frontmatter: {
        id: 'pg_quick_notes',
        title: '빠른 메모 & 아이디어',
        icon: '📝',
        cover: null,
        parentId: 'pg_welcome',
        order: 0,
        isFavorite: false,
        isTrashed: false,
        type: 'page',
        createdAt: iso,
        updatedAt: iso,
      },
      content: `## 오늘의 메모

- 주말에 읽을 책 목록 정리하기
- 사이드바에서 페이지 위에 마우스를 올리고 \`+\` 버튼을 누르면 하위 페이지를 무한히 만들 수 있습니다.
`,
    },
    {
      filename: '개인 프로젝트 & 할 일.md',
      frontmatter: {
        id: 'db_tasks',
        title: '개인 프로젝트 & 할 일',
        icon: '🗂️',
        cover: 'gradient-sunset',
        parentId: null,
        order: 1,
        isFavorite: true,
        isTrashed: false,
        type: 'database',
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
      },
      content: `개인 업무와 프로젝트를 **표 / 칸반 보드 / 캘린더** 뷰로 자유롭게 전환하며 관리해 보세요.`,
    },
    {
      filename: '주간 독서 노트 정리.md',
      frontmatter: {
        id: 'pg_task_1',
        title: '주간 독서 노트 정리',
        icon: '📚',
        cover: null,
        parentId: 'db_tasks',
        order: 0,
        isFavorite: false,
        isTrashed: false,
        type: 'page',
        props: {
          status: '진행 중',
          priority: '높음',
          dueDate: formatDay(0),
          tags: ['독서', '개인'],
          done: false,
        },
        createdAt: iso,
        updatedAt: iso,
      },
      content: `## 인상 깊은 문장 모음\n\n- 작은 습관이 복리로 쌓여 큰 변화를 만든다.\n`,
    },
    {
      filename: '운동 루틴 계획 세우기.md',
      frontmatter: {
        id: 'pg_task_2',
        title: '운동 루틴 계획 세우기',
        icon: '🏃',
        cover: null,
        parentId: 'db_tasks',
        order: 1,
        isFavorite: false,
        isTrashed: false,
        type: 'page',
        props: {
          status: '할 일',
          priority: '보통',
          dueDate: formatDay(2),
          tags: ['건강'],
          done: false,
        },
        createdAt: iso,
        updatedAt: iso,
      },
      content: `## 주 3회 러닝 & 근력 루틴\n\n- 월/수/금: 30분 조깅 + 스트레칭\n`,
    },
    {
      filename: '여행 체크리스트 작성.md',
      frontmatter: {
        id: 'pg_task_3',
        title: '여행 체크리스트 작성',
        icon: '✈️',
        cover: null,
        parentId: 'db_tasks',
        order: 2,
        isFavorite: false,
        isTrashed: false,
        type: 'page',
        props: {
          status: '검토',
          priority: '높음',
          dueDate: formatDay(4),
          tags: ['여행', '개인'],
          done: false,
        },
        createdAt: iso,
        updatedAt: iso,
      },
      content: `## 준비물\n\n- [x] 여권 및 항공권 확인\n- [ ] 충전기 & 어댑터 챙기기\n`,
    },
    {
      filename: '개인 지식 보관함 세팅.md',
      frontmatter: {
        id: 'pg_task_4',
        title: '개인 지식 보관함 세팅',
        icon: '⚙️',
        cover: null,
        parentId: 'db_tasks',
        order: 3,
        isFavorite: false,
        isTrashed: false,
        type: 'page',
        props: {
          status: '완료',
          priority: '낮음',
          dueDate: formatDay(-1),
          tags: ['생산성'],
          done: true,
        },
        createdAt: iso,
        updatedAt: iso,
      },
      content: `로컬 마크다운 폴더 기반의 Folio 세팅 완료!\n`,
    },
  ];

  for (const item of starterPages) {
    const targetPath = path.join(vaultPath, item.filename);
    writeMarkdownFile(targetPath, item.frontmatter, item.content);
  }
}

const IGNORED_VAULT_DIRS = new Set(['_assets', '.trash', '.history', '.git', 'node_modules']);

const KNOWN_FM_KEYS = new Set([
  'id',
  'title',
  'icon',
  'cover',
  'parentId',
  'order',
  'isFavorite',
  'isTrashed',
  'trashedAt',
  'type',
  'fontStyle',
  'fullWidth',
  'dbSchema',
  'props',
  'createdAt',
  'updatedAt',
]);

function normalizeRelativeFolder(folderStr) {
  if (!folderStr) return '';
  return String(folderStr)
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => sanitizeFilename(seg))
    .filter((seg) => seg && seg !== '.' && seg !== '..' && !IGNORED_VAULT_DIRS.has(seg))
    .join('/');
}

function listAllFolders(baseDir = config.vaultPath, relPrefix = '') {
  if (!fs.existsSync(baseDir)) return [];
  const results = [];
  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith('.') || IGNORED_VAULT_DIRS.has(entry.name)) continue;
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    results.push(rel);
    results.push(...listAllFolders(path.join(baseDir, entry.name), rel));
  }
  return results.sort((a, b) => a.localeCompare(b));
}

function readFileWithRetry(fullPath, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      return fs.readFileSync(fullPath, 'utf-8');
    } catch (err) {
      if (i === retries) throw err;
    }
  }
  return '';
}

function scanDirectory(dirPath, isTrashedDir, relFolder = '') {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const pages = [];

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (!isTrashedDir && !entry.name.startsWith('.') && !IGNORED_VAULT_DIRS.has(entry.name)) {
        const nextRel = relFolder ? `${relFolder}/${entry.name}` : entry.name;
        pages.push(...scanDirectory(fullPath, false, nextRel));
      }
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    try {
      const raw = readFileWithRetry(fullPath, 2);
      const parsed = matter(raw);
      const data = parsed.data || {};
      const stat = fs.statSync(fullPath);

      let id = data.id;
      let needsRewrite = false;
      if (!id) {
        id = `pg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
        needsRewrite = true;
      }

      // Extract any universal top-level custom YAML keys (Obsidian / LLM-wiki compatible)
      const yamlMeta = {};
      for (const [k, v] of Object.entries(data)) {
        if (KNOWN_FM_KEYS.has(k) || v === undefined || v === null) continue;
        yamlMeta[k] = typeof v === 'object' ? JSON.stringify(v) : String(v);
      }

      const fallbackTitle = entry.name.replace(/\.md$/i, '');
      const page = {
        id,
        title: typeof data.title === 'string' ? data.title : fallbackTitle,
        icon: data.icon ?? null,
        cover: data.cover ?? null,
        parentId: data.parentId ?? null,
        order: typeof data.order === 'number' ? data.order : 0,
        isFavorite: Boolean(data.isFavorite),
        isTrashed: isTrashedDir ? true : Boolean(data.isTrashed),
        trashedAt: data.trashedAt ?? null,
        type: data.type === 'database' ? 'database' : 'page',
        fontStyle: data.fontStyle || 'sans',
        fullWidth: Boolean(data.fullWidth),
        dbSchema: data.dbSchema ?? undefined,
        props: data.props ?? undefined,
        yamlMeta: Object.keys(yamlMeta).length > 0 ? yamlMeta : undefined,
        folder: isTrashedDir ? '' : relFolder,
        content: parsed.content.replace(/^\n/, ''),
        filePath: fullPath,
        fileName: entry.name,
        createdAt: data.createdAt || stat.birthtime.toISOString(),
        updatedAt: data.updatedAt || stat.mtime.toISOString(),
      };

      if (needsRewrite) {
        const { content, filePath: _fp, fileName: _fn, folder: _f, yamlMeta: ym, ...fm } = page;
        writeMarkdownFile(fullPath, { ...fm, ...(ym || {}) }, content);
      }

      pages.push(page);
    } catch (err) {
      console.error('Error reading markdown file:', fullPath, err);
    }
  }

  return pages;
}

function listAllPages() {
  ensureVaultStructure(config.vaultPath);
  const active = scanDirectory(config.vaultPath, false);
  const trashed = scanDirectory(path.join(config.vaultPath, '.trash'), true);
  return [...active, ...trashed].sort((a, b) => {
    if ((a.order ?? 0) !== (b.order ?? 0)) return (a.order ?? 0) - (b.order ?? 0);
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

function findFileByIdInDir(dir, pageId, recursive) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (recursive && !entry.name.startsWith('.') && !IGNORED_VAULT_DIRS.has(entry.name)) {
        const found = findFileByIdInDir(fullPath, pageId, true);
        if (found) return found;
      }
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    try {
      const parsed = matter(fs.readFileSync(fullPath, 'utf-8'));
      if (parsed.data && parsed.data.id === pageId) {
        return fullPath;
      }
    } catch {
      // ignore unreadable file
    }
  }
  return null;
}

function findFileById(pageId) {
  return (
    findFileByIdInDir(config.vaultPath, pageId, true) ||
    findFileByIdInDir(path.join(config.vaultPath, '.trash'), pageId, false)
  );
}

function savePageToDisk(page) {
  ensureVaultStructure(config.vaultPath);
  const cleanFolder = normalizeRelativeFolder(page.folder || '');
  const targetDir = page.isTrashed
    ? path.join(config.vaultPath, '.trash')
    : cleanFolder
    ? path.join(config.vaultPath, cleanFolder)
    : config.vaultPath;

  fs.mkdirSync(targetDir, { recursive: true });

  const existingPath =
    page.filePath && fs.existsSync(page.filePath)
      ? page.filePath
      : findFileById(page.id);

  const safeBase = sanitizeFilename(page.title);
  let targetPath = existingPath;

  if (!existingPath) {
    targetPath = uniqueFilePath(targetDir, safeBase);
  } else {
    const currentDir = path.dirname(existingPath);
    const currentBase = path.basename(existingPath, '.md');
    const needsMove =
      path.resolve(currentDir).normalize('NFC') !== path.resolve(targetDir).normalize('NFC');
    const baseWithoutCounter = currentBase.replace(/\s\(\d+\)$/, '');
    const titleChanged = baseWithoutCounter.normalize('NFC') !== safeBase.normalize('NFC');

    if (needsMove || titleChanged) {
      targetPath = uniqueFilePath(targetDir, safeBase, existingPath);
    }
  }

  const nowIso = new Date().toISOString();
  const frontmatter = {
    id: page.id,
    title: page.title ?? '',
    icon: page.icon ?? null,
    cover: page.cover ?? null,
    parentId: page.parentId ?? null,
    order: typeof page.order === 'number' ? page.order : 0,
    isFavorite: Boolean(page.isFavorite),
    isTrashed: Boolean(page.isTrashed),
    trashedAt: page.trashedAt ?? null,
    type: page.type === 'database' ? 'database' : 'page',
    fontStyle: page.fontStyle || 'sans',
    fullWidth: Boolean(page.fullWidth),
    createdAt: page.createdAt || nowIso,
    updatedAt: nowIso,
  };
  if (page.dbSchema) frontmatter.dbSchema = page.dbSchema;
  if (page.props) frontmatter.props = page.props;
  if (page.yamlMeta && typeof page.yamlMeta === 'object') {
    for (const [k, v] of Object.entries(page.yamlMeta)) {
      const key = String(k).trim();
      if (!key || KNOWN_FM_KEYS.has(key)) continue;
      frontmatter[key] = v;
    }
  }

  writeMarkdownFile(targetPath, frontmatter, page.content || '');
  savePageSnapshot(page, false);

  if (existingPath && existingPath !== targetPath && fs.existsSync(existingPath)) {
    try {
      fs.unlinkSync(existingPath);
    } catch (err) {
      console.error('Failed to remove old renamed file:', err);
    }
  }

  return {
    ...page,
    updatedAt: nowIso,
    filePath: targetPath,
    fileName: path.basename(targetPath),
  };
}

// ================= AI & TRANSCRIPTION ENGINES =================

async function getGoogleGenAIClient(apiVersion) {
  const apiKey =
    (config.ai?.geminiApiKey || '').trim() ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('Gemini API 키가 설정되지 않았습니다. 우측 상단 AI 설정(⚙️)에서 Gemini API 키를 입력해 주세요.');
  }
  const { GoogleGenAI } = await import('@google/genai');
  return new GoogleGenAI(apiVersion ? { apiKey, apiVersion } : { apiKey });
}

async function runGeminiAI({ prompt, context, pageTitle, model }) {
  const ai = await getGoogleGenAIClient();
  const preferred = model || config.ai?.geminiModel || 'gemini-3.5-flash-lite';
  const fallbackPool = [
    preferred,
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-4-neon',
    'gemini-4-hydrogen',
  ].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

  const systemInstruction =
    '당신은 개인용 로컬 마크다운 노트 앱(Folio)에 내장된 유능한 AI 어시스턴트입니다. 사용자의 질문과 현재 페이지 문맥을 바탕으로 깔끔한 마크다운 형식으로 정확하고 간결하게 답변하세요. 사용자가 한국어로 질문하면 한국어로 답변합니다.';

  const fullInput = context
    ? `[현재 페이지 제목]: ${pageTitle || '제목 없음'}\n\n[현재 페이지 내용]:\n${context}\n\n[사용자 요청]:\n${prompt}`
    : prompt;

  let lastErr = null;
  for (const targetModel of fallbackPool) {
    try {
      const interaction = await ai.interactions.create({
        model: targetModel,
        system_instruction: systemInstruction,
        input: fullInput,
      });

      const text = interaction.output_text;
      if (text) {
        return { text, modelUsed: targetModel, provider: 'gemini' };
      }
    } catch (err) {
      lastErr = err;
      const status = err?.status;
      const msg = String(err?.message || '');
      // Retry with fallback model only on transient load (503), rate limit (429), or unavailable model (404)
      if (
        status === 503 ||
        status === 429 ||
        status === 404 ||
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('high demand') ||
        msg.includes('RESOURCE_EXHAUSTED')
      ) {
        continue;
      }
      throw err;
    }
  }
  throw new Error(lastErr?.message || 'Gemini로부터 텍스트 응답을 받지 못했습니다.');
}

function quoteWinCmdArg(arg) {
  const s = String(arg);
  if (!s || /[\s"&|<>^()]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function spawnCli(binPath, args, opts = {}) {
  const baseOpts = {
    env: { ...process.env, PATH: getExtendedPath() },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    ...opts,
  };
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(binPath)) {
    const comspec = process.env.ComSpec || 'cmd.exe';
    const cmdLine = `"${binPath}" ${args.map(quoteWinCmdArg).join(' ')}`;
    return spawn(comspec, ['/d', '/s', '/c', `"${cmdLine}"`], {
      ...baseOpts,
      shell: false,
      windowsVerbatimArguments: true,
    });
  }
  return spawn(binPath, args, {
    ...baseOpts,
    shell: false,
  });
}

function runCodexCLI({ prompt, context, pageTitle, model }) {
  return new Promise((resolve, reject) => {
    const codexBin = findBinary('codex');
    if (!codexBin) {
      return reject(
        new Error(
          '로컬에 Codex CLI가 설치되어 있지 않습니다. AI 설정(⚙️)에서 OpenAI API 키 모드로 전환하거나 Codex CLI를 설치해 주세요.'
        )
      );
    }

    const tmpOut = path.join(
      os.tmpdir(),
      `folio-codex-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.txt`
    );

    const args = [
      'exec',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      '--color',
      'never',
      '-o',
      tmpOut,
      '-C',
      config.vaultPath || process.cwd(),
    ];

    const selectedModel = (model || config.ai?.codexModel || '').trim();
    if (selectedModel) {
      args.push('-m', selectedModel);
    }
    args.push('-'); // read prompt from stdin

    const fullPrompt = context
      ? `당신은 개인용 마크다운 노트 앱 Folio에 연동된 Codex 어시스턴트입니다. 아래 현재 페이지 내용을 참고해 깔끔한 마크다운으로 답변해 주세요.\n\n[현재 페이지 제목]: ${pageTitle || '제목 없음'}\n\n[현재 페이지 내용]:\n${context}\n\n[요청]:\n${prompt}`
      : `당신은 개인용 마크다운 노트 앱 Folio에 연동된 Codex 어시스턴트입니다. 깔끔한 마크다운으로 답변해 주세요.\n\n[요청]:\n${prompt}`;

    const child = spawnCli(codexBin, args, {
      cwd: config.vaultPath || process.cwd(),
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      reject(new Error('Codex CLI 응답 시간이 초과되었습니다 (120초).'));
    }, 120000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf-8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf-8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Codex CLI 실행 실패: ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      let finalText = '';
      try {
        if (fs.existsSync(tmpOut)) {
          finalText = fs.readFileSync(tmpOut, 'utf-8').trim();
          fs.unlinkSync(tmpOut);
        }
      } catch {
        // ignore
      }

      if (finalText) {
        return resolve({
          text: finalText,
          modelUsed: selectedModel || 'codex-cli',
          provider: 'codex',
        });
      }

      if (code === 0 && stdout.trim()) {
        return resolve({
          text: stdout.trim(),
          modelUsed: selectedModel || 'codex-cli',
          provider: 'codex',
        });
      }

      const errMsg = (stderr || stdout || `exit code ${code}`).trim().slice(0, 400);
      reject(new Error(`Codex CLI 오류: ${errMsg}`));
    });

    child.stdin.on('error', () => {});
    child.stdin.write(fullPrompt);
    child.stdin.end();
  });
}

async function runOpenAIAPI({ prompt, context, pageTitle, model }) {
  const apiKey = (config.ai?.openaiApiKey || '').trim() || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OpenAI API 키가 설정되지 않았습니다. AI 설정(⚙️)에서 OpenAI API 키를 입력하거나 Codex CLI 모드를 선택해 주세요.');
  }
  const targetModel = (model || config.ai?.codexModel || 'gpt-4.1').trim();
  const userMsg = context
    ? `[현재 페이지 제목]: ${pageTitle || '제목 없음'}\n\n[현재 페이지 내용]:\n${context}\n\n[사용자 요청]:\n${prompt}`
    : prompt;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: targetModel,
      messages: [
        {
          role: 'system',
          content:
            '당신은 개인용 마크다운 노트 앱 Folio에 연동된 Codex/OpenAI 어시스턴트입니다. 깔끔한 마크다운으로 정확하게 답변하세요.',
        },
        { role: 'user', content: userMsg },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API 오류 (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('OpenAI로부터 텍스트 응답을 받지 못했습니다.');
  return { text, modelUsed: targetModel, provider: 'codex' };
}

function runClaudeCLI({ prompt, context, pageTitle, model }) {
  return new Promise((resolve, reject) => {
    const claudeBin = findBinary('claude');
    if (!claudeBin) {
      return reject(
        new Error(
          '로컬에 Claude CLI가 설치되어 있지 않습니다. AI 설정(⚙️)에서 Anthropic API 키 모드로 전환하거나 Claude Code CLI를 설치해 주세요.'
        )
      );
    }

    const args = ['-p', '--output-format', 'text'];
    const selectedModel = (model || config.ai?.claudeModel || '').trim();
    if (selectedModel) {
      args.push('--model', selectedModel);
    }

    const fullPrompt = context
      ? `당신은 개인용 마크다운 노트 앱 Folio에 연동된 Claude 어시스턴트입니다. 아래 현재 페이지 내용을 참고해 깔끔한 마크다운으로 답변해 주세요.\n\n[현재 페이지 제목]: ${pageTitle || '제목 없음'}\n\n[현재 페이지 내용]:\n${context}\n\n[요청]:\n${prompt}`
      : `당신은 개인용 마크다운 노트 앱 Folio에 연동된 Claude 어시스턴트입니다. 깔끔한 마크다운으로 답변해 주세요.\n\n[요청]:\n${prompt}`;

    const child = spawnCli(claudeBin, args, {
      cwd: config.vaultPath || process.cwd(),
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      reject(new Error('Claude CLI 응답 시간이 초과되었습니다 (120초).'));
    }, 120000);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf-8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf-8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Claude CLI 실행 실패: ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && stdout.trim()) {
        return resolve({
          text: stdout.trim(),
          modelUsed: selectedModel || 'claude-cli',
          provider: 'claude',
        });
      }
      const errMsg = (stderr || stdout || `exit code ${code}`).trim().slice(0, 400);
      reject(new Error(`Claude CLI 오류: ${errMsg}`));
    });

    child.stdin.on('error', () => {});
    child.stdin.write(fullPrompt);
    child.stdin.end();
  });
}

async function runClaudeAPI({ prompt, context, pageTitle, model }) {
  const apiKey = (config.ai?.claudeApiKey || '').trim() || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Anthropic(Claude) API 키가 설정되지 않았습니다. AI 설정(⚙️)에서 API 키를 입력하거나 Claude CLI 모드를 선택해 주세요.'
    );
  }
  const targetModel = (model || config.ai?.claudeModel || 'claude-sonnet-4-20250514').trim();
  const userMsg = context
    ? `[현재 페이지 제목]: ${pageTitle || '제목 없음'}\n\n[현재 페이지 내용]:\n${context}\n\n[사용자 요청]:\n${prompt}`
    : prompt;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: targetModel,
      max_tokens: 4096,
      system:
        '당신은 개인용 로컬 마크다운 노트 앱(Folio)에 연동된 유능한 Claude 어시스턴트입니다. 깔끔한 마크다운으로 정확하고 간결하게 답변하세요.',
      messages: [{ role: 'user', content: userMsg }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Claude API 오류 (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = (data.content || [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .trim();
  if (!text) throw new Error('Claude로부터 텍스트 응답을 받지 못했습니다.');
  return { text, modelUsed: targetModel, provider: 'claude' };
}

async function transcribeWithGemini({
  base64Audio,
  mimeType,
  language,
  cleanup,
  previousText,
  mode = 'live',
  contextTitle,
}) {
  const ai = await getGoogleGenAIClient('v1beta');
  const langHint =
    language === 'ko-KR'
      ? '주 언어는 한국어이며, 영어 전문용어나 고유명사가 섞여 있으면 자연스럽게 표기하세요.'
      : language === 'en-US'
      ? 'The primary language is English.'
      : '화자가 말하는 언어(한국어/영어 혼합 포함)를 자동 감지하세요.';

  const styleHint = cleanup
    ? '불필요한 추임새("어...", "음...", "그...")만 가볍게 제거하고 정확한 한국어 띄어쓰기와 문장부호를 적용해 주세요.'
    : '화자가 말한 내용을 빠짐없이 원문 그대로 받아쓰기 해주세요.';

  const topicHint = contextTitle
    ? `현재 작성 중인 노트 주제: "${contextTitle}". 관련 용어나 고유명사를 문맥에 맞게 정확히 인식하세요.`
    : '';

  const contextHint =
    mode === 'live' && previousText
      ? `앞선 문맥: "${previousText.slice(-140)}". 이 뒤를 자연스럽게 이어서 받아쓰세요.`
      : '';

  const finalPassHint =
    mode === 'final'
      ? '전체 녹음 오디오입니다. 처음부터 끝까지 누락 없이 정확하게 전사하고, 긴 발화라면 의미 단위로 자연스럽게 문단을 나눠 주세요.'
      : '';

  const prompt = `이 오디오를 정확하게 텍스트로 받아쓰기 해주세요. ${langHint} ${styleHint} ${topicHint} ${contextHint} ${finalPassHint} 오디오가 무음이거나 알아들을 수 있는 말이 없으면 빈 문자열만 출력하고, 말이 있으면 설명이나 따옴표 없이 받아쓴 텍스트만 출력하세요.`;

  const cleanMime = (mimeType || 'audio/wav').split(';')[0].trim();

  // Prioritize dedicated speech model (gemini-3.5-transcribe), with fast multimodal fallbacks
  const modelsToTry = [
    'gemini-3.5-transcribe',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ];
  let lastErr = null;
  for (const m of modelsToTry) {
    try {
      const response = await ai.interactions.create({
        model: m,
        input: [
          { type: 'text', text: prompt },
          { type: 'audio', data: base64Audio, mime_type: cleanMime },
        ],
      });
      const text = (response.output_text || '').trim();
      const isSilent = !text || text === 'SILENT' || text === '(무음)' || text === '[무음]';
      if (isSilent) {
        // In final pass on full audio, try fallback model once before concluding silence
        if (mode === 'final' && m === 'gemini-3.5-transcribe') {
          continue;
        }
        return { text: '', engine: m };
      }
      return { text, engine: m };
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Gemini 받아쓰기 실패: ${lastErr?.message || '알 수 없는 오류'}`);
}

async function transcribeWithOpenAI({ base64Audio, mimeType, language }) {
  const apiKey = (config.ai?.openaiApiKey || '').trim() || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OpenAI API 키가 설정되지 않았습니다. AI 설정(⚙️)에서 API 키를 입력하거나 받아쓰기 엔진을 변경해 주세요.');
  }

  const cleanMime = (mimeType || 'audio/wav').split(';')[0].trim();
  const ext = cleanMime.includes('wav')
    ? 'wav'
    : cleanMime.includes('mp4')
    ? 'm4a'
    : cleanMime.includes('ogg')
    ? 'ogg'
    : 'webm';
  const buffer = Buffer.from(base64Audio, 'base64');
  const blob = new Blob([buffer], { type: cleanMime });

  const form = new FormData();
  form.append('file', blob, `dictation.${ext}`);
  form.append('model', 'gpt-4o-mini-transcribe');
  if (language === 'ko-KR') form.append('language', 'ko');
  else if (language === 'en-US') form.append('language', 'en');

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI 받아쓰기 오류 (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  return { text: (data.text || '').trim(), engine: 'gpt-4o-mini-transcribe' };
}

function createWindow() {
  const isDark =
    DARK_THEME_IDS.has(config.theme) ||
    (config.theme === 'system' && nativeTheme.shouldUseDarkColors);

  const isMac = process.platform === 'darwin';
  const winIconPath = path.join(__dirname, '../build/icon.png');

  const savedW = Math.max(880, Number(config.windowBounds?.width) || 1380);
  const savedH = Math.max(560, Number(config.windowBounds?.height) || 860);

  mainWindow = new BrowserWindow({
    width: savedW,
    height: savedH,
    minWidth: 880,
    minHeight: 560,
    title: 'Folio',
    icon: !isMac && fs.existsSync(winIconPath) ? winIconPath : undefined,
    autoHideMenuBar: !isMac,
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    ...(isMac ? { trafficLightPosition: { x: 16, y: 15 } } : {}),
    backgroundColor: isDark ? '#191919' : '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      plugins: true,
    },
  });

  if (config.windowBounds?.isMaximized) {
    mainWindow.maximize();
  }

  let boundsSaveTimer = null;
  const persistBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (boundsSaveTimer) clearTimeout(boundsSaveTimer);
    boundsSaveTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const isMax = mainWindow.isMaximized();
      const b = isMax ? mainWindow.getNormalBounds() : mainWindow.getBounds();
      config.windowBounds = {
        width: Math.max(880, b.width),
        height: Math.max(560, b.height),
        isMaximized: isMax,
      };
      saveConfig();
    }, 400);
  };
  mainWindow.on('resize', persistBounds);
  mainWindow.on('maximize', persistBounds);
  mainWindow.on('unmaximize', persistBounds);

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'folio-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: true,
    },
  },
]);

app.whenReady().then(() => {
  loadConfig();
  if (config.theme === 'system') {
    nativeTheme.themeSource = 'system';
  } else {
    nativeTheme.themeSource = DARK_THEME_IDS.has(config.theme) ? 'dark' : 'light';
  }

  // Allow microphone permission for voice dictation inside Electron
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    if (permission === 'media' || permission === 'audioCapture' || permission === 'microphone') {
      if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
        systemPreferences.askForMediaAccess('microphone').then((granted) => callback(granted));
        return;
      }
      callback(true);
      return;
    }
    callback(false);
  });

  // Serve local vault assets (images & audio) with full HTTP Range (206) support for <audio> playback
  protocol.handle('folio-asset', (request) => {
    try {
      const url = new URL(request.url);
      const relPath = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      const fullPath = path.resolve(config.vaultPath, relPath);
      const vaultRoot = path.resolve(config.vaultPath);
      if (fullPath !== vaultRoot && !fullPath.startsWith(vaultRoot + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!fs.existsSync(fullPath)) {
        return new Response('Not Found', { status: 404 });
      }

      const ext = path.extname(fullPath).toLowerCase();
      const mimeMap = {
        '.wav': 'audio/wav',
        '.mp3': 'audio/mpeg',
        '.m4a': 'audio/mp4',
        '.ogg': 'audio/ogg',
        '.webm': 'audio/webm',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.webp': 'image/webp',
        '.svg': 'image/svg+xml',
        '.pdf': 'application/pdf',
      };
      const contentType = mimeMap[ext] || 'application/octet-stream';
      const stat = fs.statSync(fullPath);
      const fileSize = stat.size;
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
        if (match) {
          const start = match[1] ? parseInt(match[1], 10) : 0;
          const end = match[2] ? Math.min(parseInt(match[2], 10), fileSize - 1) : fileSize - 1;
          if (start >= fileSize || start > end) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${fileSize}` },
            });
          }
          const chunkSize = end - start + 1;
          const buf = Buffer.alloc(chunkSize);
          const fd = fs.openSync(fullPath, 'r');
          try {
            fs.readSync(fd, buf, 0, chunkSize, start);
          } finally {
            fs.closeSync(fd);
          }
          return new Response(buf, {
            status: 206,
            headers: {
              'Content-Type': contentType,
              'Content-Length': String(chunkSize),
              'Content-Range': `bytes ${start}-${end}/${fileSize}`,
              'Accept-Ranges': 'bytes',
            },
          });
        }
      }

      const data = fs.readFileSync(fullPath);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(fileSize),
          'Accept-Ranges': 'bytes',
        },
      });
    } catch {
      return new Response('Bad Request', { status: 400 });
    }
  });

  createWindow();
  startVaultWatcher();
  ensureExternalMcpScript();
  if (config.bridge?.enabled) {
    startAgentBridgeServer();
  }
  setTimeout(() => checkDueRemindersOnStartup(), 4000);

  // Global Quick Capture shortcut (Option + Shift + N) anywhere on macOS
  try {
    globalShortcut.register('Alt+Shift+N', () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        createWindow();
      }
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('app:openQuickCapture');
    });
  } catch (err) {
    console.error('Failed to register global shortcut:', err);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      startVaultWatcher();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  stopAgentBridgeServer();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// ================= VAULT IPC HANDLERS =================

ipcMain.handle('vault:getInfo', () => {
  return {
    vaultPath: config.vaultPath,
    vaultName: path.basename(config.vaultPath),
    theme: config.theme,
    systemDark: nativeTheme.shouldUseDarkColors,
    appVersion: app.getVersion(),
  };
});

ipcMain.handle('vault:chooseFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '마크다운 보관함(Vault) / 클라우드 동기화 폴더 선택',
    defaultPath: config.vaultPath,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const chosen = result.filePaths[0];
  if (chosen.toLowerCase().includes('com~apple~clouddocs') || countICloudStubs(chosen) > 0) {
    await hydrateICloudFolder(chosen);
  }
  const hasNotes = hasAnyMarkdownFile(chosen) || countICloudStubs(chosen) > 0;
  config.vaultPath = chosen;
  ensureVaultStructure(config.vaultPath, hasNotes);
  saveConfig();
  startVaultWatcher();
  return {
    vaultPath: config.vaultPath,
    vaultName: path.basename(config.vaultPath),
    cloudStatus: detectCloudDrives(),
    pages: listAllPages(),
    folders: listAllFolders(),
  };
});

ipcMain.handle('vault:openInFinder', async (_e, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
  } else {
    shell.openPath(config.vaultPath);
  }
  return true;
});

ipcMain.handle('vault:listPages', () => listAllPages());

ipcMain.handle('vault:listFolders', () => listAllFolders());

ipcMain.handle('vault:createFolder', (_e, relativePath) => {
  const clean = normalizeRelativeFolder(relativePath);
  if (!clean) throw new Error('올바른 폴더 이름을 입력해 주세요.');
  const fullPath = path.join(config.vaultPath, clean);
  lastSelfWriteAt = Date.now();
  fs.mkdirSync(fullPath, { recursive: true });
  return listAllFolders();
});

function resolveExistingVaultSubpath(relativePath) {
  const clean = normalizeRelativeFolder(relativePath);
  if (!clean) return null;
  const direct = path.join(config.vaultPath, clean);
  if (fs.existsSync(direct)) return direct;

  // Fallback for macOS NFD vs NFC Unicode folder names
  const segments = clean.split('/');
  let curDir = config.vaultPath;
  for (const seg of segments) {
    if (!fs.existsSync(curDir)) return null;
    const directNext = path.join(curDir, seg);
    if (fs.existsSync(directNext)) {
      curDir = directNext;
      continue;
    }
    const targetNfc = seg.normalize('NFC');
    const entries = fs.readdirSync(curDir, { withFileTypes: true });
    const matched = entries.find((e) => e.isDirectory() && e.name.normalize('NFC') === targetNfc);
    if (!matched) return null;
    curDir = path.join(curDir, matched.name);
  }
  return curDir;
}

ipcMain.handle('vault:renameFolder', (_e, { oldPath, newName }) => {
  const cleanOld = normalizeRelativeFolder(oldPath);
  const cleanBase = sanitizeFilename(newName);
  if (!cleanOld || !cleanBase) throw new Error('올바른 폴더 이름을 입력해 주세요.');
  const srcFull = resolveExistingVaultSubpath(oldPath);
  if (!srcFull || !fs.existsSync(srcFull)) throw new Error('원본 폴더를 찾을 수 없습니다.');
  const destFull = path.join(path.dirname(srcFull), cleanBase);
  if (path.resolve(srcFull) === path.resolve(destFull)) {
    return { folders: listAllFolders(), pages: listAllPages() };
  }
  if (fs.existsSync(destFull)) throw new Error('같은 이름의 폴더가 이미 존재합니다.');
  lastSelfWriteAt = Date.now();
  fs.renameSync(srcFull, destFull);
  return { folders: listAllFolders(), pages: listAllPages() };
});

ipcMain.handle('vault:moveFolder', (_e, { sourcePath, targetParentPath }) => {
  const cleanSrc = normalizeRelativeFolder(sourcePath);
  const cleanTargetParent = normalizeRelativeFolder(targetParentPath || '');
  if (!cleanSrc) throw new Error('이동할 폴더 경로가 올바르지 않습니다.');
  if (
    cleanTargetParent === cleanSrc ||
    cleanTargetParent.startsWith(`${cleanSrc}/`)
  ) {
    throw new Error('폴더를 자기 자신이나 하위 폴더 안으로 이동할 수 없습니다.');
  }
  const srcFull = resolveExistingVaultSubpath(sourcePath);
  if (!srcFull || !fs.existsSync(srcFull)) throw new Error('이동할 폴더를 찾을 수 없습니다.');
  const folderBase = path.basename(srcFull);
  const destParentFull = cleanTargetParent
    ? resolveExistingVaultSubpath(cleanTargetParent) || path.join(config.vaultPath, cleanTargetParent)
    : config.vaultPath;
  fs.mkdirSync(destParentFull, { recursive: true });
  const destFull = path.join(destParentFull, folderBase);
  if (path.resolve(srcFull).normalize('NFC') === path.resolve(destFull).normalize('NFC')) {
    return { folders: listAllFolders(), pages: listAllPages() };
  }
  if (fs.existsSync(destFull)) {
    throw new Error('대상 위치에 같은 이름의 폴더가 이미 존재합니다.');
  }
  lastSelfWriteAt = Date.now();
  fs.renameSync(srcFull, destFull);
  return { folders: listAllFolders(), pages: listAllPages() };
});

ipcMain.handle('vault:deleteFolder', (_e, relativePath) => {
  const fullPath = resolveExistingVaultSubpath(relativePath);
  if (!fullPath || !fs.existsSync(fullPath)) {
    throw new Error('삭제할 폴더를 찾을 수 없습니다.');
  }
  // Safety guard: never delete the vault root itself
  if (path.resolve(fullPath) === path.resolve(config.vaultPath)) {
    throw new Error('루트 보관함 폴더는 삭제할 수 없습니다.');
  }
  // Move any .md files inside the folder (recursively) into .trash before removing directory
  const trashDir = path.join(config.vaultPath, '.trash');
  fs.mkdirSync(trashDir, { recursive: true });
  const moveMarkdownToTrash = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        moveMarkdownToTrash(p);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        try {
          const dest = uniqueFilePath(trashDir, path.basename(entry.name, '.md'));
          fs.copyFileSync(p, dest);
          fs.unlinkSync(p);
        } catch (err) {
          console.error('Failed to move md to trash:', err);
        }
      }
    }
  };
  lastSelfWriteAt = Date.now();
  moveMarkdownToTrash(fullPath);
  fs.rmSync(fullPath, { recursive: true, force: true });
  return { folders: listAllFolders(), pages: listAllPages() };
});

ipcMain.handle('vault:openFolderInExplorer', (_e, relativePath) => {
  const target = relativePath ? resolveExistingVaultSubpath(relativePath) : config.vaultPath;
  if (target && fs.existsSync(target)) {
    shell.openPath(target);
    return true;
  }
  return false;
});

ipcMain.handle('vault:savePage', (_e, page) => savePageToDisk(page));

ipcMain.handle('vault:deletePagePermanently', (_e, pageId) => {
  const filePath = findFileById(pageId);
  if (filePath && fs.existsSync(filePath)) {
    lastSelfWriteAt = Date.now();
    fs.unlinkSync(filePath);
    return true;
  }
  return false;
});

ipcMain.handle('vault:saveImageBuffer', (_e, { base64, ext, originalName }) => {
  ensureVaultStructure(config.vaultPath);
  const safeExt = (ext || 'png').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'png';
  const base = sanitizeFilename((originalName || 'image').replace(/\.[^.]+$/, '')).slice(0, 32);
  const fileName = `${Date.now()}-${base}.${safeExt}`;
  const relPath = `_assets/${fileName}`;
  const fullPath = path.join(config.vaultPath, '_assets', fileName);
  const buffer = Buffer.from(base64, 'base64');
  fs.writeFileSync(fullPath, buffer);
  return {
    relativePath: relPath,
    url: `folio-asset://local/${encodeURIComponent(relPath).replace(/%2F/g, '/')}`,
  };
});

ipcMain.handle('vault:saveAudioBuffer', (_e, { base64, ext, label }) => {
  ensureVaultStructure(config.vaultPath);
  const safeExt = (ext || 'wav').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'wav';
  const base = sanitizeFilename(label || 'voice').slice(0, 32);
  const fileName = `voice-${Date.now()}-${base}.${safeExt}`;
  const relPath = `_assets/${fileName}`;
  const fullPath = path.join(config.vaultPath, '_assets', fileName);
  const buffer = Buffer.from(base64, 'base64');
  fs.writeFileSync(fullPath, buffer);
  return {
    relativePath: relPath,
    url: `folio-asset://local/${encodeURIComponent(relPath).replace(/%2F/g, '/')}`,
  };
});

ipcMain.handle('vault:pickImage', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '이미지 선택',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }],
  });
  if (result.canceled || !result.filePaths.length) return null;
  ensureVaultStructure(config.vaultPath);
  const srcPath = result.filePaths[0];
  const ext = path.extname(srcPath).slice(1) || 'png';
  const base = sanitizeFilename(path.basename(srcPath, path.extname(srcPath))).slice(0, 32);
  const fileName = `${Date.now()}-${base}.${ext}`;
  const relPath = `_assets/${fileName}`;
  const destPath = path.join(config.vaultPath, '_assets', fileName);
  fs.copyFileSync(srcPath, destPath);
  return {
    relativePath: relPath,
    url: `folio-asset://local/${encodeURIComponent(relPath).replace(/%2F/g, '/')}`,
  };
});

ipcMain.handle('vault:importMarkdown', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '마크다운(.md) 파일 불러오기',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }],
  });
  if (result.canceled || !result.filePaths.length) return [];

  const imported = [];
  for (const srcPath of result.filePaths) {
    try {
      const raw = fs.readFileSync(srcPath, 'utf-8');
      const parsed = matter(raw);
      const data = parsed.data || {};
      const fallbackTitle = path.basename(srcPath, path.extname(srcPath));
      const nowIso = new Date().toISOString();
      const page = {
        id: `pg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        title: typeof data.title === 'string' && data.title.trim() ? data.title : fallbackTitle,
        icon: data.icon ?? '📄',
        cover: data.cover ?? null,
        parentId: null,
        order: Date.now(),
        isFavorite: false,
        isTrashed: false,
        trashedAt: null,
        type: data.type === 'database' ? 'database' : 'page',
        dbSchema: data.dbSchema,
        props: data.props,
        content: parsed.content.replace(/^\n/, ''),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const saved = savePageToDisk(page);
      imported.push(saved);
    } catch (err) {
      console.error('Failed to import:', srcPath, err);
    }
  }
  return imported;
});

ipcMain.handle('vault:exportMarkdown', async (_e, { page, includeFrontmatter }) => {
  const defaultFile = `${sanitizeFilename(page.title || '제목 없음')}.md`;
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '마크다운(.md) 파일로 내보내기',
    defaultPath: path.join(app.getPath('desktop'), defaultFile),
    filters: [{ name: 'Markdown', extensions: ['md'] }],
  });
  if (result.canceled || !result.filePath) return false;

  if (includeFrontmatter) {
    const { content, filePath: _fp, fileName: _fn, ...fm } = page;
    writeMarkdownFile(result.filePath, fm, content || '');
  } else {
    const heading = page.title ? `# ${page.title}\n\n` : '';
    fs.writeFileSync(result.filePath, `${heading}${page.content || ''}`, 'utf-8');
  }
  return result.filePath;
});

ipcMain.handle('app:setTheme', (_e, theme) => {
  config.theme = theme;
  if (theme === 'system') {
    nativeTheme.themeSource = 'system';
  } else {
    nativeTheme.themeSource = DARK_THEME_IDS.has(theme) ? 'dark' : 'light';
  }
  saveConfig();
  return true;
});

// ================= AI & DICTATION IPC HANDLERS =================

ipcMain.handle('ai:getSettings', () => {
  const codexPath = findBinary('codex');
  const geminiCliPath = findBinary('gemini');
  const claudePath = findBinary('claude');
  // Browser Web Speech API is unavailable in Electron; auto-migrate to 'gemini'
  if (config.ai?.dictationEngine === 'browser') {
    config.ai.dictationEngine = 'gemini';
    saveConfig();
  }
  return {
    ...DEFAULT_AI_CONFIG,
    ...(config.ai || {}),
    detected: {
      codexPath,
      geminiCliPath,
      claudePath,
      hasEnvGeminiKey: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
      hasEnvOpenAIKey: Boolean(process.env.OPENAI_API_KEY),
      hasEnvClaudeKey: Boolean(process.env.ANTHROPIC_API_KEY),
    },
  };
});

ipcMain.handle('ai:saveSettings', (_e, nextAI) => {
  const { detected: _d, ...clean } = nextAI || {};
  config.ai = {
    ...DEFAULT_AI_CONFIG,
    ...(config.ai || {}),
    ...clean,
  };
  saveConfig();
  return {
    ...config.ai,
    detected: {
      codexPath: findBinary('codex'),
      geminiCliPath: findBinary('gemini'),
      claudePath: findBinary('claude'),
      hasEnvGeminiKey: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
      hasEnvOpenAIKey: Boolean(process.env.OPENAI_API_KEY),
      hasEnvClaudeKey: Boolean(process.env.ANTHROPIC_API_KEY),
    },
  };
});

ipcMain.handle('ai:run', async (_e, payload) => {
  const { provider, prompt, context, pageTitle, model } = payload || {};
  if (!prompt || !String(prompt).trim()) {
    throw new Error('프롬프트를 입력해 주세요.');
  }
  if (provider === 'codex') {
    const mode = config.ai?.codexMode || 'cli';
    if (mode === 'cli') {
      return runCodexCLI({ prompt, context, pageTitle, model });
    }
    return runOpenAIAPI({ prompt, context, pageTitle, model });
  }
  if (provider === 'claude') {
    const mode = config.ai?.claudeMode || 'api';
    if (mode === 'cli') {
      return runClaudeCLI({ prompt, context, pageTitle, model });
    }
    return runClaudeAPI({ prompt, context, pageTitle, model });
  }
  return runGeminiAI({ prompt, context, pageTitle, model });
});

ipcMain.handle('ai:transcribe', async (_e, payload) => {
  const { base64Audio, mimeType, language, engine, cleanup, previousText, mode, contextTitle } =
    payload || {};
  const chosenEngine = engine || config.ai?.dictationEngine || 'gemini';
  if (chosenEngine === 'openai') {
    return transcribeWithOpenAI({ base64Audio, mimeType, language });
  }
  return transcribeWithGemini({
    base64Audio,
    mimeType,
    language,
    previousText,
    mode,
    contextTitle,
    cleanup: typeof cleanup === 'boolean' ? cleanup : config.ai?.dictationCleanup ?? true,
  });
});

ipcMain.handle('ai:test', async (_e, payload) => {
  const { provider, tempSettings } = payload || {};
  const prevAI = { ...config.ai };
  if (tempSettings) {
    config.ai = { ...DEFAULT_AI_CONFIG, ...config.ai, ...tempSettings };
  }
  const started = Date.now();
  try {
    if (provider === 'codex') {
      const mode = config.ai?.codexMode || 'cli';
      const res =
        mode === 'cli'
          ? await runCodexCLI({ prompt: 'Reply with only: OK' })
          : await runOpenAIAPI({ prompt: 'Reply with only: OK' });
      return {
        ok: true,
        provider: 'codex',
        modelUsed: res.modelUsed,
        ms: Date.now() - started,
      };
    }
    if (provider === 'claude') {
      const mode = config.ai?.claudeMode || 'api';
      const res =
        mode === 'cli'
          ? await runClaudeCLI({ prompt: 'Reply with only: OK' })
          : await runClaudeAPI({ prompt: 'Reply with only: OK' });
      return {
        ok: true,
        provider: 'claude',
        modelUsed: res.modelUsed,
        ms: Date.now() - started,
      };
    }
    const res = await runGeminiAI({ prompt: 'Reply with only: OK' });
    return {
      ok: true,
      provider: 'gemini',
      modelUsed: res.modelUsed,
      ms: Date.now() - started,
    };
  } finally {
    config.ai = prevAI;
  }
});

ipcMain.handle('app:openExternal', async (_e, url) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    await shell.openExternal(url);
    return true;
  }
  return false;
});

ipcMain.handle('app:copyText', (_e, text) => {
  clipboard.writeText(String(text ?? ''));
  return true;
});

ipcMain.handle('app:setWindowPreset', (_e, preset) => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (preset === 'maximize') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return true;
  }
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  const sizes = {
    compact: [1040, 700],
    default: [1380, 860],
    wide: [1660, 980],
  };
  const [w, h] = sizes[preset] || sizes.default;
  mainWindow.setSize(w, h, true);
  mainWindow.center();
  return true;
});

// ================= CLOUD, HISTORY & PDF IPC HANDLERS =================

ipcMain.handle('cloud:getStatus', () => detectCloudDrives());

ipcMain.handle('cloud:setFolderName', (_e, folderName) => {
  const clean = sanitizeFilename(folderName || 'FolioVault') || 'FolioVault';
  config.cloud = { ...(config.cloud || {}), vaultFolderName: clean };
  saveConfig();
  return detectCloudDrives();
});

ipcMain.handle('cloud:connectDrive', async (_e, { targetPath, copyExisting = true }) => {
  if (!targetPath) throw new Error('대상 폴더 경로가 올바르지 않습니다.');
  const prevPath = config.vaultPath;
  fs.mkdirSync(targetPath, { recursive: true });

  // On macOS iCloud Drive, trigger download of any cloud-only .icloud stubs before scanning!
  const isIcloudTarget =
    targetPath.toLowerCase().includes('com~apple~clouddocs') ||
    countICloudStubs(targetPath) > 0;
  if (isIcloudTarget) {
    await hydrateICloudFolder(targetPath);
  }

  const targetAlreadyHasNotes =
    hasAnyMarkdownFile(targetPath) || countICloudStubs(targetPath) > 0;

  if (
    copyExisting &&
    prevPath &&
    fs.existsSync(prevPath) &&
    path.resolve(prevPath) !== path.resolve(targetPath)
  ) {
    // Never overwrite existing cloud notes when merging from another computer
    copyDirectoryMerge(prevPath, targetPath, !targetAlreadyHasNotes);
  }
  config.vaultPath = targetPath;
  ensureVaultStructure(config.vaultPath, targetAlreadyHasNotes);
  saveConfig();
  startVaultWatcher();
  return {
    vaultPath: config.vaultPath,
    vaultName: path.basename(config.vaultPath),
    cloudStatus: detectCloudDrives(),
    pages: listAllPages(),
    folders: listAllFolders(),
    loadedExistingCount: targetAlreadyHasNotes ? countMarkdownFiles(targetPath) : 0,
  };
});

async function ensureGitIdentity(cwd) {
  try {
    const name = await runGit(['config', 'user.name'], cwd);
    if (!name) throw new Error('empty');
  } catch {
    await runGit(['config', 'user.name', 'Folio User'], cwd);
  }
  try {
    const email = await runGit(['config', 'user.email'], cwd);
    if (!email) throw new Error('empty');
  } catch {
    await runGit(['config', 'user.email', 'folio@local.invalid'], cwd);
  }
}

async function detectRemoteBranch(cwd) {
  for (const branch of ['main', 'master']) {
    try {
      await runGit(['rev-parse', '--verify', `refs/remotes/origin/${branch}`], cwd);
      return branch;
    } catch {
      // try next
    }
  }
  try {
    const refs = await runGit(['for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/'], cwd);
    const first = refs
      .split('\n')
      .map((s) => s.trim())
      .find((s) => s && s !== 'origin/HEAD');
    if (first) return first.replace(/^origin\//, '');
  } catch {
    // ignore
  }
  return null;
}

const STARTER_FILENAMES = new Set([
  'Folio 시작 가이드.md',
  '빠른 메모 & 아이디어.md',
  '개인 프로젝트 & 할 일.md',
  '주간 독서 노트 정리.md',
  '운동 루틴 계획 세우기.md',
  '여행 체크리스트 작성.md',
  '개인 지식 보관함 세팅.md',
]);

function isOnlyStarterVault(dirPath) {
  if (!fs.existsSync(dirPath)) return true;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name === '_assets') continue;
    if (e.isDirectory()) return false;
    if (e.isFile() && e.name.endsWith('.md') && !STARTER_FILENAMES.has(e.name.normalize('NFC'))) {
      return false;
    }
  }
  return true;
}

ipcMain.handle('cloud:syncGit', async (_e, { remoteUrl, mode = 'sync' }) => {
  const cwd = config.vaultPath;
  const trimmedUrl = (remoteUrl ?? config.cloud?.gitRemote ?? '').trim();
  if (trimmedUrl) {
    config.cloud = { ...(config.cloud || {}), gitRemote: trimmedUrl };
    saveConfig();
  }

  const isFreshGitRepo = !fs.existsSync(path.join(cwd, '.git'));
  const localOnlyStarter = isOnlyStarterVault(cwd);

  if (isFreshGitRepo) {
    await runGit(['init'], cwd);
    const gitignorePath = path.join(cwd, '.gitignore');
    if (!fs.existsSync(gitignorePath)) {
      fs.writeFileSync(gitignorePath, '.DS_Store\n.history/\n', 'utf-8');
    }
  }

  await ensureGitIdentity(cwd);

  if (trimmedUrl) {
    try {
      await runGit(['remote', 'set-url', 'origin', trimmedUrl], cwd);
    } catch {
      await runGit(['remote', 'add', 'origin', trimmedUrl], cwd);
    }
  }

  // Pull-only or first-time connect on another computer: fetch remote first!
  if (trimmedUrl && (mode === 'pull' || isFreshGitRepo)) {
    try {
      await runGit(['fetch', 'origin'], cwd);
    } catch (err) {
      throw new Error(`원격 저장소 연결 실패 (URL 또는 로그인/권한을 확인하세요): ${err.message}`);
    }

    const remoteBranch = await detectRemoteBranch(cwd);
    if (remoteBranch) {
      lastSelfWriteAt = Date.now();
      if (mode === 'pull' || (isFreshGitRepo && localOnlyStarter)) {
        // Cleanly load the cloud vault from remote branch onto this computer
        try {
          await runGit(['checkout', '-B', remoteBranch, `origin/${remoteBranch}`, '--force'], cwd);
        } catch {
          await runGit(['reset', '--hard', `origin/${remoteBranch}`], cwd);
        }
        const nowIso = new Date().toISOString();
        config.cloud = { ...(config.cloud || {}), lastGitSyncAt: nowIso };
        saveConfig();
        ensureVaultStructure(cwd, true);
        return {
          ok: true,
          message: `GitHub(${remoteBranch})에서 클라우드 노트를 성공적으로 불러왔습니다!`,
          lastGitSyncAt: nowIso,
          pages: listAllPages(),
          folders: listAllFolders(),
        };
      }

      // Fresh repo with user's own local notes: commit local, then merge unrelated histories safely
      await runGit(['add', '-A'], cwd);
      try {
        const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
        await runGit(['commit', '-m', `Folio local backup ${stamp}`], cwd);
      } catch {
        // nothing to commit
      }
      try {
        await runGit(['branch', '-M', remoteBranch], cwd);
      } catch {
        // ignore
      }
      try {
        await runGit(
          ['merge', `origin/${remoteBranch}`, '--allow-unrelated-histories', '-X', 'theirs', '--no-edit'],
          cwd
        );
      } catch (err) {
        throw new Error(`클라우드 노트 병합 중 충돌이 발생했습니다: ${err.message}`);
      }
    } else if (mode === 'pull') {
      throw new Error('원격 GitHub 저장소가 비어 있어 불러올 노트가 없습니다.');
    }
  }

  // Standard two-way sync
  await runGit(['add', '-A'], cwd);
  try {
    const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await runGit(['commit', '-m', `Folio sync ${stamp}`], cwd);
  } catch (err) {
    const msg = String(err.message || '');
    if (!msg.includes('nothing to commit') && !msg.includes('커밋할 사항 없음')) {
      throw err;
    }
  }

  let pushSummary = '로컬 Git 커밋 완료';
  if (trimmedUrl) {
    try {
      await runGit(['fetch', 'origin'], cwd);
    } catch (err) {
      throw new Error(`원격 저장소 조회 실패: ${err.message}`);
    }

    const remoteBranch = await detectRemoteBranch(cwd);
    if (remoteBranch) {
      lastSelfWriteAt = Date.now();
      try {
        await runGit(['pull', '--rebase', 'origin', remoteBranch], cwd);
      } catch {
        try {
          await runGit(['rebase', '--abort'], cwd);
        } catch {
          // ignore
        }
        await runGit(
          ['merge', `origin/${remoteBranch}`, '--allow-unrelated-histories', '-X', 'ours', '--no-edit'],
          cwd
        );
      }
    }

    try {
      await runGit(['push', '-u', 'origin', 'HEAD'], cwd);
      pushSummary = 'GitHub 원격 저장소 양방향 동기화 완료';
    } catch (err) {
      throw new Error(`Git Push 실패: ${err.message}`);
    }
  }

  const nowIso = new Date().toISOString();
  config.cloud = { ...(config.cloud || {}), lastGitSyncAt: nowIso };
  saveConfig();
  ensureVaultStructure(cwd, true);

  return {
    ok: true,
    message: pushSummary,
    lastGitSyncAt: nowIso,
    pages: listAllPages(),
    folders: listAllFolders(),
  };
});

ipcMain.handle('vault:reload', async () => {
  const isIcloud =
    (config.vaultPath || '').toLowerCase().includes('com~apple~clouddocs') ||
    countICloudStubs(config.vaultPath) > 0;
  if (isIcloud) {
    await hydrateICloudFolder(config.vaultPath);
  }
  ensureVaultStructure(config.vaultPath, true);
  return {
    pages: listAllPages(),
    folders: listAllFolders(),
    cloudStatus: detectCloudDrives(),
  };
});

ipcMain.handle('history:list', (_e, pageId) => {
  const histDir = path.join(config.vaultPath, '.history', pageId);
  if (!fs.existsSync(histDir)) return [];
  return fs
    .readdirSync(histDir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .reverse()
    .map((file) => {
      const fullPath = path.join(histDir, file);
      const stat = fs.statSync(fullPath);
      const raw = fs.readFileSync(fullPath, 'utf-8');
      return {
        id: file,
        createdAt: stat.mtime.toISOString(),
        size: stat.size,
        preview: raw.slice(0, 140),
        content: raw,
      };
    });
});

ipcMain.handle('history:saveNow', (_e, page) => {
  savePageSnapshot(page, true);
  return true;
});

ipcMain.handle('vault:exportPDF', async (_e, { title }) => {
  const safeName = sanitizeFilename(title || '제목 없음');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'PDF로 내보내기',
    defaultPath: path.join(app.getPath('desktop'), `${safeName}.pdf`),
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
  });
  if (result.canceled || !result.filePath) return false;

  const pdfData = await mainWindow.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
  });
  fs.writeFileSync(result.filePath, pdfData);
  return result.filePath;
});


// ================= GITHUB RELEASE UPDATE CHECKER =================

const GITHUB_REPO = 'dlfm890-lgtm/folio-notes';
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;

function compareSemver(a, b) {
  const pa = String(a || '0.0.0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

let lastNotifiedUpdateVersion = '';

ipcMain.handle('app:checkUpdate', async () => {
  const currentVersion = app.getVersion();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `Folio-Desktop/${currentVersion}`,
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        releaseUrl: GITHUB_RELEASES_URL,
        releaseName: '',
        releaseNotes: '',
        publishedAt: null,
        downloadUrl: GITHUB_RELEASES_URL,
        error: `GitHub 응답 오류 (${res.status})`,
      };
    }

    const data = await res.json();
    const latestVersion = String(data.tag_name || currentVersion).replace(/^v/i, '');
    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
    const assets = Array.isArray(data.assets) ? data.assets : [];

    // Pick best OS-matched installer asset
    let matchedAsset = null;
    if (process.platform === 'win32') {
      matchedAsset =
        assets.find((a) => /setup.*\.exe$/i.test(a.name || '')) ||
        assets.find((a) => /\.exe$/i.test(a.name || '')) ||
        assets.find((a) => /win.*\.zip$/i.test(a.name || ''));
    } else if (process.platform === 'darwin') {
      matchedAsset = assets.find((a) => /\.dmg$/i.test(a.name || ''));
    }

    const releaseUrl = data.html_url || GITHUB_RELEASES_URL;
    const downloadUrl = matchedAsset?.browser_download_url || releaseUrl;

    if (hasUpdate && lastNotifiedUpdateVersion !== latestVersion && Notification.isSupported()) {
      lastNotifiedUpdateVersion = latestVersion;
      try {
        const notif = new Notification({
          title: `Folio v${latestVersion} 업데이트 출시`,
          body: `현재 v${currentVersion} → 최신 v${latestVersion}으로 업데이트할 수 있습니다. 클릭하여 다운로드하세요.`,
        });
        notif.on('click', () => {
          shell.openExternal(releaseUrl);
        });
        notif.show();
      } catch {
        // ignore notification errors
      }
    }

    return {
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseUrl,
      releaseName: data.name || `v${latestVersion}`,
      releaseNotes: String(data.body || '').slice(0, 1200),
      publishedAt: data.published_at || null,
      downloadUrl,
    };
  } catch (err) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseUrl: GITHUB_RELEASES_URL,
      releaseName: '',
      releaseNotes: '',
      publishedAt: null,
      downloadUrl: GITHUB_RELEASES_URL,
      error: err?.message || '업데이트 확인 실패',
    };
  }
});

// ================= SCHEDULE (.ICS) & LOCAL AGENT BRIDGE =================

function escapeICS(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function getScheduledItems({ from, to, includeDone = false } = {}) {
  const pages = listAllPages().filter((p) => !p.isTrashed);
  const dbMap = new Map(pages.filter((p) => p.type === 'database').map((db) => [db.id, db.title]));
  const items = [];
  for (const p of pages) {
    const dueDate = p.props?.dueDate || p.yamlMeta?.dueDate || p.yamlMeta?.date || '';
    if (!dueDate || !/^\d{4}-\d{2}-\d{2}/.test(String(dueDate))) continue;
    const dateOnly = String(dueDate).slice(0, 10);
    const done = Boolean(p.props?.done) || p.props?.status === '완료';
    if (!includeDone && done) continue;
    if (from && dateOnly < from) continue;
    if (to && dateOnly > to) continue;
    items.push({
      id: p.id,
      title: p.title || '제목 없음',
      dueDate: dateOnly,
      status: p.props?.status || '',
      priority: p.props?.priority || '보통',
      tags: Array.isArray(p.props?.tags) ? p.props.tags : [],
      done,
      databaseId: p.parentId || null,
      databaseTitle: p.parentId ? dbMap.get(p.parentId) || '' : '',
      folder: p.folder || '',
      updatedAt: p.updatedAt,
      contentPreview: (p.content || '').slice(0, 240),
    });
  }
  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

function buildScheduleICS(items) {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Folio//Local Workspace Calendar//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Folio 일정',
  ];

  for (const item of items) {
    const dt = item.dueDate.replace(/-/g, '');
    const nextDate = new Date(`${item.dueDate}T00:00:00Z`);
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);
    const dtEnd = nextDate.toISOString().slice(0, 10).replace(/-/g, '');
    const statusTag = item.status ? `[${item.status}] ` : '';
    const descParts = [];
    if (item.databaseTitle) descParts.push(`데이터베이스: ${item.databaseTitle}`);
    if (item.priority) descParts.push(`우선순위: ${item.priority}`);
    if (item.tags.length > 0) descParts.push(`태그: ${item.tags.map((t) => `#${t}`).join(' ')}`);
    if (item.contentPreview) descParts.push(item.contentPreview);

    lines.push(
      'BEGIN:VEVENT',
      `UID:${item.id}@folio.local`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;VALUE=DATE:${dt}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${escapeICS(`${statusTag}${item.title}`)}`,
      `DESCRIPTION:${escapeICS(descParts.join('\n'))}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR', '');
  return lines.join('\r\n');
}

function ensureExternalMcpScript() {
  const destPath = path.join(app.getPath('userData'), 'folio-mcp-server.cjs');
  const srcPath = path.join(__dirname, 'folio-mcp-server.cjs');
  try {
    if (fs.existsSync(srcPath)) {
      const content = fs.readFileSync(srcPath, 'utf-8');
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, content, 'utf-8');
      return destPath;
    }
  } catch (err) {
    console.error('Failed to export MCP script:', err);
  }
  return srcPath;
}

function getNodeBinaryPath() {
  return findBinary('node') || 'node';
}

function getAgentBridgeStatusPayload() {
  const port = bridgeRunningPort || config.bridge?.port || 43120;
  return {
    enabled: Boolean(config.bridge?.enabled),
    running: Boolean(bridgeServer && bridgeServer.listening),
    port,
    baseUrl: `http://127.0.0.1:${port}`,
    token: config.bridge?.token || '',
    mcpScriptPath: ensureExternalMcpScript(),
    nodePath: getNodeBinaryPath(),
    vaultPath: config.vaultPath,
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString('utf-8');
      if (body.length > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function notifyVaultUpdated() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('vault:changed');
  }
}

function startAgentBridgeServer() {
  if (bridgeServer && bridgeServer.listening) return;
  if (!config.bridge?.token) {
    config.bridge = { ...(config.bridge || {}), token: generateBridgeToken() };
    saveConfig();
  }

  const desiredPort = Number(config.bridge?.port) || 43120;

  bridgeServer = http.createServer(async (req, res) => {
    const sendJson = (status, data) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': 'http://127.0.0.1',
      });
      res.end(JSON.stringify(data));
    };

    try {
      const urlObj = new URL(req.url || '/', `http://127.0.0.1:${desiredPort}`);
      const pathname = urlObj.pathname;

      // Public local health check
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(200, {
          ok: true,
          app: 'Folio',
          version: app.getVersion(),
          vaultPath: config.vaultPath,
        });
      }

      // Live iCalendar feed (accepts token via query ?token=... or Authorization header)
      const authHeader = req.headers.authorization || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const queryToken = urlObj.searchParams.get('token') || '';
      const expected = config.bridge?.token || '';
      if (expected && bearer !== expected && queryToken !== expected) {
        return sendJson(401, { error: 'Unauthorized: valid Bearer token required' });
      }

      if (req.method === 'GET' && pathname === '/api/schedule.ics') {
        const items = getScheduledItems({ includeDone: true });
        const ics = buildScheduleICS(items);
        res.writeHead(200, {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'inline; filename="folio-schedule.ics"',
        });
        return res.end(ics);
      }

      if (req.method === 'GET' && pathname === '/api/pages') {
        const folderFilter = urlObj.searchParams.get('folder') || '';
        const tagFilter = (urlObj.searchParams.get('tag') || '').replace(/^#/, '').trim().toLowerCase();
        const catFilter = (urlObj.searchParams.get('category') || '').trim().toLowerCase();
        const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
        const pages = listAllPages()
          .filter((p) => !p.isTrashed)
          .filter((p) => (!folderFilter ? true : (p.folder || '').startsWith(folderFilter)))
          .filter((p) => {
            if (!tagFilter) return true;
            const inProps = Array.isArray(p.props?.tags) && p.props.tags.some((t) => String(t).toLowerCase() === tagFilter);
            const inBody = (p.content || '').toLowerCase().includes(`#${tagFilter}`);
            const inYaml = String(p.yamlMeta?.tags || '').toLowerCase().includes(tagFilter);
            return inProps || inBody || inYaml;
          })
          .filter((p) => (!catFilter ? true : String(p.yamlMeta?.category || '').toLowerCase() === catFilter))
          .filter((p) =>
            !q
              ? true
              : (p.title || '').toLowerCase().includes(q) ||
                (p.content || '').toLowerCase().includes(q)
          )
          .map((p) => ({
            id: p.id,
            title: p.title,
            icon: p.icon,
            type: p.type,
            folder: p.folder || '',
            parentId: p.parentId,
            props: p.props,
            yamlMeta: p.yamlMeta,
            updatedAt: p.updatedAt,
          }));
        return sendJson(200, { folders: listAllFolders(), count: pages.length, pages });
      }

      if (req.method === 'GET' && pathname === '/api/search') {
        const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
        const limit = Math.min(50, Math.max(1, parseInt(urlObj.searchParams.get('limit') || '10', 10) || 10));
        if (!q) return sendJson(200, { query: '', count: 0, results: [] });
        const results = [];
        for (const p of listAllPages()) {
          if (p.isTrashed) continue;
          const titleMatch = (p.title || '').toLowerCase().includes(q);
          const lines = (p.content || '').split('\n');
          const matchedLines = lines
            .map((line, idx) => ({ line: line.trim(), lineNo: idx + 1 }))
            .filter((item) => item.line.toLowerCase().includes(q))
            .slice(0, 4);
          if (titleMatch || matchedLines.length > 0) {
            results.push({
              id: p.id,
              title: p.title,
              folder: p.folder || '',
              category: p.yamlMeta?.category || '',
              updatedAt: p.updatedAt,
              matches: matchedLines,
            });
          }
          if (results.length >= limit) break;
        }
        return sendJson(200, { query: q, count: results.length, results });
      }

      if (req.method === 'POST' && /^\/api\/pages\/[^/]+\/append$/.test(pathname)) {
        const pageId = decodeURIComponent(pathname.slice('/api/pages/'.length, -'/append'.length));
        const existing = listAllPages().find((p) => p.id === pageId && !p.isTrashed);
        if (!existing) return sendJson(404, { error: 'Page not found' });
        const body = await readJsonBody(req);
        const snippet = String(body.markdown || '').trim();
        if (!snippet) return sendJson(400, { error: 'markdown is required' });
        const sep = existing.content.trim().length > 0 ? '\n\n' : '';
        const saved = savePageToDisk({
          ...existing,
          content: `${existing.content.trimEnd()}${sep}${snippet}\n`,
        });
        notifyVaultUpdated();
        return sendJson(200, saved);
      }

      if (req.method === 'GET' && pathname.startsWith('/api/pages/')) {
        const pageId = decodeURIComponent(pathname.slice('/api/pages/'.length));
        const page = listAllPages().find((p) => p.id === pageId && !p.isTrashed);
        if (!page) return sendJson(404, { error: 'Page not found' });
        return sendJson(200, page);
      }

      if (req.method === 'POST' && pathname === '/api/pages') {
        const body = await readJsonBody(req);
        const nowIso = new Date().toISOString();
        const yamlMeta = { ...(body.yamlMeta && typeof body.yamlMeta === 'object' ? body.yamlMeta : {}) };
        if (body.category) yamlMeta.category = String(body.category);
        const tagsArr = Array.isArray(body.tags)
          ? body.tags.map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean)
          : [];
        if (tagsArr.length > 0) yamlMeta.tags = tagsArr.join(', ');
        let contentStr = String(body.content || '');
        if (tagsArr.length > 0) {
          const missingTags = tagsArr.filter((t) => !contentStr.includes(`#${t}`));
          if (missingTags.length > 0) {
            const tagLine = missingTags.map((t) => `#${t}`).join(' ');
            contentStr = contentStr.trim() ? `${tagLine}\n\n${contentStr}` : `${tagLine}\n`;
          }
        }
        const newPage = {
          id: `pg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          title: String(body.title || '새 페이지'),
          icon: body.icon ?? '📄',
          cover: body.cover ?? null,
          parentId: body.parentId ?? null,
          folder: body.folder ? normalizeRelativeFolder(body.folder) : '',
          order: Date.now(),
          isFavorite: Boolean(body.isFavorite),
          isTrashed: false,
          trashedAt: null,
          type: body.type === 'database' ? 'database' : 'page',
          props: body.props,
          yamlMeta: Object.keys(yamlMeta).length > 0 ? yamlMeta : undefined,
          content: contentStr,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const saved = savePageToDisk(newPage);
        notifyVaultUpdated();
        return sendJson(201, saved);
      }

      if (req.method === 'PATCH' && pathname.startsWith('/api/pages/')) {
        const pageId = decodeURIComponent(pathname.slice('/api/pages/'.length));
        const existing = listAllPages().find((p) => p.id === pageId && !p.isTrashed);
        if (!existing) return sendJson(404, { error: 'Page not found' });
        const body = await readJsonBody(req);
        const updated = {
          ...existing,
          ...(body.title !== undefined ? { title: String(body.title) } : {}),
          ...(body.icon !== undefined ? { icon: body.icon } : {}),
          ...(body.content !== undefined ? { content: String(body.content) } : {}),
          ...(body.folder !== undefined ? { folder: normalizeRelativeFolder(body.folder) } : {}),
          ...(body.props !== undefined ? { props: { ...(existing.props || {}), ...body.props } } : {}),
          ...(body.yamlMeta !== undefined
            ? { yamlMeta: { ...(existing.yamlMeta || {}), ...body.yamlMeta } }
            : {}),
        };
        const saved = savePageToDisk(updated);
        notifyVaultUpdated();
        return sendJson(200, saved);
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/pages/')) {
        const pageId = decodeURIComponent(pathname.slice('/api/pages/'.length));
        const existing = listAllPages().find((p) => p.id === pageId && !p.isTrashed);
        if (!existing) return sendJson(404, { error: 'Page not found' });
        const trashed = savePageToDisk({
          ...existing,
          isTrashed: true,
          isFavorite: false,
          trashedAt: new Date().toISOString(),
        });
        notifyVaultUpdated();
        return sendJson(200, { ok: true, trashedId: trashed.id });
      }

      if (req.method === 'GET' && pathname === '/api/folders') {
        const folders = listAllFolders();
        return sendJson(200, { count: folders.length, folders });
      }

      if (req.method === 'POST' && pathname === '/api/folders') {
        const body = await readJsonBody(req);
        const clean = normalizeRelativeFolder(body.path || '');
        if (!clean) return sendJson(400, { error: 'path is required' });
        lastSelfWriteAt = Date.now();
        fs.mkdirSync(path.join(config.vaultPath, clean), { recursive: true });
        notifyVaultUpdated();
        return sendJson(201, { ok: true, path: clean, folders: listAllFolders() });
      }

      if (req.method === 'GET' && pathname === '/api/tags') {
        const tagCounts = {};
        const categoryCounts = {};
        for (const p of listAllPages()) {
          if (p.isTrashed) continue;
          const seen = new Set();
          if (Array.isArray(p.props?.tags)) {
            for (const t of p.props.tags) seen.add(String(t).trim());
          }
          const bodyMatches = (p.content || '').match(/(?:^|\s)#([가-힣a-zA-Z0-9_-]{1,24})/g) || [];
          for (const m of bodyMatches) seen.add(m.trim().slice(1));
          for (const t of seen) {
            if (t) tagCounts[t] = (tagCounts[t] || 0) + 1;
          }
          const cat = String(p.yamlMeta?.category || '').trim();
          if (cat) categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
        }
        return sendJson(200, { tags: tagCounts, categories: categoryCounts });
      }

      if (req.method === 'GET' && pathname === '/api/daily') {
        const now = new Date();
        const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const dateStr = (urlObj.searchParams.get('date') || localToday).slice(0, 10);
        const dailyTitle = `${dateStr} 오늘의 노트`;
        const existing = listAllPages().find(
          (p) => !p.isTrashed && (p.title === dailyTitle || p.title === dateStr || p.id === `pg_daily_${dateStr}`)
        );
        if (existing) return sendJson(200, existing);
        const nowIso = now.toISOString();
        const created = savePageToDisk({
          id: `pg_daily_${dateStr}`,
          title: dailyTitle,
          icon: '☀️',
          cover: null,
          parentId: null,
          order: 0,
          isFavorite: false,
          isTrashed: false,
          trashedAt: null,
          type: 'page',
          content: `## 오늘의 핵심 목표\n- [ ] \n\n## 메모\n`,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        notifyVaultUpdated();
        return sendJson(201, created);
      }

      if (req.method === 'POST' && pathname === '/api/daily/capture') {
        const body = await readJsonBody(req);
        const memo = String(body.text || '').trim();
        if (!memo) return sendJson(400, { error: 'text is required' });
        const now = new Date();
        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const dailyTitle = `${todayStr} 오늘의 노트`;
        const entry = `- **${timeStr}** ${memo}`;
        const existing = listAllPages().find(
          (p) => !p.isTrashed && (p.title === dailyTitle || p.title === todayStr || p.id === `pg_daily_${todayStr}`)
        );
        const nowIso = now.toISOString();
        const saved = existing
          ? savePageToDisk({
              ...existing,
              content: existing.content.trimEnd() ? `${existing.content.trimEnd()}\n${entry}\n` : `${entry}\n`,
            })
          : savePageToDisk({
              id: `pg_daily_${todayStr}`,
              title: dailyTitle,
              icon: '☀️',
              cover: null,
              parentId: null,
              order: 0,
              isFavorite: false,
              isTrashed: false,
              trashedAt: null,
              type: 'page',
              content: `## 빠른 메모\n\n${entry}\n`,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
        notifyVaultUpdated();
        return sendJson(201, saved);
      }

      if (req.method === 'GET' && pathname === '/api/todos') {
        const includeDone = urlObj.searchParams.get('includeDone') === 'true';
        const todos = [];
        for (const p of listAllPages()) {
          if (p.isTrashed) continue;
          const lines = (p.content || '').split('\n');
          lines.forEach((line, idx) => {
            const m = line.match(/^\s*-\s+\[([ xX])\]\s+(.+)$/);
            if (!m) return;
            const done = m[1].toLowerCase() === 'x';
            if (!includeDone && done) return;
            todos.push({
              pageId: p.id,
              pageTitle: p.title,
              folder: p.folder || '',
              lineNo: idx + 1,
              done,
              text: m[2].trim(),
            });
          });
        }
        return sendJson(200, { count: todos.length, todos });
      }

      if (req.method === 'GET' && pathname === '/api/backlinks') {
        const title = (urlObj.searchParams.get('title') || '').trim().toLowerCase();
        if (!title) return sendJson(200, { count: 0, pages: [] });
        const needle = `[[${title}]]`;
        const matches = listAllPages()
          .filter((p) => !p.isTrashed && (p.content || '').toLowerCase().includes(needle))
          .map((p) => ({ id: p.id, title: p.title, folder: p.folder || '', updatedAt: p.updatedAt }));
        return sendJson(200, { count: matches.length, pages: matches });
      }

      if (req.method === 'GET' && pathname === '/api/databases') {
        const active = listAllPages().filter((p) => !p.isTrashed);
        const dbs = active
          .filter((p) => p.type === 'database')
          .map((db) => ({
            id: db.id,
            title: db.title,
            icon: db.icon,
            folder: db.folder || '',
            statuses: db.dbSchema?.statuses || [],
            itemCount: active.filter((p) => p.parentId === db.id).length,
          }));
        return sendJson(200, { count: dbs.length, databases: dbs });
      }

      if (req.method === 'GET' && pathname === '/api/schedule') {
        const from = urlObj.searchParams.get('from') || undefined;
        const to = urlObj.searchParams.get('to') || undefined;
        const includeDone = urlObj.searchParams.get('includeDone') === 'true';
        const items = getScheduledItems({ from, to, includeDone });
        return sendJson(200, { count: items.length, items });
      }

      if (req.method === 'POST' && pathname === '/api/schedule') {
        const body = await readJsonBody(req);
        if (!body.title || !body.dueDate) {
          return sendJson(400, { error: 'title and dueDate (YYYY-MM-DD) are required' });
        }
        const all = listAllPages().filter((p) => !p.isTrashed);
        const targetDb =
          (body.databaseId && all.find((p) => p.id === body.databaseId && p.type === 'database')) ||
          all.find((p) => p.type === 'database') ||
          null;
        const nowIso = new Date().toISOString();
        const taskPage = {
          id: `pg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          title: String(body.title),
          icon: body.icon || '📅',
          cover: null,
          parentId: targetDb ? targetDb.id : null,
          folder: targetDb?.folder || '',
          order: Date.now(),
          isFavorite: false,
          isTrashed: false,
          trashedAt: null,
          type: 'page',
          props: {
            status: body.status || targetDb?.dbSchema?.statuses?.[0]?.label || '할 일',
            priority: ['높음', '보통', '낮음'].includes(body.priority) ? body.priority : '보통',
            dueDate: String(body.dueDate).slice(0, 10),
            tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
            done: Boolean(body.done),
          },
          content: String(body.content || ''),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const saved = savePageToDisk(taskPage);
        notifyVaultUpdated();
        return sendJson(201, saved);
      }

      return sendJson(404, { error: 'Endpoint not found' });
    } catch (err) {
      return sendJson(500, { error: err?.message || 'Internal Server Error' });
    }
  });

  bridgeServer.on('error', (err) => {
    console.error('Agent Bridge server error:', err);
  });

  bridgeServer.listen(desiredPort, '127.0.0.1', () => {
    const addr = bridgeServer.address();
    bridgeRunningPort = typeof addr === 'object' && addr ? addr.port : desiredPort;
  });
}

function stopAgentBridgeServer() {
  if (bridgeServer) {
    try {
      bridgeServer.close();
    } catch {
      // ignore
    }
    bridgeServer = null;
  }
}

ipcMain.handle('bridge:getStatus', () => getAgentBridgeStatusPayload());

ipcMain.handle('bridge:setEnabled', async (_e, enabled) => {
  config.bridge = {
    ...(config.bridge || {}),
    enabled: Boolean(enabled),
    port: Number(config.bridge?.port) || 43120,
    token: config.bridge?.token || generateBridgeToken(),
  };
  saveConfig();
  if (config.bridge.enabled) {
    startAgentBridgeServer();
    await new Promise((r) => setTimeout(r, 120));
  } else {
    stopAgentBridgeServer();
  }
  return getAgentBridgeStatusPayload();
});

ipcMain.handle('schedule:exportICS', async () => {
  const items = getScheduledItems({ includeDone: true });
  const ics = buildScheduleICS(items);
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Folio 일정 캘린더(.ics) 내보내기',
    defaultPath: path.join(app.getPath('desktop'), 'Folio-Schedule.ics'),
    filters: [{ name: 'iCalendar', extensions: ['ics'] }],
  });
  if (result.canceled || !result.filePath) return false;
  fs.writeFileSync(result.filePath, ics, 'utf-8');
  return result.filePath;
});


// ================= 1-CLICK EXTERNAL AGENT MCP AUTO-CONNECT =================

function getExternalAgentDefs() {
  const home = os.homedir();
  const isWin = process.platform === 'win32';
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');

  const claudeConfigPath = isWin
    ? path.join(appData, 'Claude', 'claude_desktop_config.json')
    : path.join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json');

  return [
    {
      id: 'antigravity',
      name: 'Antigravity',
      format: 'json',
      configPath: path.join(home, '.gemini', 'antigravity', 'mcp_config.json'),
      detectPaths: [path.join(home, '.gemini', 'antigravity'), path.join(home, '.gemini')],
    },
    {
      id: 'codex',
      name: 'Codex',
      format: 'toml',
      configPath: path.join(home, '.codex', 'config.toml'),
      detectPaths: [path.join(home, '.codex')],
    },
    {
      id: 'claude',
      name: 'Claude Desktop',
      format: 'json',
      configPath: claudeConfigPath,
      detectPaths: [path.dirname(claudeConfigPath)],
    },
    {
      id: 'cursor',
      name: 'Cursor',
      format: 'json',
      configPath: path.join(home, '.cursor', 'mcp.json'),
      detectPaths: [
        path.join(home, '.cursor'),
        isWin
          ? path.join(appData, 'Cursor')
          : path.join(home, 'Library', 'Application Support', 'Cursor'),
      ],
    },
    {
      id: 'muse',
      name: 'Muse',
      format: 'json',
      configPath: isWin
        ? path.join(appData, 'Muse', 'mcp_config.json')
        : path.join(home, '.muse', 'mcp_config.json'),
      detectPaths: [
        path.join(home, '.muse'),
        isWin
          ? path.join(appData, 'Muse')
          : path.join(home, 'Library', 'Application Support', 'Muse'),
      ],
    },
  ];
}

function isAgentConnected(def) {
  try {
    if (!fs.existsSync(def.configPath)) return false;
    const raw = fs.readFileSync(def.configPath, 'utf-8');
    if (def.format === 'toml') {
      return /\[mcp_servers\.folio\]/.test(raw);
    }
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.mcpServers?.folio);
  } catch {
    return false;
  }
}

function listExternalAgentsStatus() {
  return getExternalAgentDefs().map((def) => ({
    id: def.id,
    name: def.name,
    configPath: def.configPath,
    detected: def.detectPaths.some((p) => fs.existsSync(p)),
    connected: isAgentConnected(def),
  }));
}

function connectAgentConfig(def, bridgeInfo) {
  fs.mkdirSync(path.dirname(def.configPath), { recursive: true });
  const nodeBin = bridgeInfo.nodePath || getNodeBinaryPath();

  if (def.format === 'toml') {
    let toml = fs.existsSync(def.configPath) ? fs.readFileSync(def.configPath, 'utf-8') : '';
    toml = toml.replace(/\r?\n?\[mcp_servers\.folio\][\s\S]*?(?=\r?\n\[|$)/g, '');
    toml = toml.replace(/\r?\n?\[mcp_servers\.folio\.env\][\s\S]*?(?=\r?\n\[|$)/g, '');
    const block = [
      '',
      '[mcp_servers.folio]',
      `command = ${JSON.stringify(nodeBin)}`,
      `args = [${JSON.stringify(bridgeInfo.mcpScriptPath)}]`,
      '',
      '[mcp_servers.folio.env]',
      `FOLIO_BRIDGE_URL = ${JSON.stringify(bridgeInfo.baseUrl)}`,
      `FOLIO_BRIDGE_TOKEN = ${JSON.stringify(bridgeInfo.token)}`,
      '',
    ].join('\n');
    fs.writeFileSync(def.configPath, `${toml.trimEnd()}\n${block}`, 'utf-8');
    return;
  }

  let parsed = {};
  if (fs.existsSync(def.configPath)) {
    try {
      parsed = JSON.parse(fs.readFileSync(def.configPath, 'utf-8'));
    } catch {
      parsed = {};
    }
  }
  parsed.mcpServers = parsed.mcpServers || {};
  parsed.mcpServers.folio = {
    command: nodeBin,
    args: [bridgeInfo.mcpScriptPath],
    env: {
      FOLIO_BRIDGE_URL: bridgeInfo.baseUrl,
      FOLIO_BRIDGE_TOKEN: bridgeInfo.token,
    },
  };
  fs.writeFileSync(def.configPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf-8');
}

function disconnectAgentConfig(def) {
  if (!fs.existsSync(def.configPath)) return;
  if (def.format === 'toml') {
    let toml = fs.readFileSync(def.configPath, 'utf-8');
    toml = toml.replace(/\r?\n?\[mcp_servers\.folio\][\s\S]*?(?=\r?\n\[|$)/g, '');
    toml = toml.replace(/\r?\n?\[mcp_servers\.folio\.env\][\s\S]*?(?=\r?\n\[|$)/g, '');
    fs.writeFileSync(def.configPath, `${toml.trimEnd()}\n`, 'utf-8');
    return;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(def.configPath, 'utf-8'));
    if (parsed?.mcpServers?.folio) {
      delete parsed.mcpServers.folio;
      fs.writeFileSync(def.configPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf-8');
    }
  } catch {
    // ignore malformed json
  }
}

async function ensureBridgeRunningForConnect() {
  if (!config.bridge?.enabled || !bridgeServer || !bridgeServer.listening) {
    config.bridge = {
      ...(config.bridge || {}),
      enabled: true,
      port: Number(config.bridge?.port) || 43120,
      token: config.bridge?.token || generateBridgeToken(),
    };
    saveConfig();
    startAgentBridgeServer();
    await new Promise((r) => setTimeout(r, 140));
  }
  return getAgentBridgeStatusPayload();
}

ipcMain.handle('bridge:getAgents', () => listExternalAgentsStatus());

ipcMain.handle('bridge:connectAgent', async (_e, { agentId }) => {
  const def = getExternalAgentDefs().find((d) => d.id === agentId);
  if (!def) throw new Error('지원하지 않는 에이전트입니다.');
  const bridgeStatus = await ensureBridgeRunningForConnect();
  connectAgentConfig(def, bridgeStatus);
  return {
    bridgeStatus,
    agents: listExternalAgentsStatus(),
    connectedName: def.name,
  };
});

ipcMain.handle('bridge:disconnectAgent', (_e, { agentId }) => {
  const def = getExternalAgentDefs().find((d) => d.id === agentId);
  if (!def) throw new Error('지원하지 않는 에이전트입니다.');
  disconnectAgentConfig(def);
  return {
    agents: listExternalAgentsStatus(),
    disconnectedName: def.name,
  };
});

ipcMain.handle('bridge:connectAllDetected', async () => {
  const bridgeStatus = await ensureBridgeRunningForConnect();
  const defs = getExternalAgentDefs();
  const connectedNames = [];
  for (const def of defs) {
    if (def.detectPaths.some((p) => fs.existsSync(p))) {
      connectAgentConfig(def, bridgeStatus);
      connectedNames.push(def.name);
    }
  }
  return {
    bridgeStatus,
    agents: listExternalAgentsStatus(),
    connectedNames,
  };
});

ipcMain.handle('bridge:testConnection', async () => {
  const bridgeStatus = await ensureBridgeRunningForConnect();
  const res = await fetch(`${bridgeStatus.baseUrl}/api/schedule?includeDone=true`, {
    headers: { Authorization: `Bearer ${bridgeStatus.token}` },
  });
  if (!res.ok) {
    throw new Error(`브릿지 응답 오류 (HTTP ${res.status})`);
  }
  const sched = await res.json();
  const pageCount = listAllPages().filter((p) => !p.isTrashed).length;
  return {
    ok: true,
    bridgeStatus,
    version: app.getVersion(),
    pageCount,
    scheduleCount: sched.count || 0,
  };
});

ipcMain.handle('bridge:exportMcpFile', async () => {
  const bridgeStatus = await ensureBridgeRunningForConnect();
  const mcpObj = {
    mcpServers: {
      folio: {
        command: bridgeStatus.nodePath || getNodeBinaryPath(),
        args: [bridgeStatus.mcpScriptPath],
        env: {
          FOLIO_BRIDGE_URL: bridgeStatus.baseUrl,
          FOLIO_BRIDGE_TOKEN: bridgeStatus.token,
        },
      },
    },
  };
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'MCP 설정 파일(.json) 저장',
    defaultPath: path.join(app.getPath('desktop'), 'folio-mcp-config.json'),
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePath) return false;
  fs.writeFileSync(result.filePath, `${JSON.stringify(mcpObj, null, 2)}\n`, 'utf-8');
  return result.filePath;
});

ipcMain.handle('bridge:openShortcuts', async () => {
  if (process.platform === 'darwin') {
    await shell.openExternal('shortcuts://');
    return true;
  }
  return false;
});


// ================= DOCUMENT IMPORTER (.HWPX / .DOCX / .PDF) & DUE REMINDERS =================

function unescapeXmlEntities(str) {
  return String(str || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function sanitizeCellText(str) {
  return String(str || '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildMarkdownTable(rows) {
  if (!rows || rows.length === 0) return '';
  const colCount = Math.max(...rows.map((r) => r.length), 1);
  if (colCount < 2) {
    return rows.map((r) => r.join(' ')).filter(Boolean).join('\n\n');
  }
  const normalized = rows.map((r) => {
    const padded = [...r];
    while (padded.length < colCount) padded.push('');
    return padded.map(sanitizeCellText);
  });
  const header = `| ${normalized[0].join(' | ')} |`;
  const sep = `| ${normalized[0].map(() => '---').join(' | ')} |`;
  const body = normalized.slice(1).map((r) => `| ${r.join(' | ')} |`);
  return [header, sep, ...body].join('\n');
}

async function extractHwpxMarkdown(filePath, vaultPath) {
  const JSZip = require('jszip');
  const buf = fs.readFileSync(filePath);
  const zip = await JSZip.loadAsync(buf);
  const sectionNames = Object.keys(zip.files)
    .filter((name) => /^Contents\/section\d+\.xml$/i.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const extractParagraphText = (xmlChunk) => {
    const normalized = xmlChunk
      .replace(/<hp:lineBreak\s*\/>/gi, '\n')
      .replace(/<hp:tab\b[^>]*\/>/gi, ' ');
    const tMatches = normalized.match(/<hp:t[^>]*>([\s\S]*?)<\/hp:t>/g) || [];
    return tMatches
      .map((t) => unescapeXmlEntities(t.replace(/<[^>]+>/g, '')))
      .join('')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  };

  const blocks = [];
  const footnotes = [];
  const endnotes = [];
  const memos = [];

  for (const secName of sectionNames) {
    let xml = await zip.files[secName].async('string');

    // 1. Extract HWPX footnotes (<hp:footNote>), endnotes (<hp:endNote>), and memos (<hp:memo>)
    //    Replace inline with [^N] so footnote text never breaks mid-sentence!
    xml = xml.replace(/<hp:footNote\b[\s\S]*?<\/hp:footNote>/g, (fnXml) => {
      const fnParas = fnXml.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [fnXml];
      const text = fnParas.map((p) => extractParagraphText(p)).filter(Boolean).join(' ').trim();
      if (!text) return '';
      const num = footnotes.length + 1;
      footnotes.push(`[^${num}]: ${text}`);
      return `<hp:t>[^${num}]</hp:t>`;
    });

    xml = xml.replace(/<hp:endNote\b[\s\S]*?<\/hp:endNote>/g, (enXml) => {
      const enParas = enXml.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [enXml];
      const text = enParas.map((p) => extractParagraphText(p)).filter(Boolean).join(' ').trim();
      if (!text) return '';
      const num = endnotes.length + 1;
      endnotes.push(`${num}. ${text}`);
      return `<hp:t>[미주 ${num}]</hp:t>`;
    });

    xml = xml.replace(/<hp:memo\b[\s\S]*?<\/hp:memo>/g, (mXml) => {
      const mParas = mXml.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [mXml];
      const text = mParas.map((p) => extractParagraphText(p)).filter(Boolean).join(' ').trim();
      if (text) memos.push(`- ${text}`);
      return '';
    });

    const tableMap = new Map();
    let tableIdx = 0;
    const xmlWithTableTokens = xml.replace(/<hp:tbl\b[\s\S]*?<\/hp:tbl>/g, (tblXml) => {
      const trMatches = tblXml.match(/<hp:tr\b[\s\S]*?<\/hp:tr>/g) || [];
      const rows = [];
      for (const trXml of trMatches) {
        const tcMatches = trXml.match(/<hp:tc\b[\s\S]*?<\/hp:tc>/g) || [];
        const rowCells = tcMatches.map((tcXml) => {
          const cellParas = tcXml.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [tcXml];
          return cellParas
            .map((cp) => extractParagraphText(cp))
            .filter(Boolean)
            .join(' ');
        });
        if (rowCells.some(Boolean)) rows.push(rowCells);
      }
      const token = `@@FOLIO_HWPX_TABLE_${tableIdx++}@@`;
      tableMap.set(token, buildMarkdownTable(rows));
      return `<hp:p><hp:t>${token}</hp:t></hp:p>`;
    });

    const pMatches = xmlWithTableTokens.match(/<hp:p\b[\s\S]*?<\/hp:p>/g) || [];
    for (const pXml of pMatches) {
      const line = extractParagraphText(pXml);
      if (!line) continue;
      if (tableMap.has(line)) {
        const mdTbl = tableMap.get(line);
        if (mdTbl) blocks.push(mdTbl);
        continue;
      }
      blocks.push(line);
    }
  }

  if (footnotes.length > 0) {
    blocks.push('---', '## 각주 (Footnotes)', ...footnotes);
  }
  if (endnotes.length > 0) {
    blocks.push('---', '## 미주 (Endnotes)', ...endnotes);
  }
  if (memos.length > 0) {
    blocks.push('---', '## 메모 / 주석 (Comments)', ...memos);
  }

  // Extract embedded BinData images if any
  if (vaultPath) {
    const imgEntries = Object.keys(zip.files).filter((n) =>
      /^BinData\/.+\.(png|jpg|jpeg|gif|webp)$/i.test(n)
    );
    for (const imgName of imgEntries.slice(0, 12)) {
      try {
        const imgBuf = await zip.files[imgName].async('nodebuffer');
        const ext = path.extname(imgName).toLowerCase() || '.png';
        const outName = `hwpx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext}`;
        fs.writeFileSync(path.join(vaultPath, '_assets', outName), imgBuf);
        blocks.push(`![${path.basename(imgName)}](_assets/${outName})`);
      } catch {
        // ignore single image extraction error
      }
    }
  }

  return blocks.join('\n\n');
}

async function extractDocxMarkdown(filePath, vaultPath) {
  const JSZip = require('jszip');
  const buf = fs.readFileSync(filePath);
  const zip = await JSZip.loadAsync(buf);
  const docEntry = zip.files['word/document.xml'];
  if (!docEntry) return '';
  const xml = await docEntry.async('string');

  const parseDocxXmlToBlocks = (xmlStr) => {
    const tableMap = new Map();
    let tableIdx = 0;
    const withTokens = xmlStr.replace(/<w:tbl\b[\s\S]*?<\/w:tbl>/g, (tblXml) => {
      const trMatches = tblXml.match(/<w:tr\b[\s\S]*?<\/w:tr>/g) || [];
      const rows = [];
      for (const trXml of trMatches) {
        const tcMatches = trXml.match(/<w:tc\b[\s\S]*?<\/w:tc>/g) || [];
        const rowCells = tcMatches.map((tcXml) => {
          const cellParas = tcXml.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [tcXml];
          return cellParas
            .map((cp) => {
              const tMatches = cp.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [];
              return tMatches
                .map((t) => unescapeXmlEntities(t.replace(/<[^>]+>/g, '')))
                .join('')
                .trim();
            })
            .filter(Boolean)
            .join(' ');
        });
        if (rowCells.some(Boolean)) rows.push(rowCells);
      }
      const token = `@@FOLIO_DOCX_TABLE_${tableIdx++}@@`;
      tableMap.set(token, buildMarkdownTable(rows));
      return `<w:p><w:t>${token}</w:t></w:p>`;
    });

    const out = [];
    const pMatches = withTokens.match(/<w:p\b[\s\S]*?<\/w:p>/g) || [];
    for (const pXml of pMatches) {
      // Preserve inline footnote/endnote reference numbers as [^N]
      const annotatedP = pXml
        .replace(/<w:footnoteReference\b[^>]*w:id="(\d+)"[^>]*\/>/gi, '<w:t>[^$1]</w:t>')
        .replace(/<w:endnoteReference\b[^>]*w:id="(\d+)"[^>]*\/>/gi, '<w:t>[미주 $1]</w:t>');
      const tMatches = annotatedP.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [];
      const text = tMatches
        .map((t) => unescapeXmlEntities(t.replace(/<[^>]+>/g, '')))
        .join('')
        .trim();
      if (!text) continue;
      if (tableMap.has(text)) {
        const mdTbl = tableMap.get(text);
        if (mdTbl) out.push(mdTbl);
        continue;
      }
      const styleMatch = pXml.match(/<w:pStyle\s+w:val="([^"]+)"/i);
      const styleVal = (styleMatch?.[1] || '').toLowerCase();
      const isList = /<w:numPr\b/.test(pXml);
      if (styleVal.includes('heading1') || styleVal === '1' || styleVal === 'title') {
        out.push(`# ${text}`);
      } else if (styleVal.includes('heading2') || styleVal === '2') {
        out.push(`## ${text}`);
      } else if (styleVal.includes('heading3') || styleVal === '3') {
        out.push(`### ${text}`);
      } else if (isList) {
        out.push(`- ${text}`);
      } else {
        out.push(text);
      }
    }
    return out;
  };

  const blocks = parseDocxXmlToBlocks(xml);

  // Extract Word footnotes (각주), endnotes (미주), and review comments (메모/주석)
  const extractWordNotes = (noteXml, tagName, prefixFn) => {
    const items = [];
    const rx = new RegExp(`<w:${tagName}\\b([^>]*)>([\\s\\S]*?)<\\/w:${tagName}>`, 'gi');
    let m;
    while ((m = rx.exec(noteXml)) !== null) {
      const attrs = m[1] || '';
      const idMatch = attrs.match(/w:id="([^"]+)"/i);
      const id = idMatch ? idMatch[1] : '';
      if (id === '-1' || id === '0') continue; // skip Word separator notes
      const authorMatch = attrs.match(/w:author="([^"]+)"/i);
      const author = authorMatch ? unescapeXmlEntities(authorMatch[1]) : '';
      const text = parseDocxXmlToBlocks(m[2]).join(' ').trim();
      if (text) items.push(prefixFn(id, author, text));
    }
    return items;
  };

  const footnotesEntry = zip.files['word/footnotes.xml'];
  if (footnotesEntry) {
    try {
      const fnXml = await footnotesEntry.async('string');
      const fnItems = extractWordNotes(fnXml, 'footnote', (id, _a, t) => `[^${id || '?'}]: ${t}`);
      if (fnItems.length > 0) {
        blocks.push('---', '## 각주 (Footnotes)', ...fnItems);
      }
    } catch {
      // ignore footnotes parse failure
    }
  }

  const endnotesEntry = zip.files['word/endnotes.xml'];
  if (endnotesEntry) {
    try {
      const enXml = await endnotesEntry.async('string');
      const enItems = extractWordNotes(enXml, 'endnote', (id, _a, t) => `${id || '-'}. ${t}`);
      if (enItems.length > 0) {
        blocks.push('---', '## 미주 (Endnotes)', ...enItems);
      }
    } catch {
      // ignore endnotes parse failure
    }
  }

  const commentsEntry = zip.files['word/comments.xml'];
  if (commentsEntry) {
    try {
      const cmXml = await commentsEntry.async('string');
      const cmItems = extractWordNotes(
        cmXml,
        'comment',
        (_id, author, t) => `- ${author ? `**${author}**: ` : ''}${t}`
      );
      if (cmItems.length > 0) {
        blocks.push('---', '## 메모 / 주석 (Comments)', ...cmItems);
      }
    } catch {
      // ignore comments parse failure
    }
  }

  // Extract embedded media images
  if (vaultPath) {
    const imgEntries = Object.keys(zip.files).filter((n) =>
      /^word\/media\/.+\.(png|jpg|jpeg|gif|webp)$/i.test(n)
    );
    for (const imgName of imgEntries.slice(0, 12)) {
      try {
        const imgBuf = await zip.files[imgName].async('nodebuffer');
        const ext = path.extname(imgName).toLowerCase() || '.png';
        const outName = `docx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext}`;
        fs.writeFileSync(path.join(vaultPath, '_assets', outName), imgBuf);
        blocks.push(`![${path.basename(imgName)}](_assets/${outName})`);
      } catch {
        // ignore single image extraction error
      }
    }
  }

  return blocks.join('\n\n');
}

async function extractPdfWithGeminiVision(filePath, fileName) {
  const apiKey = (config.ai?.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  const stat = fs.statSync(filePath);
  if (stat.size > 16 * 1024 * 1024) return null; // skip >16MB inline PDF
  const ai = await getGoogleGenAIClient();
  const base64Pdf = fs.readFileSync(filePath).toString('base64');
  const preferred = config.ai?.geminiModel || 'gemini-2.5-flash';
  const pool = [preferred, 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'].filter(
    (m, i, arr) => m && arr.indexOf(m) === i
  );
  const prompt = [
    `첨부된 PDF 문서("${fileName}")의 모든 텍스트와 구조를 정확하게 읽어 깔끔한 마크다운(.md)으로 변환해 주세요.`,
    '규칙:',
    '1. 내용을 임의로 요약하거나 생략하지 말고 원문 내용을 최대한 충실히 복원하세요.',
    '2. 제목/소제목은 #, ##, ### 계층으로, 목록은 - 또는 1. 로, 표는 마크다운 표(| ... |)로, 수식은 $...$ / $$...$$ 로 깔끔하게 정리하세요.',
    '3. 깨진 줄바꿈이나 불필요한 페이지 번호·머리글/바닥글은 자연스럽게 정리하세요.',
    '4. 설명 문구 없이 변환된 마크다운 본문만 바로 출력하세요.',
  ].join('\n');

  for (const modelName of pool) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'application/pdf', data: base64Pdf } },
              { text: prompt },
            ],
          },
        ],
      });
      const out = (response.text || '').trim();
      if (out.length > 40) return out;
    } catch {
      // try next model
    }
  }
  return null;
}

async function polishImportedMarkdownWithAI({ rawMarkdown, ext, fileName }) {
  const trimmed = String(rawMarkdown || '').trim();
  if (trimmed.length < 30 || trimmed.length > 22000) return null;
  const hasGemini = Boolean((config.ai?.geminiApiKey || process.env.GEMINI_API_KEY || '').trim());
  const hasOpenAI = Boolean((config.ai?.openaiApiKey || process.env.OPENAI_API_KEY || '').trim());
  const hasClaude = Boolean((config.ai?.claudeApiKey || process.env.ANTHROPIC_API_KEY || '').trim());
  if (!hasGemini && !hasOpenAI && !hasClaude) return null;

  const prompt = [
    `아래는 "${fileName}" (${ext.toUpperCase()}) 문서에서 자동 추출한 원시 텍스트입니다.`,
    '마크다운 깨짐과 인식 오류를 최소화하여 읽기 깔끔한 마크다운(.md) 문서로 정돈해 주세요.',
    '',
    '규칙:',
    '1. 원문 내용을 요약하거나 삭제하지 말고 모든 내용을 보존하세요.',
    '2. 깨진 한글 띄어쓰기·문장 중간 줄바꿈을 자연스럽게 복원하세요.',
    '3. 문서 구조에 맞게 #, ##, ### 제목, 글머리 기호(-), 마크다운 표(| ... |), 인용(>)을 깔끔히 정리하세요.',
    '4. 이미지 링크(![...](_assets/...))가 있으면 그대로 유지하세요.',
    '5. 부가 설명 없이 정돈된 마크다운 본문만 출력하세요.',
  ].join('\n');

  try {
    let res = null;
    if (hasGemini) {
      res = await runGeminiAI({ prompt, context: trimmed, pageTitle: fileName });
    } else if (hasOpenAI) {
      res = await runOpenAIAPI({ prompt, context: trimmed, pageTitle: fileName });
    } else if (hasClaude) {
      res = await runClaudeAPI({ prompt, context: trimmed, pageTitle: fileName });
    }
    const out = String(res?.text || '').trim().replace(/^```(?:markdown|md)?\s*\n?/i, '').replace(/\n?```\s*$/i, '').trim();
    if (out.length >= Math.min(40, trimmed.length * 0.4)) {
      return out;
    }
  } catch {
    // graceful fallback to raw local extraction
  }
  return null;
}

async function extractPdfMarkdown(filePath) {
  const pdfParse = require('pdf-parse');
  const buf = fs.readFileSync(filePath);
  const data = await pdfParse(buf);
  const raw = String(data.text || '').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  const blocks = [];
  let currentPara = '';

  const flushPara = () => {
    const clean = currentPara.replace(/\s{2,}/g, ' ').trim();
    if (clean) blocks.push(clean);
    currentPara = '';
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    // Skip standalone page numbers
    if (/^-?\s*\d{1,4}\s*-?$/.test(line)) {
      flushPara();
      continue;
    }
    if (!line) {
      flushPara();
      continue;
    }
    // Detect bullet points or numbered section headings
    if (/^[•▪▸◦‣]\s*/.test(line)) {
      flushPara();
      blocks.push(`- ${line.replace(/^[•▪▸◦‣]\s*/, '').trim()}`);
      continue;
    }
    if (/^(제\s*\d+\s*[장절편]|[IVX]+\.\s+|\d+\.\s+[가-힣A-Za-z]|Abstract|Introduction|Conclusion|References|서론|본론|결론|참고문헌)/i.test(line) && line.length < 70) {
      flushPara();
      blocks.push(`## ${line}`);
      continue;
    }
    // Join soft line-breaks inside a paragraph cleanly
    if (!currentPara) {
      currentPara = line;
    } else if (/[.!?다요음됨함:]$/.test(currentPara) && line.length > 25) {
      flushPara();
      currentPara = line;
    } else if (currentPara.endsWith('-')) {
      currentPara = currentPara.slice(0, -1) + line;
    } else {
      currentPara = `${currentPara} ${line}`;
    }
  }
  flushPara();
  return blocks.join('\n\n');
}

ipcMain.handle('vault:importDocuments', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '문서 가져오기 (.hwpx · .docx · .pdf · .md)',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: '문서 파일', extensions: ['hwpx', 'docx', 'pdf', 'md', 'markdown', 'txt'] },
    ],
  });
  if (result.canceled || !result.filePaths.length) return [];

  ensureVaultStructure(config.vaultPath, true);
  const imported = [];

  for (const srcPath of result.filePaths) {
    try {
      const ext = path.extname(srcPath).toLowerCase();
      const baseName = path.basename(srcPath, ext);
      const nowIso = new Date().toISOString();

      let body = '';
      let icon = '📄';
      let category = '문서';
      let attachRel = '';

      if (ext === '.hwpx' || ext === '.docx' || ext === '.pdf') {
        // Save original file into _assets/
        const safeBase = sanitizeFilename(baseName).slice(0, 48);
        const assetFile = `doc-${Date.now()}-${safeBase}${ext}`;
        attachRel = `_assets/${assetFile}`;
        fs.copyFileSync(srcPath, path.join(config.vaultPath, '_assets', assetFile));

        if (ext === '.hwpx') {
          icon = '📘';
          category = '한글문서';
          body = await extractHwpxMarkdown(srcPath, config.vaultPath);
        } else if (ext === '.docx') {
          icon = '📝';
          category = '워드문서';
          body = await extractDocxMarkdown(srcPath, config.vaultPath);
        } else {
          icon = '📕';
          category = 'PDF논문';
          body = await extractPdfMarkdown(srcPath);
        }

        const header = `> [!NOTE] 📎 원본 문서 첨부: [${path.basename(srcPath)}](${attachRel})\n\n`;
        const pdfBlock = ext === '.pdf' ? `![📕 ${path.basename(srcPath)}](${attachRel})\n\n` : '';
        body = `${header}${pdfBlock}${body || '*(텍스트를 추출할 수 없는 이미지 기반 문서입니다. 위 PDF 미리보기를 보거나 ✨ AI 정밀 변환 버튼을 눌러보세요.)*'}`;
      } else {
        const raw = fs.readFileSync(srcPath, 'utf-8');
        const parsed = matter(raw);
        body = parsed.content.replace(/^\n/, '');
      }

      const page = {
        id: `pg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        title: baseName,
        icon,
        cover: null,
        parentId: null,
        order: Date.now(),
        isFavorite: false,
        isTrashed: false,
        trashedAt: null,
        type: 'page',
        props: {
          status: '할 일',
          priority: '보통',
          dueDate: '',
          tags: [category],
          done: false,
        },
        yamlMeta: { category, sourceFile: path.basename(srcPath) },
        content: body,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const saved = savePageToDisk(page);
      imported.push(saved);
    } catch (err) {
      console.error('Failed to import document:', srcPath, err);
    }
  }
  return imported;
});

ipcMain.handle('vault:openAsset', async (_e, relPath) => {
  if (!relPath) return false;
  const clean = String(relPath).replace(/^folio-asset:\/\/local\//, '').replace(/^\/+/, '');
  const fullPath = path.resolve(config.vaultPath, decodeURIComponent(clean));
  const vaultRoot = path.resolve(config.vaultPath);
  if (fullPath !== vaultRoot && !fullPath.startsWith(vaultRoot + path.sep)) return false;
  if (!fs.existsSync(fullPath)) return false;
  await shell.openPath(fullPath);
  return true;
});

ipcMain.handle('vault:aiRefineDocument', async (_e, payload) => {
  const { relPath, currentContent, fileName } = payload || {};
  if (!relPath) throw new Error('첨부된 원본 파일 경로가 없습니다.');
  const clean = String(relPath).replace(/^folio-asset:\/\/local\//, '').replace(/^\/+/, '');
  const fullPath = path.resolve(config.vaultPath, decodeURIComponent(clean));
  const vaultRoot = path.resolve(config.vaultPath);
  if (fullPath !== vaultRoot && !fullPath.startsWith(vaultRoot + path.sep)) {
    throw new Error('허용되지 않은 파일 경로입니다.');
  }
  if (!fs.existsSync(fullPath)) {
    throw new Error('보관함(_assets)에서 원본 파일을 찾을 수 없습니다.');
  }

  const stripAttachHeaders = (md) =>
    String(md || '')
      .replace(/^>\s*\[!NOTE\]\s*📎\s*원본 문서 첨부:.*$/gm, '')
      .replace(/^\s*\n+/g, '')
      .trim();

  const ext = path.extname(fullPath).toLowerCase();
  const displayName = fileName || path.basename(fullPath);
  const cleanCurrent = stripAttachHeaders(currentContent);
  let refined = null;
  let method = 'ai-polish';

  if (ext === '.pdf') {
    refined = await extractPdfWithGeminiVision(fullPath, displayName);
    if (refined) {
      method = 'gemini-pdf-vision';
    } else {
      const rawText = cleanCurrent || (await extractPdfMarkdown(fullPath));
      refined = await polishImportedMarkdownWithAI({
        rawMarkdown: rawText,
        ext,
        fileName: displayName,
      });
    }
  } else if (ext === '.hwpx' || ext === '.docx') {
    const rawText =
      cleanCurrent ||
      (ext === '.hwpx'
        ? await extractHwpxMarkdown(fullPath, config.vaultPath)
        : await extractDocxMarkdown(fullPath, config.vaultPath));
    refined = await polishImportedMarkdownWithAI({
      rawMarkdown: rawText,
      ext,
      fileName: displayName,
    });
  }

  if (!refined) {
    throw new Error('AI 정밀 변환을 실행할 수 없습니다. AI 설정에서 Gemini/OpenAI/Claude API 키를 확인해 주세요.');
  }

  const cleanedRefined = stripAttachHeaders(refined);
  const hasPdfBlock = ext === '.pdf' && new RegExp(`!\\[[^\\]]*\\]\\(${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)`).test(cleanedRefined);
  const pdfBlockPrefix = ext === '.pdf' && !hasPdfBlock ? `![📕 ${displayName}](${clean})\n\n` : '';
  const header = `> [!NOTE] 📎 원본 문서 첨부: [${displayName}](${clean}) · ✨ AI 정밀 변환 완료\n\n`;
  return {
    ok: true,
    markdown: `${header}${pdfBlockPrefix}${cleanedRefined}`,
    method,
  };
});

function checkDueRemindersOnStartup() {
  try {
    if (!Notification.isSupported()) return;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const dueItems = getScheduledItems({ to: today, includeDone: false });
    if (dueItems.length === 0) return;
    const titles = dueItems
      .slice(0, 3)
      .map((i) => i.title)
      .join(', ');
    const more = dueItems.length > 3 ? ` 외 ${dueItems.length - 3}건` : '';
    const notif = new Notification({
      title: `📅 오늘 마감/지연 일정 ${dueItems.length}건`,
      body: `${titles}${more}`,
    });
    notif.on('click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
    notif.show();
  } catch {
    // ignore reminder notification errors
  }
}
