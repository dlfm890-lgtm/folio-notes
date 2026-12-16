const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const matter = require('gray-matter');
const { isPathInsideVault } = require('./security.cjs');

function runGitSafe(args, cwd) {
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      args,
      { cwd, maxBuffer: 8 * 1024 * 1024, timeout: 10000 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error((stderr || err.message || 'git command failed').trim()));
          return;
        }
        resolve(String(stdout || ''));
      }
    );
  });
}

function isVaultGitRepo(vaultPath) {
  return Boolean(vaultPath && fs.existsSync(path.join(vaultPath, '.git')));
}

/**
 * List Git commits (with parent hashes & branch/HEAD refs for visual branch-tree rendering)
 * for a specific page file inside the vault (or whole vault if file has no commits yet).
 */
async function listGitCommitsForFile(vaultPath, fullFilePath) {
  if (!isVaultGitRepo(vaultPath)) {
    return { isGitRepo: false, currentBranch: '', branches: [], commits: [], scope: 'file' };
  }
  if (!fullFilePath || !isPathInsideVault(fullFilePath, vaultPath)) {
    return { isGitRepo: true, currentBranch: '', branches: [], commits: [], scope: 'file' };
  }

  const relPath = path.relative(vaultPath, fullFilePath).split(path.sep).join('/');
  let currentBranch = '';
  let branches = [];
  try {
    currentBranch = (await runGitSafe(['rev-parse', '--abbrev-ref', 'HEAD'], vaultPath)).trim();
  } catch {
    currentBranch = '';
  }
  try {
    const brOut = await runGitSafe(['branch', '--format=%(refname:short)'], vaultPath);
    branches = brOut
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    branches = [];
  }

  const format = '%H%x1f%P%x1f%h%x1f%an%x1f%ad%x1f%D%x1f%s';
  let rawLog = '';
  try {
    rawLog = await runGitSafe(
      ['log', '--all', '--follow', '--date=iso-strict', `--pretty=format:${format}`, '-n', '50', '--', relPath],
      vaultPath
    );
  } catch {
    rawLog = '';
  }

  const commits = rawLog
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, parentsStr, shortHash, author, date, refsStr, subject] = line.split('\x1f');
      const parents = (parentsStr || '').trim() ? parentsStr.trim().split(/\s+/) : [];
      const refs = (refsStr || '')
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);
      return {
        hash: hash || '',
        parents,
        shortHash: shortHash || (hash || '').slice(0, 7),
        author: author || 'Unknown',
        date: date || '',
        refs,
        subject: subject || '(커밋 메시지 없음)',
      };
    })
    .filter((c) => c.hash);

  return {
    isGitRepo: true,
    currentBranch,
    branches,
    relPath,
    commits,
    scope: 'file',
  };
}

/**
 * Read a file's exact content at a given Git commit hash (safely validated).
 */
async function readFileAtGitCommit(vaultPath, fullFilePath, commitHash) {
  if (!isVaultGitRepo(vaultPath)) {
    throw new Error('이 보관함은 Git 저장소로 연결되어 있지 않습니다.');
  }
  if (!/^[0-9a-f]{7,40}$/i.test(String(commitHash || ''))) {
    throw new Error('올바르지 않은 Git 커밋 해시입니다.');
  }
  if (!fullFilePath || !isPathInsideVault(fullFilePath, vaultPath)) {
    throw new Error('보관함 외부 파일은 조회할 수 없습니다.');
  }

  const relPath = path.relative(vaultPath, fullFilePath).split(path.sep).join('/');
  const raw = await runGitSafe(['show', `${commitHash}:${relPath}`], vaultPath);
  const parsed = matter(raw);
  return {
    commitHash,
    title: typeof parsed.data?.title === 'string' ? parsed.data.title : path.basename(relPath, '.md'),
    content: parsed.content.replace(/^\n/, ''),
    raw,
  };
}

module.exports = {
  isVaultGitRepo,
  listGitCommitsForFile,
  readFileAtGitCommit,
};
