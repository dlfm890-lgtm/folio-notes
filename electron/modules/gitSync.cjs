const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const debug = require('node:util').debuglog('folio-git-sync');
const matter = require('gray-matter');

const MAX_SAFE_GIT_FILE_BYTES = 45 * 1024 * 1024; // 45 MB (safe below GitHub 50MB warning / 100MB limit)

const BASELINE_GITIGNORE_LINES = [
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini',
  '.trash/',
  '.history/',
  '*.tmp',
  '.*.icloud',
  '~$*',
  '.env',
  '.env.*',
  'folio-config.json',
  '.folio-bridge-access.json*',
];

const STARTER_FILENAMES = new Set([
  'Folio 시작 가이드.md',
  '빠른 메모 & 아이디어.md',
  '개인 프로젝트 & 할 일.md',
  '주간 독서 노트 정리.md',
  '운동 루틴 계획 세우기.md',
  '여행 체크리스트 작성.md',
  '개인 지식 보관함 세팅.md',
]);

function execGitBuffer(args, cwd, envPath, gitBin = 'git', input) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      gitBin || 'git',
      args,
      {
        cwd,
        env: { ...process.env, ...(envPath ? { PATH: envPath } : {}), LC_ALL: 'C' },
        timeout: 60000,
        maxBuffer: 64 * 1024 * 1024,
        encoding: 'buffer',
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        if (err) {
          const msg = ((stderr && stderr.toString('utf8')) || (stdout && stdout.toString('utf8')) || err.message || '').trim();
          const wrapped = new Error(msg);
          wrapped.code = err.code;
          wrapped.stdout = stdout;
          wrapped.stderr = stderr;
          return reject(wrapped);
        }
        resolve(stdout || Buffer.alloc(0));
      }
    );
    if (input !== undefined) {
      child.stdin.on('error', () => {}); // execFile reports a Git failure through its callback.
      child.stdin.end(input);
    }
  });
}

async function execGitText(args, cwd, envPath, gitBin = 'git') {
  const buf = await execGitBuffer(args, cwd, envPath, gitBin);
  return buf.toString('utf8').trim();
}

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

function ensureSafeGitignore(cwd) {
  const gitignorePath = path.join(cwd, '.gitignore');
  let existing = '';
  if (fs.existsSync(gitignorePath)) {
    existing = fs.readFileSync(gitignorePath, 'utf8');
  }
  const existingLines = new Set(
    existing
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
  );
  const missing = BASELINE_GITIGNORE_LINES.filter((line) => !existingLines.has(line));
  if (!fs.existsSync(gitignorePath) || missing.length > 0) {
    const prefix = existing && !existing.endsWith('\n') ? `${existing}\n` : existing;
    fs.writeFileSync(gitignorePath, `${prefix}${missing.join('\n')}\n`, 'utf8');
  }
}

// Unknown or unreadable .key files stay out of Git. Bundle directories are
// traversed by Git, so their individual files still go through the same checks.
function hasZipHeader(bytes) {
  return bytes.length >= 4 && bytes.readUInt32LE(0) === 0x04034b50;
}

function isKeynoteCandidate(filePath) {
  let fd;
  try {
    if (!fs.lstatSync(filePath).isFile()) return false;
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(4);
    return fs.readSync(fd, header, 0, 4, 0) === 4 && hasZipHeader(header);
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/**
 * Classify whether a path should be skipped during Git staging:
 * - 'system': internal/OS junk (.DS_Store, .trash, .history, *.tmp, .*.icloud) -> skip silently
 * - 'security': real secrets/keys (.env, .pem, PEM private .key, credentials/secret JSON) -> skip WITH user notice
 * - null: safe to stage (including Apple Keynote .key presentations!)
 */
function classifyForbiddenGitPath(relPosixPath, cwd = '') {
  const norm = relPosixPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm) return 'system';
  const parts = norm.split('/');
  if (parts.some((seg) => seg === '.git' || seg === '.trash' || seg === '.history')) {
    return 'system';
  }
  const base = parts[parts.length - 1];
  const lower = base.toLowerCase();
  if (
    base === '.DS_Store' ||
    lower === 'thumbs.db' ||
    lower === 'desktop.ini' ||
    lower.endsWith('.tmp') ||
    lower.endsWith('.swp') ||
    lower.endsWith('.icloud') ||
    base.startsWith('~$')
  ) {
    return 'system';
  }
  if (
    lower === 'folio-config.json' ||
    lower.startsWith('.folio-bridge-access.json') ||
    lower === '.env' ||
    lower.startsWith('.env.') ||
    lower.endsWith('.pem') ||
    (lower.includes('credentials') && lower.endsWith('.json')) ||
    (lower.includes('secret') && lower.endsWith('.json'))
  ) {
    return 'security';
  }
  // Distinguish Apple Keynote (.key ZIP/package) from cryptographic PEM private keys (.key)
  if (lower.endsWith('.key')) {
    if (!cwd || !isKeynoteCandidate(path.join(cwd, norm))) {
      return 'security';
    }
    return null;
  }
  return null;
}

function isForbiddenGitPath(relPosixPath, cwd = '') {
  return classifyForbiddenGitPath(relPosixPath, cwd) !== null;
}

/**
 * Parse `git status --porcelain=v1 -z -uall` safely with explicit pathspec staging.
 * Stages only safe vault paths (including Apple Keynote .key files <= 45MB) and reports
 * any skipped oversized (>45MB) or security-blocked files clearly to the user.
 */
async function stageSafeVaultChanges(cwd, envPath) {
  ensureSafeGitignore(cwd);
  const rawBuf = await execGitBuffer(['status', '--porcelain=v1', '-z', '-uall'], cwd, envPath);
  if (!rawBuf.length) {
    return { stagedCount: 0, skippedLargeFiles: [], skippedSecurityFiles: [], skippedUnavailableFiles: [] };
  }

  const tokens = rawBuf.toString('utf8').split('\0');
  const candidates = new Map();
  const skippedLargeFiles = new Set();
  const skippedSecurityFiles = new Set();
  const skippedUnavailableFiles = new Set();

  for (let i = 0; i < tokens.length; i++) {
    const entry = tokens[i];
    if (entry.length < 4) continue;
    const xy = entry.slice(0, 2);
    candidates.set(entry.slice(3), { xy, removalAlreadyStaged: xy[0] === 'D' });
    // Git lists destination first and source second for rename/copy in porcelain -z.
    if (/[RC]/.test(xy)) {
      const source = tokens[++i];
      if (source && xy.includes('R') && !candidates.has(source)) {
        candidates.set(source, { xy, removalAlreadyStaged: xy[0] === 'R' });
      }
    }
  }

  async function filterStageable(paths) {
    const existing = [];
    const missing = [];
    for (const relPath of paths) {
      let stat;
      try {
        stat = await fs.promises.lstat(path.join(cwd, relPath));
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') missing.push(relPath);
        else {
          debug('Cannot stat %j (status %j): %s', relPath, candidates.get(relPath).xy, error.code);
          skippedUnavailableFiles.add(relPath);
        }
        continue;
      }
      const reason = classifyForbiddenGitPath(relPath, cwd);
      if (reason === 'system') continue;
      if (stat.isSymbolicLink()) {
        skippedSecurityFiles.add(`${path.basename(relPath)} (심볼릭 링크)`);
      } else if (reason === 'security') {
        skippedSecurityFiles.add(path.basename(relPath));
      } else if (!stat.isFile()) {
        // A candidate may have been replaced with a directory. Never stage its unreviewed contents.
        skippedUnavailableFiles.add(relPath);
      } else if (stat.size > MAX_SAFE_GIT_FILE_BYTES) {
        skippedLargeFiles.add(`${path.basename(relPath)} (${(stat.size / 1048576).toFixed(1)}MB)`);
      } else {
        existing.push(relPath);
      }
    }

    if (missing.length) {
      const index = await execGitBuffer(['--literal-pathspecs', 'ls-files', '--cached', '-z', '--', ...missing], cwd, envPath);
      const tracked = new Set(index.toString('utf8').split('\0'));
      for (const relPath of missing) {
        if (tracked.has(relPath)) existing.push(relPath);
        else if (!candidates.get(relPath).removalAlreadyStaged) {
          debug('Skipping missing, untracked file %j (status %j)', relPath, candidates.get(relPath).xy);
          skippedUnavailableFiles.add(relPath);
        }
      }
    }
    return existing;
  }

  async function stageBatch(paths, retried = false) {
    const ready = await filterStageable(paths);
    if (ready.length === 0) return 0;
    try {
      await execGitBuffer(['--literal-pathspecs', 'add', '--', ...ready], cwd, envPath);
      return ready.length;
    } catch (error) {
      if (!/^fatal: pathspec [\s\S]* did not match any files$/m.test(error.message)) throw error;
      debug('Git add failed: %s', error.message);
      // Recheck the worktree and index. If another path changes during the
      // retry, split the batch so a single bad path cannot block the others.
      if (!retried) return stageBatch(ready, true);
      if (ready.length === 1) {
        skippedUnavailableFiles.add(ready[0]);
        return 0;
      }
      const middle = Math.floor(ready.length / 2);
      const first = await stageBatch(ready.slice(0, middle), true);
      return first + await stageBatch(ready.slice(middle), true);
    }
  }

  let stagedCount = 0;
  const paths = [...candidates.keys()];
  const batchSize = 50;
  for (let i = 0; i < paths.length; i += batchSize) {
    stagedCount += await stageBatch(paths.slice(i, i + batchSize));
  }
  return {
    stagedCount,
    skippedLargeFiles: [...skippedLargeFiles],
    skippedSecurityFiles: [...skippedSecurityFiles],
    skippedUnavailableFiles: [...skippedUnavailableFiles],
  };
}

async function hasHeadCommit(cwd, envPath) {
  try {
    await execGitText(['rev-parse', '--verify', 'HEAD'], cwd, envPath);
    return true;
  } catch {
    return false;
  }
}

async function hasStagedChanges(cwd, envPath) {
  if (!(await hasHeadCommit(cwd, envPath))) {
    const cached = await execGitText(['diff', '--cached', '--name-only'], cwd, envPath);
    return Boolean(cached);
  }
  try {
    await execGitBuffer(['diff', '--cached', '--quiet'], cwd, envPath);
    return false; // exit 0 -> no staged diff
  } catch {
    return true; // exit 1 -> staged changes present
  }
}

// Validate the index itself, including changes staged outside Folio.
async function checkStagedFiles(cwd, envPath) {
  const raw = await execGitBuffer(
    ['diff', '--cached', '--raw', '--no-renames', '--no-abbrev', '--diff-filter=d', '-z'], cwd, envPath
  );
  const fields = raw.toString('utf8').split('\0');
  const stagedFiles = [];
  for (let i = 0; i < fields.length - 1; i += 2) {
    const [, mode, , objectId] = fields[i].split(' ');
    const name = fields[i + 1];
    const isKey = /\.key$/i.test(name);
    if (!['100644', '100755'].includes(mode) || (!isKey && isForbiddenGitPath(name, cwd))) {
      throw new Error(`커밋 대기 목록에 제외 대상이 있습니다. Git에서 스테이징을 해제해 주세요. ${name}`);
    }
    stagedFiles.push({ name, objectId, isKey });
  }
  if (stagedFiles.length === 0) return;

  const input = stagedFiles.map(({ objectId }) => objectId).join('\n') + '\n';
  const rawSizes = await execGitBuffer(['cat-file', '--batch-check=%(objectsize)'], cwd, envPath, 'git', input);
  const sizes = rawSizes.toString('utf8').trimEnd().split('\n');
  for (const [i, { name, objectId, isKey }] of stagedFiles.entries()) {
    const size = sizes[i];
    if (!/^\d+$/.test(size ?? '') || Number(size) > MAX_SAFE_GIT_FILE_BYTES) {
      throw new Error(`커밋 대기 목록에 용량이 45MB를 넘거나 확인할 수 없는 파일이 있습니다. Git에서 스테이징을 해제해 주세요. ${name}`);
    }
    if (isKey && !await isKeynoteArchive(objectId, cwd, envPath)) {
      throw new Error(`Keynote 문서임을 확인할 수 없어 동기화를 중단했습니다. ${name}`);
    }
  }
}

async function isKeynoteArchive(objectId, cwd, envPath) {
  const bytes = await execGitBuffer(['cat-file', 'blob', objectId], cwd, envPath);
  if (!hasZipHeader(bytes)) return false;
  try {
    const archive = await require('jszip').loadAsync(bytes);
    return Object.keys(archive.files).some(name => /^(Index\/Document\.iwa|Index\.zip|index\.apxl(?:\.gz)?)$/i.test(name));
  } catch {
    return false;
  }
}

async function commitStagedIfAny(cwd, message, envPath) {
  if (!(await hasStagedChanges(cwd, envPath))) return false;
  await checkStagedFiles(cwd, envPath);
  await execGitText(['commit', '-m', message], cwd, envPath);
  return true;
}

async function ensureGitIdentity(cwd, envPath) {
  await execGitText(['config', 'core.quotepath', 'false'], cwd, envPath).catch(() => {});
  try {
    const name = await execGitText(['config', 'user.name'], cwd, envPath);
    if (!name) throw new Error('empty');
  } catch {
    await execGitText(['config', 'user.name', 'Folio User'], cwd, envPath);
  }
  try {
    const email = await execGitText(['config', 'user.email'], cwd, envPath);
    if (!email) throw new Error('empty');
  } catch {
    await execGitText(['config', 'user.email', 'folio@local.invalid'], cwd, envPath);
  }
}

async function detectRemoteBranch(cwd, envPath) {
  for (const branch of ['main', 'master']) {
    try {
      await execGitText(['rev-parse', '--verify', `refs/remotes/origin/${branch}`], cwd, envPath);
      return branch;
    } catch {
      // try next
    }
  }
  try {
    const refs = await execGitText(['for-each-ref', '--format=%(refname:short)', 'refs/remotes/origin/'], cwd, envPath);
    const first = refs
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find((s) => s && s !== 'origin/HEAD');
    if (first) return first.replace(/^origin\//, '');
  } catch {
    // ignore
  }
  return null;
}

function formatStampForFilename(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function makeUniqueConflictRelPath(cwd, relPath, label) {
  const dir = path.dirname(relPath);
  const ext = path.extname(relPath);
  const base = path.basename(relPath, ext);
  const stamp = formatStampForFilename();
  let candidate = path.join(dir, `${base} (${label} ${stamp})${ext}`);
  let counter = 2;
  while (fs.existsSync(path.join(cwd, candidate))) {
    candidate = path.join(dir, `${base} (${label} ${stamp}-${counter})${ext}`);
    counter += 1;
  }
  return candidate.replace(/\\/g, '/');
}

function prepareConflictMarkdownBuffer(buf, label) {
  try {
    const raw = buf.toString('utf8');
    const parsed = matter(raw);
    if (parsed && parsed.data && typeof parsed.data === 'object' && Object.keys(parsed.data).length > 0) {
      const nextData = { ...parsed.data };
      nextData.id = `pg_conflict_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      if (typeof nextData.title === 'string' && nextData.title.trim()) {
        nextData.title = `${nextData.title} (${label})`;
      }
      nextData.updatedAt = new Date().toISOString();
      return Buffer.from(matter.stringify(parsed.content.replace(/^\n/, ''), nextData), 'utf8');
    }
  } catch {
    // If YAML is malformed, preserve exact bytes without losing a single character
  }
  return buf;
}

async function preserveCollidingUntrackedFiles(cwd, remoteRef, envPath) {
  const preserved = [];
  let remoteFiles = [];
  try {
    const out = await execGitBuffer(['ls-tree', '-r', '-z', '--name-only', remoteRef], cwd, envPath);
    remoteFiles = out.toString('utf8').split('\0').filter(Boolean);
  } catch {
    return preserved;
  }
  if (!remoteFiles.length) return preserved;

  let trackedSet = new Set();
  try {
    const trackedOut = await execGitBuffer(['ls-files', '-z'], cwd, envPath);
    trackedSet = new Set(trackedOut.toString('utf8').split('\0').filter(Boolean));
  } catch {
    // ignore
  }

  for (const rel of remoteFiles) {
    if (trackedSet.has(rel)) continue;
    const abs = path.join(cwd, rel);
    if (!fs.existsSync(abs)) continue;
    const st = fs.lstatSync(abs);
    if (!st.isFile()) continue;

    if (rel === '.gitignore') {
      // Keep the user's local ignore rules in the repository's private exclude file.
      const exclude = path.resolve(cwd, await execGitText(['rev-parse', '--git-path', 'info/exclude'], cwd, envPath));
      const localRules = fs.readFileSync(abs, 'utf8');
      fs.mkdirSync(path.dirname(exclude), { recursive: true });
      fs.appendFileSync(exclude, '\n# Folio: local rules before remote checkout\n' + localRules + '\n');
      fs.unlinkSync(abs);
      continue;
    }

    // Untracked local file would collide with incoming remote file: preserve it safely!
    const backupRel = makeUniqueConflictRelPath(cwd, rel, '로컬 보관본');
    const backupAbs = path.join(cwd, backupRel);
    fs.mkdirSync(path.dirname(backupAbs), { recursive: true });
    const rawBuf = fs.readFileSync(abs);
    const outBuf = rel.toLowerCase().endsWith('.md')
      ? prepareConflictMarkdownBuffer(rawBuf, '로컬 보관본')
      : rawBuf;
    fs.writeFileSync(backupAbs, outBuf);
    if (fs.existsSync(backupAbs) && fs.statSync(backupAbs).size > 0) {
      fs.unlinkSync(abs);
      preserved.push(backupRel);
    }
  }
  return preserved;
}

async function readIndexStageBuffer(cwd, stage, relPath, envPath) {
  try {
    return await execGitBuffer(['show', `:${stage}:${relPath}`], cwd, envPath);
  } catch {
    return null;
  }
}

async function isMergeInProgress(cwd, envPath) {
  try {
    await execGitText(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], cwd, envPath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Non-destructive merge:
 * - Tries fast-forward first.
 * - Never uses destructive force/hard flags or auto-discard merge strategies.
 * - On any file conflict, keeps local version in place AND saves remote version as a sibling `(원격 충돌 사본 ...)` note.
 */
async function mergeRemoteSafely(cwd, remoteRef, envPath) {
  const preservedUntracked = await preserveCollidingUntrackedFiles(cwd, remoteRef, envPath);

  // 1. Try clean fast-forward first.
  const fastForwarded = await execGitText(['merge', '--ff-only', remoteRef], cwd, envPath)
    .then(() => true, () => false);
  if (fastForwarded) {
    let skippedUnavailableFiles = [];
    if (preservedUntracked.length > 0) {
      ({ skippedUnavailableFiles } = await stageSafeVaultChanges(cwd, envPath));
      await commitStagedIfAny(cwd, `Folio preserve ${preservedUntracked.length} local file(s)`, envPath);
    }
    return { conflictCopies: preservedUntracked, skippedUnavailableFiles };
  }

  // 2. Run 3-way merge without auto-discarding either side
  let mergeFailed = false;
  try {
    await execGitText(['merge', '--no-commit', '--no-ff', '--allow-unrelated-histories', remoteRef], cwd, envPath);
  } catch {
    mergeFailed = true;
  }

  // 3. Check unmerged (conflicted) index entries
  const unmergedBuf = await execGitBuffer(['diff', '--name-only', '--diff-filter=U', '-z'], cwd, envPath);
  const conflictedFiles = Array.from(new Set(unmergedBuf.toString('utf8').split('\0').filter(Boolean)));
  const conflictCopies = [...preservedUntracked];

  if (mergeFailed && conflictedFiles.length === 0 && !(await isMergeInProgress(cwd, envPath))) {
    throw new Error('원격 브랜치 병합을 시작할 수 없습니다. 로컬 저장소 상태를 확인해 주세요.');
  }

  for (const relPath of conflictedFiles) {
    const oursBuf = await readIndexStageBuffer(cwd, 2, relPath, envPath);
    const theirsBuf = await readIndexStageBuffer(cwd, 3, relPath, envPath);
    const absTarget = path.join(cwd, relPath);
    fs.mkdirSync(path.dirname(absTarget), { recursive: true });

    if (oursBuf && theirsBuf) {
      // Write local version back cleanly (no <<<<<<< conflict markers breaking YAML/Markdown!)
      fs.writeFileSync(absTarget, oursBuf);
      const toStage = [relPath];

      if (!oursBuf.equals(theirsBuf)) {
        const copyRel = makeUniqueConflictRelPath(cwd, relPath, '원격 충돌 사본');
        const copyAbs = path.join(cwd, copyRel);
        fs.mkdirSync(path.dirname(copyAbs), { recursive: true });
        const copyBuf = relPath.toLowerCase().endsWith('.md')
          ? prepareConflictMarkdownBuffer(theirsBuf, '원격 충돌 사본')
          : theirsBuf;
        fs.writeFileSync(copyAbs, copyBuf);
        conflictCopies.push(copyRel);
        toStage.push(copyRel);
      }

      await execGitBuffer(['--literal-pathspecs', 'add', '--', ...toStage], cwd, envPath);
    } else if (oursBuf || theirsBuf) {
      // Modify/delete conflict: ALWAYS preserve the surviving/edited content rather than deleting user work
      const surviving = oursBuf || theirsBuf;
      fs.writeFileSync(absTarget, surviving);
      await execGitBuffer(['--literal-pathspecs', 'add', '--', relPath], cwd, envPath);
    }
  }

  let skippedUnavailableFiles = [];
  if (preservedUntracked.length > 0) {
    ({ skippedUnavailableFiles } = await stageSafeVaultChanges(cwd, envPath));
  }

  if (await isMergeInProgress(cwd, envPath)) {
    const msg =
      conflictCopies.length > 0
        ? `Folio merge (충돌 사본 ${conflictCopies.length}개 안전 보관)`
        : `Folio merge ${remoteRef}`;
    await checkStagedFiles(cwd, envPath);
    await execGitText(['commit', '-m', msg], cwd, envPath);
  } else {
    await commitStagedIfAny(cwd, `Folio merge ${remoteRef}`, envPath);
  }

  return { conflictCopies, skippedUnavailableFiles };
}

async function checkoutTrackingBranchFromUnborn(cwd, remoteBranch, envPath) {
  try {
    await execGitText(['checkout', '-b', remoteBranch, '--track', `origin/${remoteBranch}`], cwd, envPath);
  } catch {
    await execGitText(['branch', '--set-upstream-to', `origin/${remoteBranch}`, remoteBranch], cwd, envPath).catch(() => {});
    await execGitText(['merge', '--ff-only', `origin/${remoteBranch}`], cwd, envPath);
  }
  ensureSafeGitignore(cwd);
}
function archiveStarterFilesToTrash(cwd) {
  const trashBackupDir = path.join(cwd, '.trash', `_starter_backup_${Date.now()}`);
  const entries = fs.readdirSync(cwd, { withFileTypes: true });
  const moved = [];
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.md')) continue;
    if (!STARTER_FILENAMES.has(e.name.normalize('NFC'))) continue;
    fs.mkdirSync(trashBackupDir, { recursive: true });
    const src = path.join(cwd, e.name);
    const dest = path.join(trashBackupDir, e.name);
    fs.copyFileSync(src, dest);
    if (!fs.existsSync(dest) || fs.statSync(dest).size !== fs.statSync(src).size) {
      throw new Error(`초기 가이드 노트 백업 검증 실패: ${e.name}`);
    }
    moved.push({ src, dest });
  }
  for (const item of moved) {
    fs.unlinkSync(item.src);
  }
}

/**
 * Full safe Git sync / pull handler.
 * @param {object} opts
 * @param {string} opts.cwd - Vault directory path
 * @param {string} opts.remoteUrl - Trimmed remote URL (optional)
 * @param {'sync'|'pull'} opts.mode - 'sync' (commit + merge + push) or 'pull' (commit local + fetch + merge)
 * @param {string} opts.envPath - Extended PATH for locating git binary
 * @param {() => void} [opts.onBeforeDiskMutation] - Callback to bump lastSelfWriteAt watcher guard
 */
async function describeIgnoredPaths(cwd, envPath, files) {
  const reasons = new Map();
  for (let start = 0; start < files.length; start += 25) {
    let result;
    try {
      const paths = files.slice(start, start + 25).join('\0') + '\0';
      result = await execGitBuffer(['check-ignore', '-v', '-z', '--stdin'], cwd, envPath, 'git', paths);
    } catch (error) {
      if (error.code !== 1) continue;
      result = error.stdout;
    }
    const fields = result?.toString('utf8').split('\0') || [];
    for (let i = 0; i + 3 < fields.length; i += 4) {
      const [file, line, pattern, ignoredPath] = fields.slice(i, i + 4);
      if (file && pattern) reasons.set(ignoredPath, `${path.isAbsolute(file) ? path.basename(file) : file}:${line}의 ${pattern}`);
    }
  }
  return reasons;
}

async function syncVaultGitSafely({ cwd, remoteUrl = '', mode = 'sync', envPath, onBeforeDiskMutation }) {
  const trimmedUrl = String(remoteUrl || '').trim();
  const isFreshGitRepo = !fs.existsSync(path.join(cwd, '.git'));
  const localOnlyStarter = isOnlyStarterVault(cwd);

  if (isFreshGitRepo) {
    await execGitText(['init', '-b', 'main'], cwd, envPath).catch(async () => {
      await execGitText(['init'], cwd, envPath);
    });
  }
  ensureSafeGitignore(cwd);
  await ensureGitIdentity(cwd, envPath);

  if (trimmedUrl) {
    try {
      await execGitText(['remote', 'set-url', 'origin', trimmedUrl], cwd, envPath);
    } catch {
      await execGitText(['remote', 'add', 'origin', trimmedUrl], cwd, envPath);
    }
  }

  let allConflictCopies = [];
  let allSkippedLarge = [];
  let allSkippedSecurity = [];
  let allSkippedUnavailable = [];

  if (trimmedUrl) {
    try {
      await execGitText(['fetch', 'origin'], cwd, envPath);
    } catch (err) {
      throw new Error(`원격 저장소 연결 실패 (URL 또는 로그인/권한을 확인하세요): ${err.message}`);
    }

    const remoteBranch = await detectRemoteBranch(cwd, envPath);

    if (!remoteBranch && mode === 'pull') {
      throw new Error('원격 GitHub 저장소가 비어 있어 불러올 노트가 없습니다.');
    }

    // First-time connection to an existing remote repo when local vault only has starter notes:
    // Archive starter notes into .trash/_starter_backup_* (zero data loss, zero --force / --hard!)
    if (isFreshGitRepo && remoteBranch && localOnlyStarter) {
      if (onBeforeDiskMutation) onBeforeDiskMutation();
      archiveStarterFilesToTrash(cwd);
      const preserved = await preserveCollidingUntrackedFiles(cwd, `origin/${remoteBranch}`, envPath);
      allConflictCopies.push(...preserved);
      await checkoutTrackingBranchFromUnborn(cwd, remoteBranch, envPath);
      if (preserved.length > 0) {
        const stg = await stageSafeVaultChanges(cwd, envPath);
        allSkippedLarge.push(...stg.skippedLargeFiles);
        allSkippedSecurity.push(...stg.skippedSecurityFiles);
        allSkippedUnavailable.push(...stg.skippedUnavailableFiles);
        await commitStagedIfAny(cwd, `Folio local backup (${preserved.length} file(s))`, envPath);
      }
      if (mode === 'pull') {
        return {
          status: 'pull',
          message: buildSyncSummary(
            `GitHub(${remoteBranch})에서 클라우드 노트를 안전하게 불러왔습니다`,
            allConflictCopies,
            allSkippedLarge,
            allSkippedSecurity,
            describeUnavailablePaths(allSkippedUnavailable)
          ),
          conflictCopies: allConflictCopies,
          skippedLargeFiles: Array.from(new Set(allSkippedLarge)),
          skippedSecurityFiles: Array.from(new Set(allSkippedSecurity)),
        };
      }
    } else {
      // Commit any local work FIRST so uncommitted edits are never overwritten
      if (onBeforeDiskMutation) onBeforeDiskMutation();
      const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const stg = await stageSafeVaultChanges(cwd, envPath);
      allSkippedLarge.push(...stg.skippedLargeFiles);
      allSkippedSecurity.push(...stg.skippedSecurityFiles);
      allSkippedUnavailable.push(...stg.skippedUnavailableFiles);
      await commitStagedIfAny(cwd, `Folio sync ${stamp}`, envPath);

      if (remoteBranch) {
        if (!(await hasHeadCommit(cwd, envPath))) {
          const preserved = await preserveCollidingUntrackedFiles(cwd, `origin/${remoteBranch}`, envPath);
          allConflictCopies.push(...preserved);
          await checkoutTrackingBranchFromUnborn(cwd, remoteBranch, envPath);
        } else {
          if (isFreshGitRepo) {
            await execGitText(['branch', '-M', remoteBranch], cwd, envPath).catch(() => {});
          }
          const mergeRes = await mergeRemoteSafely(cwd, `origin/${remoteBranch}`, envPath);
          allConflictCopies.push(...mergeRes.conflictCopies);
          allSkippedUnavailable.push(...mergeRes.skippedUnavailableFiles);
        }
      }

      if (mode === 'pull') {
        return {
          status: 'pull',
          message: buildSyncSummary(
            `GitHub(${remoteBranch || 'main'})에서 최신 노트를 안전하게 병합했습니다`,
            allConflictCopies,
            allSkippedLarge,
            allSkippedSecurity,
            describeUnavailablePaths(allSkippedUnavailable)
          ),
          conflictCopies: allConflictCopies,
          skippedLargeFiles: Array.from(new Set(allSkippedLarge)),
          skippedSecurityFiles: Array.from(new Set(allSkippedSecurity)),
        };
      }
    }

    // Stage any remaining safe changes before push (mode === 'sync')
    const postStg = await stageSafeVaultChanges(cwd, envPath);
    allSkippedLarge.push(...postStg.skippedLargeFiles);
    allSkippedSecurity.push(...postStg.skippedSecurityFiles);
    allSkippedUnavailable.push(...postStg.skippedUnavailableFiles);
    const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
    await commitStagedIfAny(cwd, `Folio sync ${stamp}`, envPath);

    if (!(await hasHeadCommit(cwd, envPath))) {
      // Ensure at least .gitignore is committed if vault is completely empty
      await execGitBuffer(['--literal-pathspecs', 'add', '--', '.gitignore'], cwd, envPath);
      await commitStagedIfAny(cwd, `Folio initial commit ${stamp}`, envPath);
    }

    // Ignored notes and attachments never appear in porcelain status.
    const ignored = await execGitBuffer(['ls-files', '-z', '--others', '--ignored', '--exclude-standard'], cwd, envPath);
    const skippedByGit = ignored.toString('utf8').split('\0').filter((file) => {
      if (!file || /^(?:\.git|\.trash|\.history|node_modules)\//.test(file)) return false;
      if (!file.endsWith('.icloud') && classifyForbiddenGitPath(file) === 'system') return false;
      return file.startsWith('_assets/') ||
        /(?:^|\/)[^/]+\.(?:key|pages|numbers)\//i.test(file) ||
        /\.(?:md|key|pages|numbers|pdf|pptx?|docx?|hwpx?|xlsx?|png|jpe?g|webp|mp[34]|m4a)(?:\.icloud)?$/i.test(file);
    });

    const branch = remoteBranch || await execGitText(['symbolic-ref', '--short', 'HEAD'], cwd, envPath);
    try {
      await execGitText(['push', '-u', 'origin', `HEAD:refs/heads/${branch}`], cwd, envPath);
    } catch (err) {
      throw new Error(`Git Push 실패: ${err.message}`);
    }

    const ignoredRules = await describeIgnoredPaths(cwd, envPath, skippedByGit.filter(file => !file.endsWith('.icloud')));
    const skippedOtherFiles = [
      ...skippedByGit.map(file => {
        if (file.endsWith('.icloud')) return `${file} — 클라우드 다운로드 대기`;
        const rule = ignoredRules.get(file);
        return `${file} — ${rule ? rule + ' 규칙에 따라 제외' : 'Git 무시 규칙에 따라 제외'}`;
      }),
      ...describeUnavailablePaths(allSkippedUnavailable),
    ];
    const hasSkipped = Boolean(allSkippedLarge.length || allSkippedSecurity.length || skippedOtherFiles.length);
    return {
      status: hasSkipped ? 'partial' : 'complete',
      message: buildSyncSummary(
        hasSkipped ? '동기화 가능한 파일을 처리했습니다. 아래 파일은 업로드에서 제외됐습니다.' : 'GitHub 원격 저장소 양방향 동기화 완료',
        allConflictCopies,
        allSkippedLarge,
        allSkippedSecurity,
        skippedOtherFiles
      ),
      conflictCopies: allConflictCopies,
      skippedLargeFiles: Array.from(new Set(allSkippedLarge)),
      skippedSecurityFiles: Array.from(new Set(allSkippedSecurity)),
      skippedOtherFiles: Array.from(new Set(skippedOtherFiles)),
    };
  }

  // Local-only Git commit (no remoteUrl configured)
  if (onBeforeDiskMutation) onBeforeDiskMutation();
  const stg = await stageSafeVaultChanges(cwd, envPath);
  allSkippedLarge.push(...stg.skippedLargeFiles);
  allSkippedSecurity.push(...stg.skippedSecurityFiles);
  allSkippedUnavailable.push(...stg.skippedUnavailableFiles);
  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const committed = await commitStagedIfAny(cwd, `Folio sync ${stamp}`, envPath);

  return {
    status: 'local',
    message: buildSyncSummary(
      committed ? '로컬 Git 커밋 완료 · 원격 저장소 미설정' : '원격 저장소 미설정 · 로컬 변경 없음',
      allConflictCopies,
      allSkippedLarge,
      allSkippedSecurity,
      describeUnavailablePaths(allSkippedUnavailable)
    ),
    conflictCopies: allConflictCopies,
    skippedLargeFiles: Array.from(new Set(allSkippedLarge)),
    skippedSecurityFiles: Array.from(new Set(allSkippedSecurity)),
  };
}

function describeUnavailablePaths(paths) {
  if (!paths.length) return [];
  return [
    '동기화 중 찾을 수 없거나 읽을 수 없었던 파일입니다. 위치와 다운로드 상태를 확인한 뒤 다시 동기화해 주세요.',
    ...new Set(paths.map(file => `${file} — 파일 확인 불가로 제외`)),
  ];
}

function buildSyncSummary(baseMsg, conflictCopies, skippedLargeFiles, skippedSecurityFiles = [], skippedOtherFiles = []) {
  const extras = [];
  const uniqueConflicts = Array.from(new Set(conflictCopies));
  const uniqueLarge = Array.from(new Set(skippedLargeFiles));
  const uniqueSec = Array.from(new Set(skippedSecurityFiles));
  if (uniqueConflicts.length > 0) {
    extras.push(`충돌 노트 ${uniqueConflicts.length}개는 사본으로 함께 보관됨`);
  }
  if (uniqueLarge.length > 0) {
    extras.push(`45MB 초과로 Git 업로드 제외: ${uniqueLarge.join(', ')}`);
  }
  if (uniqueSec.length > 0) {
    extras.push(`보안 정책으로 제외: ${uniqueSec.join(', ')}`);
  }
  if (skippedOtherFiles.length > 0) {
    extras.push(...new Set(skippedOtherFiles));
  }
  return [baseMsg, ...extras].join('\n');
}

module.exports = {
  syncVaultGitSafely,
  stageSafeVaultChanges,
  mergeRemoteSafely,
  ensureSafeGitignore,
  isForbiddenGitPath,
};
