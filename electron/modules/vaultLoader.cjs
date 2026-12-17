const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { execFile } = require('child_process');
const matter = require('gray-matter');

const IGNORED_VAULT_DIRS = new Set(['_assets', '.trash', '.history', '.git', 'node_modules']);

const VAULT_PACKAGE_EXTENSIONS = new Set(['.key', '.pages', '.numbers', '.rtfd', '.app', '.pkg']);

function isVaultNoteDirectory(name) {
  return !name.startsWith('.') &&
    !IGNORED_VAULT_DIRS.has(name) &&
    !VAULT_PACKAGE_EXTENSIONS.has(path.extname(name).toLowerCase());
}

// Windows Cloud Files attributes:
// FILE_ATTRIBUTE_OFFLINE (0x1000) | FILE_ATTRIBUTE_RECALL_ON_OPEN (0x40000) | FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS (0x400000)
const WIN_CLOUD_PLACEHOLDER_MASK = 0x441000;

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

/**
 * Detect Windows cloud-only placeholder `.md` files (iCloud Drive for Windows, OneDrive Files On-Demand)
 * using NTFS metadata ONLY (`File.GetAttributes`) without triggering `CreateFileW` / `NtCreateFile` data recall.
 */
function detectWindowsCloudOnlyMdPaths(vaultPath) {
  if (process.platform !== 'win32' || !vaultPath) return Promise.resolve(new Set());
  return new Promise((resolve) => {
    const psScript = [
      '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
      '$root = $env:FOLIO_SCAN_ROOT',
      'if (-not $root -or -not (Test-Path -LiteralPath $root)) { exit 0 }',
      '$mask = 0x441000',
      'try {',
      '  foreach ($f in [System.IO.Directory]::EnumerateFiles($root, "*.md", [System.IO.SearchOption]::AllDirectories)) {',
      '    try {',
      '      $a = [int][System.IO.File]::GetAttributes($f)',
      '      if (($a -band $mask) -ne 0) { [Console]::WriteLine($f) }',
      '    } catch {}',
      '  }',
      '} catch {}',
    ].join('; ');

    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      {
        env: { ...process.env, FOLIO_SCAN_ROOT: vaultPath },
        timeout: 6000,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true,
      },
      (err, stdout) => {
        if (err || !stdout) return resolve(new Set());
        const out = new Set();
        for (const line of String(stdout).split(/\r?\n/)) {
          const trimmed = line.trim();
          if (trimmed) out.add(path.resolve(trimmed).toLowerCase());
        }
        resolve(out);
      }
    );
  });
}

function isMacDatalessStat(st) {
  return process.platform === 'darwin' && st && st.size > 0 && typeof st.blocks === 'number' && st.blocks === 0;
}

/**
 * Async file read with strict timeout so a stalled cloud filter driver (iCloud / OneDrive)
 * never blocks the Electron main thread or stalls loading of already-downloaded local notes.
 */
function readFileAsyncWithTimeout(fullPath, timeoutMs = 8000, readImpl = fsp.readFile) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const err = new Error(`클라우드 파일 응답 시간 초과 (${Math.round(timeoutMs / 1000)}초)`);
      err.code = 'ETIMEDOUT';
      reject(err);
    }, timeoutMs);

    Promise.resolve(readImpl(fullPath, 'utf-8'))
      .then((content) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(content);
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = [];
  const count = Math.min(Math.max(1, concurrency), items.length);
  for (let i = 0; i < count; i++) {
    workers.push(next());
  }
  await Promise.all(workers);
  return results;
}

async function collectMarkdownEntriesAsync(dirPath, isTrashedDir, relFolder = '', out = []) {
  let entries;
  try {
    entries = await fsp.readdir(dirPath, { withFileTypes: true });
  } catch {
    return out;
  }

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (!isTrashedDir && isVaultNoteDirectory(entry.name)) {
        const nextRel = relFolder ? `${relFolder}/${entry.name}` : entry.name;
        await collectMarkdownEntriesAsync(fullPath, false, nextRel, out);
      }
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    out.push({
      fullPath,
      name: entry.name,
      isTrashedDir,
      relFolder: isTrashedDir ? '' : relFolder,
    });
  }
  return out;
}

function parseMarkdownToPage({ raw, fullPath, fileName, isTrashedDir, relFolder, stat, writeMarkdownFile }) {
  const parsed = matter(raw);
  const data = parsed.data || {};

  let id = data.id;
  let needsRewrite = false;
  if (!id) {
    id = `pg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    needsRewrite = true;
  }

  const yamlMeta = {};
  for (const [k, v] of Object.entries(data)) {
    if (KNOWN_FM_KEYS.has(k) || v === undefined || v === null) continue;
    yamlMeta[k] = typeof v === 'object' ? JSON.stringify(v) : String(v);
  }

  const fallbackTitle = fileName.replace(/\.md$/i, '');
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
    fileName,
    createdAt: data.createdAt || stat.birthtime.toISOString(),
    updatedAt: data.updatedAt || stat.mtime.toISOString(),
  };

  if (needsRewrite && typeof writeMarkdownFile === 'function') {
    try {
      const { content, filePath: _fp, fileName: _fn, folder: _f, yamlMeta: ym, ...fm } = page;
      writeMarkdownFile(fullPath, { ...fm, ...(ym || {}) }, content);
    } catch {
      // ignore rewrite error on read-only/cloud-locked file
    }
  }

  return page;
}

/**
 * Non-blocking two-tier vault scanner:
 * 1. Detects cloud-only placeholder files (Windows 0x441000 attributes / macOS dataless files)
 *    without blocking the Electron main thread on synchronous CreateFileW/NtCreateFile.
 * 2. Reads all locally-resident notes asynchronously with bounded concurrency + per-file timeout
 *    so the app opens immediately and remains 100% responsive.
 * 3. Returns `pendingCloudFiles` so background hydration can download them with live progress + retry.
 */
async function scanVaultPagesAsync({
  vaultPath,
  writeMarkdownFile,
  readTimeoutMs = 6000,
  concurrency = 6,
  detectWinPlaceholdersImpl = detectWindowsCloudOnlyMdPaths,
  readFileImpl = fsp.readFile,
  lstatImpl = fsp.lstat,
}) {
  if (!vaultPath || !fs.existsSync(vaultPath)) {
    return { pages: [], pendingCloudFiles: [] };
  }

  const [winCloudSet, activeEntries, trashedEntries] = await Promise.all([
    detectWinPlaceholdersImpl(vaultPath),
    collectMarkdownEntriesAsync(vaultPath, false, ''),
    collectMarkdownEntriesAsync(path.join(vaultPath, '.trash'), true, ''),
  ]);

  const allEntries = [...activeEntries, ...trashedEntries];
  const localEntries = [];
  const pendingCloudFiles = [];

  await runWithConcurrency(allEntries, 16, async (entry) => {
    const normWin = path.resolve(entry.fullPath).toLowerCase();
    if (winCloudSet.has(normWin)) {
      pendingCloudFiles.push({
        filePath: entry.fullPath,
        title: entry.name.replace(/\.md$/i, ''),
        folder: entry.relFolder,
        reason: 'cloud-placeholder',
      });
      return;
    }

    try {
      const st = await lstatImpl(entry.fullPath);
      if (isMacDatalessStat(st)) {
        pendingCloudFiles.push({
          filePath: entry.fullPath,
          title: entry.name.replace(/\.md$/i, ''),
          folder: entry.relFolder,
          reason: 'cloud-placeholder',
        });
        return;
      }
      localEntries.push({ ...entry, stat: st });
    } catch {
      // Skip disappeared or unreadable entry
    }
  });

  const pages = [];
  await runWithConcurrency(localEntries, concurrency, async (entry) => {
    try {
      const raw = await readFileAsyncWithTimeout(entry.fullPath, readTimeoutMs, readFileImpl);
      const page = parseMarkdownToPage({
        raw,
        fullPath: entry.fullPath,
        fileName: entry.name,
        isTrashedDir: entry.isTrashedDir,
        relFolder: entry.relFolder,
        stat: entry.stat,
        writeMarkdownFile,
      });
      pages.push(page);
    } catch (err) {
      if (err && (err.code === 'ETIMEDOUT' || err.code === 'EBUSY' || err.code === 'EAGAIN')) {
        pendingCloudFiles.push({
          filePath: entry.fullPath,
          title: entry.name.replace(/\.md$/i, ''),
          folder: entry.relFolder,
          reason: err.code === 'ETIMEDOUT' ? 'timeout' : 'busy',
        });
      } else {
        console.error('Error reading markdown file asynchronously:', entry.fullPath, err?.message || err);
      }
    }
  });

  pages.sort((a, b) => {
    if ((a.order ?? 0) !== (b.order ?? 0)) return (a.order ?? 0) - (b.order ?? 0);
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  return { pages, pendingCloudFiles };
}

/**
 * Background hydration queue for cloud-only `.md` files (iCloud Drive / OneDrive).
 * Downloads files asynchronously off the main thread, streams live progress events,
 * and supports user-triggered retry for failed/timed-out files.
 */
function createCloudHydrationManager({
  onProgress,
  onBatchHydrated,
  perFileTimeoutMs = 25000,
  concurrency = 3,
  readFileImpl = fsp.readFile,
}) {
  let state = {
    active: false,
    total: 0,
    completed: 0,
    failed: 0,
    currentFile: '',
    failedFiles: [],
  };

  let queuedMap = new Map();
  let running = false;

  const emitProgress = () => {
    if (typeof onProgress === 'function') {
      onProgress({
        ...state,
        failedFiles: [...state.failedFiles],
      });
    }
  };

  const runQueue = async () => {
    if (running) return;
    const batch = Array.from(queuedMap.values());
    queuedMap.clear();
    if (batch.length === 0) return;

    running = true;
    state = {
      active: true,
      total: batch.length,
      completed: 0,
      failed: 0,
      currentFile: batch[0]?.title || '',
      failedFiles: [],
    };
    emitProgress();

    let hydratedSinceNotify = 0;

    await runWithConcurrency(batch, concurrency, async (item) => {
      state.currentFile = item.title;
      emitProgress();
      try {
        await readFileAsyncWithTimeout(item.filePath, perFileTimeoutMs, readFileImpl);
        state.completed += 1;
        hydratedSinceNotify += 1;
        // Refresh UI incrementally every 4 downloaded notes so notes appear progressively
        if (hydratedSinceNotify >= 4) {
          hydratedSinceNotify = 0;
          if (typeof onBatchHydrated === 'function') onBatchHydrated();
        }
      } catch (err) {
        state.failed += 1;
        state.failedFiles.push({
          filePath: item.filePath,
          title: item.title,
          folder: item.folder || '',
          error: err?.message || '다운로드 실패',
        });
      }
      emitProgress();
    });

    running = false;
    state.active = false;
    state.currentFile = '';
    emitProgress();

    if (hydratedSinceNotify > 0 && typeof onBatchHydrated === 'function') {
      onBatchHydrated();
    }

    // If more files were enqueued while running, drain them next
    if (queuedMap.size > 0) {
      void runQueue();
    }
  };

  return {
    enqueue(files) {
      if (!Array.isArray(files) || files.length === 0) return;
      for (const f of files) {
        if (f?.filePath) {
          queuedMap.set(f.filePath, f);
        }
      }
      if (!running) {
        void runQueue();
      }
    },
    retryFailed() {
      if (running || state.failedFiles.length === 0) return false;
      const toRetry = state.failedFiles.map((f) => ({
        filePath: f.filePath,
        title: f.title,
        folder: f.folder || '',
        reason: 'retry',
      }));
      this.enqueue(toRetry);
      return true;
    },
    getStatus() {
      return {
        ...state,
        failedFiles: [...state.failedFiles],
      };
    },
    reset() {
      queuedMap.clear();
      if (!running) {
        state = {
          active: false,
          total: 0,
          completed: 0,
          failed: 0,
          currentFile: '',
          failedFiles: [],
        };
        emitProgress();
      }
    },
  };
}

module.exports = {
  isVaultNoteDirectory,
  WIN_CLOUD_PLACEHOLDER_MASK,
  detectWindowsCloudOnlyMdPaths,
  readFileAsyncWithTimeout,
  scanVaultPagesAsync,
  createCloudHydrationManager,
};
